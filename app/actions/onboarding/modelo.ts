"use server";

/**
 * Server Actions do passo "Qual é o seu negócio?" (Modelos prontos).
 *
 * A instalação em si é a rota de sempre (`/api/v1/pacotes-de-ramo/[ramo]/instalar`,
 * chamada pela tela do instalador). Aqui só se registra o passo: depois de
 * instalar, o estado diz qual modelo veio; se o modelo trouxe funil, o passo
 * "funil" também fica resolvido (origem "pacote"), porque o funil do segmento já
 * está montado. Pular grava `skipped` e o onboarding segue como sempre foi.
 */
import { getRequestPool } from "@/lib/agent-engine/db/request-pool";
import { audit } from "@/lib/audit";
import { ehRamo } from "@/lib/pacotes-de-ramo";
import { lerInstalacaoViva, lerItens } from "@/lib/pacotes-de-ramo/motor";
import { seguirNoRoteiro } from "./_seguir";
import { loadOnboardingState, OnboardingError, patchOnboardingState, requireOnboardingCtx } from "./_shared";

export async function marcarModeloInstalado(ramo: string): Promise<void> {
  const ctx = await requireOnboardingCtx();
  if (!ehRamo(ramo)) throw new OnboardingError("not_found", "Modelo desconhecido.");
  const pool = getRequestPool();
  // Só registra o que de fato está instalado nesta organização (filtro por org no registro).
  const instalacao = await lerInstalacaoViva(pool, ctx.orgId, ramo);
  if (!instalacao) throw new OnboardingError("not_found", "O modelo ainda não foi instalado.");
  const itens = await lerItens(pool, ctx.orgId, instalacao.id);
  const funil = [...itens.values()].find((i) => i.peca === "funis" && i.alvo_tabela === "crm_pipelines" && i.alvo_id);
  const { state } = await loadOnboardingState(ctx.orgId);
  await patchOnboardingState(ctx.orgId, {
    modelo: { ramo, instalado: true },
    // Funil montado ou confirmado antes não é sobrescrito.
    ...(funil && !state.funil ? { funil: { pipeline_id: funil.alvo_id ?? undefined, origem: "pacote" as const } } : {}),
  });
  await audit({
    action: "onboarding.modelo_instalado",
    actorUserId: ctx.userId,
    organizationId: ctx.orgId,
    resourceType: "pacote_instalacao",
    resourceId: instalacao.id,
    metadata: { ramo, versao: instalacao.versao },
  });
  return seguirNoRoteiro(ctx.orgId);
}

/** "Pular, monto do zero" ou "Outro tipo de negócio". */
export async function pularModelo(motivo: "pular" | "outro"): Promise<void> {
  const ctx = await requireOnboardingCtx();
  await patchOnboardingState(ctx.orgId, { modelo: { skipped: true } });
  await audit({
    action: "onboarding.modelo_pulado",
    actorUserId: ctx.userId,
    organizationId: ctx.orgId,
    metadata: { motivo: motivo === "outro" ? "outro" : "pular" },
  });
  return seguirNoRoteiro(ctx.orgId);
}
