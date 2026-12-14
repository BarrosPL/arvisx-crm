/**
 * POST /api/v1/ai/agents/:id/comentarios/testar (admin)
 *   { texto, version_id, channel_session_id?, link_do_post? }
 *
 * O "Testar" da tela do agente de comentários (seção 9.1, aba 7): o caminho do
 * turno com o efeito desligado (`lib/comentarios/agentes/motor/simulacao.ts`).
 * Devolve a decisão, os vetos, o texto e o traço do roteamento. Não grava
 * comentário, decisão, aviso nem traço, e não chama a rede social; só a chamada
 * de IA fica registrada em `llm_calls`, para o orçamento ver o gasto.
 */
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";

import { requestTurnDeps } from "@/lib/agent-engine/agent/request-deps";
import { getRequestPool } from "@/lib/agent-engine/db/request-pool";
import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { ok, fail } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { simularComentario } from "@/lib/comentarios/agentes/motor/simulacao";
import { abrirPortaDoAgente, opcoesDaPorta } from "@/lib/comentarios/agentes/rota";
import { requireSupportWrite } from "@/lib/impersonate/support";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const testeDoComentarioSchema = z
  .object({
    texto: z.string().trim().min(1).max(2_000),
    version_id: z.string().uuid(),
    channel_session_id: z.string().uuid().nullable().optional(),
    link_do_post: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

const FRASE_DA_FALHA = {
  agente_nao_encontrado: "Agente de comentários não encontrado.",
  versao_nao_encontrada: "A versão escolhida não existe mais. Recarregue a página.",
  conexao_nao_encontrada: "A conexão escolhida não é desta empresa.",
} as const;

export async function POST(req: NextRequest, ctx: Ctx): Promise<Response> {
  const { id } = await ctx.params;
  const negado = await requireSupportWrite();
  if (negado) return negado;
  const requestIdDaPorta = randomUUID();
  const authz = await resolveAuthDual(req, opcoesDaPorta(requestIdDaPorta));
  if (!authz.ok) return authz.response;
  const teto = await tetoDeEscritaDoToken(authz, "ai_agents_test", requestIdDaPorta);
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
  const parsed = testeDoComentarioSchema.safeParse(raw);
  if (!parsed.success) {
    return fail("validation_failed", t("Campos inválidos."), 422, {
      requestId,
      details: parsed.error.flatten(),
    });
  }

  const deps = requestTurnDeps();
  const r = await simularComentario(
    getRequestPool(),
    { llmCfg: deps.llmCfg, log: deps.log, registry: deps.registry, embed: deps.embed },
    {
      organizationId: porta.organizationId,
      agentId: id,
      versionId: parsed.data.version_id,
      texto: parsed.data.texto,
      channelSessionId: parsed.data.channel_session_id ?? null,
      linkDoPost: parsed.data.link_do_post ?? null,
    },
  );
  if (!r.ok) {
    return fail("not_found", t(FRASE_DA_FALHA[r.falha]), 404, { requestId });
  }

  void audit({
    action: "ai_agent.tested",
    actorUserId: porta.actorUserId,
    actorApiTokenId: porta.apiTokenId,
    organizationId: porta.organizationId,
    resourceType: "ai_agent",
    resourceId: id,
    requestId,
    metadata: {
      tipo: "comentario",
      version_id: parsed.data.version_id,
      parou_em: r.resultado.parou_em,
      classe: r.resultado.decisao?.classe ?? null,
      veto: r.resultado.decisao?.veto ?? null,
    },
  });
  return ok(r.resultado, { requestId });
}
