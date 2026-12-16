/**
 * O "TESTAR" DO AGENTE DE COMENTÁRIOS (seção 9.1, aba 7): cola um comentário,
 * vê a decisão, os vetos, o texto e o traço do roteamento — SEM EFEITO.
 *
 * É o caminho do turno (`turno.ts`) com o efeito desligado, peça por peça:
 * roteamento → pré-filtro → orçamento → contexto → decisão do modelo →
 * filtragem pelos interruptores → guardrails. O que fica de fora, de propósito:
 *  - nenhuma linha em `social_comments` nem em `decisoes_de_comentario`;
 *  - nenhum aviso na Central, nenhum traço de turno, nenhuma auditoria de
 *    comentário;
 *  - nenhuma chamada à rede social: este módulo, como o turno, não importa
 *    `lib/comentarios/acoes.ts` nem adapter de canal (a ausência é a barreira).
 * O único registro é o da chamada de IA (`llm_calls`, pelo `runModelCall`): o
 * teste gasta modelo de verdade e o orçamento precisa ver esse gasto.
 *
 * O teto por hora não entra: ele conta decisões gravadas, e o teste não grava.
 * Os guardrails de repetição (texto igual nas últimas 24 h, autor já respondido)
 * rodam com o histórico vazio — num teste não há "antes".
 */
import { randomUUID } from "node:crypto";
import type pg from "pg";

import type { embedText } from "@/lib/ai/embed";
import { podeGastarComIa, type ConsultaDeOrcamento } from "@/lib/ai/budget/pode-gastar";
import { lerFiltroDeEntrada, type FiltroDeEntrada } from "@/lib/agent-engine/guardrails/filtro-de-entrada";
import {
  classifyJailbreak,
  type JailbreakClassification,
  type JailbreakLevel,
} from "@/lib/agent-engine/guardrails/jailbreak/classifier";
import { loadAgentVersionConfig, overrideLlmDoAgente } from "@/lib/agent-engine/agent/agent-config";
import { searchKnowledge } from "@/lib/agent-engine/agent/search-knowledge";
import { runModelCall, type LlmEdgeConfig } from "@/lib/agent-engine/edge/llm/run-model-call";
import type { ProviderRegistry } from "@/lib/agent-engine/edge/llm/providers";
import type { Logger } from "@/lib/agent-engine/obs/logger";

import { rotearComentario, type RegraDeRoteamento, type ResultadoDoRoteamento } from "../roteamento";
import {
  decisaoDeFormatoInvalido,
  filtrarDecisao,
  lerDecisaoDoModelo,
  type DecisaoFiltrada,
  type InterruptoresDoAgente,
} from "./decisao";
import { aplicarGuardrails } from "./guardrails";
import { preFiltrar, type ComentarioDoTurno, type DesfechoDoPreFiltro } from "./pre-filtro";
import { montarPedido } from "./prompt";
import { catalogoDoComentario, regrasDaConexao } from "./turno";

const TETO_DE_SAIDA = 1_500;

/** A operação do agente que a simulação lê (`agentes_de_comentarios`). */
export interface OperacaoNaSimulacao extends InterruptoresDoAgente {
  responder_respostas: boolean;
  preco_em_publico: boolean;
}

/** Uma etapa do traço do teste: nome, estado e o que decidiu. Nunca o texto do cliente. */
export interface EtapaDaSimulacao {
  nome: string;
  estado: "ok" | "recusado" | "bloqueada";
  detalhe: string | null;
}

export interface ResultadoDaSimulacao {
  /** Onde o teste parou: `decisao` quando o modelo decidiu; antes disso, a etapa que encerrou. */
  parou_em: "pre_filtro" | "orcamento" | "decisao";
  /** O traço do roteamento na conexão escolhida; `null` sem conexão. */
  roteamento: ResultadoDoRoteamento | null;
  /** Se o roteamento, com este agente no ar, mandaria o comentário para ELE. */
  este_agente_atende: boolean | null;
  etapas: EtapaDaSimulacao[];
  decisao: DecisaoFiltrada | null;
}

/** O que a parte pura recebe — tudo já lido do banco e do modelo. */
export interface EntradaDaDecisaoSimulada {
  comentario: ComentarioDoTurno;
  operacao: OperacaoNaSimulacao;
  instrucoes: string;
  filtroDeEntrada: FiltroDeEntrada;
  conhecimento: readonly string[];
  catalogo: readonly string[];
  /** O texto cru devolvido pelo modelo. */
  respostaDoModelo: string;
  jailbreak: JailbreakLevel;
}

