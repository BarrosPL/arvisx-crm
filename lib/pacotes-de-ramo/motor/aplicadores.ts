/**
 * OS APLICADORES — um por peça. Cada um roda DENTRO da transação da peça (o
 * orquestrador abre e fecha), relê a foto e devolve o que gravar no registro.
 *
 * Regras que nenhum aplicador quebra (plano §0 e §3.5):
 *   * nunca renomeia, sobrescreve nem apaga o que a empresa já tem — só
 *     ACRESCENTA. O único UPDATE em linha da empresa é acrescentar ao jsonb
 *     (campos do funil, vocabulário de tags) e preencher o perfil da Equipe
 *     pronta onde está vazio;
 *   * tudo nasce desligado: follow-up em rascunho, modelo do WhatsApp só no
 *     registro, Equipe pronta só preparada (os agentes nascem pela tela dela,
 *     em ensaio);
 *   * nada fala com o cliente final: nenhum aplicador importa envio.
 *
 * ⚠️ Pool de serviço: toda consulta filtra `organization_id`.
 */
import { padroesDoPacote } from "@/lib/ai/equipe-pronta/questionario";
import { slugDeNome } from "@/lib/leads/stage-editing";
import { secoesParaGravar } from "@/lib/propostas/modelos/gravacao";
import { rascunhoSchema } from "@/lib/schemas/equipe-pronta";
import { customFieldSchema } from "@/lib/schemas/settings";

import type { PacoteDeRamo } from "../esquema";
import type { Peca } from "../vocabulario";
import { lerFoto, type FotoDaEmpresa } from "./foto";
import {
  DURACAO_PADRAO_DO_TIPO,
  TIPO_DO_CAMPO,
  chaveDaDecisao,
  conteudoDoCampo,
  conteudoDoTipo,
  hashDe,
  itensDoPacote,
  nomeComSufixo,
  nomeNormalizado,
  opcoesDoCampo,
  perguntaDoCampo,
  type ItemDoManifesto,
} from "./itens";
import { MOTIVOS, conflitoDoItem, funilComOMesmoNome, jaResolvido, motivoDeFora, type Decisao } from "./planejar";
import { chaveDoRegistro, type Db, type Gravacao, type LinhaDoItem } from "./registro";

export interface ContextoDaPeca {
  orgId: string;
  userId: string;
  pacote: PacoteDeRamo;
  respostas: Record<string, string>;
  decisoes: Record<string, Decisao>;
  registro: Map<string, LinhaDoItem>;
}

export const BASE_DA_PROPOSTA = { slug: "proposta_comercial", version: 1 } as const;
/** O teto de campos do NEGÓCIO por funil (`MAX_CAMPOS_DO_NEGOCIO` em lib/schemas/settings.ts). */
const MAX_CAMPOS_DO_NEGOCIO = 100;

const n = nomeNormalizado;

function itensDaPeca(pacote: PacoteDeRamo, peca: Peca): ItemDoManifesto[] {
  return itensDoPacote(pacote).filter((i) => i.peca === peca);
}

function decisaoDe(ctx: ContextoDaPeca, item: ItemDoManifesto): Decisao | undefined {
  return ctx.decisoes[chaveDaDecisao(item)];
}

/** O conflito, decidido. `null` = não há conflito, pode criar. */
type Resolucao =
  | { tipo: "criar"; nome: string; renomeado: boolean }
  | { tipo: "usar"; existenteId: string }
  | { tipo: "pular" }
  | { tipo: "sem_decisao" };

function resolver(ctx: ContextoDaPeca, item: ItemDoManifesto, conflito: { existente_id: string; nome_com_sufixo: string } | null): Resolucao {
  if (!conflito) return { tipo: "criar", nome: item.nome, renomeado: false };
  const d = decisaoDe(ctx, item);
  if (d === "usar_existente") return { tipo: "usar", existenteId: conflito.existente_id };
  if (d === "pular") return { tipo: "pular" };
  if (d === "criar_com_sufixo") return { tipo: "criar", nome: conflito.nome_com_sufixo, renomeado: true };
  return { tipo: "sem_decisao" };
}

