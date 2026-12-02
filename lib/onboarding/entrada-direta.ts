/**
 * A ENTRADA DIRETA — quem aceitou os Termos no cadastro não passa pelo formulário
 * de boas-vindas do wizard.
 *
 * O formulário de `/onboarding/welcome` repetia o que o cadastro já tinha (nome da
 * empresa, fuso) e acrescentava um único dado jurídico: o aceite dos Termos. Esse
 * aceite agora é um campo obrigatório do próprio `/signup`; aqui ele é gravado no
 * MESMO lugar de antes (`onboarding_state.welcome.accepted_at`), para que toda
 * leitura que já existe continue provando o aceite.
 *
 * Isto NÃO conclui o onboarding: `onboarded_at` continua nulo, então a métrica de
 * "onboarding concluído" do painel de administração segue significando o que
 * significa. Quem esconde o guia de montagem quando o Vix conduz é o próprio guia
 * (`guiaCedeAoVix`), sem tocar em estado nenhum.
 *
 * Falha FECHADA para o caminho antigo: qualquer erro aqui devolve `false` e a
 * pessoa cai no formulário de boas-vindas, como antes.
 */
import { audit } from "@/lib/audit";
import { logger } from "@/lib/logger";
import type { createAdminClient } from "@/lib/supabase/admin";
import { onboardingGuiadoLigado } from "@/lib/onboarding/guia";

/** O carimbo do aceite que `signUp` grava no `user_metadata`. */
export const CHAVE_ACEITE_DOS_TERMOS = "terms_accepted_at";

export interface EntradaDireta {
  organizationId: string;
  userId: string;
  /** `user_metadata.terms_accepted_at`: só vale se for uma data ISO legível. */
  aceitoEm: unknown;
  nomeDaEmpresa: string;
  fuso: string;
}

/** O carimbo é do servidor, mas o metadado é do usuário até provar o contrário. */
export function aceiteValido(valor: unknown, agora = Date.now()): string | null {
  if (typeof valor !== "string") return null;
  const t = Date.parse(valor);
  if (!Number.isFinite(t) || t > agora + 60_000) return null;
  return new Date(t).toISOString();
}

/** @returns `true` quando as boas-vindas ficaram gravadas e a pessoa pode entrar no CRM. */
export async function prepararEntradaDireta(
  admin: ReturnType<typeof createAdminClient>,
  e: EntradaDireta,
): Promise<boolean> {
  const aceitoEm = aceiteValido(e.aceitoEm);
  if (!aceitoEm || !onboardingGuiadoLigado()) return false;

  try {
    const { data, error } = await admin
      .from("organizations")
      .update({
        onboarding_state: {
          welcome: {
            accepted_at: aceitoEm,
            timezone: e.fuso,
            display_name: e.nomeDaEmpresa,
          },
        },
      })
      .eq("id", e.organizationId)
      .is("onboarded_at", null)
      .select("id");
    if (error) throw new Error(error.message);
    // PostgREST devolve sucesso com ZERO linhas quando nada casou: aí nada foi gravado.
    if (!Array.isArray(data) || data.length === 0) throw new Error("nenhuma_linha_gravada");

    await audit({
      action: "onboarding.welcome_completed",
      actorUserId: e.userId,
      organizationId: e.organizationId,
      resourceType: "organization",
      resourceId: e.organizationId,
      metadata: { display_name: e.nomeDaEmpresa, timezone: e.fuso, via: "cadastro" },
    });
    return true;
  } catch (erro) {
    logger.warn("onboarding: entrada direta falhou — a pessoa cai nas boas-vindas", {
      organization_id: e.organizationId,
      erro: erro instanceof Error ? erro.message : String(erro),
    });
    return false;
  }
}
