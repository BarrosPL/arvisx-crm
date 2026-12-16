/**
 * As escritas da tela do agente de comentários (entrega 4), pelo client ADMIN.
 *
 * As tabelas da 9841 só têm policy de LEITURA (gerente para cima); quem escreve
 * é o servidor, depois de conferir o papel na rota. Por isso TODA consulta
 * aqui filtra `organization_id` — resolvido da sessão pela rota, nunca do corpo —
 * e o gatilho `fn_agente_de_comentarios_mesma_org` confere de novo no banco
 * (agente do tipo comentários, conexão e funil da mesma organização).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { mcpAgentDraftRecords } from "@/lib/ai/agents/create-draft";

import type { configuracaoDoAgenteSchema, regraDeRoteamentoSchema } from "./schemas";
import {
  INSTRUCOES_INICIAIS,
  agentePrincipalDaConexao,
  taxaDeAprovacao,
  type AgenteNaConexao,
  type TaxaDeAprovacao,
} from "./tela";
import { CANAL_DO_AGENTE_DE_COMENTARIOS } from "./vocabulario";
import type { z } from "zod";

export const COLUNAS_DA_OPERACAO =
  "agent_id, autonomia, responder_publico, chamar_no_privado, criar_lead, ocultar_ofensivo, passar_para_equipe, responder_respostas, preco_em_publico, tambem_em_anuncios, pipeline_id, stage_id, teto_por_hora, revision";

export const COLUNAS_DA_REGRA =
  "id, agent_id, channel_session_id, padrao, prioridade, filtro_publicacoes, filtro_anuncios, filtro_palavras, revision, created_at";

export interface OperacaoDoAgente {
  agent_id: string;
  autonomia: "sugerir" | "sozinho";
  responder_publico: boolean;
  chamar_no_privado: boolean;
  criar_lead: boolean;
  ocultar_ofensivo: boolean;
  passar_para_equipe: boolean;
  responder_respostas: boolean;
  preco_em_publico: boolean;
  tambem_em_anuncios: boolean;
  pipeline_id: string | null;
  stage_id: string | null;
  teto_por_hora: number;
  revision: number;
}

export interface RegraDaTela {
  id: string;
  agent_id: string;
  channel_session_id: string;
  padrao: boolean;
  prioridade: number;
  filtro_publicacoes: string[];
  filtro_anuncios: string[];
  filtro_palavras: string[];
  revision: number;
  created_at: string;
}

type Falha = { ok: false; status: number; codigo: string; mensagem: string };

/** A frase da recusa do banco (unique, CHECK, gatilho) em língua de cliente. */
function falhaDoBanco(erro: { code?: string; message?: string } | null): Falha {
  const msg = erro?.message ?? "";
  if (erro?.code === "23505") {
    if (msg.includes("um_padrao")) {
      return {
        ok: false,
        status: 409,
        codigo: "padrao_ja_existe",
        mensagem: "Esta conexão já tem uma regra padrão. Desmarque a outra antes, ou use filtros nesta.",
      };
    }
    return {
      ok: false,
      status: 409,
      codigo: "regra_ja_existe",
      mensagem: "Este agente já tem uma regra nesta conexão. Edite a regra que existe.",
    };
  }
  if (erro?.code === "23514" || msg.includes("criar_lead")) {
    return {
      ok: false,
      status: 422,
      codigo: "validation_failed",
      mensagem: "Para criar contato e negócio, escolha o funil.",
    };
  }
  if (msg.includes("agente_de_comentarios_invalido") || msg.includes("regra_de_comentarios_invalida")) {
    return {
      ok: false,
      status: 422,
      codigo: "validation_failed",
      mensagem: "A conexão, o funil ou a etapa escolhidos não são desta empresa.",
    };
  }
  return { ok: false, status: 500, codigo: "internal_error", mensagem: "Não foi possível salvar. Tente de novo." };
}

/** O agente de comentários desta organização, não arquivado. `null` se não for um. */
export async function agenteDeComentariosDaOrg(
  admin: SupabaseClient,
  org: string,
  agentId: string,
): Promise<{ id: string; name: string } | null> {
  const { data } = await admin
    .from("ai_agents")
    .select("id, name, channel, archived_at")
    .eq("organization_id", org)
    .eq("id", agentId)
    .maybeSingle();
  if (!data || data.channel !== CANAL_DO_AGENTE_DE_COMENTARIOS || data.archived_at !== null) return null;
  return { id: data.id as string, name: data.name as string };
}

/**
 * Cria o agente de comentários: a linha em `ai_agents` (`channel = comments`,
 * caminho versionado), a v1 RASCUNHO com as instruções iniciais e a operação
 * com os padrões da 9841. Falhando a segunda ou a terceira escrita, o agente
 * é arquivado — não fica meio criado na lista.
 */
