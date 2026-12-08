/**
 * CONCLUIR O ONBOARDING — o carimbo `onboarded_at`, o evento e a auditoria.
 *
 * Mora aqui, fora da action, porque são dois os que concluem: o wizard e o guia
 * (`concluirOnboarding`, pela tela) e o Vix, quando a implantação que ele conduz
 * fecha os passos obrigatórios (`GET /api/v1/assistente/estado`). Com o Vix
 * ligado o guia não aparece (`guiaCedeAoVix`), e ninguém mais carimbava: a
 * empresa ficava "em onboarding" para sempre, o layout lia o roteiro a cada tela
 * e a métrica de onboarding concluído do painel da plataforma nunca contava essas contas.
 *
 * Idempotente: só a virada de NULL para data emite evento e auditoria, e o
 * `update ... is null` garante que duas chamadas ao mesmo tempo viram uma só.
 */
import type { createAdminClient } from "@/lib/supabase/admin";

import { audit } from "@/lib/audit";

/**
 * Quem fechou: o wizard/guia (`wizard`), a rota do painel do Vix (`vix`) ou o
 * layout do CRM, quando a pessoa montou tudo pelas telas sem abrir o painel (`tela`).
 */
export type OrigemDaConclusao = "wizard" | "vix" | "tela";

export type ResultadoDaConclusao =
  | { ok: true; jaConcluido: boolean }
  | { ok: false; erro: string };

export async function marcarOnboardingConcluido(
  admin: ReturnType<typeof createAdminClient>,
  orgId: string,
  userId: string,
  origem: OrigemDaConclusao,
): Promise<ResultadoDaConclusao> {
  const { data: virou, error } = await admin
    .from("organizations")
    .update({ onboarded_at: new Date().toISOString() })
    .eq("id", orgId)
    .is("onboarded_at", null)
    .select("id");
  if (error) return { ok: false, erro: error.message };
  if (!virou || virou.length === 0) return { ok: true, jaConcluido: true };

  await admin.from("event_log").insert({
    organization_id: orgId,
    event_type: "tenant.onboarded",
    // NOT NULL sem default — ver `tests/unit/evento-de-publicacao-tem-dono.test.ts`.
    entity_kind: "organization",
    payload: { completed_by: userId, origem },
  });
  await audit({ action: "onboarding.completed", actorUserId: userId, organizationId: orgId });
  await audit({ action: "tenant.onboarded", actorUserId: userId, organizationId: orgId });
  return { ok: true, jaConcluido: false };
}
