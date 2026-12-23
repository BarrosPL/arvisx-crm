/**
 * O que as rotas dos Modelos prontos repetem: achar o modelo pelo caminho e a
 * recusa genérica. Interno: "pacote"/"ramo" (§0.1 do plano); a tela diz
 * "modelo"/"segmento".
 */
import { fail } from "@/lib/api/wrappers";
import { logger } from "@/lib/logger";
import { pacoteDoRamo } from "@/lib/pacotes-de-ramo";
import type { PacoteDeRamo } from "@/lib/pacotes-de-ramo/esquema";

export function modeloDoCaminho(ramo: string, requestId: string): { ok: true; pacote: PacoteDeRamo } | { ok: false; response: Response } {
  const pacote = pacoteDoRamo(ramo);
  if (!pacote) return { ok: false, response: fail("not_found", "Modelo pronto não encontrado.", 404, { requestId }) };
  return { ok: true, pacote };
}

export function falhaDoModelo(erro: unknown, requestId: string, onde: string): Response {
  logger.error(`[modelos-prontos] ${onde} falhou`, {
    request_id: requestId,
    erro: erro instanceof Error ? erro.message : String(erro),
  });
  return fail("internal_error", "Não foi possível concluir agora. Tente de novo em instantes.", 500, { requestId });
}