/**
 * A parte PURA da decisão: o texto do modelo passa pela mesma filtragem e pelos
 * mesmos guardrails do turno. É a função que a prova em par compara com a tela.
 */
export function decidirNaSimulacao(e: EntradaDaDecisaoSimulada): { decisao: DecisaoFiltrada; etapas: EtapaDaSimulacao[] } {
  const etapas: EtapaDaSimulacao[] = [];
  const lida = lerDecisaoDoModelo(e.respostaDoModelo);
  let decisao = lida.ok ? filtrarDecisao(lida.decisao, e.operacao) : decisaoDeFormatoInvalido(e.operacao);
  etapas.push({
    nome: "decisao",
    estado: lida.ok ? "ok" : "recusado",
    detalhe: lida.ok ? `classe ${lida.decisao.classe}` : "formato_invalido",
  });
  if (decisao.removidas.length > 0) {
    etapas.push({
      nome: "filtro_por_interruptor",
      estado: "ok",
      detalhe: decisao.removidas.map((r) => `${r.acao}:${r.porque}`).join(", "),
    });
  }
  if (decisao.veto === null) {
    const texto = e.comentario.text ?? "";
    const guardado = aplicarGuardrails({
      decisao,
      agente: e.operacao,
      jailbreak: e.jailbreak,
      comentario: { texto, autor: e.comentario.author_username ?? e.comentario.author_name },
      instrucoesDoAgente: e.instrucoes,
      materialDaEmpresa: [e.instrucoes, ...e.conhecimento, ...e.catalogo],
      filtroDeEntrada: e.filtroDeEntrada,
      publicosRecentes: [],
      autorJaRespondidoNaPublicacao: false,
    });
    decisao = guardado.decisao;
    for (const g of guardado.etapas) {
      etapas.push({
        nome: `guardrail:${g.nome}`,
        estado: g.veto === null ? "ok" : "bloqueada",
        detalhe: g.veto ?? g.detalhe ?? null,
      });
    }
  }
  return { decisao, etapas };
}

/** O comentário inventado do teste: tudo o que o pré-filtro lê, sem nada gravado. */
export function comentarioDoTeste(input: {
  organizationId: string;
  channelSessionId: string | null;
  rede: string;
  texto: string;
  mediaId: string | null;
  agora: Date;
}): ComentarioDoTurno {
  return {
    id: randomUUID(),
    organization_id: input.organizationId,
    channel_session_id: input.channelSessionId ?? "",
    rede: input.rede,
    comment_id: "teste",
    parent_comment_id: null,
    media_id: input.mediaId,
    ad_id: null,
    ao_vivo: false,
    author_id: null,
    author_username: "cliente_de_teste",
    author_name: null,
    text: input.texto,
    commented_at: input.agora.toISOString(),
    estado: "novo",
    public_reply: null,
    private_reply: null,
    hidden: null,
    removido_na_rede_em: null,
    oculto_na_rede_em: null,
  };
}

/** A decisão do pré-filtro, no formato do resultado. `null` quando segue para o modelo. */
export function decisaoDoPreFiltro(pre: DesfechoDoPreFiltro, operacao: OperacaoNaSimulacao): DecisaoFiltrada | null {
  if (pre.segue) return null;
  if (!pre.grava) {
    return {
      classe: "outro",
      acoes: [],
      texto_publico: null,
      texto_privado: null,
      motivo: pre.motivo,
      removidas: [],
      veto: null,
    };
  }
  void operacao;
  return {
    classe: pre.classe,
    acoes: pre.acoes,
    texto_publico: null,
    texto_privado: null,
    motivo: pre.explicacao,
    removidas: [],
    veto: null,
  };
}

export interface DepsDaSimulacao {
  llmCfg: LlmEdgeConfig;
  log: Logger;
  registry?: ProviderRegistry;
  embed?: typeof embedText;
  podeGastar?: (organizationId: string, purpose: string) => Promise<ConsultaDeOrcamento>;
  classificarJailbreak?: (texto: string, ids: { tenantId: string; agentId: string }) => Promise<JailbreakClassification>;
  agora?: () => Date;
}