function semDecisao(item: ItemDoManifesto): Gravacao {
  return { peca: item.peca, chave: item.chave, situacao: "falhou", motivo: MOTIVOS.conflito_sem_decisao };
}
function pulado(item: ItemDoManifesto, motivo: string = MOTIVOS.escolha_da_pessoa): Gravacao {
  return { peca: item.peca, chave: item.chave, situacao: "pulado", motivo };
}

/** O id do funil da empresa que o funil do pacote ocupa (criado, reaproveitado ou renomeado). */
export function pipelineDoRegistro(registro: Map<string, LinhaDoItem>, funilChave: string): string | null {
  const l = registro.get(chaveDoRegistro("funis", funilChave));
  if (!l || !["criado", "reaproveitado", "renomeado"].includes(l.situacao)) return null;
  return l.alvo_id;
}

// ── 1. funis e etapas ───────────────────────────────────────────────────────
async function aplicarFunis(db: Db, ctx: ContextoDaPeca): Promise<Gravacao[]> {
  const foto = await lerFoto(db, ctx.orgId);
  const out: Gravacao[] = [];
  const slugsDeFunil = foto.funis.map((f) => f.slug);
  let maxPos = Math.max(0, ...foto.funis.map((f) => f.position));

  for (const funil of ctx.pacote.funis) {
    const itemFunil = itensDaPeca(ctx.pacote, "funis").find((i) => i.chave === funil.chave)!;
    const itensEtapa = itensDaPeca(ctx.pacote, "funis").filter((i) => i.funil === funil.chave);
    let pipelineId: string | null = null;
    let novo = false;

    const feito = jaResolvido(foto, ctx.registro, itemFunil);
    if (feito) {
      if (feito.situacao === "pulado") {
        continue;
      }
      pipelineId = feito.alvo_id;
    } else {
      const r = resolver(ctx, itemFunil, conflitoDoItem(ctx.pacote, foto, itemFunil));
      if (r.tipo === "sem_decisao") {
        out.push(semDecisao(itemFunil), ...itensEtapa.map((e) => pulado(e, MOTIVOS.funil_nao_instalado)));
        continue;
      }
      if (r.tipo === "pular") {
        out.push(pulado(itemFunil), ...itensEtapa.map((e) => pulado(e, MOTIVOS.funil_nao_instalado)));
        continue;
      }
      if (r.tipo === "usar") {
        pipelineId = r.existenteId;
        out.push({ peca: "funis", chave: funil.chave, situacao: "reaproveitado", alvo_tabela: "crm_pipelines", alvo_id: pipelineId });
      } else {
        const slug = slugDeNome(r.nome, slugsDeFunil, "funil");
        slugsDeFunil.push(slug);
        maxPos += 1000;
        const ins = await db.query<{ id: string }>(
          // Nunca nasce como funil padrão: o padrão é escolha da empresa, e um
          // funil padrão não pode ser desfeito.
          `insert into public.crm_pipelines (organization_id, name, slug, position, is_default)
           values ($1, $2, $3, $4, false) returning id`,
          [ctx.orgId, r.nome, slug, maxPos],
        );
        pipelineId = ins.rows[0]!.id;
        novo = true;
        out.push({
          peca: "funis",
          chave: funil.chave,
          situacao: r.renomeado ? "renomeado" : "criado",
          alvo_tabela: "crm_pipelines",
          alvo_id: pipelineId,
          hash: hashDe({ name: r.nome }),
        });
      }
    }

    // etapas: acha pelo nome e cria só a que falta. Nunca renomeia nem apaga.
    const existentes = novo ? [] : foto.etapas.filter((e) => e.pipeline_id === pipelineId);
    const slugsDeEtapa = existentes.map((e) => e.slug);
    let pos = Math.max(0, ...existentes.map((e) => e.position));
    let temGanho = existentes.some((e) => e.is_won && !e.is_archived);
    let temPerda = existentes.some((e) => e.is_lost && !e.is_archived);
    for (const [i, etapa] of funil.etapas.entries()) {
      const item = itensEtapa[i]!;
      if (jaResolvido(foto, ctx.registro, item)) continue;
      const igual = existentes.find((e) => !e.is_archived && n(e.name) === n(etapa.nome));
      if (igual) {
        out.push({ peca: "funis", chave: item.chave, situacao: "reaproveitado", alvo_tabela: "crm_stages", alvo_id: igual.id });
        continue;
      }
      if (etapa.ganho && temGanho) {
        out.push(pulado(item, MOTIVOS.funil_ja_tem_ganho));
        continue;
      }
      if (etapa.perdido && temPerda) {
        out.push(pulado(item, MOTIVOS.funil_ja_tem_perda));
        continue;
      }
      const slug = slugDeNome(etapa.nome, slugsDeEtapa, "etapa");
      slugsDeEtapa.push(slug);
      pos += 1000;
      const ganho = etapa.ganho === true;
      const perda = etapa.perdido === true;
      const ins = await db.query<{ id: string }>(
        `insert into public.crm_stages
           (organization_id, pipeline_id, name, slug, position, is_won, is_lost, agent_stage_hint)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
        [ctx.orgId, pipelineId, etapa.nome, slug, pos, ganho, perda, ganho ? "won" : perda ? "lost" : null],
      );
      temGanho ||= ganho;
      temPerda ||= perda;
      out.push({
        peca: "funis",
        chave: item.chave,
        situacao: "criado",
        alvo_tabela: "crm_stages",
        alvo_id: ins.rows[0]!.id,
        hash: hashDe({ name: etapa.nome, is_won: ganho, is_lost: perda }),
      });
    }
  }
  return out;
}

// ── 2. campos ───────────────────────────────────────────────────────────────
async function aplicarCampos(db: Db, ctx: ContextoDaPeca): Promise<Gravacao[]> {
  const out: Gravacao[] = [];
  const itens = itensDaPeca(ctx.pacote, "campos");
  for (const funil of ctx.pacote.funis) {
    const doFunil = itens.filter((i) => i.funil === funil.chave);
    if (doFunil.length === 0) continue;
    const pid = pipelineDoRegistro(ctx.registro, funil.chave);
    if (!pid) {
      out.push(...doFunil.filter((i) => !ctx.registro.has(chaveDoRegistro(i.peca, i.chave))).map((i) => pulado(i, MOTIVOS.funil_nao_instalado)));
      continue;
    }
    // Trava a linha do funil: a tela regrava `fields` inteiro, e as duas
    // escritas não podem se cruzar.
    const linha = await db.query<{ settings: Record<string, unknown> | null }>(
      `select settings from public.crm_pipelines where organization_id = $1 and id = $2 for update`,
      [ctx.orgId, pid],
    );
    if (!linha.rows[0]) {
      out.push(...doFunil.map((i) => pulado(i, MOTIVOS.funil_nao_instalado)));
      continue;
    }
    const settings = linha.rows[0].settings ?? {};
    const campos: Array<Record<string, unknown>> = Array.isArray(settings.fields) ? [...(settings.fields as Array<Record<string, unknown>>)] : [];
    const doNegocio = () => campos.filter((c) => c.escopo !== "contato").length;
    let mudou = false;
    for (const item of doFunil) {
      const campo = ctx.pacote.campos.find((c) => c.chave === item.chave.split(":")[1])!;
      const feito = ctx.registro.get(chaveDoRegistro(item.peca, item.chave));
      if (feito && ["criado", "reaproveitado", "renomeado", "pulado"].includes(feito.situacao)) {
        const key = feito.alvo_id?.split("#")[1];
        if (feito.situacao === "pulado" || campos.some((c) => c.key === key)) continue;
      }
      let key = campo.chave;
      let renomeado = false;
      if (campos.some((c) => c.key === key)) {
        const d = decisaoDe(ctx, item);
        if (d === "usar_existente") {
          out.push({ peca: "campos", chave: item.chave, situacao: "reaproveitado", alvo_tabela: "crm_pipelines.settings.fields", alvo_id: `${pid}#${key}` });
          continue;
        }
        if (d === "pular") {
          out.push(pulado(item));
          continue;
        }
        if (d !== "criar_com_sufixo") {
          out.push(semDecisao(item));
          continue;
        }
        key = nomeComSufixo("campos", key, ctx.pacote.id);
        renomeado = true;
        if (campos.some((c) => c.key === key)) {
          out.push(pulado(item, MOTIVOS.escolha_da_pessoa));
          continue;
        }
      }
      if (campo.escopo !== "contato" && doNegocio() >= MAX_CAMPOS_DO_NEGOCIO) {
        out.push({ peca: "campos", chave: item.chave, situacao: "falhou", motivo: MOTIVOS.limite_de_campos });
        continue;
      }
      const opcoes = opcoesDoCampo(campo, ctx.respostas, perguntaDoCampo(ctx.pacote, campo));
      const def: Record<string, unknown> = {
        key,
        label: campo.rotulo,
        type: TIPO_DO_CAMPO[campo.tipo],
        ...(campo.escopo === "contato" ? { escopo: "contato" } : {}),
        ...(campo.tipo === "escolha" || campo.tipo === "varias" ? { options: opcoes.map((o) => ({ value: o, label: o })) } : {}),
      };
      // A mesma régua da tela: definição que a tela recusaria não entra.
      const conferida = customFieldSchema.safeParse(def);
      if (!conferida.success) {
        out.push({ peca: "campos", chave: item.chave, situacao: "falhou", motivo: "definicao_invalida" });
        continue;
      }
      campos.push(def);
      mudou = true;
      out.push({
        peca: "campos",
        chave: item.chave,
        situacao: renomeado ? "renomeado" : "criado",
        alvo_tabela: "crm_pipelines.settings.fields",
        alvo_id: `${pid}#${key}`,
        hash: hashDe(conteudoDoCampo(campo, campo.rotulo, campo.opcoes ? opcoes : undefined)),
      });
    }
    if (mudou) {
      await db.query(
        `update public.crm_pipelines
            set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{fields}', $3::jsonb, true)
          where organization_id = $1 and id = $2`,
        [ctx.orgId, pid, JSON.stringify(campos)],
      );
    }
  }
  return out;
}

