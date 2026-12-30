"use server";

/**
 * O PASSO "ONDE ELE ORGANIZA": pedir o quadro à IA e gravá-lo.
 *
 * Duas metades, e a separação é deliberada: `dadosDoPasso` só LÊ (chama a IA no
 * render e devolve a proposta para a tela mostrar) e `aplicarQuadro` só ESCREVE
 * (grava o que a pessoa aprovou). Fazer as duas num clique economizaria uma tela
 * e trocaria o quadro do dono por um texto que ele nunca viu.
 */
import { seguirNoRoteiro } from "./_seguir";

import { rascunhoDeQuadro } from "@/lib/assistente-gerencial/configurar-funil";
import { audit } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { gravarQuadroAprovado } from "@/lib/onboarding/aplicar-quadro";
import { normalizarProposta, validarProposta, type PropostaDeFunil } from "@/lib/onboarding/proposta-de-funil";
import { carregarQuadroAtual } from "@/lib/onboarding/quadro-do-passo";
import { requireOnboardingCtx, loadOnboardingState, patchOnboardingState, recusaEmTexto, OnboardingError } from "./_shared";

/**
 * ⚠️ O lado da LEITURA deste passo NÃO mora aqui. Todo export de módulo
 * `"use server"` é endpoint, e `dadosDoPasso` recebe o `orgId` do chamador e usa
 * service-role — função assim não mora aqui. Ela vive em
 * `lib/onboarding/quadro-do-passo.ts`, chamada pelo SERVIDOR no render com a
 * organização da sessão. Aqui fica só o que ESCREVE.
 */
export type { DadosDoPasso, QuadroAtual } from "@/lib/onboarding/quadro-do-passo";

export type ResultadoDoQuadro =
  | { ok: true }
  | {
      ok: false;
      /**
       * Em português e já explicado — as recusas da função do banco são estados
       * NORMAIS do produto (funil com negócio, etapa usada por webhook), não
       * erros, e a pessoa precisa entender o que fazer.
       */
      erro: string;
    };

/**
 * Grava o quadro que a pessoa aprovou na tela.
 *
 * A proposta viaja da tela de volta para cá porque ela é EDITÁVEL: o que se
 * grava é o que a pessoa está vendo, não o que a IA propôs. Regerar aqui
 * entregaria um quadro diferente do aprovado — e num modelo com temperatura,
 * diferente a cada clique.
 */
export async function aplicarQuadro(formData: FormData): Promise<ResultadoDoQuadro> {
  const quadroDaAba = formData.get("quadro_da_aba");
  let ctx;
  try {
    ctx = await requireOnboardingCtx();
    const orgDaAba = formData.get("organizacao_da_aba");
    const usuarioDaAba = formData.get("usuario_da_aba");
    if (quadroDaAba !== null || orgDaAba !== null || usuarioDaAba !== null) {
      if (orgDaAba !== ctx.orgId || usuarioDaAba !== ctx.userId || typeof quadroDaAba !== "string")
        return { ok: false, erro: "A organização mudou. Reabra a tela." };
      if ((await loadOnboardingState(ctx.orgId)).onboardedAt)
        return { ok: false, erro: "O primeiro acesso já foi concluído. Abra o funil no CRM." };
    }
  } catch (err) {
    if (err instanceof OnboardingError) return { ok: false, erro: recusaEmTexto(err, "Sua sessão expirou. Entre de novo.") };
    throw err;
  }

  let bruta: unknown;
  try {
    bruta = JSON.parse(String(formData.get("quadro") ?? "null"));
  } catch {
    return { ok: false, erro: "Não consegui ler o quadro. Recarregue a página e tente de novo." };
  }

  // Revalida do lado de cá: o que chega de um formulário é entrada externa,
  // mesmo tendo saído daqui há dois minutos.
  const proposta: PropostaDeFunil = normalizarProposta(
    (bruta ?? {}) as { nome?: unknown; etapas?: unknown },
  );
  if (quadroDaAba !== null) {
    const enviado = rascunhoDeQuadro.safeParse(bruta);
    if (!enviado.success || proposta.etapas.length !== enviado.data.etapas.length)
      return { ok: false, erro: "Dê a cada coluna um nome diferente." };
  }
  const veredito = validarProposta(proposta);
  if (!veredito.ok) return { ok: false, erro: veredito.erros.join(" ") };

  // O alvo vem da sessão. A cópia da aba serve apenas para recusar um quadro que mudou.
  if (quadroDaAba !== null) {
    const atual = await carregarQuadroAtual(createAdminClient(), ctx.orgId);
    if (!atual) return { ok: false, erro: "Não encontrei o quadro desta empresa." };
    if (quadroDaAba !== JSON.stringify(atual))
      return { ok: false, erro: "O quadro mudou. Reabra o passo antes de confirmar." };
  }
  const origem = String(formData.get("origem") ?? "pacote") === "ia" ? "ia" : "pacote";
  // A gravação e o registro do passo são os mesmos do Vix (`lib/onboarding/aplicar-quadro.ts`).
  const gravado = await gravarQuadroAprovado(createAdminClient(), { orgId: ctx.orgId, proposta, origem });
  if (!gravado.ok) return { ok: false, erro: gravado.erro };

  await audit({
    action: "onboarding.quadro_montado",
    actorUserId: ctx.userId,
    organizationId: ctx.orgId,
    resourceType: "crm_pipeline",
    resourceId: gravado.pipelineId,
    metadata: { origem, etapas: gravado.etapas, nome: proposta.nome },
  });

  return seguirNoRoteiro(ctx.orgId);
}

export async function pularQuadro(): Promise<void> {
  const ctx = await requireOnboardingCtx();
  await patchOnboardingState(ctx.orgId, { funil: { skipped: true } });
  // Pular também é decisão, e é a que deixa o quadro de e-commerce de pé numa
  // clínica: sem registro, ninguém consegue explicar depois por que aquele
  // tenant tem "Carrinho abandonado" no quadro.
  await audit({
    action: "onboarding.quadro_pulado",
    actorUserId: ctx.userId,
    organizationId: ctx.orgId,
    resourceType: "organization",
    resourceId: ctx.orgId,
  });
  return seguirNoRoteiro(ctx.orgId);
}