export interface PedidoDaSimulacao {
  organizationId: string;
  agentId: string;
  /** A versão testada: o rascunho, quando há; senão a publicada. */
  versionId: string;
  texto: string;
  /** Opcional: a conexão, para o traço do roteamento e a rede. */
  channelSessionId: string | null;
  /** Opcional: o link do post; casa com `publicacoes_sociais.permalink` para a legenda. */
  linkDoPost: string | null;
}

export type FalhaDaSimulacao = "agente_nao_encontrado" | "versao_nao_encontrada" | "conexao_nao_encontrada";

export async function simularComentario(
  pool: pg.Pool,
  deps: DepsDaSimulacao,
  p: PedidoDaSimulacao,
): Promise<{ ok: true; resultado: ResultadoDaSimulacao } | { ok: false; falha: FalhaDaSimulacao }> {
  const agora = deps.agora?.() ?? new Date();
  const org = p.organizationId;

  const { rows: operacoes } = await pool.query<OperacaoNaSimulacao>(
    `select c.responder_publico, c.chamar_no_privado, c.criar_lead, c.ocultar_ofensivo,
            c.passar_para_equipe, c.responder_respostas, c.preco_em_publico
       from public.agentes_de_comentarios c
       join public.ai_agents a on a.id = c.agent_id and a.organization_id = c.organization_id
      where c.organization_id = $1 and c.agent_id = $2 and a.channel = 'comments' and a.archived_at is null`,
    [org, p.agentId],
  );
  const operacao = operacoes[0];
  if (operacao === undefined) return { ok: false, falha: "agente_nao_encontrado" };
  const versao = await loadAgentVersionConfig(pool, org, p.agentId, p.versionId);
  if (versao === null) return { ok: false, falha: "versao_nao_encontrada" };

  let rede = "instagram";
  if (p.channelSessionId !== null) {
    const { rows: sessoes } = await pool.query<{ rede: string | null }>(
      `select metadata ->> 'social_platform' as rede from public.channel_sessions where organization_id = $1 and id = $2`,
      [org, p.channelSessionId],
    );
    if (sessoes[0] === undefined) return { ok: false, falha: "conexao_nao_encontrada" };
    if (sessoes[0].rede === "facebook") rede = "facebook";
  }

  // O post pelo link: a legenda vai ao modelo, e o id dele ao roteamento.
  let legenda: string | null = null;
  let mediaId: string | null = null;
  if (p.linkDoPost !== null && p.linkDoPost.trim() !== "") {
    const { rows: publicacoes } = await pool.query<{ legenda: string | null; post_id: string; rede: string }>(
      `select legenda, post_id, rede from public.publicacoes_sociais
        where organization_id = $1 and permalink = $2
          and ($3::uuid is null or channel_session_id = $3::uuid)
        order by lida_em desc limit 1`,
      [org, p.linkDoPost.trim(), p.channelSessionId],
    );
    if (publicacoes[0] !== undefined) {
      legenda = publicacoes[0].legenda;
      mediaId = publicacoes[0].post_id;
      rede = publicacoes[0].rede;
    }
  }

  const comentario = comentarioDoTeste({
    organizationId: org,
    channelSessionId: p.channelSessionId,
    rede,
    texto: p.texto,
    mediaId,
    agora,
  });
  const etapas: EtapaDaSimulacao[] = [];

  // 0. Roteamento, como se ESTE agente estivesse no ar (o teste é de rascunho).
  let roteamento: ResultadoDoRoteamento | null = null;
  let esteAgenteAtende: boolean | null = null;
  if (p.channelSessionId !== null) {
    const regras: RegraDeRoteamento[] = (await regrasDaConexao(pool, org, p.channelSessionId)).map((r) =>
      r.agent_id === p.agentId ? { ...r, agente: { ...r.agente, no_ar: true } } : r,
    );
    roteamento = rotearComentario(
      {
        channel_session_id: p.channelSessionId,
        media_id: mediaId,
        ad_id: null,
        parent_comment_id: null,
        text: p.texto,
      },
      regras,
    );
    esteAgenteAtende = roteamento.atende && roteamento.agent_id === p.agentId;
    etapas.push({
      nome: "roteamento",
      estado: esteAgenteAtende ? "ok" : "recusado",
      detalhe: roteamento.atende ? `${roteamento.por}; descartadas: ${roteamento.descartadas.length}` : roteamento.motivo,
    });
  }

  // 1. Pré-filtro, sem modelo.
  const { rows: orgs } = await pool.query<{ settings: unknown }>(
    `select settings from public.organizations where id = $1`,
    [org],
  );
  const filtroDeEntrada = lerFiltroDeEntrada(orgs[0]?.settings);
  const pre = preFiltrar({
    comentario,
    agente: operacao,
    usuarioDaConta: null,
    ehRespostaDoCrm: false,
    filtroDeEntrada,
    agora,
  });
  if (!pre.segue) {
    etapas.push({ nome: "pre_filtro", estado: "recusado", detalhe: pre.motivo });
    return {
      ok: true,
      resultado: {
        parou_em: "pre_filtro",
        roteamento,
        este_agente_atende: esteAgenteAtende,
        etapas,
        decisao: decisaoDoPreFiltro(pre, operacao),
      },
    };
  }
  etapas.push({ nome: "pre_filtro", estado: "ok", detalhe: "segue" });

  // 2. Orçamento: o teste gasta modelo de verdade.
  const orcamento = await (deps.podeGastar ?? podeGastarComIa)(org, "comment_turn");
  if (!orcamento.pode) {
    etapas.push({ nome: "orcamento", estado: "recusado", detalhe: orcamento.porque });
    return {
      ok: true,
      resultado: { parou_em: "orcamento", roteamento, este_agente_atende: esteAgenteAtende, etapas, decisao: null },
    };
  }
  etapas.push({ nome: "orcamento", estado: "ok", detalhe: orcamento.porque });

  // 3. Contexto.
  let conhecimento: string[] = [];
  if (versao.knowledgeSourceIds.length > 0 || versao.activeKbVersionId !== null) {
    const achados = await searchKnowledge(
      pool,
      {
        organizationId: org,
        knowledgeSourceIds: versao.knowledgeSourceIds,
        kbVersionId: versao.activeKbVersionId,
        query: p.texto,
        topK: versao.ragTopK,
        threshold: versao.ragSimilarityThreshold,
        jobId: null,
        agentId: p.agentId,
      },
      { log: deps.log, ...(deps.embed ? { embed: deps.embed } : {}) },
    );
    if (achados.ok) conhecimento = achados.results.map((h) => h.content);
  }
  let catalogo: string[] = [];
  try {
    catalogo = await catalogoDoComentario(pool, org, p.texto);
  } catch {
    // Sem catálogo, o lastro comercial veta qualquer preço — o lado seguro.
  }
  etapas.push({
    nome: "contexto",
    estado: "ok",
    detalhe: `legenda: ${legenda ? "sim" : "não"}; conhecimento: ${conhecimento.length}; catálogo: ${catalogo.length}`,
  });

  // 4. Decisão do modelo e o classificador de injeção, em paralelo, como no turno.
  const pedido = montarPedido({
    instrucoesDoAgente: versao.systemPrompt,
    rede,
    respostaAOutro: false,
    deAnuncio: false,
    legenda,
    conhecimento,
    catalogo,
    comentario: p.texto,
    autor: comentario.author_username,
  });
  const [chamada, jailbreak] = await Promise.all([
    runModelCall(
      pool,
      deps.llmCfg,
      {
        tenantId: org,
        jobId: null,
        agentId: p.agentId,
        // Literal: `pontos-de-ia-completude.test.ts` lê o código-fonte procurando o `purpose`.
        purpose: "comment_turn",
        system: pedido.system,
        messages: [{ role: "user", content: pedido.usuario }],
        model: versao.model,
        llmOverride: overrideLlmDoAgente(versao),
        maxOutputTokens: TETO_DE_SAIDA,
      },
      { registry: deps.registry, log: deps.log },
    ),
    deps.classificarJailbreak
      ? deps.classificarJailbreak(p.texto, { tenantId: org, agentId: p.agentId })
      : classifyJailbreak(
          pool,
          deps.llmCfg,
          { tenantId: org, agentId: p.agentId },
          { message: p.texto },
          { registry: deps.registry, log: deps.log },
        ),
  ]);

  const decidido = decidirNaSimulacao({
    comentario,
    operacao,
    instrucoes: versao.systemPrompt,
    filtroDeEntrada,
    conhecimento,
    catalogo,
    respostaDoModelo: chamada.result.text,
    jailbreak: jailbreak.level,
  });
  etapas.push(...decidido.etapas);
  return {
    ok: true,
    resultado: {
      parou_em: "decisao",
      roteamento,
      este_agente_atende: esteAgenteAtende,
      etapas,
      decisao: decidido.decisao,
    },
  };
}