// ── 3. tags ─────────────────────────────────────────────────────────────────
async function aplicarTags(db: Db, ctx: ContextoDaPeca): Promise<Gravacao[]> {
  const linha = await db.query<{ tags: unknown }>(
    `select settings->'tags' as tags from public.organizations where id = $1 for update`,
    [ctx.orgId],
  );
  const vocabulario: unknown[] = Array.isArray(linha.rows[0]?.tags) ? [...(linha.rows[0]!.tags as unknown[])] : [];
  const nomes = () =>
    vocabulario
      .map((t) => (typeof t === "string" ? t : (t as { tag?: string })?.tag))
      .filter((t): t is string => typeof t === "string");
  const foto = { tags: nomes() } as FotoDaEmpresa;
  const out: Gravacao[] = [];
  let mudou = false;
  for (const item of itensDaPeca(ctx.pacote, "tags")) {
    const feito = ctx.registro.get(chaveDoRegistro(item.peca, item.chave));
    if (feito && ["criado", "reaproveitado", "renomeado", "pulado"].includes(feito.situacao) && (feito.situacao === "pulado" || nomes().includes(feito.alvo_id ?? ""))) continue;
    foto.tags = nomes();
    const r = resolver(ctx, item, conflitoDoItem(ctx.pacote, foto, item));
    if (r.tipo === "sem_decisao") out.push(semDecisao(item));
    else if (r.tipo === "pular") out.push(pulado(item));
    else if (r.tipo === "usar") out.push({ peca: "tags", chave: item.chave, situacao: "reaproveitado", alvo_tabela: "organizations.settings.tags", alvo_id: r.existenteId });
    else {
      if (nomes().some((t) => t.toLowerCase() === r.nome.toLowerCase())) {
        out.push(pulado(item));
        continue;
      }
      vocabulario.push({ tag: r.nome });
      mudou = true;
      out.push({
        peca: "tags",
        chave: item.chave,
        situacao: r.renomeado ? "renomeado" : "criado",
        alvo_tabela: "organizations.settings.tags",
        alvo_id: r.nome,
        hash: hashDe({ tag: r.nome }),
      });
    }
  }
  if (mudou) {
    await db.query(
      `update public.organizations set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{tags}', $2::jsonb, true) where id = $1`,
      [ctx.orgId, JSON.stringify(vocabulario)],
    );
  }
  return out;
}

