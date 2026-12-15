/**
 * O TURNO DE COMENTÁRIO — o job `comment_turn` (migration 9843), entrega 3 da
 * spec `docs/arvisx/specs/agente-de-comentarios.md` ("só sugerir").
 *
 * O gatilho da 9843 enfileira um job por comentário novo numa conexão com
 * agente de comentários no ar. Este handler faz o resto, na ordem da seção 5:
 *
 *   roteamento (qual agente) → pré-filtro (sem modelo) → teto por hora →
 *   orçamento → contexto (legenda, conhecimento, catálogo) → decisão (modelo,
 *   Zod estrito) → filtragem pelos interruptores → guardrails → grava
 *   `decisoes_de_comentario` em `aguardando` e o comentário em `sugerido`.
 *
 * NADA SAI: este módulo não importa `lib/comentarios/acoes.ts`, adapter de
 * canal nem ferramenta de escrita — a ausência é a barreira (o mesmo desenho de
 * `history-analysis.ts`). Agente em "Responder sozinho" também só sugere nesta
 * entrega; quem executa é o PR 6.
 *
 * Idempotência (seção 6.1): o job tem chave única por comentário (9843); a
 * decisão tem `unique (organization_id, social_comment_id)` (9841); o turno
 * começa perguntando se a decisão já existe (reentrega depois do COMMIT) e grava
 * dentro de uma transação que trava o comentário e confere que ele segue `novo`.
 */
import { z } from "zod";
import type pg from "pg";

import type { embedText } from "@/lib/ai/embed";
import { formatCents } from "@/lib/money";
import { ehOperante } from "@/lib/organizacao/operante";
import { agenteAtende } from "@/lib/ai/agents/no-ar";
import { podeGastarComIa, type ConsultaDeOrcamento } from "@/lib/ai/budget/pode-gastar";
import { buscarComRelaxamento } from "@/lib/catalogo/busca";
import { usuarioDaConta } from "@/lib/channels/meta-social/comentarios";
import { lerFiltroDeEntrada } from "@/lib/agent-engine/guardrails/filtro-de-entrada";
import {
  classifyJailbreak,
  type JailbreakClassification,
} from "@/lib/agent-engine/guardrails/jailbreak/classifier";
import { loadPublishedAgentConfigById, overrideLlmDoAgente } from "@/lib/agent-engine/agent/agent-config";
import { searchKnowledge } from "@/lib/agent-engine/agent/search-knowledge";
import {
  registrarTracoDoTurno,
  montarTracoDoTurno,
  type FerramentaNoTraco,
  type StatusDoTurno,
} from "@/lib/agent-engine/agent/traco-do-turno";
import { insertInboxItem } from "@/lib/agent-engine/db/repository";
import { runModelCall, type LlmEdgeConfig } from "@/lib/agent-engine/edge/llm/run-model-call";
import type { ProviderRegistry } from "@/lib/agent-engine/edge/llm/providers";
import { withFields, type Logger } from "@/lib/agent-engine/obs/logger";
import type { JobRow } from "@/lib/agent-engine/queue/queue";

import { rotearComentario, type RegraDeRoteamento } from "../roteamento";
import type { AutonomiaDoAgente } from "../vocabulario";
import {
  decisaoDeFormatoInvalido,
  filtrarDecisao,
  lerDecisaoDoModelo,
  type DecisaoFiltrada,
  type InterruptoresDoAgente,
} from "./decisao";
import { aplicarGuardrails } from "./guardrails";
import { preFiltrar, type ComentarioDoTurno } from "./pre-filtro";
import { montarPedido } from "./prompt";

/** O ponto de IA do turno (`lib/ai/pontos/registro.ts`) e o `llm_calls.purpose`. */
export const PONTO_DO_TURNO_DE_COMENTARIO = "comment_turn";

export const commentTurnPayloadSchema = z
  .object({ social_comment_id: z.string().uuid() })
  .passthrough();

/** Quantos produtos o turno lê do catálogo para procurar o que o comentário cita. */
export const TETO_DO_CATALOGO_LIDO = 1_000;
/** Quantos produtos achados vão ao modelo. */
export const PRODUTOS_NO_CONTEXTO = 5;
/** Teto de saída da decisão (JSON com dois textos de até 1.000 caracteres). */
const TETO_DE_SAIDA = 1_500;

