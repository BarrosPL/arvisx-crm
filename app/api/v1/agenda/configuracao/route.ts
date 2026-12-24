import { requireSupportWrite } from "@/lib/impersonate/support";
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";
import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { requireRole } from "@/lib/auth/require-role";
import { createClient } from "@/lib/supabase/server";
import { agendaSettingsSchema, agendaSettingsWriteSchema } from "@/lib/schemas/settings";
import { ok, fail } from "@/lib/api/wrappers";
import { gravarPrazosDaAgenda } from "@/lib/agenda/prazos";

export async function GET(req: NextRequest) {
  const requestId = randomUUID();
  const authz = await resolveAuthDual(req, { requestId, resource: "agenda", role: "viewer", scope: "mcp:read" });
  if (!authz.ok) return authz.response;
  const teto = await tetoDeEscritaDoToken(authz, "agenda_configuracao", requestId); if (teto) return teto;
  const { data, error } = await authz.supabase
    .from("organizations")
    .select("settings")
    .eq("id", authz.organizationId)
    .single();
  if (error)
    return fail("internal_error", "Não foi possível carregar os prazos.", 500, { requestId });
  return ok(agendaSettingsSchema.parse(data.settings?.agenda), { requestId });
}
export async function PATCH(req: Request) {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;
  const requestId = randomUUID();
  const auth = await requireRole("manager", { requestId, resource: "agenda" });
  if (!auth.ok) return auth.response;
  const parsed = agendaSettingsWriteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return fail("validation_failed", "Confira os prazos de confirmação e proteção.", 422, {
      requestId,
    });
  // A escrita (função do banco pela sessão + auditoria) mora em `lib/agenda/prazos.ts`:
  // o Vix (`agenda_prazos_alterar`) grava pelo MESMO caminho.
  const r = await gravarPrazosDaAgenda(
    await createClient(),
    { organizationId: auth.org.orgId, userId: auth.user.id, requestId },
    parsed.data,
  );
  if (!r.ok) return fail(r.code, r.message, r.status, { requestId });
  return ok(r.data, { requestId });
}