// ── 4. respostas rápidas ────────────────────────────────────────────────────
async function aplicarRespostas(db: Db, ctx: ContextoDaPeca): Promise<Gravacao[]> {
  const foto = await lerFoto(db, ctx.orgId);
  const out: Gravacao[] = [];
  const min = await db.query<{ m: number | null }>(
    `select min(ordem)::float8 as m from public.message_templates where organization_id = $1`,
    [ctx.orgId],
  );
  let ordem = (min.rows[0]?.m ?? 0) - 1;
  // Ordem inversa: cada resposta nova entra no topo, e a lista fica na ordem do modelo.
  for (const item of [...itensDaPeca(ctx.pacote, "respostas")].reverse()) {
    if (jaResolvido(foto, ctx.registro, item)) continue;
    const r = resolver(ctx, item, conflitoDoItem(ctx.pacote, foto, item));
    if (r.tipo === "sem_decisao") out.push(semDecisao(item));
    else if (r.tipo === "pular") out.push(pulado(item));
    else if (r.tipo === "usar") out.push({ peca: "respostas", chave: item.chave, situacao: "reaproveitado", alvo_tabela: "message_templates", alvo_id: r.existenteId });
    else {
      const texto = String(item.conteudo.body);
      const ins = await db.query<{ id: string }>(
        `insert into public.message_templates (organization_id, owner_user_id, title, body, shortcut, created_by_user_id, ordem)
         values ($1, null, $2, $3, $4, $5, $6) returning id`,
        [ctx.orgId, r.nome, texto, r.nome, ctx.userId, ordem],
      );
      ordem -= 1;
      out.push({
        peca: "respostas",
        chave: item.chave,
        situacao: r.renomeado ? "renomeado" : "criado",
        alvo_tabela: "message_templates",
        alvo_id: ins.rows[0]!.id,
        hash: hashDe({ shortcut: r.nome, body: texto }),
      });
    }
  }
  return out;
}

