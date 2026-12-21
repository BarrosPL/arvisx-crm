import { requireSupportWrite } from "@/lib/impersonate/support";
/**
 * PATCH /api/v1/attendants/availability/[user_id] — grava disponibilidade.
 *
 * Autz (spec 13 §5): o PRÓPRIO atendente muda a sua; manager+ muda de qualquer
 * membro da org. requireRole("agent") + checagem (user_id == auth.uid() OR
 * role>=manager). A RLS de attendant_availability (own OR manager) é backstop.
 *
 * Persistência do <AttendantStatusToggle> (spec 04 §8). A chave diz a INTENÇÃO
 * de quem atende ("estou de plantão"), e nada a desliga por conta própria: o
 * cron `attendant-heartbeat`, que marcava offline quem não pingasse em 15 min,
 * saiu no #720 — ele desligava justamente quem tinha acabado de se declarar
 * disponível. Quem limita o plantão passou a ser a jornada publicada, avaliada
 * na hora da pergunta (`estaDePlantao` em lib/routing/eligibility.ts); sem
 * jornada, a chave vale 24 horas.
 *
 * org_id de fonte confiável (activeOrg do cookie), NUNCA do body. Upsert por
 * unique(organization_id, user_id).
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import { ok, fail } from "@/lib/api/wrappers";
import { ApiError } from "@/lib/api/types";
import { requireRole } from "@/lib/auth/require-role";
import { roleAtLeast } from "@/lib/auth/types";
import { availabilityPatchSchema, validateRequest } from "@/lib/schemas";
import { gravarDisponibilidade } from "@/lib/routing/gravar-disponibilidade";
import { createClient } from "@/lib/supabase/server";
import { traduzir } from "@/lib/i18n/dicionario";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ user_id: string }> },
): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const { user_id: targetUserId } = await ctx.params;

  const authz = await requireRole("agent", { requestId, resource: "attendant_availability" });
  if (!authz.ok) return authz.response;
  const t = (texto: string) => traduzir(texto, authz.user.idioma);
  const { user: authUser, org: activeOrg } = authz;

  const isSelf = targetUserId === authUser.id;
  const isManager = roleAtLeast(activeOrg.role, "manager");
  if (!isSelf && !isManager) {
    return fail(
      "forbidden_role",
      t("Só o próprio atendente ou um manager pode alterar esta disponibilidade."),
      403,
      { requestId },
    );
  }

  let input;
  try {
    input = await validateRequest(availabilityPatchSchema, req);
  } catch (err) {
    if (err instanceof ApiError) {
      return fail(err.code, err.message, err.status, {
        details: err.details as Record<string, unknown> | undefined,
        requestId,
      });
    }
    throw err;
  }

  // A escrita (membro da org, upsert pela sessão, auditoria) mora em
  // `lib/routing/gravar-disponibilidade.ts`: o Vix (`agenda_horarios_definir`)
  // grava pelo MESMO caminho. O "por que não há mais `last_heartbeat_at`": a
  // coluna registrava o CLIQUE na chave, nunca um sinal de vida, e ficou sem
  // escrita de propósito (ver o PR do plantão).
  const r = await gravarDisponibilidade(
    await createClient(),
    { organizationId: activeOrg.orgId, autorId: authUser.id, alvoId: targetUserId, requestId, t },
    input,
  );
  if (!r.ok) return fail(r.code, r.message, r.status, { requestId });
  return ok(r.data, { requestId });
}
