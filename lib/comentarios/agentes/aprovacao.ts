/**
 * Fila de aprovação dos agentes de comentários — o servidor (PR 5).
 *
 * Spec: `docs/arvisx/specs/agente-de-comentarios.md`, seções 5.7 e 9.2. No "Só
 * sugerir", o motor (`./motor/turno.ts`) grava a decisão em `aguardando` e
 * nada sai. Aqui a PESSOA (gerente ou administrador, P5) decide:
 *
 *   aprovar            executa as ações da decisão como estão;
 *   editar e aprovar   troca textos e/ou ações (só entre as que o agente tem
 *                      ligadas) e executa; o texto editado passa pelos
 *                      guardrails de dado pessoal e palavrão como AVISO (P10);
 *   descartar          a decisão vira `descartada` e o comentário volta a `novo`.
 *
 * ─── Dois aprovadores ao mesmo tempo ────────────────────────────────────────
 *
 * A tela manda a `revision` que viu. Antes de qualquer efeito, a aprovação TOMA
 * a decisão com um UPDATE condicional (mesma revisão, estado ainda aberto): só
 * um dos dois casa; o outro recebe 409 `sugestao_alterada` e nada executa duas
 * vezes. Por baixo, cada ação ainda tem a reserva de `lib/comentarios/acoes.ts`
 * (uma resposta por comentário).
 *
 * ─── Quem age ───────────────────────────────────────────────────────────────
 *
 * As ações saem pelas MESMAS funções da tela de hoje (`acoes.ts`), com a pessoa
 * como autor e a decisão como origem (`metadata.decisao_id`, seção 5.9). O modo
 * da conexão continua mandando: em `registrar`, a resposta fica simulada.
 * Nenhuma ação nova de rede nasce aqui.
 *
 * O cliente é o de serviço (as tabelas não têm policy de escrita); toda
 * consulta filtra pela organização resolvida pela rota.
 *
 * ─── "Responder sozinho" (PR 6) ─────────────────────────────────────────────
 *
 * `responderSozinho` é o mesmo caminho com o AGENTE no lugar da pessoa: o motor
 * grava a decisão `aguardando` e, com a autonomia em "sozinho", a executa logo
 * em seguida (`actor.type = "ai_agent"`, `via = "agente"`). Toma a decisão pelo
 * mesmo UPDATE condicional — se alguém aprovou ou descartou no meio, o agente
 * não age. A execução é a de `./execucao.ts`, a mesma da fila.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { lerFiltroDeEntrada, type FiltroDeEntrada } from "@/lib/agent-engine/guardrails/filtro-de-entrada";
import { ApiError } from "@/lib/api/types";
import { audit } from "@/lib/audit";
import { passarParaAEquipe, type QuemAge } from "@/lib/comentarios/acoes";
import { logger } from "@/lib/logger";

import { carimbarFranquia, executarAcoes, lerRecusa } from "./execucao";
import {
  acoesPermitidas,
  estadoDepoisDaExecucao,
  fimDoPrazoDaPrivada,
  privadaVencida,
  problemaDaEscolha,
  sugestaoAberta,
  ESTADOS_ABERTOS_DA_SUGESTAO,
  type AprovarSugestao,
  type AvisoDaEdicao,
  type FilaDeSugestoes,
  type InterruptoresDaFila,
  type ResultadoDaAcao,
  type Sugestao,
} from "./fila";
import { dadoPessoal, palavrao } from "./motor/guardrails";
import type { AcaoDoAgenteDeComentarios, ClasseDeComentario, EstadoDaDecisao } from "./vocabulario";

/** Quem aprova é sempre uma pessoa da empresa (a rota garante). */
export type QuemAprova = QuemAge & { actor: { type: "user"; id: string } };

const COLUNAS_DA_DECISAO =
  "id, revision, estado, classe, acoes, texto_publico, texto_privado, motivo, veto, created_at, agent_id, social_comment_id";
const COLUNAS_DO_COMENTARIO =
  "id, rede, channel_session_id, author_username, author_name, text, commented_at, media_id, ad_id, ad_title, estado, ignore_reason, removido_na_rede_em, oculto_na_rede_em";

interface LinhaDoComentario {
  id: string;
  rede: "instagram" | "facebook";
  channel_session_id: string;
  author_username: string | null;
  author_name: string | null;
  text: string | null;
  commented_at: string;
  media_id: string | null;
  ad_id: string | null;
  ad_title: string | null;
  estado: string;
  ignore_reason: string | null;
  removido_na_rede_em: string | null;
  oculto_na_rede_em: string | null;
}