export async function criarAgenteDeComentarios(
  admin: SupabaseClient,
  ctx: { org: string; userId: string | null },
  input: { nome: string; provider: string; model: string },
): Promise<{ ok: true; agentId: string; versionId: string } | Falha> {
  const records = mcpAgentDraftRecords(
    { orgId: ctx.org, userId: ctx.userId ?? "" },
    {
      name: input.nome,
      version: {
        system_prompt: INSTRUCOES_INICIAIS,
        provider: input.provider,
        model: input.model,
        credential_id: null,
        channel_session_id: null,
        tool_ids: [],
        handoff_tool_enabled: false,
      },
    },
  );
  const { error: erroDoAgente } = await admin
    .from("ai_agents")
    .insert({ ...records.agent, channel: CANAL_DO_AGENTE_DE_COMENTARIOS, created_by: ctx.userId });
  if (erroDoAgente) {
    if (erroDoAgente.code === "23505") {
      return { ok: false, status: 409, codigo: "agent_name_in_use", mensagem: "Já existe um agente com este nome." };
    }
    return falhaDoBanco(erroDoAgente);
  }
  const arquivar = () =>
    admin
      .from("ai_agents")
      .update({ archived_at: new Date().toISOString() })
      .eq("organization_id", ctx.org)
      .eq("id", records.agent.id);
  const { error: erroDaVersao } = await admin
    .from("ai_agent_versions")
    .insert({ ...records.version, created_by: ctx.userId });
  if (erroDaVersao) {
    await arquivar();
    return falhaDoBanco(erroDaVersao);
  }
  const { error: erroDaOperacao } = await admin
    .from("agentes_de_comentarios")
    .insert({ agent_id: records.agent.id, organization_id: ctx.org });
  if (erroDaOperacao) {
    await arquivar();
    return falhaDoBanco(erroDaOperacao);
  }
  return { ok: true, agentId: records.agent.id, versionId: records.version.id };
}

export async function lerOperacao(admin: SupabaseClient, org: string, agentId: string): Promise<OperacaoDoAgente | null> {
  const { data } = await admin
    .from("agentes_de_comentarios")
    .select(COLUNAS_DA_OPERACAO)
    .eq("organization_id", org)
    .eq("agent_id", agentId)
    .maybeSingle();
  return (data as OperacaoDoAgente | null) ?? null;
}

/**
 * Grava a operação com a REVISÃO que a tela viu: outra aba (ou outra pessoa)
 * que salvou antes faz esta gravação voltar 409, em vez de sobrescrever.
 */
export async function salvarOperacao(
  admin: SupabaseClient,
  org: string,
  agentId: string,
  entrada: z.infer<typeof configuracaoDoAgenteSchema>,
): Promise<{ ok: true; operacao: OperacaoDoAgente } | Falha> {
  const { revision, ...campos } = entrada;
  const { data, error } = await admin
    .from("agentes_de_comentarios")
    .update({ ...campos, revision: revision + 1 })
    .eq("organization_id", org)
    .eq("agent_id", agentId)
    .eq("revision", revision)
    .select(COLUNAS_DA_OPERACAO)
    .maybeSingle();
  if (error) return falhaDoBanco(error);
  if (!data) {
    return {
      ok: false,
      status: 409,
      codigo: "revisao_desatualizada",
      mensagem: "Outra pessoa mudou este agente agora há pouco. Recarregue a página para ver a versão atual.",
    };
  }
  return { ok: true, operacao: data as OperacaoDoAgente };
}

export async function lerRegras(admin: SupabaseClient, org: string, agentId: string): Promise<RegraDaTela[]> {
  const { data } = await admin
    .from("agentes_de_comentarios_canais")
    .select(COLUNAS_DA_REGRA)
    .eq("organization_id", org)
    .eq("agent_id", agentId)
    .order("prioridade", { ascending: true });
  return (data ?? []) as RegraDaTela[];
}

export async function criarRegra(
  admin: SupabaseClient,
  org: string,
  agentId: string,
  entrada: z.infer<typeof regraDeRoteamentoSchema>,
): Promise<{ ok: true; regra: RegraDaTela } | Falha> {
  const { data, error } = await admin
    .from("agentes_de_comentarios_canais")
    .insert({ ...entrada, organization_id: org, agent_id: agentId })
    .select(COLUNAS_DA_REGRA)
    .single();
  if (error || !data) return falhaDoBanco(error);
  return { ok: true, regra: data as RegraDaTela };
}

