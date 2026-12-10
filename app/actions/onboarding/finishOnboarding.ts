"use server";

/**
 * Server Action: finalize onboarding — stamps `onboarded_at`, audits, and
 * emits the `tenant.onboarded` domain event. Idempotent: only fires the
 * event the first time `onboarded_at` flips from NULL.
 */
import { redirect } from "next/navigation";

import { createAdminClient } from "@/lib/supabase/admin";
import { marcarOnboardingConcluido } from "@/lib/onboarding/concluir";
import { requireOnboardingCtx, OnboardingError } from "./_shared";

export type FinishOnboardingResult =
  | { ok: true; alreadyOnboarded: boolean }
  | { ok: false; error: "auth_required" | "no_active_org" | "db_error"; details?: unknown };

export async function finishOnboarding(): Promise<FinishOnboardingResult> {
  const resultado = await concluirOnboarding();
  if (!resultado.ok) return resultado;
  redirect("/app/inbox");
}

/**
 * A conclusão SEM o redirecionamento — o que o guia de dentro do CRM chama
 * (roteiro guiado, ArvisX).
 *
 * O guia já está em `/app`, e o `redirect` da action para dentro do mesmo layout
 * não refaz o layout: o painel continuava na tela com a empresa já concluída no
 * banco (medido pela tela, três vezes). Ele chama esta função, recebe a
 * resposta e recarrega a página por conta própria.
 */
export async function concluirOnboarding(): Promise<FinishOnboardingResult> {
  let ctx;
  try {
    ctx = await requireOnboardingCtx();
  } catch (err) {
    if (err instanceof OnboardingError) return { ok: false, error: err.code as never };
    throw err;
  }

  const resultado = await marcarOnboardingConcluido(createAdminClient(), ctx.orgId, ctx.userId, "wizard");
  if (!resultado.ok) return { ok: false, error: "db_error", details: resultado.erro };
  const alreadyOnboarded = resultado.jaConcluido;

  return { ok: true, alreadyOnboarded };
}
