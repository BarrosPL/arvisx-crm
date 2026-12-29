/**
 * DELETE /api/v1/vendas/[id] — apaga uma venda registrada.
 *
 * Quem pode: quem a registrou, ou gestor (`manager`+). A venda é procurada
 * pelo id E pela organização do cookie (admin client, filtro à mão): venda de
 * outra organização responde 404, igual a venda inexistente — sem confirmar
 * que o id existe em outro lugar. Audita `venda.apagada` com o que saiu.
 *
 * Token de servidor (`Authorization: Bearer dsk_…`, via `resolveAuthDual`):
 * `mcp:write` e papel `manager`. O token não é uma pessoa, então nunca é "quem
 * registrou" (`created_by` aponta para `auth.users`, e a venda gravada por token
 * fica com ele nulo): só passa pela regra do gestor. A organização sai da linha
 * do token; o audit leva o token em `actor_api_token_id`. Sem Bearer, o caminho
 * da sessão segue exatamente como era.
 */
import { randomUUID } from "node:crypto";

import type { NextRequest } from "next/server";
import { z } from "zod";

import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { ok, fail } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { roleAtLeast } from "@/lib/auth/types";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { semLinhasPessoais } from "@/lib/inbox/contato-e-pessoal";
import { extractBearer } from "@/lib/mcp/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { podeApagarVenda } from "@/lib/vendas/registradas";

export const dynamic = "force-dynamic";

/** Quem apaga: a pessoa da sessão (com o papel dela) ou o token (sempre gestor). */
interface Origem {
  orgId: string;
  usuarioId: string | null;
  apiTokenId: string | null;
  ehGestor: boolean;
  /** Token não é pessoa: venda de contato pessoal não existe para ele (lib/inbox/pessoal.ts). */
  viaToken: boolean;
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const denied = await requireSupportWrite();
  if (denied) return denied;
  const requestId = randomUUID();

  if (extractBearer(req.headers.get("authorization"))) {
    const authz = await resolveAuthDual(req, { requestId, resource: "vendas", role: "manager", scope: "mcp:write" });
    if (!authz.ok) return authz.response;
    const teto = await tetoDeEscritaDoToken(authz, "vendas", requestId);
    if (teto) return teto;
    return apagar(ctx, requestId, {
      orgId: authz.organizationId,
      usuarioId: authz.actor.type === "user" ? authz.actor.id : null,
      apiTokenId: authz.apiTokenId ?? null,
      ehGestor: true,
      viaToken: true,
    });
  }

  const authz = await requireRole("agent", { requestId, resource: "vendas" });
  if (!authz.ok) return authz.response;
  return apagar(ctx, requestId, {
    orgId: authz.org.orgId,
    usuarioId: authz.user.id,
    apiTokenId: null,
    ehGestor: roleAtLeast(authz.org.role, "manager"),
    viaToken: false,
  });
}

async function apagar(
  ctx: { params: Promise<{ id: string }> },
  requestId: string,
  origem: Origem,
): Promise<Response> {
  const { orgId } = origem;
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return fail("not_found", "Venda não encontrada.", 404, { requestId });

  const admin = createAdminClient();
  const { data: venda, error } = await admin
    .from("vendas_registradas")
    .select("id, lead_id, contact_id, valor_cents, data, tags, created_by")
    .eq("organization_id", orgId)
    .eq("id", id)
    .maybeSingle();
  if (error) return fail("internal_error", "Não foi possível carregar a venda.", 500, { requestId });
  if (!venda) return fail("not_found", "Venda não encontrada.", 404, { requestId });
  if (
    origem.viaToken &&
    (await semLinhasPessoais(orgId, [venda], { contact_id: "contacts", lead_id: "crm_leads" }))
      .length === 0
  ) {
    return fail("not_found", "Venda não encontrada.", 404, { requestId });
  }

  if (!podeApagarVenda(venda as { created_by: string | null }, origem.usuarioId ?? "", origem.ehGestor)) {
    return fail("forbidden", "Só quem registrou a venda ou um gestor pode apagá-la.", 403, { requestId });
  }

  const { error: erroAoApagar } = await admin
    .from("vendas_registradas")
    .delete()
    .eq("organization_id", orgId)
    .eq("id", id);
  if (erroAoApagar) return fail("internal_error", "Não foi possível apagar a venda.", 500, { requestId });

  void audit({
    action: "venda.apagada",
    actorUserId: origem.usuarioId,
    ...(origem.apiTokenId ? { actorApiTokenId: origem.apiTokenId } : {}),
    organizationId: orgId,
    resourceType: "venda_registrada",
    resourceId: id,
    requestId,
    metadata: venda as Record<string, unknown>,
  });
  return ok({ id }, { requestId });
}
