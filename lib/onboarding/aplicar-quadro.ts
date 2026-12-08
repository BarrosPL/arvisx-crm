/**
 * GRAVAR O QUADRO DE CLIENTES APROVADO — uma gravação só para o wizard e para o Vix.
 *
 * Era o miolo da action `aplicarQuadro` (`app/actions/onboarding/montarQuadro.ts`).
 * Saiu para cá quando o Vix passou a montar o funil pela conversa
 * (`lib/assistente/capacidades/funil.ts`): os dois gravam pela MESMA função do
 * banco (`fn_aplicar_quadro_do_onboarding`), com o mesmo slug sem colisão, as
 * mesmas recusas explicadas e o mesmo registro do passo em
 * `organizations.onboarding_state.funil`. Quem chama resolve a sessão e audita.
 *
 * Recebe a proposta já normalizada e validada (`lib/onboarding/proposta-de-funil.ts`).
 */
import type { createAdminClient } from "@/lib/supabase/admin";

import { invalidarOrg } from "@/lib/auth/cache-curto";
import { slugDeNome } from "@/lib/leads/stage-editing";
import { etapasParaGravar, type PropostaDeFunil } from "@/lib/onboarding/proposta-de-funil";
import type { OnboardingState } from "@/lib/schemas/onboarding";

type Admin = ReturnType<typeof createAdminClient>;

/** Quem montou: a sugestão da IA ou um pacote na tela do wizard/guia, ou o Vix pela conversa. */
export type OrigemDoQuadro = "ia" | "pacote" | "vix";

/** O funil padrão de hoje e as colunas vivas, na ordem do quadro. */
export interface QuadroAtual {
  pipelineId: string;
  nome: string;
  colunas: string[];
}

export async function carregarQuadroAtual(admin: Admin, orgId: string): Promise<QuadroAtual | null> {
  const { data: funil } = await admin
    .from("crm_pipelines")
    .select("id, name")
    .eq("organization_id", orgId)
    .eq("is_default", true)
    .eq("is_archived", false)
    .maybeSingle();
  if (!funil) return null;

  const { data: etapas } = await admin
    .from("crm_stages")
    .select("name, position")
    .eq("organization_id", orgId)
    .eq("pipeline_id", funil.id)
    .eq("is_archived", false)
    .order("position");

  return {
    pipelineId: funil.id as string,
    nome: String(funil.name ?? ""),
    colunas: (etapas ?? []).map((e) => String(e.name ?? "")),
  };
}

export type ResultadoDaGravacao =
  | { ok: true; pipelineId: string; etapas: number }
  | {
      ok: false;
      /** Em português e já explicado: as recusas do banco são estados normais do produto. */
      erro: string;
      /** O motivo cru da função do banco, quando houve (para auditoria e para o Vix). */
      motivo?: string;
      /** O passo foi gravado, só o registro no estado do onboarding falhou. */
      quadroGravado?: boolean;
    };

/** As recusas da função do banco, ditas para quem não sabe o que é uma FK. */
export function explicarRecusa(motivo: string | undefined, quantos: number | undefined): string {
  switch (motivo) {
    case "funil_com_negocios":
      return (
        `Este quadro já tem ${quantos ?? "alguns"} cliente(s) dentro, então trocar as colunas agora ` +
        `deixaria eles sem lugar. Você pode ajustar as colunas depois, em CRM › Ver tudo em CRM › Etapas do funil.`
      );
    case "etapa_em_uso_por_webhook":
      return (
        "Uma das colunas atuais está sendo usada por uma integração que traz clientes de fora. " +
        "Trocar o quadro desligaria essa integração, então preferi não mexer — ajuste em CRM › Ver tudo em CRM › Etapas do funil."
      );
    case "funil_nao_encontrado":
      return "Não encontrei o quadro desta empresa. Recarregue a página.";
    default:
      return "Não consegui montar o quadro agora. Você pode fazer isso depois em CRM › Ver tudo em CRM › Etapas do funil.";
  }
}

/**
 * Grava a proposta no funil padrão e registra o passo `funil` do onboarding.
 * Nunca audita: quem chama sabe quem é o ator e a origem.
 */