// ── 5. tipos de agendamento ─────────────────────────────────────────────────
/** A resposta "online, presencial ou as duas" desliga os tipos que não servem. */
export function tipoAtivoPelaResposta(nome: string, resposta: string | undefined): boolean {
  const r = n(resposta ?? "");
  const nn = n(nome);
  if (r.startsWith("so online")) return !nn.includes("presencial");
  if (r.startsWith("so presencial")) return !nn.includes("online");
  return true;
}

async function aplicarAgendamentos(db: Db, ctx: ContextoDaPeca): Promise<Gravacao[]> {
  const foto = await lerFoto(db, ctx.orgId);
  const out: Gravacao[] = [];
  const slugs = foto.tipos.map((t) => t.slug);
  const pos = await db.query<{ m: number | null }>(
    `select max(position)::float8 as m from public.calendar_event_types where organization_id = $1`,
    [ctx.orgId],
  );
  let posicao = pos.rows[0]?.m ?? 0;
  for (const item of itensDaPeca(ctx.pacote, "agendamentos")) {
    if (jaResolvido(foto, ctx.registro, item)) continue;
    const tipo = ctx.pacote.tiposDeAgendamento.find((t) => t.chave === item.chave)!;
    const r = resolver(ctx, item, conflitoDoItem(ctx.pacote, foto, item));
    if (r.tipo === "sem_decisao") out.push(semDecisao(item));
    else if (r.tipo === "pular") out.push(pulado(item));
    else if (r.tipo === "usar") out.push({ peca: "agendamentos", chave: item.chave, situacao: "reaproveitado", alvo_tabela: "calendar_event_types", alvo_id: r.existenteId });
    else {
      const slug = slugDeNome(r.nome, slugs, "tipo");
      slugs.push(slug);
      posicao += 1000;
      const local = tipo.online ? "video_link" : "in_person";
      const ins = await db.query<{ id: string }>(
        `insert into public.calendar_event_types
           (organization_id, name, slug, duration_minutes, location_kind, is_active, default_owner_user_id, position)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
        [ctx.orgId, r.nome, slug, DURACAO_PADRAO_DO_TIPO, local, tipoAtivoPelaResposta(tipo.nome, ctx.respostas.consulta), ctx.userId, posicao],
      );
      out.push({
        peca: "agendamentos",
        chave: item.chave,
        situacao: r.renomeado ? "renomeado" : "criado",
        alvo_tabela: "calendar_event_types",
        alvo_id: ins.rows[0]!.id,
        hash: hashDe(conteudoDoTipo(r.nome, tipo.online)),
      });
    }
  }
  return out;
}

// ── 7. modelo de proposta ───────────────────────────────────────────────────
export function slugDaProposta(nome: string): string {
  const base = nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 51);
  return `modelo_${base || "proposta"}`;
}

async function aplicarProposta(db: Db, ctx: ContextoDaPeca): Promise<Gravacao[]> {
  const foto = await lerFoto(db, ctx.orgId);
  const item = itensDaPeca(ctx.pacote, "proposta")[0]!;
  if (jaResolvido(foto, ctx.registro, item)) return [];
  const r = resolver(ctx, item, conflitoDoItem(ctx.pacote, foto, item));
  if (r.tipo === "sem_decisao") return [semDecisao(item)];
  if (r.tipo === "pular") return [pulado(item)];
  if (r.tipo === "usar") return [{ peca: "proposta", chave: item.chave, situacao: "reaproveitado", alvo_tabela: "proposal_templates", alvo_id: r.existenteId }];
  let slug = slugDaProposta(r.nome);
  const ativos = new Set(foto.propostas.filter((p) => p.is_active).map((p) => p.slug));
  for (let i = 2; ativos.has(slug); i++) slug = `${slugDaProposta(r.nome).slice(0, 56)}_${i}`;
  const versao = Math.max(0, ...foto.propostas.filter((p) => p.slug === slug).map((p) => p.version)) + 1;
  const secoes = ctx.pacote.modeloDeProposta.secoes.map((t, i) => ({ id: `secao_${i + 1}`, title: t, body: "", required: true, conditional: false }));
  const ins = await db.query<{ id: string }>(
    `insert into public.proposal_templates
       (organization_id, slug, version, base_slug, base_version, sections, section_order, is_active, nome)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7::text[], true, $8) returning id`,
    [ctx.orgId, slug, versao, BASE_DA_PROPOSTA.slug, BASE_DA_PROPOSTA.version, JSON.stringify(secoesParaGravar(secoes)), secoes.map((s) => s.id), r.nome],
  );
  return [
    {
      peca: "proposta",
      chave: item.chave,
      situacao: r.renomeado ? "renomeado" : "criado",
      alvo_tabela: "proposal_templates",
      alvo_id: ins.rows[0]!.id,
      hash: hashDe({ nome: r.nome, secoes: [...ctx.pacote.modeloDeProposta.secoes] }),
    },
  ];
}

// ── 10. follow-ups (rascunho, desligados) ───────────────────────────────────
async function aplicarFollowups(db: Db, ctx: ContextoDaPeca): Promise<Gravacao[]> {
  const foto = await lerFoto(db, ctx.orgId);
  const out: Gravacao[] = [];
  for (const item of itensDaPeca(ctx.pacote, "followups")) {
    if (jaResolvido(foto, ctx.registro, item)) continue;
    const r = resolver(ctx, item, conflitoDoItem(ctx.pacote, foto, item));
    if (r.tipo === "sem_decisao") out.push(semDecisao(item));
    else if (r.tipo === "pular") out.push(pulado(item));
    else if (r.tipo === "usar") out.push({ peca: "followups", chave: item.chave, situacao: "reaproveitado", alvo_tabela: "followup_flow_pointers", alvo_id: r.existenteId });
    else {
      if (foto.fluxos.some((f) => f.name === r.nome)) {
        out.push(pulado(item));
        continue;
      }
      // `status` fica no padrão da coluna ('draft') e o gatilho no padrão
      // ('manual'): a régua não dispara até a pessoa montar e publicar.
      const ins = await db.query<{ id: string }>(
        `insert into public.followup_flow_pointers (organization_id, name) values ($1, $2) returning id`,
        [ctx.orgId, r.nome],
      );
      out.push({
        peca: "followups",
        chave: item.chave,
        situacao: r.renomeado ? "renomeado" : "criado",
        alvo_tabela: "followup_flow_pointers",
        alvo_id: ins.rows[0]!.id,
        hash: hashDe({ name: r.nome }),
      });
    }
  }
  return out;
}

// ── 13. Equipe de IA pronta (preparada; os agentes nascem pela tela dela) ────
async function aplicarEquipe(db: Db, ctx: ContextoDaPeca): Promise<Gravacao[]> {
  const item = itensDaPeca(ctx.pacote, "equipe")[0]!;
  const foto = await lerFoto(db, ctx.orgId);
  if (jaResolvido(foto, ctx.registro, item)) return [];
  const linha = await db.query<{ respostas: Record<string, unknown> }>(
    `select respostas from public.equipe_pronta_perfis where organization_id = $1 for update`,
    [ctx.orgId],
  );
  const padroes = padroesDoPacote(ctx.pacote.equipe);
  const hash = hashDe({ tipo_de_negocio: ctx.pacote.id });
  const alvo = { alvo_tabela: "equipe_pronta_perfis" as const, alvo_id: ctx.orgId };
  if (!linha.rows[0]) {
    const nome = (ctx.respostas.nome || foto.nomeDaEmpresa || "").slice(0, 120);
    const respostas = rascunhoSchema.parse({
      negocio: { ...(nome ? { nome } : {}), tipo_de_negocio: ctx.pacote.id },
      qualificacao: { perguntas: [...padroes.perguntas] },
      humano: { situacoes: [...padroes.situacoes] },
      faq: { texto: padroes.faq },
    });
    await db.query(
      `insert into public.equipe_pronta_perfis (organization_id, respostas, updated_by) values ($1, $2::jsonb, $3)`,
      [ctx.orgId, JSON.stringify(respostas), ctx.userId],
    );
    return [{ peca: "equipe", chave: item.chave, situacao: "criado", hash, ...alvo }];
  }
  const atual = linha.rows[0].respostas ?? {};
  const negocio = (atual.negocio as Record<string, unknown> | undefined) ?? {};
  const tipoAtual = negocio.tipo_de_negocio;
  if (typeof tipoAtual === "string" && tipoAtual !== "generico" && tipoAtual !== ctx.pacote.id) {
    // A empresa já escolheu outro segmento na Equipe pronta: não trocamos.
    return [{ peca: "equipe", chave: item.chave, situacao: "reaproveitado", motivo: MOTIVOS.outro_segmento, ...alvo }];
  }
  const vazio = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
  const bloco = (k: string) => (atual[k] as Record<string, unknown> | undefined) ?? {};
  const novo = {
    ...atual,
    negocio: { ...negocio, tipo_de_negocio: ctx.pacote.id },
    qualificacao: vazio(bloco("qualificacao").perguntas) ? { ...bloco("qualificacao"), perguntas: [...padroes.perguntas] } : bloco("qualificacao"),
    humano: vazio(bloco("humano").situacoes) ? { ...bloco("humano"), situacoes: [...padroes.situacoes] } : bloco("humano"),
    faq: vazio(bloco("faq").texto) ? { ...bloco("faq"), texto: padroes.faq } : bloco("faq"),
  };
  const conferido = rascunhoSchema.safeParse(novo);
  if (!conferido.success) {
    return [{ peca: "equipe", chave: item.chave, situacao: "reaproveitado", motivo: MOTIVOS.perfil_existente, ...alvo }];
  }
  await db.query(
    `update public.equipe_pronta_perfis set respostas = $2::jsonb, updated_by = $3, updated_at = now() where organization_id = $1`,
    [ctx.orgId, JSON.stringify(conferido.data), ctx.userId],
  );
  return [{ peca: "equipe", chave: item.chave, situacao: "criado", motivo: MOTIVOS.perfil_existente, hash, ...alvo }];
}

// ── peças que só registram ──────────────────────────────────────────────────
async function soRegistrar(_db: Db, ctx: ContextoDaPeca, peca: Peca): Promise<Gravacao[]> {
  const out: Gravacao[] = [];
  for (const item of itensDaPeca(ctx.pacote, peca)) {
    if (ctx.registro.get(chaveDoRegistro(item.peca, item.chave))) continue;
    if (peca === "modelosWhatsapp") {
      // Sem número oficial não há linha em `meta_templates` (waba_id, components
      // e contract_hash são obrigatórios: a tabela espelha a Meta). O rascunho
      // fica no registro, com o texto do modelo, até a pessoa ligar o número.
      out.push({ peca, chave: item.chave, situacao: "rascunho", motivo: MOTIVOS.sem_numero_oficial, hash: hashDe(item.conteudo) });
    } else {
      out.push(pulado(item, motivoDeFora(item) ?? MOTIVOS.escolha_da_pessoa));
    }
  }
  return out;
}

/** A ordem do motor e o aplicador de cada peça. `produtos` não tem item (D5: o modelo não traz serviço). */
export const APLICADORES: ReadonlyArray<{ peca: Peca; depende?: Peca; aplicar: (db: Db, ctx: ContextoDaPeca) => Promise<Gravacao[]> }> = [
  { peca: "funis", aplicar: aplicarFunis },
  { peca: "campos", depende: "funis", aplicar: aplicarCampos },
  { peca: "tags", aplicar: aplicarTags },
  { peca: "respostas", aplicar: aplicarRespostas },
  { peca: "agendamentos", aplicar: aplicarAgendamentos },
  { peca: "proposta", aplicar: aplicarProposta },
  { peca: "metas", aplicar: (db, ctx) => soRegistrar(db, ctx, "metas") },
  { peca: "followups", aplicar: aplicarFollowups },
  { peca: "automacoes", aplicar: (db, ctx) => soRegistrar(db, ctx, "automacoes") },
  { peca: "modelosWhatsapp", aplicar: (db, ctx) => soRegistrar(db, ctx, "modelosWhatsapp") },
  { peca: "equipe", aplicar: aplicarEquipe },
];

/** A tela do catálogo de cada peça, para a régua do plano (`planoLibera`). */
export const TELA_DA_PECA: Partial<Record<Peca, string>> = {
  funis: "/app/settings/tenant/pipelines",
  campos: "/app/settings/tenant/pipelines",
  tags: "/app/settings/tags",
  respostas: "/app/templates",
  agendamentos: "/app/settings/tenant/agenda",
  proposta: "/app/settings/tenant/proposals/modelos",
  followups: "/app/ai/followups",
  equipe: "/app/ai/equipe-pronta",
};

export { funilComOMesmoNome };
