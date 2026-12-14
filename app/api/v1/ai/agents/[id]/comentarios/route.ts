/**
 * PATCH /api/v1/ai/agents/:id/comentarios (admin)
 *
 * A OPERAÇÃO do agente de comentários (`agentes_de_comentarios`, migration
 * 9841): autonomia, os cinco interruptores, funil e etapa, responder respostas,
 * preço em público, também em anúncios e teto por hora. Vale na hora, sem
 * republicar (seção 4.2 da spec). O corpo traz a `revision` que a tela viu;
 * outra gravação no meio devolve 409 `revisao_desatualizada`.
 *
 * "Responder sozinho" pode ser escolhido (a tela confirma com a frase da seção
 * 9.1), mas nesta entrega o motor ainda só SUGERE: quem executa é o PR 6.
 */
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";

import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { ok, fail } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { configuracaoDoAgenteSchema } from "@/lib/comentarios/agentes/schemas";
import { salvarOperacao } from "@/lib/comentarios/agentes/servidor";
import { abrirPortaDoAgente, opcoesDaPorta } from "@/lib/comentarios/agentes/rota";
import { requireSupportWrite } from "@/lib/impersonate/support";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: Ctx): Promise<Response> {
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
  const parsed = configuracaoDoAgenteSchema.safeParse(raw);
  if (!parsed.success) {
    return fail("validation_failed", t("Campos inválidos."), 422, {
      requestId,
      details: parsed.error.flatten(),
    });
  }

  const r = await salvarOperacao(porta.admin, porta.organizationId, id, parsed.data);
  if (!r.ok) return fail(r.codigo, t(r.mensagem), r.status, { requestId });

  const { revision: _revision, ...mudou } = parsed.data;
  void audit({
    action: "ai_agent.updated",
    actorUserId: porta.actorUserId,
    actorApiTokenId: porta.apiTokenId,
    organizationId: porta.organizationId,
    resourceType: "ai_agent",
    resourceId: id,
    requestId,
    metadata: { area: "comentarios_operacao", campos: Object.keys(mudou), revision: r.operacao.revision },
  });
  return ok(r.operacao, { requestId });
}
