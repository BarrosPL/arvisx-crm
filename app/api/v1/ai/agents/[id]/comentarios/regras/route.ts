/**
 * POST /api/v1/ai/agents/:id/comentarios/regras (admin)
 *
 * Uma REGRA DE ROTEAMENTO do agente de comentários numa conexão
 * (`agentes_de_comentarios_canais`, migration 9841): padrão XOR filtros por
 * publicação, anúncio e palavra, com prioridade (1 = primeiro). Uma regra padrão
 * por conexão (índice único) e uma regra por agente e conexão. Quem decide qual
 * regra atende é `rotearComentario` (`lib/comentarios/agentes/roteamento.ts`).
 */
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";

import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { ok, fail } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { regraDeRoteamentoSchema } from "@/lib/comentarios/agentes/schemas";
import { criarRegra } from "@/lib/comentarios/agentes/servidor";
import { abrirPortaDoAgente, opcoesDaPorta } from "@/lib/comentarios/agentes/rota";
import { requireSupportWrite } from "@/lib/impersonate/support";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx): Promise<Response> {
  const { id } = await ctx.params;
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

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return fail("invalid_request", t("Body JSON inválido."), 400, { requestId });
  }
  const parsed = regraDeRoteamentoSchema.safeParse(raw);
  if (!parsed.success) {
    return fail("validation_failed", t("Campos inválidos."), 422, {
      requestId,
      details: parsed.error.flatten(),
    });
  }
  const r = await criarRegra(porta.admin, porta.organizationId, id, parsed.data);
  if (!r.ok) return fail(r.codigo, t(r.mensagem), r.status, { requestId });

  void audit({
    action: "ai_agent.updated",
    actorUserId: porta.actorUserId,
    actorApiTokenId: porta.apiTokenId,
    organizationId: porta.organizationId,
    resourceType: "ai_agent",
    resourceId: id,
    requestId,
    metadata: {
      area: "comentarios_regra_criada",
      regra_id: r.regra.id,
      channel_session_id: r.regra.channel_session_id,
      padrao: r.regra.padrao,
    },
  });
  return ok(r.regra, { status: 201, requestId });
}