/** Os títulos dos avisos da Central — o aviso aberto com o mesmo título não se repete. */
export const TITULO_DO_AVISO_DE_ORCAMENTO = "Agente de comentários parado: limite de IA atingido";
export const TITULO_DO_AVISO_DE_TETO = "Agente de comentários no teto de respostas por hora";

export interface CommentTurnDeps {
  llmCfg: LlmEdgeConfig;
  log: Logger;
  registry?: ProviderRegistry;
  embed?: typeof embedText;
  /** Injetável para teste; produção usa `podeGastarComIa`. */
  podeGastar?: (organizationId: string, purpose: string) => Promise<ConsultaDeOrcamento>;
  /** Injetável para teste; produção usa `classifyJailbreak`. */
  classificarJailbreak?: (texto: string, ids: { tenantId: string; jobId: string; agentId: string }) => Promise<JailbreakClassification>;
  agora?: () => Date;
}

/** A configuração do agente de comentários (`agentes_de_comentarios`). */
interface ConfiguracaoDoAgente extends InterruptoresDoAgente {
  autonomia: AutonomiaDoAgente;
  responder_respostas: boolean;
  preco_em_publico: boolean;
  teto_por_hora: number;
}

interface LinhaDaRegra {
  id: string;
  agent_id: string;
  channel_session_id: string;
  padrao: boolean;
  prioridade: number;
  filtro_publicacoes: string[] | null;
  filtro_anuncios: string[] | null;
  filtro_palavras: string[] | null;
  created_at: string;
  paused_at: string | null;
  published_version_id: string | null;
  archived_at: string | null;
  channel: string;
  responder_respostas: boolean;
  tambem_em_anuncios: boolean;
}

/** Uma etapa no traço: o nome, o estado e o que ela decidiu. Nunca o texto do cliente. */
function etapa(nome: string, estado: FerramentaNoTraco["estado"], detalhe: string | null, inicio: number): FerramentaNoTraco {
  return {
    nome,
    estado,
    erro: estado === "ok" ? null : detalhe,
    ...(estado === "ok" && detalhe !== null ? { resultado: detalhe } : {}),
    duracao_ms: Date.now() - inicio,
  };
}

export async function regrasDaConexao(pool: pg.Pool, org: string, canal: string): Promise<RegraDeRoteamento[]> {
  const { rows } = await pool.query<LinhaDaRegra>(
    `select r.id, r.agent_id, r.channel_session_id, r.padrao, r.prioridade,
            r.filtro_publicacoes, r.filtro_anuncios, r.filtro_palavras, r.created_at::text,
            a.paused_at::text, a.published_version_id, a.archived_at::text, a.channel,
            c.responder_respostas, c.tambem_em_anuncios
       from public.agentes_de_comentarios_canais r
       join public.ai_agents a on a.id = r.agent_id and a.organization_id = r.organization_id
       join public.agentes_de_comentarios c on c.agent_id = r.agent_id and c.organization_id = r.organization_id
      where r.organization_id = $1 and r.channel_session_id = $2`,
    [org, canal],
  );
  return rows.map((r) => ({
    id: r.id,
    agent_id: r.agent_id,
    channel_session_id: r.channel_session_id,
    padrao: r.padrao,
    prioridade: r.prioridade,
    filtro_publicacoes: r.filtro_publicacoes ?? [],
    filtro_anuncios: r.filtro_anuncios ?? [],
    filtro_palavras: r.filtro_palavras ?? [],
    created_at: r.created_at,
    agente: {
      no_ar:
        r.channel === "comments" &&
        agenteAtende({ paused_at: r.paused_at, published_version_id: r.published_version_id, archived_at: r.archived_at }),
      responder_respostas: r.responder_respostas,
      tambem_em_anuncios: r.tambem_em_anuncios,
    },
  }));
}

