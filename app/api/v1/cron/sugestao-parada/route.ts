/**
 * O AVISO DE SUGESTÃO PARADA DO AGENTE DE COMENTÁRIOS — uma vez por dia.
 *
 * A regra (abrir um aviso por agente com sugestão `aguardando` há mais de 24 h
 * e fechar o do agente que não tem mais nenhuma) mora em
 * `lib/comentarios/agentes/sugestao-parada.ts`, que também tira as organizações
 * paradas. Esta rota só autoriza, roda e audita quando houve efeito.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { autorizaCron } from "@/lib/auth/cron-auth";
import { avisarSugestoesParadas } from "@/lib/comentarios/agentes/sugestao-parada";
import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

async function handle(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  if (!autorizaCron(req)) {
    return fail("forbidden", "Cron secret missing or invalid.", 403, { requestId });
  }

  let resultado;
  try {
    resultado = await avisarSugestoesParadas(createAdminClient());
  } catch (erro) {
    logger.error("[sugestao-parada] rodada falhou", {
      error: erro instanceof Error ? erro.message : String(erro),
      requestId,
    });
    return fail("internal_error", "Rodada do aviso de sugestão parada falhou.", 500, { requestId });
  }

  // Rodada que não abriu nem fechou aviso NÃO é mutação e não audita
  // (`tests/unit/cron-audita-so-quando-ha-efeito.test.ts`).
  if (resultado.avisosAbertos > 0 || resultado.avisosFechados > 0) {
    await audit({
      action: "social_comment.sugestao_parada_avisada",
      resourceType: "ai_agent",
      requestId,
      metadata: {
        agentes_com_sugestao_parada: resultado.agentesComSugestaoParada,
        avisos_abertos: resultado.avisosAbertos,
        avisos_fechados: resultado.avisosFechados,
      },
    });
  }

  return ok(
    {
      agentes_com_sugestao_parada: resultado.agentesComSugestaoParada,
      avisos_abertos: resultado.avisosAbertos,
      avisos_fechados: resultado.avisosFechados,
    },
    { requestId },
  );
}

export const GET = handle;
export const POST = handle;
