/**
 * GET /api/v1/assistente/resumo — o resumo do dia do Vix para quem está logado:
 * os números do papel da pessoa e por onde começar (`lib/assistente/resumo-do-dia.ts`).
 *
 * Só leitura, escopo da organização da sessão (nunca do pedido). Com o Vix
 * desligado responde `ligado: false`, como o `/estado`.
 */
import { randomUUID } from "node:crypto";

import { fail, ok } from "@/lib/api/wrappers";
import { estadoDoVix } from "@/lib/assistente/disponibilidade";
import { lerResumoDoDia } from "@/lib/assistente/resumo-do-dia";
import { requireRole } from "@/lib/auth/require-role";
import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("viewer", { requestId, resource: "assistente" });
  if (!authz.ok) return authz.response;

  const admin = createAdminClient();
  const estado = await estadoDoVix(admin, authz.org.orgId);
  if (!estado.ligado) return ok({ ligado: false }, { requestId });

  try {
    const resumo = await lerResumoDoDia(admin, { orgId: authz.org.orgId, userId: authz.user.id, role: authz.org.role });
    return ok({ ligado: true, ...resumo }, { requestId });
  } catch (erro) {
    logger.warn("assistente: o resumo do dia falhou", {
      requestId,
      erro: erro instanceof Error ? erro.message : String(erro),
    });
    return fail("internal_error", "Não foi possível montar o resumo agora.", 500, { requestId });
  }
}
