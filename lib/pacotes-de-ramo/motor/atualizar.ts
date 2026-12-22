/**
 * ATUALIZAR PARA A VERSÃO NOVA — sempre OFERECIDA, nunca automática (D6).
 *
 * Plano §3.7. Nada aqui roda sozinho: `diferencaDaVersao` só lê, e
 * `aplicarAtualizacao` só roda pelo clique (rota com papel admin).
 *
 *   * item novo na versão: cria, com conflito tratado como na instalação;
 *   * item como foi instalado e mudado na versão: reaplica;
 *   * item editado pela empresa: NÃO toca (aparece como "texto novo do modelo");
 *   * item que saiu do modelo: não apaga, só marca.
 *
 * ⚠️ Pool de serviço: toda consulta filtra `organization_id`.
 */
import type pg from "pg";

import type { PacoteDeRamo } from "../esquema";
import { foiEditado } from "./desfazer";
import { hashDe, itensDoPacote, type ItemDoManifesto } from "./itens";
import { instalarPacote, type ContextoDoMotor, type PortasDoMotor, type ResultadoDaInstalacao } from "./instalar";
import type { Decisao } from "./planejar";
import { chaveDoRegistro, lerInstalacaoViva, lerItens, type Db, type LinhaDoItem } from "./registro";

export type MudancaDoItem = "novo" | "mudou" | "editado" | "saiu";

export interface ItemDaDiferenca {
  peca: string;
  chave: string;
  nome: string;
  mudanca: MudancaDoItem;
  itemId?: string;
}

export interface Diferenca {
  instalada: number;
  disponivel: number;
  /** A versão nova existe e ainda não foi aplicada. Só então a tela oferece. */
  oferecer: boolean;
  itens: ItemDaDiferenca[];
}

/** O hash que o modelo gravaria hoje para este item (mesma projeção do aplicador). */
function hashDoManifesto(item: ItemDoManifesto, linha: LinhaDoItem): string | null {
  if (linha.situacao === "renomeado") return null; // nome trocado pela pessoa: não há o que comparar
  if (item.peca === "funis" && item.funil) return hashDe(item.conteudo);
  if (item.peca === "proposta") return hashDe(item.conteudo);
  if (item.peca === "campos") return null; // opções vêm das respostas: a definição não é reaplicada
  return hashDe(item.conteudo);
}

export async function diferencaDaVersao(db: Db, orgId: string, pacote: PacoteDeRamo): Promise<Diferenca | null> {
  const instalacao = await lerInstalacaoViva(db, orgId, pacote.id);
  if (!instalacao) return null;
  const registro = await lerItens(db, orgId, instalacao.id);
  const itens: ItemDaDiferenca[] = [];
  const doManifesto = itensDoPacote(pacote);
  const chaves = new Set(doManifesto.map((i) => chaveDoRegistro(i.peca, i.chave)));
  if (pacote.versao > instalacao.versao) {
    for (const item of doManifesto) {
      const linha = registro.get(chaveDoRegistro(item.peca, item.chave));
      if (!linha) {
        itens.push({ peca: item.peca, chave: item.chave, nome: item.nome, mudanca: "novo" });
        continue;
      }
      if (!["criado", "rascunho"].includes(linha.situacao) || !linha.hash_instalado) continue;
      const novo = hashDoManifesto(item, linha);
      if (!novo || novo === linha.hash_instalado) continue;
      const editado = await foiEditado(db, orgId, linha, pacote);
      itens.push({ peca: item.peca, chave: item.chave, nome: item.nome, mudanca: editado ? "editado" : "mudou", itemId: linha.id });
    }
    for (const linha of registro.values()) {
      if (chaves.has(chaveDoRegistro(linha.peca, linha.chave))) continue;
      if (["desfeito", "arquivado"].includes(linha.situacao)) continue;
      itens.push({ peca: linha.peca, chave: linha.chave, nome: linha.chave, mudanca: "saiu", itemId: linha.id });
    }
  }
  return { instalada: instalacao.versao, disponivel: pacote.versao, oferecer: pacote.versao > instalacao.versao, itens };
}