export async function gravarQuadroAprovado(
  admin: Admin,
  e: { orgId: string; proposta: PropostaDeFunil; origem: OrigemDoQuadro },
): Promise<ResultadoDaGravacao> {
  const atual = await carregarQuadroAtual(admin, e.orgId);
  if (!atual) return { ok: false, erro: "Não encontrei o quadro desta empresa.", motivo: "funil_nao_encontrado" };

  // "O funil de hoje está bom": as mesmas etapas, na mesma ordem, só REGISTRAM o
  // passo. Regravar passaria pela troca de etapas do banco, que recusa funil com
  // clientes dentro, e o passo obrigatório `funil` nunca fecharia para quem já usa o quadro.
  if (!mesmasEtapas(atual, e.proposta)) {
    const r = await trocarEtapas(admin, e.orgId, atual, e.proposta);
    if (r) return r;
  }

  return registrarPasso(admin, e.orgId, atual.pipelineId, e.origem, e.proposta.etapas.length);
}

/** As etapas propostas são as de hoje, na mesma ordem (sem diferença de caixa nem de espaço)? */
export function mesmasEtapas(atual: QuadroAtual, proposta: PropostaDeFunil): boolean {
  const norm = (s: string) => s.trim().toLocaleLowerCase("pt-BR");
  return (
    atual.colunas.length === proposta.etapas.length &&
    atual.colunas.every((c, i) => norm(c) === norm(proposta.etapas[i]!.nome))
  );
}

/** Troca as etapas pela função do banco. Devolve a recusa, ou `null` quando gravou. */
async function trocarEtapas(
  admin: Admin,
  orgId: string,
  atual: QuadroAtual,
  proposta: PropostaDeFunil,
): Promise<ResultadoDaGravacao | null> {
  // O slug do funil não pode colidir com o de outro funil da organização
  // (`uniq_crm_pipelines_org_slug`). O do próprio funil sai da lista: renomear
  // "Pedidos" para "Pedidos" não pode virar "pedidos_2".
  const { data: outros } = await admin
    .from("crm_pipelines")
    .select("slug")
    .eq("organization_id", orgId)
    .neq("id", atual.pipelineId);
  const slug = slugDeNome(
    proposta.nome,
    (outros ?? []).map((p) => String(p.slug ?? "")),
    "funil",
  );

  const { data: resposta, error } = await admin.rpc("fn_aplicar_quadro_do_onboarding", {
    p_organization_id: orgId,
    p_pipeline_id: atual.pipelineId,
    p_nome: proposta.nome,
    p_slug: slug,
    p_etapas: etapasParaGravar(proposta, slugDeNome).map((x) => ({
      nome: x.nome,
      slug: x.slug,
      position: x.position,
      is_won: x.is_won,
      is_lost: x.is_lost,
      agent_stage_hint: x.agent_stage_hint,
    })),
  });

  if (error) return { ok: false, erro: `Não consegui salvar o quadro: ${error.message}` };

  const r = (resposta ?? {}) as { ok?: boolean; motivo?: string; quantos?: number };
  if (!r.ok) return { ok: false, erro: explicarRecusa(r.motivo, r.quantos), motivo: r.motivo };
  return null;
}

/** Registra o passo `funil` do onboarding em `organizations.onboarding_state.funil`. */
async function registrarPasso(
  admin: Admin,
  orgId: string,
  pipelineId: string,
  origem: OrigemDoQuadro,
  etapas: number,
): Promise<ResultadoDaGravacao> {
  try {
    const { data: org, error: leitura } = await admin
      .from("organizations")
      .select("onboarding_state")
      .eq("id", orgId)
      .maybeSingle();
    if (leitura) throw new Error(leitura.message);
    const estado = ((org?.onboarding_state as OnboardingState | null) ?? {}) as OnboardingState;
    const { error: escrita } = await admin
      .from("organizations")
      .update({ onboarding_state: { ...estado, funil: { pipeline_id: pipelineId, origem: origem, etapas } } })
      .eq("id", orgId);
    if (escrita) throw new Error(escrita.message);
  } catch {
    return {
      ok: false,
      erro: "Salvei o quadro, mas não consegui registrar o passo. Tente continuar de novo.",
      quadroGravado: true,
    };
  } finally {
    invalidarOrg(orgId);
  }
  return { ok: true, pipelineId: pipelineId, etapas };
}
