/**
 * PATCH  /api/v1/ai/agents/:id/comentarios/regras/:regraId (admin) — corpo da regra + `revision`
 * DELETE /api/v1/ai/agents/:id/comentarios/regras/:regraId (admin)
 *
 * Editar e tirar uma regra de roteamento (ver o POST irmão). Tirar a regra não
 * apaga comentário nem decisão: a decisão guarda `regra_id` com `on delete set null`.
 */
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";

import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { ok, fail } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { regraDeRoteamentoSchema } from "@/lib/comentarios/agentes/schemas";
import { apagarRegra, salvarRegra } from "@/lib/comentarios/agentes/servidor";
import { abrirPortaDoAgente, opcoesDaPorta, UUID_RX } from "@/lib/comentarios/agentes/rota";
import { requireSupportWrite } from "@/lib/impersonate/support";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; regraId: string }> };

const revisaoSchema = z.object({ revision: z.number().int().positive() });

export async function PATCH(req: NextRequest, ctx: Ctx): Promise<Response> {
  const { id, regraId } = await ctx.params;
  const negado = await requireSupportWrite();
  if (negado) return negado;
  const requestIdDaPorta = randomUUID();
  const authz = await resolveAuthDual(req, opcoesDaPorta(requestIdDaPorta));
  if (!authz.ok) return authz.response;
  const teto = await tetoDeEscritaDoToken(authz, "ai_agents", requestIdDaPorta);
  if (teto) return teto;
  const porta = await abrirPortaDoAgente(authz, id, requestIdDaPorta);
  if (!porta.ok) return porta.response;
  const { requestId, t } = porta;
  if (!UUID_RX.test(regraId)) return fail("invalid_request", "id inválido.", 400, { requestId });

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return fail("invalid_request", t("Body JSON inválido."), 400, { requestId });
  }
  const { revision: _r, ...semRevisao } = (raw ?? {}) as Record<string, unknown>;
  const regra = regraDeRoteamentoSchema.safeParse(semRevisao);
  const revisao = revisaoSchema.safeParse(raw);
  if (!regra.success || !revisao.success) {
    return fail("validation_failed", t("Campos inválidos."), 422, {
      requestId,
      details: regra.success ? revisao.error?.flatten() : regra.error.flatten(),
    });
  }
  const r = await salvarRegra(porta.admin, porta.organizationId, id, regraId, {
    ...regra.data,
    revision: revisao.data.revision,
  });
  if (!r.ok) return fail(r.codigo, t(r.mensagem), r.status, { requestId });

  void audit({
    action: "ai_agent.updated",
    actorUserId: porta.actorUserId,
    actorApiTokenId: porta.apiTokenId,
    organizationId: porta.organizationId,
    resourceType: "ai_agent",
    resourceId: id,
    requestId,
    metadata: { area: "comentarios_regra_editada", regra_id: regraId, padrao: r.regra.padrao },
  });
  return ok(r.regra, { requestId });
}

export async function DELETE(req: NextRequest, ctx: Ctx): Promise<Response> {
  const { id, regraId } = await ctx.params;
  const negado = await requireSupportWrite();
  if (negado) return negado;
  const requestIdDaPorta = randomUUID();
  const authz = await resolveAuthDual(req, opcoesDaPorta(requestIdDaPorta));
  if (!authz.ok) return authz.response;
  const teto = await tetoDeEscritaDoToken(authz, "ai_agents", requestIdDaPorta);
  if (teto) return teto;
  const porta = await abrirPortaDoAgente(authz, id, requestIdDaPorta);
  if (!porta.ok) return porta.response;
  const { requestId, t } = porta;
  if (!UUID_RX.test(regraId)) return fail("invalid_request", "id inválido.", 400, { requestId });

  const r = await apagarRegra(porta.admin, porta.organizationId, id, regraId);
  if (!r.ok) return fail(r.codigo, t(r.mensagem), r.status, { requestId });

  void audit({
    action: "ai_agent.updated",
    actorUserId: porta.actorUserId,
    actorApiTokenId: porta.apiTokenId,
    organizationId: porta.organizationId,
    resourceType: "ai_agent",
    resourceId: id,
    requestId,
    metadata: { area: "comentarios_regra_apagada", regra_id: regraId },
  });
  return ok({ id: regraId }, { requestId });
}