export async function salvarRegra(
  admin: SupabaseClient,
  org: string,
  agentId: string,
  regraId: string,
  entrada: z.infer<typeof regraDeRoteamentoSchema> & { revision: number },
): Promise<{ ok: true; regra: RegraDaTela } | Falha> {
  const { revision, ...campos } = entrada;
  const { data, error } = await admin
    .from("agentes_de_comentarios_canais")
    .update({ ...campos, revision: revision + 1 })
    .eq("organization_id", org)
    .eq("agent_id", agentId)
    .eq("id", regraId)
    .eq("revision", revision)
    .select(COLUNAS_DA_REGRA)
    .maybeSingle();
  if (error) return falhaDoBanco(error);
  if (!data) {
    return {
      ok: false,
      status: 409,
      codigo: "revisao_desatualizada",
      mensagem: "Esta regra mudou ou foi apagada agora há pouco. Recarregue a página para ver a versão atual.",
    };
  }
  return { ok: true, regra: data as RegraDaTela };
}

export async function apagarRegra(
  admin: SupabaseClient,
  org: string,
  agentId: string,
  regraId: string,
): Promise<{ ok: true } | Falha> {
  const { data, error } = await admin
    .from("agentes_de_comentarios_canais")
    .delete()
    .eq("organization_id", org)
    .eq("agent_id", agentId)
    .eq("id", regraId)
    .select("id");
  if (error) return falhaDoBanco(error);
  if (!data || data.length === 0) {
    return { ok: false, status: 404, codigo: "not_found", mensagem: "Regra não encontrada." };
  }
  return { ok: true };
}

/** As sugestões do agente revisadas nos últimos 7 dias (P6), para a aba Autonomia. */
export async function taxaDosUltimos7Dias(
  admin: SupabaseClient,
  org: string,
  agentId: string,
  agora: Date = new Date(),
): Promise<TaxaDeAprovacao> {
  const desde = new Date(agora.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await admin
    .from("decisoes_de_comentario")
    .select("estado, decidida_por, aprovada_por_user_id")
    .eq("organization_id", org)
    .eq("agent_id", agentId)
    .gte("created_at", desde)
    .limit(5000);
  return taxaDeAprovacao((data ?? []) as Array<{ estado: string; decidida_por: string; aprovada_por_user_id: string | null }>);
}

/**
 * Os agentes de comentários de cada conexão (seção 9.3, a linha do cartão em
 * Conexões). Uma chave por `channel_session_id`; conexão sem regra não aparece.
 * Agente arquivado fica fora; pausado ou rascunho aparece com `no_ar = false`.
 */
export async function agentesPorConexao(
  admin: SupabaseClient,
  org: string,
): Promise<Map<string, AgenteNaConexao[]>> {
  const porConexao = new Map<string, AgenteNaConexao[]>();
  const { data: regras } = await admin
    .from("agentes_de_comentarios_canais")
    .select("agent_id, channel_session_id, padrao, prioridade")
    .eq("organization_id", org);
  const linhas = (regras ?? []) as Array<{ agent_id: string; channel_session_id: string; padrao: boolean; prioridade: number }>;
  if (linhas.length === 0) return porConexao;
  const ids = [...new Set(linhas.map((r) => r.agent_id))];
  const [{ data: agentes }, { data: operacoes }] = await Promise.all([
    admin
      .from("ai_agents")
      .select("id, name, archived_at, paused_at, published_version_id")
      .eq("organization_id", org)
      .in("id", ids),
    admin.from("agentes_de_comentarios").select("agent_id, autonomia").eq("organization_id", org).in("agent_id", ids),
  ]);
  const agentePorId = new Map(
    ((agentes ?? []) as Array<{ id: string; name: string; archived_at: string | null; paused_at: string | null; published_version_id: string | null }>).map(
      (a) => [a.id, a],
    ),
  );
  const autonomiaPorId = new Map(
    ((operacoes ?? []) as Array<{ agent_id: string; autonomia: "sugerir" | "sozinho" }>).map((o) => [o.agent_id, o.autonomia]),
  );
  for (const r of linhas) {
    const a = agentePorId.get(r.agent_id);
    if (!a || a.archived_at !== null) continue;
    const lista = porConexao.get(r.channel_session_id) ?? [];
    lista.push({
      agent_id: a.id,
      nome: a.name,
      autonomia: autonomiaPorId.get(a.id) ?? "sugerir",
      padrao: r.padrao,
      prioridade: r.prioridade,
      no_ar: a.published_version_id !== null && a.paused_at === null,
    });
    porConexao.set(r.channel_session_id, lista);
  }
  return porConexao;
}

/** A linha do cartão da conexão: o agente principal e quantos outros. */
export function linhaDoAgenteNoCartao(
  agentes: readonly AgenteNaConexao[] | undefined,
): { agent_id: string; nome: string; autonomia: "sugerir" | "sozinho"; no_ar: boolean; outros: number } | null {
  const escolha = agentePrincipalDaConexao(agentes ?? []);
  if (!escolha) return null;
  const { principal, outros } = escolha;
  return { agent_id: principal.agent_id, nome: principal.nome, autonomia: principal.autonomia, no_ar: principal.no_ar, outros };
}
