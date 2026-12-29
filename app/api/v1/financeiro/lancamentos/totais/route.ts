/**
 * OS TOTAIS DA SELEÇÃO de A receber / A pagar (migration 9903): em aberto
 * (vencidos inclusos), vencido e pago, POR MOEDA, com os mesmos filtros do GET
 * de lançamentos (`direction`, `de`, `ate`, `contact_id`, `crm_lead_id`,
 * `account_id`, `supplier_id`, `currency`) e mais `vence_em_dias` (de hoje a
 * hoje + N no fuso da organização — o "A receber em 30 dias" da Visão geral).
 *
 * ⚠️ A TELA NÃO SOMA A PÁGINA. A lista é paginada; somar o que está à vista é
 * como um relatório passa a mentir. Quem soma é o banco
 * (`fn_financeiro_totais_da_selecao`), pela regra de `lib/financeiro/saldos.ts`.
 *
 * Sessão OU token `mcp:read`, como o GET de lançamentos.
 */
import { randomUUID } from "node:crypto";

import type { NextRequest } from "next/server";

import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { fail, ok } from "@/lib/api/wrappers";
import { filtroDosTotaisSchema, totaisDaSelecao } from "@/lib/financeiro/saldos";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  const authz = await resolveAuthDual(req, {
    requestId,
    resource: "financeiro",
    role: "viewer",
    scope: "mcp:read",
  });
  if (!authz.ok) return authz.response;
  const teto = await tetoDeEscritaDoToken(authz, "financeiro_lancamentos_totais", requestId);
  if (teto) return teto;

  const lido = filtroDosTotaisSchema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!lido.success) {
    return fail("validation_failed", lido.error.issues[0]?.message ?? "filtro inválido", 422, { requestId });
  }
  const totais = await totaisDaSelecao(authz.supabase, authz.organizationId, lido.data);
  if (!totais.ok) return fail(totais.code, totais.message, totais.status, { requestId });
  return ok(totais.data, { requestId });
}
