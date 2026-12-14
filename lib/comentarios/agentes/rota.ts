/**
 * A porta comum das rotas da tela do agente de comentários
 * (`/api/v1/ai/agents/:id/comentarios/**`). Cada rota chama, ela mesma e nesta
 * ordem, `requireSupportWrite()` (suporte temporário não escreve) e
 * `resolveAuthDual(req, opcoesDaPorta(requestId))` (papel admin, seção 8 da spec:
 * só o administrador cria, edita, publica e pausa; organização da sessão ou do
 * token, nunca do corpo). As duas chamadas ficam no arquivo da rota de propósito:
 * as cercas `suporte-cobertura-de-efeitos` e `telas-do-plano-cercas` leem o texto
 * da rota. Esta porta faz o resto: teto de escrita do token e a prova de que o
 * agente é um agente de comentários desta organização, não arquivado.
 */
import { type AuthDual, type AuthDualOptions, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { fail } from "@/lib/api/wrappers";
import { traduzir } from "@/lib/i18n/dicionario";
import { IDIOMA_PADRAO } from "@/lib/i18n/idiomas";
import { createAdminClient } from "@/lib/supabase/admin";

import { agenteDeComentariosDaOrg } from "./servidor";

export const UUID_RX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PortaAberta {
  ok: true;
  requestId: string;
  organizationId: string;
  actorUserId: string | null;
  apiTokenId: string | null;
  admin: ReturnType<typeof createAdminClient>;
  agente: { id: string; name: string };
  t: (texto: string) => string;
}

/** As opções de `resolveAuthDual` iguais para todas as rotas da tela do agente. */
export function opcoesDaPorta(requestId: string): AuthDualOptions {
  return {
    requestId,
    resource: "ai_agents",
    role: "admin",
    scope: "config:write",
    tokenRole: "admin",
  };
}

export async function abrirPortaDoAgente(
  authz: Extract<AuthDual, { ok: true }>,
  agentId: string,
  teto: string,
  requestId: string,
): Promise<PortaAberta | { ok: false; response: Response }> {
  if (!UUID_RX.test(agentId)) {
    return { ok: false, response: fail("invalid_request", "id inválido.", 400, { requestId }) };
  }
  const limite = await tetoDeEscritaDoToken(authz, teto, requestId);
  if (limite) return { ok: false, response: limite };
  const t = (texto: string) => traduzir(texto, authz.idioma ?? IDIOMA_PADRAO);
  const admin = createAdminClient();
  const agente = await agenteDeComentariosDaOrg(admin, authz.organizationId, agentId);
  if (!agente) {
    return {
      ok: false,
      response: fail("not_found", t("Agente de comentários não encontrado."), 404, { requestId }),
    };
  }
  return {
    ok: true,
    requestId,
    organizationId: authz.organizationId,
    actorUserId: authz.actor.type === "user" ? authz.actor.id : null,
    apiTokenId: authz.apiTokenId ?? null,
    admin,
    agente,
    t,
  };
}
