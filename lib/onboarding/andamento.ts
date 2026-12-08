/**
 * O ANDAMENTO DA IMPLANTAÇÃO — cada passo que fica pronto deixa um rastro, e a
 * conclusão não depende de alguém abrir o painel do Vix.
 *
 * O wizard e o guia gravavam um evento por passo (`onboarding.whatsapp_configured`,
 * `onboarding.quadro_montado`, `onboarding.agente_testado`...), e dava para ver
 * onde as empresas novas travavam. A implantação do Vix mede o estado real da
 * conta por contagem (`lerImplantacao`) e não gravava nada: só o carimbo final
 * `tenant.onboarded` existia, e só quando o painel consultava o estado
 * (`GET /api/v1/assistente/estado`). Quem montava tudo pelas telas, sem abrir o
 * Vix, ficava "em onboarding" para sempre.
 *
 * Aqui:
 *  - todo passo da implantação que aparece "feito" pela PRIMEIRA vez vira uma
 *    linha de auditoria `onboarding.passo_feito` ({ passo, opcional, origem });
 *  - quando os obrigatórios fecham, carimba `onboarded_at` (`marcarOnboardingConcluido`).
 *
 * Quem chama: a rota de estado do painel (origem `vix`) e o layout do CRM (origem
 * `tela`), este só enquanto a empresa não concluiu e o Vix é quem conduz.
 *
 * "Primeira vez" é lida da própria auditoria. Duas chamadas ao mesmo tempo podem,
 * raramente, gravar o mesmo passo duas vezes: quem mede usa a PRIMEIRA linha de
 * cada (organização, passo). Não há migration de propósito: a auditoria já é a
 * trilha append-only da organização e já alimenta o painel.
 *
 * Nunca lança: medir não pode derrubar a tela nem a rota.
 */
import type { createAdminClient } from "@/lib/supabase/admin";

import { lerImplantacao, type Implantacao } from "@/lib/assistente/implantacao";
import { passoEhOpcional, type PassoDaImplantacao } from "@/lib/assistente/passos";
import { audit } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { marcarOnboardingConcluido, type OrigemDaConclusao } from "@/lib/onboarding/concluir";

export const ACAO_DO_PASSO_FEITO = "onboarding.passo_feito" as const;

type Admin = ReturnType<typeof createAdminClient>;

/** Os passos que já deixaram rastro nesta organização. Erro de leitura = `null` (não grava nada). */
async function passosJaRegistrados(admin: Admin, orgId: string): Promise<Set<string> | null> {
  const { data, error } = await admin
    .from("api_audit_log")
    .select("metadata")
    .eq("organization_id", orgId)
    .eq("action", ACAO_DO_PASSO_FEITO);
  if (error) return null;
  const vistos = new Set<string>();
  for (const linha of (data ?? []) as { metadata?: { passo?: unknown } | null }[]) {
    const passo = linha.metadata?.passo;
    if (typeof passo === "string") vistos.add(passo);
  }
  return vistos;
}

export interface Andamento {
  implantacao: Implantacao;
  /** Passos que viraram "feito" agora (gravados nesta chamada). */
  novos: PassoDaImplantacao[];
}

/**
 * Registra os passos recém-feitos e conclui quando os obrigatórios fecham.
 * Recebe a implantação já lida quando quem chama já a tem (a rota do painel).
 */
export async function registrarAndamento(
  admin: Admin,
  e: { orgId: string; userId: string; origem: OrigemDaConclusao; implantacao?: Implantacao | null },
): Promise<Andamento | null> {
  try {
    const implantacao = e.implantacao ?? (await lerImplantacao(admin, e.orgId));
    const novos: PassoDaImplantacao[] = [];

    const feitos = implantacao.passos.filter((p) => p.situacao === "feito").map((p) => p.passo);
    if (feitos.length > 0) {
      const vistos = await passosJaRegistrados(admin, e.orgId);
      if (vistos) {
        for (const passo of feitos) {
          if (vistos.has(passo)) continue;
          await audit({
            action: ACAO_DO_PASSO_FEITO,
            actorUserId: e.userId,
            organizationId: e.orgId,
            resourceType: "organization",
            resourceId: e.orgId,
            metadata: { passo, opcional: passoEhOpcional(passo), origem: e.origem },
          });
          novos.push(passo);
        }
      }
    }

    if (implantacao.completa) {
      const conclusao = await marcarOnboardingConcluido(admin, e.orgId, e.userId, e.origem);
      if (!conclusao.ok) {
        logger.warn("onboarding: implantação completa, mas o onboarding não foi carimbado", {
          organization_id: e.orgId,
          origem: e.origem,
          erro: conclusao.erro,
        });
      }
    }
    return { implantacao, novos };
  } catch (erro) {
    logger.warn("onboarding: andamento da implantação não registrado", {
      organization_id: e.orgId,
      origem: e.origem,
      erro: erro instanceof Error ? erro.message : String(erro),
    });
    return null;
  }
}
