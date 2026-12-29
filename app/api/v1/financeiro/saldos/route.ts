/**
 * O SALDO DE CADA CONTA (migration 9904) — o cartão "Saldo nas contas" da
 * Visão geral do Financeiro e a resposta do agente a "quanto tenho no banco X".
 *
 * Quem soma é o banco (`fn_financeiro_saldo_das_contas`, pela regra de
 * `lib/financeiro/saldos.ts`, a mesma do MCP): saldo inicial + entradas pagas −
 * saídas pagas, na moeda da conta. Nada é gravado; moedas nunca se somam.
 *
 * Sessão OU token `mcp:read` (Spec 33 R2), como o GET de lançamentos: com token
 * o client é a service role e a organização vem da linha do token.
 */
import { randomUUID } from "node:crypto";

import type { NextRequest } from "next/server";

import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { fail, ok } from "@/lib/api/wrappers";
import { saldoDasContas } from "@/lib/financeiro/saldos";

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
  const teto = await tetoDeEscritaDoToken(authz, "financeiro_saldos", requestId);
  if (teto) return teto;

  const lido = await saldoDasContas(authz.supabase, authz.organizationId);
  if (!lido.ok) return fail(lido.code, lido.message, lido.status, { requestId });
  return ok(lido.data, { requestId });
}
