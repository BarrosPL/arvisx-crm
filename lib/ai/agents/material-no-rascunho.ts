/**
 * LIGAR UM MATERIAL A UM AGENTE, EM RASCUNHO — o destino "agentes" do Vix.
 *
 * ⚠️ EXCEÇÃO À DECISÃO DE 17/11/2026 ("materiais e funis ficam de fora da
 * edição por rascunho", `configuracao-do-rascunho.ts`). Aprovada pelo dono do
 * produto em 27/12/2026 (D1 da especificação "Vix implantador"): o Vix pode
 * ligar um material a um agente AVULSO, só em rascunho. A exceção é estreita:
 *
 *   - só o Vix usa este caminho, no clique do cartão de
 *     `conhecimento_criar_perguntas` (`lib/assistente/capacidades/conhecimento.ts`);
 *     o MCP do CRM (`crm_save_ai_agent_draft`) continua sem mexer em materiais;
 *   - só ACRESCENTA o id do material à lista do rascunho; nunca tira, nunca
 *     troca funil, canal, credencial ou texto;
 *   - nunca publica: o cliente final só vê a mudança depois que a pessoa
 *     publicar (`agente_publicar`, cartão reforçado, ou a tela do agente);
 *   - agente da Equipe pronta é recusado: ele recebe material pelo destino
 *     "equipe" e pela reinstalação (`equipe_atualizar`), senão viraria
 *     "editado à mão" e travaria a próxima instalação (`renderizar.ts`).
 *
 * A gravação é a MESMA da tela e do MCP: `salvarRascunhoDaVersao`
 * (`edicao.ts`), que confere o escopo (o material é da organização e está
 * ativo), escolhe o rascunho vigente pela régua da tela e audita.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { CHAVE_DE_CONFIG } from "@/lib/ai/equipe-pronta/constantes";

import { salvarRascunhoDaVersao, type AtorDaEdicao, type ResultadoDaEdicao } from "./edicao";
import { linhaDoRascunhoClonado, VERSION_COLUMNS, type LinhaDaVersao } from "./linha-da-versao";
import { escolherVersoesDaTela } from "./versoes-da-tela";

/** Quantos agentes um cartão liga de uma vez (a lista do destino). */
export const MAXIMO_DE_AGENTES_POR_MATERIAL = 10;

/** Teto da lista de materiais de uma versão (a exceção dos `uuid[]` sem FK pede teto: CLAUDE.md, Modelagem). */
export const MAXIMO_DE_MATERIAIS_POR_AGENTE = 20;

export interface AgenteParaMaterial {
  id: string;
  nome: string;
  /** Motivo de recusa, quando o agente não pode receber o material por este caminho. */
  recusa: "nao_encontrado" | "arquivado" | "da_equipe_pronta" | null;
}

/** O agente é da Equipe pronta? (a marca que o instalador grava no config). */
export function ehAgenteDaEquipePronta(config: unknown): boolean {
  return config !== null && typeof config === "object" && CHAVE_DE_CONFIG in (config as Record<string, unknown>);
}

/**
 * Os agentes pedidos, lidos da organização de quem chama, com o motivo de
 * recusa de cada um. Lê, não grava: serve ao cartão (antes do clique) e à
 * execução (que confere de novo).
 */
export async function lerAgentesParaMaterial(
  db: SupabaseClient,
  orgId: string,
  ids: readonly string[],
): Promise<AgenteParaMaterial[]> {
  const unicos = [...new Set(ids)];
  if (unicos.length === 0) return [];
  const { data, error } = await db
    .from("ai_agents")
    .select("id, name, archived_at, config")
    .eq("organization_id", orgId)
    .in("id", unicos);
  if (error) throw new Error("falha_ao_ler_os_agentes");
  const porId = new Map(
    ((data ?? []) as { id: string; name: string | null; archived_at: string | null; config: unknown }[]).map((a) => [a.id, a]),
  );
  return unicos.map((id) => {
    const a = porId.get(id);
    if (!a) return { id, nome: "", recusa: "nao_encontrado" as const };
    const nome = a.name ?? "";
    if (a.archived_at) return { id, nome, recusa: "arquivado" as const };
    if (ehAgenteDaEquipePronta(a.config)) return { id, nome, recusa: "da_equipe_pronta" as const };
    return { id, nome, recusa: null };
  });
}

/**
 * Acrescenta `materialId` aos materiais do RASCUNHO do agente (criando o
 * rascunho a partir da versão vigente, se não houver). Nunca publica.
 */
export async function ligarMaterialAoRascunho(
  admin: SupabaseClient,
  args: { orgId: string; agentId: string; materialId: string; ator: AtorDaEdicao },
): Promise<ResultadoDaEdicao<{ version_number: number; criada: boolean; ja_estava: boolean }>> {
  const { orgId, agentId, materialId, ator } = args;

  const [agente] = await lerAgentesParaMaterial(admin, orgId, [agentId]);
  if (!agente || agente.recusa === "nao_encontrado") return { ok: false, error: "not_found" };
  if (agente.recusa === "arquivado") return { ok: false, error: "agent_archived" };
  if (agente.recusa === "da_equipe_pronta") return { ok: false, error: "agente_da_equipe_pronta" };

  const { data: ponteiro } = await admin
    .from("ai_agents")
    .select("published_version_id")
    .eq("organization_id", orgId)
    .eq("id", agentId)
    .maybeSingle();
  const { data: versoes } = await admin
    .from("ai_agent_versions")
    .select("id, version_number, status")
    .eq("organization_id", orgId)
    .eq("agent_id", agentId)
    .order("version_number", { ascending: false });
  const { base } = escolherVersoesDaTela(
    versoes ?? [],
    (ponteiro as { published_version_id?: string | null } | null)?.published_version_id ?? null,
  );
  if (!base) return { ok: false, error: "sem_versao" };

  const { data: linha } = await admin
    .from("ai_agent_versions")
    .select(VERSION_COLUMNS)
    .eq("organization_id", orgId)
    .eq("id", base.id)
    .maybeSingle();
  if (!linha) return { ok: false, error: "not_found" };
  const src = linha as unknown as LinhaDaVersao;
  const atuais = src.knowledge_source_ids ?? [];

  // Já está na versão de onde a edição parte (o rascunho vigente ou, sem ele,
  // a publicada): nada a gravar, e nenhum rascunho nasce à toa.
  if (atuais.includes(materialId)) {
    return { ok: true, data: { version_number: base.version_number, criada: false, ja_estava: true } };
  }
  const novos = [...atuais, materialId];
  if (novos.length > MAXIMO_DE_MATERIAIS_POR_AGENTE) return { ok: false, error: "materiais_demais" };

  const salvo = await salvarRascunhoDaVersao(admin, {
    orgId,
    agentId,
    payload: linhaDoRascunhoClonado({ ...src, knowledge_source_ids: novos }),
    ator,
  });
  if (!salvo.ok) return salvo;
  return { ok: true, data: { version_number: salvo.data.version_number, criada: salvo.data.criada, ja_estava: false } };
}