/** Os produtos do catálogo que o comentário cita, já com o preço formatado. */
export async function catalogoDoComentario(pool: pg.Pool, org: string, texto: string): Promise<string[]> {
  // O módulo de serviços é opcional e cria a própria tabela: sem ela, nenhum
  // item está escondido da IA. Com ela, o que a equipe tirou da conversa
  // (`ia_oferece = false`, no item ou no principal) não entra.
  const { rows: tabela } = await pool.query<{ existe: boolean }>(
    `select to_regclass('public.catalog_service_details') is not null as existe`,
  );
  const comServicos = tabela[0]?.existe === true;
  const { rows } = await pool.query<{
    nome: string;
    codigo: string;
    marca: string | null;
    categoria: string | null;
    preco_cents: string;
    moeda: string;
  }>(
    `select p.nome, p.codigo, p.marca, p.categoria, p.preco_cents::text, p.moeda
       from public.catalog_products p
      where p.organization_id = $1 and p.ativo
        ${
          comServicos
            ? `and not exists (
                 select 1 from public.catalog_service_details d
                  left join public.catalog_service_details pai
                    on pai.organization_id = d.organization_id and pai.product_id = d.pai_product_id
                  where d.organization_id = p.organization_id and d.product_id = p.id
                    and (not d.ia_oferece or coalesce(not pai.ia_oferece, false)))`
            : ""
        }
      order by p.codigo
      limit $2`,
    [org, TETO_DO_CATALOGO_LIDO],
  );
  const busca = buscarComRelaxamento(rows, texto);
  // Busca que teve de ignorar um número não achou o que foi pedido: melhor
  // nada do que o modelo afirmar o preço do 128GB para quem perguntou do 256GB.
  if (busca.ignorados.length > 0) return [];
  return busca.achados
    .slice(0, PRODUTOS_NO_CONTEXTO)
    .map((a) => `${a.produto.nome} (código ${a.produto.codigo}): ${formatCents(Number(a.produto.preco_cents), a.produto.moeda)}`);
}

async function avisar(
  pool: pg.Pool,
  org: string,
  titulo: string,
  corpo: string,
  ref: { refKind: "ai_agent" | "channel_session"; refId: string },
  log: Logger,
): Promise<void> {
  try {
    // Um aviso ABERTO por título e referência: o próximo comentário barrado não
    // empilha outro. Fechado o aviso, o próximo ciclo avisa de novo.
    await insertInboxItem(pool, org, { kind: "other", severity: "warn", title: titulo, body: corpo, ...ref }, "kind_ref_e_titulo");
  } catch (erro) {
    log.error("aviso do agente de comentários não entrou na Central", {
      erro: erro instanceof Error ? erro.message : String(erro),
    });
  }
}

