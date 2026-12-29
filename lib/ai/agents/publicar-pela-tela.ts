/**
 * PUBLICAR UMA VERSÃO DE AGENTE — a escrita de `POST /api/v1/ai/agents/:id/publish`,
 * aqui para a rota e o Vix (`agente_publicar`) publicarem do MESMO jeito:
 * confere que a versão é deste agente e desta organização, que os `tool_ids`
 * existem no catálogo MCP de agora, chama `publishAgentVersion` (a troca
 * atômica em `fn_publish_ai_agent_version`, que valida credencial, canal,
 * modelo e ferramentas), grava `event_log` e auditoria.
 *
 * O cliente é o de SERVIÇO (a rota sempre publicou com ele), com a organização
 * de fonte confiável em cada filtro. Quem pode publicar (admin) é decidido por
 * quem chama.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { publishAgentVersion } from "@/lib/ai/agents/publish";
import { PUBLISH_ERROR_CODES } from "@/lib/ai/agents/validation";
import { audit } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { toolIdAceito } from "@/lib/mcp/servidor-externo/ids";
import { VALID_TOOL_IDS } from "@/lib/mcp/tools";

const VALID_TOOL_IDS_RUNTIME = new Set<string>(VALID_TOOL_IDS as readonly string[]);

/** Catálogo compilado + ferramenta remota escolhida (item 6) — ver `toolIdAceito`. */
const toolIdValido = (t: string) => toolIdAceito(t, VALID_TOOL_IDS_RUNTIME);

export interface QuemPublica {
  organizationId: string;
  actorUserId: string | null;
  apiTokenId?: string | null;
  requestId: string;
  t?: (texto: string) => string;
}

export interface Publicado {
  agent_id: string;
  version_id: string;
  previous_version_id: string | null;
  published_at: string;
}

export type ResultadoDaPublicacao =
  | { ok: true; data: Publicado }
  | { ok: false; code: string; status: 404 | 422 | 500; message: string; details?: Record<string, unknown> };

export async function publicarVersaoDoAgente(
  admin: SupabaseClient,
  quem: QuemPublica,
  agentId: string,
  versionId: string,
): Promise<ResultadoDaPublicacao> {
  const t = quem.t ?? ((texto: string) => texto);
  const { organizationId, requestId } = quem;

  // Pre-flight: tool_ids do target version são válidos no catálogo MCP atual?
  // (catálogo evolui — validar à hora do publish, fora da transação SQL.)
  const { data: targetV, error: erroDaLeitura } = await admin
    .from("ai_agent_versions")
    .select("id, agent_id, organization_id, tool_ids, status")
    .eq("id", versionId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  // Upstream 1.17x: leitura que não respondeu não é "versão não encontrada":
  // sai como falha interna, e a causa fica no log com o `request_id` do pedido.
  if (erroDaLeitura) {
    logger.error("[ai_agents/publish] a leitura da versão não concluiu", {
      organization_id: organizationId,
      agent_id: agentId,
      version_id: versionId,
      request_id: requestId,
      error: (erroDaLeitura.message ?? "sem detalhe").slice(0, 500),
      ...(erroDaLeitura.code ? { code: erroDaLeitura.code } : {}),
    });
    return { ok: false, code: "internal_error", status: 500, message: t("Erro ao publicar.") };
  }

  if (!targetV || targetV.agent_id !== agentId) {
    return { ok: false, code: "version_not_found", status: 404, message: t("Version não encontrada.") };
  }

  const tools = (targetV.tool_ids ?? []) as string[];
  const invalid = tools.filter((id) => !toolIdValido(id));
  if (invalid.length > 0) {
    return {
      ok: false,
      code: "tool_id_invalid",
      status: 422,
      message: t("tool_ids contém ids inexistentes no catálogo MCP."),
      details: { invalid },
    };
  }

  const result = await publishAgentVersion(admin, {
    orgId: organizationId,
    agentId,
    versionId,
    // #2156: com quem/publicação a chave por assunto jurídico muda vira
    // `ai_agent.legal_handoff_changed` com ator e requestId preenchidos.
    quemPublicou: { actorUserId: quem.actorUserId, actorApiTokenId: quem.apiTokenId ?? null, requestId },
  });

  if (!result.ok) {
    if (PUBLISH_ERROR_CODES.has(result.code as string)) {
      const status = result.code === "agent_not_found" || result.code === "version_not_found" ? 404 : 422;
      return { ok: false, code: result.code as string, status, message: t("Validação de publish falhou.") };
    }
    return { ok: false, code: "internal_error", status: 500, message: "Erro ao publicar." };
  }

  // event_log + audit fire-and-forget.
  void admin
    .from("event_log")
    .insert({
      organization_id: organizationId,
      event_type: "ai_agent.published",
      // NOT NULL sem default — ver `tests/unit/evento-de-publicacao-tem-dono.test.ts`.
      entity_kind: "ai_agent",
      payload: {
        agent_id: result.agent_id,
        version_id: result.version_id,
        previous_version_id: result.previous_version_id,
        published_at: result.published_at,
      },
    })
    .then(({ error }) => {
      if (error) console.error("[ai_agents/publish] event_log error", error.message);
    });

  void audit({
    action: "ai_agent.published",
    actorUserId: quem.actorUserId,
    actorApiTokenId: quem.apiTokenId ?? null,
    organizationId,
    resourceType: "ai_agent",
    resourceId: agentId,
    requestId,
    metadata: {
      version_id: result.version_id,
      previous_version_id: result.previous_version_id,
    },
  });

  return {
    ok: true,
    data: {
      agent_id: result.agent_id,
      version_id: result.version_id,
      previous_version_id: result.previous_version_id,
      published_at: result.published_at,
    } as Publicado,
  };
}
