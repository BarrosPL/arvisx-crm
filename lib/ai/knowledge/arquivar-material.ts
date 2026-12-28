/**
 * ARQUIVAR UM MATERIAL DE CONHECIMENTO — um caminho só para a tela e o Vix.
 *
 * Saiu do `DELETE /api/v1/ai/knowledge/sources/[id]` sem mudar a régua: o
 * material é da organização de quem chama (filtro explícito, a chave de serviço
 * não tem RLS), `status` e `is_active` mudam JUNTOS (a constraint
 * `ai_knowledge_sources_arquivada_nao_e_ativa` recusa arquivar pela metade; o
 * motivo está na rota) e a trilha grava `ai.knowledge_source_archived`.
 *
 * Quem chama decide o PAPEL (gerente) e entrega a organização já resolvida da
 * sessão ou do token; este código nunca a lê de entrada.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { audit } from "@/lib/audit";

export type ResultadoDoArquivamento = { ok: true } | { ok: false; motivo: "nao_encontrado" | "falha_ao_ler" | "falha_ao_arquivar" };

export async function arquivarMaterial(
  admin: SupabaseClient,
  args: {
    orgId: string;
    sourceId: string;
    actorUserId: string | null;
    apiTokenId: string | null;
    requestId: string;
    /** De onde veio o pedido, só para a trilha (a tela não manda; o Vix manda "assistente"). */
    via?: string;
  },
): Promise<ResultadoDoArquivamento> {
  const { data: existente, error: erroDaLeitura } = await admin
    .from("ai_knowledge_sources")
    .select("id")
    .eq("id", args.sourceId)
    .eq("organization_id", args.orgId)
    .maybeSingle();
  if (erroDaLeitura) return { ok: false, motivo: "falha_ao_ler" };
  if (!existente) return { ok: false, motivo: "nao_encontrado" };

  const { error } = await admin
    .from("ai_knowledge_sources")
    .update({ status: "archived", is_active: false })
    .eq("id", args.sourceId)
    .eq("organization_id", args.orgId);
  if (error) return { ok: false, motivo: "falha_ao_arquivar" };

  // Arquivar tira o material do que o agente responde: "quem arquivou o FAQ de
  // trocas, e quando" só tem resposta aqui.
  void audit({
    action: "ai.knowledge_source_archived",
    actorUserId: args.actorUserId,
    actorApiTokenId: args.apiTokenId,
    organizationId: args.orgId,
    resourceType: "ai_knowledge_source",
    resourceId: args.sourceId,
    requestId: args.requestId,
    ...(args.via ? { metadata: { via: args.via } } : {}),
  });
  return { ok: true };
}