interface LinhaDaDecisao {
  id: string;
  revision: number;
  estado: EstadoDaDecisao;
  classe: ClasseDeComentario;
  acoes: AcaoDoAgenteDeComentarios[];
  texto_publico: string | null;
  texto_privado: string | null;
  motivo: string | null;
  veto: string | null;
  created_at: string;
  agent_id: string;
  social_comment_id: string;
  social_comments: LinhaDoComentario;
}

interface ConfigDoAgente {
  interruptores: InterruptoresDaFila;
  pipeline_id: string | null;
  stage_id: string | null;
}

const SEM_INTERRUPTOR: InterruptoresDaFila = {
  responder_publico: false,
  chamar_no_privado: false,
  criar_lead: false,
  ocultar_ofensivo: false,
  passar_para_equipe: false,
};

function recusa(
  quem: Pick<QuemAge, "requestId">,
  status: number,
  codigo: string,
  mensagem: string,
  detalhes?: Record<string, unknown>,
): ApiError {
  return new ApiError(status, codigo, detalhes, quem.requestId, mensagem);
}

// ─── leitura ────────────────────────────────────────────────────────────────

async function configsDosAgentes(db: SupabaseClient, org: string, ids: string[]): Promise<Map<string, ConfigDoAgente>> {
  const mapa = new Map<string, ConfigDoAgente>();
  if (ids.length === 0) return mapa;
  const { data, error } = await db
    .from("agentes_de_comentarios")
    .select("agent_id, responder_publico, chamar_no_privado, criar_lead, ocultar_ofensivo, passar_para_equipe, pipeline_id, stage_id")
    .eq("organization_id", org)
    .in("agent_id", ids);
  if (error) throw new Error(`agentes_de_comentarios: ${error.message}`);
  for (const l of (data ?? []) as Array<Record<string, unknown>>) {
    mapa.set(String(l.agent_id), {
      interruptores: {
        responder_publico: l.responder_publico === true,
        chamar_no_privado: l.chamar_no_privado === true,
        criar_lead: l.criar_lead === true,
        ocultar_ofensivo: l.ocultar_ofensivo === true,
        passar_para_equipe: l.passar_para_equipe === true,
      },
      pipeline_id: (l.pipeline_id as string | null) ?? null,
      stage_id: (l.stage_id as string | null) ?? null,
    });
  }
  return mapa;
}

