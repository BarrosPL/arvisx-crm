/**
 * O ORQUESTRADOR DA INSTALAÇÃO — prévia, conflitos, peças em transação própria
 * e o recibo (`pacote_instalacoes` + `pacote_itens`).
 *
 * Plano §3.2:
 *   1. Prévia: só lê.
 *   2. Decisões: todo conflito precisa de resposta (D3). Faltou uma, NADA é
 *      gravado e a resposta lista o que perguntar.
 *   3. Peça por peça, na ordem de `APLICADORES`, cada uma na sua transação com
 *      `pg_advisory_xact_lock` por organização e modelo. Peça que falha volta
 *      atrás sozinha, fica `falhou` no registro, e as seguintes continuam.
 *   4. Fecha `concluido` ou `parcial`.
 *
 * Rodar de novo sobre uma instalação completa dá ZERO escritas: o registro diz
 * o que já está resolvido, e a linha da instalação só muda quando algo mudou.
 *
 * ⚠️ Pool de serviço: `orgId` e `userId` vêm da sessão (quem chama), nunca do
 * corpo. Toda consulta filtra `organization_id`.
 */
import type pg from "pg";

import { planoLibera, type LeituraDoPlano } from "@/lib/cobranca/telas-do-plano";
import { lerPlanoPeloPool } from "@/lib/cobranca/plano-no-motor";

import type { PacoteDeRamo } from "../esquema";
import type { ModoDaInstalacao, Peca } from "../vocabulario";
import { comAjustes, type AjustesDoPedido } from "./ajustes";
import { APLICADORES, TELA_DA_PECA, type ContextoDaPeca } from "./aplicadores";
import { lerFoto } from "./foto";
import { itensDoPacote } from "./itens";
import { MOTIVOS, conflitosSemDecisao, planejar, resumoDaPrevia, type Decisao, type ItemDaPrevia } from "./planejar";
import {
  SITUACOES_RESOLVIDAS,
  chaveDoRegistro,
  gravarItem,
  lerInstalacaoViva,
  lerItens,
  type Db,
  type Gravacao,
  type LinhaDaInstalacao,
} from "./registro";

export interface ContextoDoMotor {
  orgId: string;
  userId: string;
}

export interface PortasDoMotor {
  /** Lê o plano da organização. Padrão: `fn_telas_do_plano` pelo próprio pool. */
  lerPlano?: (orgId: string) => Promise<LeituraDoPlano>;
  /** Só para teste: força a falha de uma peça (prova da transação por peça). */
  falharNaPeca?: Peca;
}

export interface Previa {
  pacote: { id: string; nome: string; versao: number };
  instalacao: LinhaDaInstalacao | null;
  itens: ItemDaPrevia[];
  resumo: ReturnType<typeof resumoDaPrevia>;
}

export async function previaDoPacote(db: Db, orgId: string, pacote: PacoteDeRamo): Promise<Previa> {
  const instalacao = await lerInstalacaoViva(db, orgId, pacote.id);
  const registro = instalacao ? await lerItens(db, orgId, instalacao.id) : new Map();
  const foto = await lerFoto(db, orgId);
  const itens = planejar(pacote, foto, registro);
  return {
    pacote: { id: pacote.id, nome: pacote.nome, versao: pacote.versao },
    instalacao,
    itens,
    resumo: resumoDaPrevia(itens),
  };
}

export interface PedidoDeInstalacao {
  modo: ModoDaInstalacao;
  respostas: Record<string, string>;
  decisoes: Record<string, Decisao>;
  /**
   * "Ajustar antes de instalar": atalho e texto de respostas rápidas trocados
   * pela pessoa antes do clique. O que ela mudou conta como dela (ver
   * `./ajustes.ts`).
   */
  ajustes?: AjustesDoPedido;
}

export type ResultadoDaInstalacao =
  | { tipo: "conflitos"; conflitos: ItemDaPrevia[] }
  | {
      tipo: "instalado";
      instalacaoId: string;
      estado: "concluido" | "parcial";
      /** Quantas linhas do registro esta rodada gravou. Zero = nada mudou. */
      escritas: number;
      pecasQueFalharam: Peca[];
    };

function chaveDaTrava(orgId: string, ramo: string): string {
  return `pacote-de-ramo:${orgId}:${ramo}`;
}

async function emTransacao<T>(client: pg.PoolClient, orgId: string, ramo: string, fn: () => Promise<T>): Promise<T> {
  await client.query("begin");
  try {
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [chaveDaTrava(orgId, ramo)]);
    const r = await fn();
    await client.query("commit");
    return r;
  } catch (err) {
    await client.query("rollback").catch(() => undefined);
    throw err;
  }
}

function mesmasRespostas(a: Record<string, string>, b: Record<string, string>): boolean {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]);
}