export function createCommentTurnHandler(deps: CommentTurnDeps) {
  return async function handleCommentTurn(job: JobRow, pool: pg.Pool, _ctx: { workerId: string }): Promise<void> {
    if (job.kind !== "comment_turn" || job.contact_id !== null) throw new Error("comment_turn_invalido");
    const payload = commentTurnPayloadSchema.parse(job.payload);
    const org = job.organization_id;
    const agora = deps.agora?.() ?? new Date();
    const log = withFields(deps.log, { job_id: job.id, tenant_id: org, social_comment_id: payload.social_comment_id });

    const etapas: FerramentaNoTraco[] = [];
    let agentId: string | null = null;
    let versionId: string | null = null;
    let knowledgeSourceIds: string[] = [];
    let provider: string | null = null;
    let model: string | null = null;
    const gravarTraco = (status: StatusDoTurno, abortReason: string | null) =>
      registrarTracoDoTurno(
        pool,
        montarTracoDoTurno({
          organizationId: org,
          jobId: job.id,
          previewRunId: null,
          conversationId: null,
          contactId: null,
          agentId,
          agentVersionId: versionId,
          isDryRun: false,
          status,
          abortReason,
          errorCode: null,
          errorMessage: null,
          provider,
          model,
          messagesSent: 0,
          historicoMensagens: null,
          knowledgeSourceIds,
          ferramentas: etapas,
        }),
        log,
      );

    // Organização fora de operação não gasta IA.
    const { rows: orgs } = await pool.query<{ status: string; settings: unknown }>(
      `select status, settings from public.organizations where id = $1`,
      [org],
    );
    if (!ehOperante(orgs[0]?.status)) {
      log.info("comentário não processado — organização fora de operação");
      return;
    }

    // Reentrega depois do COMMIT: a decisão é o recibo.
    const { rows: recibos } = await pool.query<{ id: string }>(
      `select id from public.decisoes_de_comentario where organization_id = $1 and social_comment_id = $2 limit 1`,
      [org, payload.social_comment_id],
    );
    if (recibos.length > 0) return;

    const { rows: comentarios } = await pool.query<ComentarioDoTurno>(
      `select id, organization_id, channel_session_id, rede, comment_id, parent_comment_id, media_id, ad_id,
              ao_vivo, author_id, author_username, author_name, text, commented_at::text, estado,
              public_reply, private_reply, hidden, removido_na_rede_em::text, oculto_na_rede_em::text
         from public.social_comments
        where organization_id = $1 and id = $2`,
      [org, payload.social_comment_id],
    );
    const comentario = comentarios[0];
    if (comentario === undefined) return;

    // 0. Roteamento: qual agente atende (a régua é `rotearComentario`, pura).
    let t = Date.now();
    const regras = await regrasDaConexao(pool, org, comentario.channel_session_id);
    const rota = rotearComentario(
      {
        channel_session_id: comentario.channel_session_id,
        media_id: comentario.media_id,
        ad_id: comentario.ad_id,
        parent_comment_id: comentario.parent_comment_id,
        text: comentario.text ?? "",
      },
      regras,
    );
    if (!rota.atende) {
      etapas.push(etapa("roteamento", "recusado", rota.motivo, t));
      await gravarTraco("aborted", rota.motivo);
      return;
    }
    agentId = rota.agent_id;
    etapas.push(etapa("roteamento", "ok", `${rota.por}; descartadas: ${rota.descartadas.length}`, t));

    const { rows: configs } = await pool.query<ConfiguracaoDoAgente>(
      `select autonomia, responder_publico, chamar_no_privado, criar_lead, ocultar_ofensivo,
              passar_para_equipe, responder_respostas, preco_em_publico, teto_por_hora
         from public.agentes_de_comentarios where organization_id = $1 and agent_id = $2`,
      [org, rota.agent_id],
    );
    const agente = configs[0];
    const publicado = await loadPublishedAgentConfigById(pool, org, rota.agent_id);
    if (agente === undefined || publicado === null) {
      etapas.push(etapa("agente", "recusado", "agente_sem_versao_publicada", Date.now()));
      await gravarTraco("aborted", "agente_sem_versao_publicada");
      return;
    }
    versionId = publicado.versionId;
    knowledgeSourceIds = publicado.knowledgeSourceIds;

    // 1. Pré-filtro, sem modelo.
    t = Date.now();
    const { rows: sessoes } = await pool.query<{ display_name: string | null; metadata: Record<string, unknown> | null }>(
      `select display_name, metadata from public.channel_sessions where organization_id = $1 and id = $2`,
      [org, comentario.channel_session_id],
    );
    const { rows: doCrm } = await pool.query<{ existe: boolean }>(
      `select exists (select 1 from public.social_comments
                       where organization_id = $1 and public_reply ->> 'id' = $2) as existe`,
      [org, comentario.comment_id],
    );
    const filtroDeEntrada = lerFiltroDeEntrada(orgs[0]?.settings);
    const pre = preFiltrar({
      comentario,
      agente,
      usuarioDaConta: sessoes[0]
        ? usuarioDaConta({
            displayName: sessoes[0].display_name,
            metadata: sessoes[0].metadata ?? {},
          } as Parameters<typeof usuarioDaConta>[0])
        : null,
      ehRespostaDoCrm: doCrm[0]?.existe === true,
      filtroDeEntrada,
      agora,
    });
    if (!pre.segue) {
      etapas.push(etapa("pre_filtro", "recusado", pre.motivo, t));
      if (pre.grava) {
        await gravarDecisao(pool, job, comentario, rota.regra_id, rota.agent_id, publicado.versionId, {
          classe: pre.classe,
          acoes: pre.acoes,
          texto_publico: null,
          texto_privado: null,
          motivo: pre.explicacao,
          removidas: [],
          veto: null,
        }, null, log);
      }
      await gravarTraco("completed", `pre_filtro:${pre.motivo}`);
      return;
    }
    etapas.push(etapa("pre_filtro", "ok", "segue", t));

    // 2a. Teto por hora da conexão (seção 6.2): passou, o comentário fica `novo`.
    t = Date.now();
    const { rows: naHora } = await pool.query<{ n: number }>(
      `select count(*)::int as n
         from public.decisoes_de_comentario d
         join public.social_comments s on s.id = d.social_comment_id and s.organization_id = d.organization_id
        where d.organization_id = $1 and d.agent_id = $2 and s.channel_session_id = $3
          and d.llm_call_id is not null and d.created_at > $4::timestamptz - interval '1 hour'`,
      [org, rota.agent_id, comentario.channel_session_id, agora.toISOString()],
    );
    if ((naHora[0]?.n ?? 0) >= agente.teto_por_hora) {
      etapas.push(etapa("teto_por_hora", "recusado", `teto ${agente.teto_por_hora}`, t));
      await avisar(
        pool,
        org,
        TITULO_DO_AVISO_DE_TETO,
        `O agente de comentários chegou a ${agente.teto_por_hora} decisões na última hora nesta conexão. ` +
          "Os próximos comentários ficam na tela Comentários para a equipe até a hora virar. " +
          "O teto é ajustável na configuração do agente.",
        { refKind: "channel_session", refId: comentario.channel_session_id },
        log,
      );
      await gravarTraco("aborted", "teto_por_hora");
      return;
    }
    etapas.push(etapa("teto_por_hora", "ok", `${naHora[0]?.n ?? 0}/${agente.teto_por_hora}`, t));

    // 2b. Orçamento: nunca responde sem modelo; barrado, o comentário fica `novo`.
    t = Date.now();
    const orcamento = await (deps.podeGastar ?? podeGastarComIa)(org, PONTO_DO_TURNO_DE_COMENTARIO);
    if (!orcamento.pode) {
      etapas.push(etapa("orcamento", "recusado", orcamento.porque, t));
      await avisar(
        pool,
        org,
        TITULO_DO_AVISO_DE_ORCAMENTO,
        "O agente de comentários parou de sugerir respostas porque o limite mensal de IA foi atingido. " +
          "Os comentários seguem chegando na tela Comentários para a equipe. " +
          "Ajuste o limite em Uso de IA › Orçamento ou aguarde a virada do mês.",
        { refKind: "ai_agent", refId: rota.agent_id },
        log,
      );
      await gravarTraco("aborted", "orcamento");
      return;
    }
    etapas.push(etapa("orcamento", "ok", orcamento.porque, t));

    // 3. Contexto: legenda, conhecimento e catálogo, achados pelo texto do comentário.
    t = Date.now();
    const texto = comentario.text ?? "";
    const { rows: publicacoes } = await pool.query<{ legenda: string | null }>(
      `select legenda from public.publicacoes_sociais
        where organization_id = $1 and channel_session_id = $2 and rede = $3 and post_id = $4`,
      [org, comentario.channel_session_id, comentario.rede, comentario.media_id ?? ""],
    );
    let conhecimento: string[] = [];
    if (publicado.knowledgeSourceIds.length > 0 || publicado.activeKbVersionId !== null) {
      const achados = await searchKnowledge(
        pool,
        {
          organizationId: org,
          knowledgeSourceIds: publicado.knowledgeSourceIds,
          kbVersionId: publicado.activeKbVersionId,
          query: texto,
          topK: publicado.ragTopK,
          threshold: publicado.ragSimilarityThreshold,
          jobId: job.id,
          agentId: rota.agent_id,
        },
        { log, ...(deps.embed ? { embed: deps.embed } : {}) },
      );
      if (achados.ok) conhecimento = achados.results.map((h) => h.content);
    }
    let catalogo: string[] = [];
    try {
      catalogo = await catalogoDoComentario(pool, org, texto);
    } catch (erro) {
      // Sem catálogo, o lastro comercial veta qualquer preço — o lado seguro.
      log.warn("catálogo não lido no turno de comentário", { erro: erro instanceof Error ? erro.message : String(erro) });
    }
    etapas.push(
      etapa(
        "contexto",
        "ok",
        `legenda: ${publicacoes[0]?.legenda ? "sim" : "não"}; conhecimento: ${conhecimento.length}; catálogo: ${catalogo.length}`,
        t,
      ),
    );

    // 4. Decisão do modelo e, em paralelo, o classificador de injeção sobre o comentário.
    t = Date.now();
    const pedido = montarPedido({
      instrucoesDoAgente: publicado.systemPrompt,
      rede: comentario.rede,
      respostaAOutro: comentario.parent_comment_id !== null,
      deAnuncio: comentario.ad_id !== null,
      legenda: publicacoes[0]?.legenda ?? null,
      conhecimento,
      catalogo,
      comentario: texto,
      autor: comentario.author_username ?? comentario.author_name,
    });
    const [chamada, jailbreak] = await Promise.all([
      runModelCall(
        pool,
        deps.llmCfg,
        {
          tenantId: org,
          jobId: job.id,
          agentId: rota.agent_id,
          // Literal, e não a constante: `pontos-de-ia-completude.test.ts` lê o
          // código-fonte procurando o `purpose` escrito.
          purpose: "comment_turn",
          system: pedido.system,
          messages: [{ role: "user", content: pedido.usuario }],
          model: publicado.model,
          llmOverride: overrideLlmDoAgente(publicado),
          maxOutputTokens: TETO_DE_SAIDA,
        },
        { registry: deps.registry, log },
      ),
      deps.classificarJailbreak
        ? deps.classificarJailbreak(texto, { tenantId: org, jobId: job.id, agentId: rota.agent_id })
        : classifyJailbreak(
            pool,
            deps.llmCfg,
            { tenantId: org, jobId: job.id, agentId: rota.agent_id },
            { message: texto },
            { registry: deps.registry, log },
          ),
    ]);
    provider = chamada.provider;
    model = chamada.model;
    const lida = lerDecisaoDoModelo(chamada.result.text);
    let decisao: DecisaoFiltrada = lida.ok ? filtrarDecisao(lida.decisao, agente) : decisaoDeFormatoInvalido(agente);
    etapas.push(etapa("decisao", lida.ok ? "ok" : "recusado", lida.ok ? `classe ${lida.decisao.classe}` : "formato_invalido", t));
    if (decisao.removidas.length > 0) {
      etapas.push(
        etapa("filtro_por_interruptor", "ok", decisao.removidas.map((r) => `${r.acao}:${r.porque}`).join(", "), Date.now()),
      );
    }

    // 5. Guardrails.
    t = Date.now();
    if (decisao.veto === null) {
      const { rows: recentes } = await pool.query<{ texto: string }>(
        `select d.texto_publico as texto
           from public.decisoes_de_comentario d
           join public.social_comments s on s.id = d.social_comment_id and s.organization_id = d.organization_id
          where d.organization_id = $1 and d.agent_id = $2 and s.channel_session_id = $3
            and d.texto_publico is not null and d.estado not in ('descartada', 'invalidada')
            and d.created_at > $4::timestamptz - interval '24 hours'
         union all
         select s.public_reply ->> 'text'
           from public.social_comments s
          where s.organization_id = $1 and s.channel_session_id = $3
            and s.public_reply ->> 'text' is not null
            and s.updated_at > $4::timestamptz - interval '24 hours'`,
        [org, rota.agent_id, comentario.channel_session_id, agora.toISOString()],
      );
      const { rows: doAutor } = await pool.query<{ existe: boolean }>(
        `select exists (
           select 1 from public.social_comments s
             left join public.decisoes_de_comentario d
               on d.organization_id = s.organization_id and d.social_comment_id = s.id
            where s.organization_id = $1 and s.channel_session_id = $2 and s.id <> $3
              and s.author_id is not distinct from $4 and $4 is not null
              and s.media_id is not distinct from $5
              and s.commented_at > $6::timestamptz - interval '24 hours'
              and (s.public_reply is not null
                   or ('responder_publico' = any(d.acoes) and d.estado not in ('descartada', 'invalidada')))
         ) as existe`,
        [org, comentario.channel_session_id, comentario.id, comentario.author_id, comentario.media_id, agora.toISOString()],
      );
      const guardado = aplicarGuardrails({
        decisao,
        agente,
        jailbreak: jailbreak.level,
        comentario: { texto, autor: comentario.author_username ?? comentario.author_name },
        instrucoesDoAgente: publicado.systemPrompt,
        materialDaEmpresa: [publicado.systemPrompt, ...conhecimento, ...catalogo],
        filtroDeEntrada,
        publicosRecentes: recentes.map((r) => r.texto),
        autorJaRespondidoNaPublicacao: doAutor[0]?.existe === true,
      });
      decisao = guardado.decisao;
      for (const g of guardado.etapas) {
        etapas.push(etapa(`guardrail:${g.nome}`, g.veto === null ? "ok" : "bloqueada", g.veto ?? g.detalhe ?? null, t));
      }
    }

    // 6. "Só sugerir": grava a decisão `aguardando`. Nada sai.
    const gravou = await gravarDecisao(pool, job, comentario, rota.regra_id, rota.agent_id, publicado.versionId, decisao, chamada.callId, log);
    etapas.push(etapa("gravacao", gravou ? "ok" : "recusado", gravou ? "aguardando" : "comentario_mudou", Date.now()));
    await gravarTraco("completed", decisao.veto);
    log.info("comentário com sugestão do agente", {
      agent_id: rota.agent_id,
      classe: decisao.classe,
      acoes: decisao.acoes.join(","),
      veto: decisao.veto,
      gravou,
    });
  };
}