/** Reaplica o conteúdo novo num item que está como foi instalado. */
async function reaplicar(db: Db, orgId: string, item: ItemDoManifesto, linha: LinhaDoItem): Promise<boolean> {
  const id = linha.alvo_id;
  if (!id) return linha.situacao === "rascunho";
  const c = item.conteudo as Record<string, unknown>;
  switch (linha.alvo_tabela) {
    case "crm_pipelines":
      await db.query(`update public.crm_pipelines set name = $3 where organization_id = $1 and id = $2`, [orgId, id, c.name]);
      return true;
    case "crm_stages":
      // Só o nome: ganho e perda mudam a régua do funil e não são reaplicados.
      await db.query(`update public.crm_stages set name = $3 where organization_id = $1 and id = $2`, [orgId, id, c.name]);
      return true;
    case "message_templates":
      await db.query(`update public.message_templates set body = $3 where organization_id = $1 and id = $2`, [orgId, id, c.body]);
      return true;
    case "calendar_event_types":
      await db.query(`update public.calendar_event_types set name = $3 where organization_id = $1 and id = $2`, [orgId, id, c.name]);
      return true;
    case "followup_flow_pointers":
      await db.query(`update public.followup_flow_pointers set name = $3 where organization_id = $1 and id = $2`, [orgId, id, c.name]);
      return true;
    case "proposal_templates": {
      const secoes = (c.secoes as string[]).map((t, i) => ({ id: `secao_${i + 1}`, title: t, title_es: null, body: "", body_es: null, required: true, conditional: false }));
      await db.query(
        `update public.proposal_templates set nome = $3, sections = $4::jsonb, section_order = $5::text[] where organization_id = $1 and id = $2`,
        [orgId, id, c.nome, JSON.stringify(secoes), secoes.map((s) => s.id)],
      );
      return true;
    }
    default:
      return false;
  }
}

export type ResultadoDaAtualizacao =
  | { tipo: "sem_versao_nova" }
  | { tipo: "nao_instalado" }
  | ResultadoDaInstalacao;

/**
 * Aplica a versão nova pelo clique: itens novos pelo caminho da instalação
 * (com as mesmas perguntas de conflito), mudados e intactos reaplicados.
 * Editados pela empresa ficam como estão, a menos que a pessoa marque
 * "Aplicar mesmo assim" (`aplicarMesmoAssim`).
 */
export async function aplicarAtualizacao(
  pool: pg.Pool,
  ctx: ContextoDoMotor,
  pacote: PacoteDeRamo,
  pedido: { decisoes: Record<string, Decisao>; aplicarMesmoAssim?: string[] },
  portas: PortasDoMotor = {},
): Promise<ResultadoDaAtualizacao> {
  const dif = await diferencaDaVersao(pool, ctx.orgId, pacote);
  if (!dif) return { tipo: "nao_instalado" };
  if (!dif.oferecer) return { tipo: "sem_versao_nova" };

  // 1. Itens novos: a instalação normal cuida (o registro não os tem).
  const r = await instalarPacote(pool, ctx, pacote, { modo: "tela", respostas: {}, decisoes: pedido.decisoes }, portas);
  if (r.tipo === "conflitos") return r;

  // 2. Mudados: reaplica e regrava o hash; sobe a versão da instalação.
  const forcar = new Set(pedido.aplicarMesmoAssim ?? []);
  const client = await pool.connect();
  let escritas = r.escritas;
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`pacote-de-ramo:${ctx.orgId}:${pacote.id}`]);
    const instalacao = await lerInstalacaoViva(client, ctx.orgId, pacote.id);
    const registro = instalacao ? await lerItens(client, ctx.orgId, instalacao.id) : new Map<string, LinhaDoItem>();
    for (const d of dif.itens) {
      if (d.mudanca !== "mudou" && !(d.mudanca === "editado" && d.itemId && forcar.has(d.itemId))) continue;
      const item = itensDoPacote(pacote).find((i) => i.peca === d.peca && i.chave === d.chave);
      const linha = registro.get(chaveDoRegistro(d.peca, d.chave));
      if (!item || !linha) continue;
      if (await reaplicar(client, ctx.orgId, item, linha)) {
        await client.query(
          `update public.pacote_itens set hash_instalado = $3, versao_do_item = $4, atualizado_em = now() where organization_id = $1 and id = $2`,
          [ctx.orgId, linha.id, hashDe(item.conteudo), pacote.versao],
        );
        escritas++;
      }
    }
    for (const d of dif.itens.filter((x) => x.mudanca === "saiu" && x.itemId)) {
      await client.query(
        `update public.pacote_itens set motivo = 'saiu_do_modelo', atualizado_em = now() where organization_id = $1 and id = $2`,
        [ctx.orgId, d.itemId],
      );
      escritas++;
    }
    if (instalacao) {
      await client.query(
        `update public.pacote_instalacoes set versao = $3, atualizado_em = now() where organization_id = $1 and id = $2`,
        [ctx.orgId, instalacao.id, pacote.versao],
      );
      escritas++;
    }
    await client.query("commit");
  } catch (err) {
    await client.query("rollback").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
  return { ...r, escritas };
}