/** Abre (ou reaproveita) a instalação viva. Não escreve quando nada mudou. */
async function abrirInstalacao(
  client: pg.PoolClient,
  ctx: ContextoDoMotor,
  pacote: PacoteDeRamo,
  pedido: PedidoDeInstalacao,
): Promise<{ instalacao: LinhaDaInstalacao; escreveu: boolean }> {
  return emTransacao(client, ctx.orgId, pacote.id, async () => {
    const viva = await lerInstalacaoViva(client, ctx.orgId, pacote.id);
    if (viva) {
      const respostas = { ...viva.respostas, ...pedido.respostas };
      if (mesmasRespostas(respostas, viva.respostas)) return { instalacao: viva, escreveu: false };
      const r = await client.query<LinhaDaInstalacao>(
        `update public.pacote_instalacoes set respostas = $3::jsonb, atualizado_em = now()
          where organization_id = $1 and id = $2
          returning id, pacote_id, versao, estado, modo, respostas, instalado_por, criado_em, atualizado_em`,
        [ctx.orgId, viva.id, JSON.stringify(respostas)],
      );
      return { instalacao: r.rows[0]!, escreveu: true };
    }
    const r = await client.query<LinhaDaInstalacao>(
      `insert into public.pacote_instalacoes (organization_id, pacote_id, versao, estado, modo, respostas, instalado_por)
       values ($1, $2, $3, 'instalando', $4, $5::jsonb, $6)
       returning id, pacote_id, versao, estado, modo, respostas, instalado_por, criado_em, atualizado_em`,
      [ctx.orgId, pacote.id, pacote.versao, pedido.modo, JSON.stringify(pedido.respostas), ctx.userId],
    );
    return { instalacao: r.rows[0]!, escreveu: true };
  });
}

/**
 * Instala (ou retoma) um modelo. Faltando decisão para algum conflito, devolve
 * `conflitos` sem gravar nada.
 */
export async function instalarPacote(
  pool: pg.Pool,
  ctx: ContextoDoMotor,
  pacoteDoModelo: PacoteDeRamo,
  pedido: PedidoDeInstalacao,
  portas: PortasDoMotor = {},
): Promise<ResultadoDaInstalacao> {
  // Com ajustes, a prévia e os conflitos são os do texto da pessoa (atalho novo
  // que coincide com um da empresa também pergunta, D3).
  const { pacote, hashDoModelo } = comAjustes(pacoteDoModelo, pedido.ajustes);
  const client = await pool.connect();
  try {
    const previa = await previaDoPacote(client, ctx.orgId, pacote);
    const faltam = conflitosSemDecisao(previa.itens, pedido.decisoes);
    if (faltam.length > 0) return { tipo: "conflitos", conflitos: faltam };

    const aberta = await abrirInstalacao(client, ctx, pacote, pedido);
    const instalacao = aberta.instalacao;
    const respostas = instalacao.respostas;
    const lerPlano = portas.lerPlano ?? ((orgId: string) => lerPlanoPeloPool(pool, orgId));
    let escritas = 0;
    const falharam: Peca[] = [];

    for (const { peca, aplicar } of APLICADORES) {
      const itensDaPeca = itensDoPacote(pacote).filter((i) => i.peca === peca);
      if (itensDaPeca.length === 0) continue;
      try {
        const gravacoes = await emTransacao(client, ctx.orgId, pacote.id, async () => {
          const registro = await lerItens(client, ctx.orgId, instalacao.id);
          const pendentes = itensDaPeca.filter((i) => {
            const l = registro.get(chaveDoRegistro(i.peca, i.chave));
            return !l || !SITUACOES_RESOLVIDAS.includes(l.situacao);
          });
          // Tudo resolvido e nada sumiu: nem o plano é lido (zero escritas).
          const tela = TELA_DA_PECA[peca];
          if (tela && pendentes.length > 0 && !planoLibera(await lerPlano(ctx.orgId), tela)) {
            return pendentes.map<Gravacao>((i) => ({ peca, chave: i.chave, situacao: "falhou", motivo: MOTIVOS.fora_do_plano }));
          }
          if (portas.falharNaPeca === peca) throw new Error(`falha forçada na peça ${peca}`);
          const ctxDaPeca: ContextoDaPeca = { orgId: ctx.orgId, userId: ctx.userId, pacote, respostas, decisoes: pedido.decisoes, registro };
          const out = (await aplicar(client, ctxDaPeca)).map((g) => {
            // Item ajustado antes de instalar: registrado com o hash do modelo, então já nasce "editado pela empresa".
            const doModelo = hashDoModelo.get(chaveDoRegistro(g.peca, g.chave));
            return doModelo && g.hash ? { ...g, hash: doModelo } : g;
          });
          for (const g of out) await gravarItem(client, ctx.orgId, instalacao.id, pacote.versao, g);
          return out;
        });
        escritas += gravacoes.length;
        if (gravacoes.some((g) => g.situacao === "falhou")) falharam.push(peca);
      } catch (err) {
        falharam.push(peca);
        const motivo = (err instanceof Error ? err.message : String(err)).slice(0, 200);
        // A peça voltou atrás inteira; o registro guarda o motivo para o "Retomar".
        escritas += await emTransacao(client, ctx.orgId, pacote.id, async () => {
          const registro = await lerItens(client, ctx.orgId, instalacao.id);
          let n = 0;
          for (const i of itensDaPeca) {
            const l = registro.get(chaveDoRegistro(i.peca, i.chave));
            if (l && SITUACOES_RESOLVIDAS.includes(l.situacao)) continue;
            await gravarItem(client, ctx.orgId, instalacao.id, pacote.versao, { peca, chave: i.chave, situacao: "falhou", motivo });
            n++;
          }
          return n;
        });
      }
    }

    const estado = falharam.length > 0 ? "parcial" : "concluido";
    if (instalacao.estado !== estado) {
      await client.query(
        `update public.pacote_instalacoes set estado = $3, atualizado_em = now() where organization_id = $1 and id = $2`,
        [ctx.orgId, instalacao.id, estado],
      );
      escritas++;
    }
    if (aberta.escreveu) escritas++;
    return { tipo: "instalado", instalacaoId: instalacao.id, estado, escritas, pecasQueFalharam: falharam };
  } finally {
    client.release();
  }
}