async function nomesDosAgentes(db: SupabaseClient, org: string, ids: string[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  if (ids.length === 0) return mapa;
  const { data, error } = await db.from("ai_agents").select("id, name").eq("organization_id", org).in("id", ids);
  if (error) throw new Error(`ai_agents: ${error.message}`);
  for (const l of (data ?? []) as Array<{ id: string; name: string }>) mapa.set(l.id, l.name);
  return mapa;
}

async function publicacoes(
  db: SupabaseClient,
  org: string,
  comentarios: LinhaDoComentario[],
): Promise<Map<string, { legenda: string | null; link: string | null }>> {
  const mapa = new Map<string, { legenda: string | null; link: string | null }>();
  const posts = [...new Set(comentarios.map((c) => c.media_id).filter((m): m is string => !!m))];
  if (posts.length === 0) return mapa;
  const { data, error } = await db
    .from("publicacoes_sociais")
    .select("rede, post_id, legenda, permalink")
    .eq("organization_id", org)
    .in("post_id", posts);
  // A publicação é contexto: sem ela o cartão mostra só o comentário.
  if (error) {
    logger.warn("[comentarios] não deu para ler as publicações da fila", { error: error.message });
    return mapa;
  }
  for (const l of (data ?? []) as Array<{ rede: string; post_id: string; legenda: string | null; permalink: string | null }>) {
    mapa.set(`${l.rede}:${l.post_id}`, { legenda: l.legenda, link: l.permalink });
  }
  return mapa;
}

function apresentar(
  d: LinhaDaDecisao,
  config: ConfigDoAgente | undefined,
  nome: string | undefined,
  publicacao: { legenda: string | null; link: string | null } | undefined,
  agora: Date,
): Sugestao {
  const c = d.social_comments;
  const vencida = d.estado === "vencida" || privadaVencida(c.commented_at, agora);
  return {
    id: d.id,
    revision: Number(d.revision),
    estado: d.estado,
    classe: d.classe,
    acoes: d.acoes,
    texto_publico: d.texto_publico,
    texto_privado: d.texto_privado,
    motivo: d.motivo,
    veto: d.veto,
    criada_em: d.created_at,
    agente: { id: d.agent_id, nome: nome ?? null },
    acoes_permitidas: acoesPermitidas(config?.interruptores ?? SEM_INTERRUPTOR, vencida),
    privada_vencida: vencida,
    prazo_da_privada: fimDoPrazoDaPrivada(c.commented_at).toISOString(),
    comentario: {
      id: c.id,
      rede: c.rede,
      channel_session_id: c.channel_session_id,
      autor: c.author_username ?? c.author_name ?? null,
      texto: c.text,
      comentado_em: c.commented_at,
      estado: c.estado,
      motivo_da_equipe: c.estado === "com_a_equipe" ? c.ignore_reason : null,
      anuncio: c.ad_id ? { id: c.ad_id, titulo: c.ad_title } : null,
      apagado_na_rede: c.removido_na_rede_em !== null || c.oculto_na_rede_em !== null,
    },
    publicacao: publicacao ?? null,
  };
}

/**
 * A fila. `aprovar`: sugestões abertas (`aguardando` e `vencida`), da mais
 * antiga — quem comentou primeiro espera há mais tempo. `equipe`: os
 * comentários passados para a equipe, do mais recente, com o motivo.
 */
export async function listarSugestoes(
  db: SupabaseClient,
  org: string,
  filtros: { fila: FilaDeSugestoes; canal?: string; limite?: number },
  quem: Pick<QuemAge, "requestId">,
): Promise<{ sugestoes: Sugestao[]; tem_mais: boolean }> {
  const limite = filtros.limite ?? 50;
  let q = db
    .from("decisoes_de_comentario")
    .select(`${COLUNAS_DA_DECISAO}, social_comments!inner(${COLUNAS_DO_COMENTARIO})`)
    .eq("organization_id", org)
    .eq("social_comments.organization_id", org);
  if (filtros.canal) q = q.eq("social_comments.channel_session_id", filtros.canal);
  q =
    filtros.fila === "aprovar"
      ? q.in("estado", [...ESTADOS_ABERTOS_DA_SUGESTAO]).order("created_at", { ascending: true })
      : q.eq("social_comments.estado", "com_a_equipe").order("created_at", { ascending: false });
  const { data, error } = await q.order("id", { ascending: true }).limit(limite + 1);
  if (error) throw recusa(quem, 500, "internal_error", "Não foi possível ler as sugestões.");
  const linhas = ((data ?? []) as unknown as LinhaDaDecisao[]).slice(0, limite);
  const agentes = [...new Set(linhas.map((l) => l.agent_id))];
  const [configs, nomes, posts] = await Promise.all([
    configsDosAgentes(db, org, agentes),
    nomesDosAgentes(db, org, agentes),
    publicacoes(db, org, linhas.map((l) => l.social_comments)),
  ]);
  const agora = new Date();
  return {
    sugestoes: linhas.map((l) =>
      apresentar(
        l,
        configs.get(l.agent_id),
        nomes.get(l.agent_id),
        l.social_comments.media_id ? posts.get(`${l.social_comments.rede}:${l.social_comments.media_id}`) : undefined,
        agora,
      ),
    ),
    tem_mais: (data ?? []).length > limite,
  };
}

/** Quantas sugestões esperam alguém — o número do menu e do atalho do Inbox. */
export async function contarSugestoes(db: SupabaseClient, org: string, quem: Pick<QuemAge, "requestId">): Promise<number> {
  const { count, error } = await db
    .from("decisoes_de_comentario")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", org)
    .in("estado", [...ESTADOS_ABERTOS_DA_SUGESTAO]);
  if (error) throw recusa(quem, 500, "internal_error", "Não foi possível contar as sugestões.");
  return count ?? 0;
}

async function carregar(db: SupabaseClient, org: string, id: string, quem: Pick<QuemAge, "requestId">): Promise<LinhaDaDecisao> {
  const { data, error } = await db
    .from("decisoes_de_comentario")
    .select(`${COLUNAS_DA_DECISAO}, social_comments!inner(${COLUNAS_DO_COMENTARIO})`)
    .eq("organization_id", org)
    .eq("social_comments.organization_id", org)
    .eq("id", id)
    .maybeSingle();
  if (error) throw recusa(quem, 500, "internal_error", "Não foi possível ler a sugestão.");
  if (!data) throw recusa(quem, 404, "not_found", "Sugestão não encontrada.");
  return data as unknown as LinhaDaDecisao;
}

function conferirAberta(d: LinhaDaDecisao, revisao: number, quem: Pick<QuemAge, "requestId">): void {
  if (!sugestaoAberta(d.estado)) {
    throw recusa(quem, 409, "sugestao_fechada", "Esta sugestão já foi resolvida.", { estado: d.estado });
  }
  if (Number(d.revision) !== revisao) {
    throw recusa(quem, 409, "sugestao_alterada", "Outra pessoa mexeu nesta sugestão. Recarregue para ver como ficou.", {
      revision: Number(d.revision),
    });
  }
}

/** Troca o estado só se a decisão segue como foi lida. `false` = alguém chegou antes. */
async function tomar(
  db: SupabaseClient,
  org: string,
  d: Pick<LinhaDaDecisao, "id">,
  revisao: number,
  campos: Record<string, unknown>,
): Promise<boolean> {
  const { data, error } = await db
    .from("decisoes_de_comentario")
    .update({ ...campos, revision: revisao + 1, updated_at: new Date().toISOString() })
    .eq("organization_id", org)
    .eq("id", d.id)
    .eq("revision", revisao)
    .in("estado", [...ESTADOS_ABERTOS_DA_SUGESTAO])
    .select("id");
  if (error) throw new Error(`decisoes_de_comentario: ${error.message}`);
  return ((data as { id: string }[] | null) ?? []).length > 0;
}

/** Volta o comentário que esperava a sugestão (`sugerido`) para outro estado. */
async function soltarComentario(
  db: SupabaseClient,
  org: string,
  comentarioId: string,
  campos: Record<string, unknown>,
): Promise<void> {
  const { error } = await db
    .from("social_comments")
    .update(campos)
    .eq("organization_id", org)
    .eq("id", comentarioId)
    .eq("estado", "sugerido");
  if (error) throw new Error(`social_comments: ${error.message}`);
}

// ─── avisos do texto editado (P10) ──────────────────────────────────────────

/**
 * Os guardrails que valem para o texto de uma PESSOA, como aviso (P10): dado
 * pessoal em público e palavrão. Preço em público e lastro comercial não entram:
 * a pessoa pode escrever preço (seção 5.7).
 */
export function avisosDaEdicao(
  textos: { texto_publico: string | null; texto_privado: string | null },
  filtro: FiltroDeEntrada,
): AvisoDaEdicao[] {
  const avisos: AvisoDaEdicao[] = [];
  if (textos.texto_publico) {
    const tipo = dadoPessoal(textos.texto_publico);
    if (tipo !== null) avisos.push({ campo: "texto_publico", tipo: "dado_pessoal", detalhe: tipo });
  }
  for (const campo of ["texto_publico", "texto_privado"] as const) {
    const t = textos[campo];
    if (!t) continue;
    const p = palavrao(t, filtro);
    if (p !== null) avisos.push({ campo, tipo: "palavrao", detalhe: p });
  }
  return avisos;
}

async function filtroDaOrganizacao(db: SupabaseClient, org: string): Promise<FiltroDeEntrada> {
  const { data } = await db.from("organizations").select("settings").eq("id", org).maybeSingle();
  return lerFiltroDeEntrada((data as { settings?: unknown } | null)?.settings);
}

// ─── aprovar ────────────────────────────────────────────────────────────────

export interface ResultadoDaAprovacao {
  id: string;
  estado: EstadoDaDecisao;
  revision: number;
  editada: boolean;
  resultados: ResultadoDaAcao[];
}

const iguais = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && [...a].sort().join("|") === [...b].sort().join("|");

export async function aprovarSugestao(
  db: SupabaseClient,
  org: string,
  id: string,
  entrada: AprovarSugestao,
  quem: QuemAprova,
): Promise<ResultadoDaAprovacao> {
  const d = await carregar(db, org, id, quem);
  conferirAberta(d, entrada.revision, quem);
  const c = d.social_comments;

  // Apagado ou ocultado na rede antes da aprovação: não há mais o que fazer.
  if (c.removido_na_rede_em !== null || c.oculto_na_rede_em !== null) {
    await tomar(db, org, d, entrada.revision, { estado: "invalidada" });
    throw recusa(quem, 409, "sugestao_invalidada", "O comentário foi apagado ou ocultado na rede. A sugestão perdeu o sentido.");
  }

  const config = (await configsDosAgentes(db, org, [d.agent_id])).get(d.agent_id);
  const vencida = privadaVencida(c.commented_at, new Date());
  const edicao = entrada.edicao;
  const acoes = edicao?.acoes ?? d.acoes;
  const textoPublico = edicao && edicao.texto_publico !== undefined ? edicao.texto_publico : d.texto_publico;
  const textoPrivado = edicao && edicao.texto_privado !== undefined ? edicao.texto_privado : d.texto_privado;
  const editada =
    !!edicao && (!iguais(acoes, d.acoes) || (textoPublico ?? null) !== d.texto_publico || (textoPrivado ?? null) !== d.texto_privado);

  // A decisão como o agente a deixou não cabe mais no prazo: marca `vencida`
  // (a tela passa a oferecer só o resto) e recusa — quem aprova escolhe de novo.
  if (!editada && vencida && d.acoes.includes("chamar_no_privado") && d.estado === "aguardando") {
    await tomar(db, org, d, entrada.revision, { estado: "vencida" });
    throw recusa(
      quem,
      409,
      "sugestao_vencida",
      "O prazo da resposta privada (7 dias) já passou. Tire a resposta privada para aprovar o resto.",
      { revision: entrada.revision + 1 },
    );
  }

  const problema = problemaDaEscolha({
    acoes,
    texto_publico: textoPublico ?? null,
    texto_privado: textoPrivado ?? null,
    permitidas: acoesPermitidas(config?.interruptores ?? SEM_INTERRUPTOR, vencida),
    vencida,
  });
  if (problema) throw recusa(quem, 422, problema.code, problema.mensagem);
  if (acoes.includes("criar_lead") && !config?.pipeline_id) {
    throw recusa(quem, 422, "agente_sem_funil", "O agente não tem funil escolhido para criar o negócio.");
  }

  // Só o texto da ação que vai sair fica gravado na decisão.
  const publico = acoes.includes("responder_publico") ? (textoPublico ?? null) : null;
  const privado = acoes.includes("chamar_no_privado") ? (textoPrivado ?? null) : null;

  if (editada && entrada.confirmar_avisos !== true) {
    const avisos = avisosDaEdicao({ texto_publico: publico, texto_privado: privado }, await filtroDaOrganizacao(db, org));
    if (avisos.length > 0) {
      throw recusa(quem, 422, "avisos_na_edicao", "Confira o texto antes de aprovar.", { avisos });
    }
  }

  const tomou = await tomar(db, org, d, entrada.revision, {
    estado: editada ? "editada" : "aprovada",
    aprovada_por_user_id: quem.actor.id,
    acoes,
    texto_publico: publico,
    texto_privado: privado,
  });
  if (!tomou) {
    throw recusa(quem, 409, "sugestao_alterada", "Outra pessoa mexeu nesta sugestão. Recarregue para ver como ficou.");
  }
  const revisaoTomada = entrada.revision + 1;

  const quemDaAcao: QuemAge = { ...quem, origem: { decisao_id: d.id, agent_id: d.agent_id } };
  const resultados: ResultadoDaAcao[] = await executarAcoes(
    db,
    org,
    c.id,
    {
      acoes,
      texto_publico: publico,
      texto_privado: privado,
      motivo: d.motivo,
      pipeline_id: config?.pipeline_id ?? null,
      stage_id: config?.stage_id ?? null,
    },
    quemDaAcao,
  );
  await carimbarFranquia(db, org, d.id, resultados);

  const estado = estadoDepoisDaExecucao(editada, resultados);
  const { error: erroDoFim } = await db
    .from("decisoes_de_comentario")
    .update({ estado, revision: revisaoTomada + 1, updated_at: new Date().toISOString() })
    .eq("organization_id", org)
    .eq("id", d.id)
    .eq("revision", revisaoTomada);
  if (erroDoFim) {
    logger.error("[comentarios] a sugestão foi executada, mas o estado final não foi gravado", {
      decisao_id: d.id,
      error: erroDoFim.message,
    });
  }

  // O comentário que ainda espera a sugestão: com falha, volta para a equipe
  // decidir (`novo`); sem falha e sem ação que mude o estado (ocultar, criar
  // negócio), fica resolvido como `sem_acao`, com o motivo do agente.
  const falhou = resultados.some((r) => !r.ok);
  await soltarComentario(
    db,
    org,
    c.id,
    falhou ? { estado: "novo" } : { estado: "sem_acao", ignore_reason: d.motivo ?? c.ignore_reason },
  );

  await audit({
    action: editada ? "social_comment.sugestao_editada" : "social_comment.sugestao_aprovada",
    actorUserId: quem.actor.id,
    actorApiTokenId: null,
    organizationId: org,
    resourceType: "social_comment",
    resourceId: c.id,
    requestId: quem.requestId,
    bypassedRls: true,
    metadata: {
      via: quem.via,
      decisao_id: d.id,
      agent_id: d.agent_id,
      acoes,
      estado,
      resultados: resultados.map((r) => ({ acao: r.acao, ok: r.ok, ...(r.code ? { code: r.code } : {}) })),
    },
  });

  return { id: d.id, estado, revision: revisaoTomada + 1, editada, resultados };
}

// ─── responder sozinho (PR 6) ───────────────────────────────────────────────

/**
 * Recusas que pedem uma PESSOA (seção 5.6): o envio pode ter saído
 * (`resposta_incerta` — o agente nunca usa `confirmar_reenvio`), falta
 * permissão na rede (`escopo_ausente`) ou a conexão não responde
 * (`canal_indisponivel`). Com uma delas, o comentário vai para a equipe. As
 * outras (`ja_respondido`, `janela_de_7_dias`, `contato_bloqueado`…) são regra
 * de negócio: a decisão fica `falhou` com o código e o comentário volta a `novo`.
 */
export const RECUSAS_QUE_PEDEM_PESSOA: readonly string[] = ["resposta_incerta", "escopo_ausente", "canal_indisponivel"];

export interface ResultadoDoAgente {
  /** `null` = o agente não agiu (a decisão já não estava aberta, ou ficou para a fila). */
  estado: EstadoDaDecisao | null;
  resultados: ResultadoDaAcao[];
  /** O comentário foi para a equipe por uma recusa que pede pessoa. */
  paraAEquipe: boolean;
  /** Por que o agente não agiu (`decisao_fechada`, `sugestao_invalidada`, o código da escolha recusada). */
  motivo: string | null;
}

/**
 * O agente em "Responder sozinho" executa a decisão que acabou de gravar. Sem
 * pessoa, sem `revision` vinda de tela: lê a decisão, confere que segue
 * `aguardando` e a toma pelo mesmo UPDATE condicional da fila. Escolha que a
 * regra recusaria (ação desligada depois do turno, criar negócio sem funil,
 * privada fora do prazo) não executa: a decisão fica `aguardando` na fila, para
 * uma pessoa decidir — o agente nunca age além do que a configuração permite.
 */
export async function responderSozinho(
  db: SupabaseClient,
  org: string,
  decisaoId: string,
  agente: { id: string; nome: string | null },
  requestId: string,
): Promise<ResultadoDoAgente> {
  const quemLe = { requestId };
  const d = await carregar(db, org, decisaoId, quemLe);
  const naoAgiu = (motivo: string): ResultadoDoAgente => ({ estado: null, resultados: [], paraAEquipe: false, motivo });
  if (d.estado !== "aguardando" || d.agent_id !== agente.id) return naoAgiu("decisao_fechada");
  const c = d.social_comments;
  const revisao = Number(d.revision);

  if (c.removido_na_rede_em !== null || c.oculto_na_rede_em !== null) {
    await tomar(db, org, d, revisao, { estado: "invalidada" });
    return { estado: "invalidada", resultados: [], paraAEquipe: false, motivo: "sugestao_invalidada" };
  }

  const config = (await configsDosAgentes(db, org, [d.agent_id])).get(d.agent_id);
  const vencida = privadaVencida(c.commented_at, new Date());
  const problema = problemaDaEscolha({
    acoes: d.acoes,
    texto_publico: d.texto_publico,
    texto_privado: d.texto_privado,
    permitidas: acoesPermitidas(config?.interruptores ?? SEM_INTERRUPTOR, vencida),
    vencida,
  });
  if (problema) return naoAgiu(problema.code);
  if (d.acoes.includes("criar_lead") && !config?.pipeline_id) return naoAgiu("agente_sem_funil");

  if (!(await tomar(db, org, d, revisao, { estado: "aprovada" }))) return naoAgiu("decisao_fechada");
  const revisaoTomada = revisao + 1;

  const quem: QuemAge = {
    actor: { type: "ai_agent", id: agente.id, agent_id: agente.id, role: "manager" },
    requestId,
    via: "agente",
    nomeDoAgente: agente.nome,
    origem: { decisao_id: d.id, agent_id: d.agent_id },
  };
  const resultados = await executarAcoes(
    db,
    org,
    c.id,
    {
      acoes: d.acoes,
      texto_publico: d.acoes.includes("responder_publico") ? d.texto_publico : null,
      texto_privado: d.acoes.includes("chamar_no_privado") ? d.texto_privado : null,
      motivo: d.motivo,
      pipeline_id: config?.pipeline_id ?? null,
      stage_id: config?.stage_id ?? null,
    },
    quem,
  );
  await carimbarFranquia(db, org, d.id, resultados);

  const estado = estadoDepoisDaExecucao(false, resultados);
  const { error: erroDoFim } = await db
    .from("decisoes_de_comentario")
    .update({ estado, revision: revisaoTomada + 1, updated_at: new Date().toISOString() })
    .eq("organization_id", org)
    .eq("id", d.id)
    .eq("revision", revisaoTomada);
  if (erroDoFim) {
    logger.error("[comentarios] o agente executou a decisão, mas o estado final não foi gravado", {
      decisao_id: d.id,
      error: erroDoFim.message,
    });
  }

  const falha = resultados.find((r) => !r.ok && !r.pulada);
  let paraAEquipe = false;
  if (falha && RECUSAS_QUE_PEDEM_PESSOA.includes(falha.code ?? "")) {
    try {
      await passarParaAEquipe(
        db,
        org,
        c.id,
        { motivo: `O agente não conseguiu concluir: ${falha.mensagem ?? falha.code}` },
        quem,
      );
      paraAEquipe = true;
    } catch (erro) {
      // Já respondido por outra via: não há o que passar adiante.
      logger.warn("[comentarios] comentário não passou para a equipe depois da falha do agente", {
        decisao_id: d.id,
        code: lerRecusa(erro).code,
      });
    }
  }
  if (!paraAEquipe) {
    await soltarComentario(
      db,
      org,
      c.id,
      falha ? { estado: "novo" } : { estado: "sem_acao", ignore_reason: d.motivo ?? c.ignore_reason },
    );
  }

  await audit({
    action: "social_comment.executado_pelo_agente",
    actorUserId: null,
    actorApiTokenId: null,
    organizationId: org,
    resourceType: "social_comment",
    resourceId: c.id,
    requestId,
    bypassedRls: true,
    metadata: {
      via: "agente",
      actor_type: "ai_agent",
      decisao_id: d.id,
      agent_id: d.agent_id,
      acoes: d.acoes,
      estado,
      para_a_equipe: paraAEquipe,
      resultados: resultados.map((r) => ({
        acao: r.acao,
        ok: r.ok,
        ...(r.simulada ? { simulada: true } : {}),
        ...(r.code ? { code: r.code } : {}),
      })),
    },
  });

  return { estado, resultados, paraAEquipe, motivo: null };
}

// ─── descartar ──────────────────────────────────────────────────────────────

export async function descartarSugestao(
  db: SupabaseClient,
  org: string,
  id: string,
  entrada: { revision: number },
  quem: QuemAprova,
): Promise<{ id: string; estado: EstadoDaDecisao; revision: number }> {
  const d = await carregar(db, org, id, quem);
  conferirAberta(d, entrada.revision, quem);
  const tomou = await tomar(db, org, d, entrada.revision, { estado: "descartada", aprovada_por_user_id: quem.actor.id });
  if (!tomou) {
    throw recusa(quem, 409, "sugestao_alterada", "Outra pessoa mexeu nesta sugestão. Recarregue para ver como ficou.");
  }
  await soltarComentario(db, org, d.social_comment_id, { estado: "novo" });
  await audit({
    action: "social_comment.sugestao_descartada",
    actorUserId: quem.actor.id,
    actorApiTokenId: null,
    organizationId: org,
    resourceType: "social_comment",
    resourceId: d.social_comment_id,
    requestId: quem.requestId,
    bypassedRls: true,
    metadata: { via: quem.via, decisao_id: d.id, agent_id: d.agent_id, acoes: d.acoes, classe: d.classe },
  });
  return { id: d.id, estado: "descartada", revision: entrada.revision + 1 };
}