/**
 * Grava a decisão e marca o comentário, numa transação que trava a linha do
 * comentário e confere que ele segue `novo` — a pessoa pode ter respondido ou
 * ignorado enquanto o modelo pensava. Devolve se gravou.
 *
 * Decisão que é só `sem_acao` não tem o que aprovar: nasce `executada` e o
 * comentário vai a `sem_acao`, como a pessoa faria. As outras nascem
 * `aguardando` e o comentário vai a `sugerido`.
 */
async function gravarDecisao(
  pool: pg.Pool,
  job: JobRow,
  comentario: ComentarioDoTurno,
  regraId: string,
  agentId: string,
  versionId: string,
  d: DecisaoFiltrada,
  llmCallId: string | null,
  log: Logger,
): Promise<boolean> {
  const soSemAcao = d.acoes.length === 1 && d.acoes[0] === "sem_acao";
  const estadoDaDecisao = soSemAcao ? "executada" : "aguardando";
  const estadoDoComentario = soSemAcao ? "sem_acao" : "sugerido";
  const client = await pool.connect();
  try {
    await client.query("begin");
    const { rows: atual } = await client.query<{ estado: string }>(
      `select estado from public.social_comments where organization_id = $1 and id = $2 for update`,
      [job.organization_id, comentario.id],
    );
    if (atual[0]?.estado !== "novo") {
      await client.query("rollback");
      log.info("decisão descartada — o comentário mudou durante o turno", { estado: atual[0]?.estado ?? null });
      return false;
    }
    const { rows: inseridas } = await client.query<{ id: string }>(
      `insert into public.decisoes_de_comentario
         (organization_id, social_comment_id, agent_id, agent_version_id, regra_id, classe, acoes,
          texto_publico, texto_privado, motivo, estado, decidida_por, veto, llm_call_id)
       values ($1, $2, $3, $4, $5, $6, $7::text[], $8, $9, $10, $11, 'agente', $12, $13)
       on conflict (organization_id, social_comment_id) do nothing
       returning id`,
      [
        job.organization_id,
        comentario.id,
        agentId,
        versionId,
        regraId,
        d.classe,
        d.acoes,
        d.texto_publico,
        d.texto_privado,
        d.motivo,
        estadoDaDecisao,
        d.veto,
        llmCallId,
      ],
    );
    const decisaoId = inseridas[0]?.id;
    if (decisaoId === undefined) {
      await client.query("rollback");
      return false;
    }
    await client.query(
      `update public.social_comments set estado = $3 where organization_id = $1 and id = $2`,
      [job.organization_id, comentario.id, estadoDoComentario],
    );
    // Auditoria na MESMA transação: a sugestão e o registro dela nascem juntos.
    await client.query(
      `insert into public.api_audit_log (organization_id, action, actor_user_id, resource_type, resource_id, metadata, bypassed_rls)
       values ($1, 'social_comment.sugerido', null, 'social_comment', $2, $3::jsonb, true)`,
      [
        job.organization_id,
        comentario.id,
        JSON.stringify({
          via: "agente",
          actor_type: "ai_agent",
          agent_id: agentId,
          decisao_id: decisaoId,
          job_id: job.id,
          comment_id: comentario.comment_id,
          channel_session_id: comentario.channel_session_id,
          classe: d.classe,
          acoes: d.acoes,
          veto: d.veto,
          estado: estadoDaDecisao,
        }),
      ],
    );
    await client.query("commit");
    return true;
  } catch (erro) {
    await client.query("rollback");
    throw erro;
  } finally {
    client.release();
  }
}
