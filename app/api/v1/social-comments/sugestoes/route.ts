/**
 * GET /api/v1/social-comments/sugestoes — a fila de aprovação do agente de
 * comentários (PR 5). `fila=aprovar` (padrão): sugestões abertas, da mais
 * antiga; `fila=equipe`: os comentários passados para a equipe. Filtros:
 * `canal` (id da conexão) e `limite` (até 100). Gerente para cima, por sessão.
 */
import type { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/wrappers";
import { listarSugestoes } from "@/lib/comentarios/agentes/aprovacao";
import { filtrosDaFilaSchema } from "@/lib/comentarios/agentes/fila";
import { traduzir } from "@/lib/i18n/dicionario";

import { bordaDosComentarios, recusaDosComentarios } from "../_borda";
import { pessoaQueAprova } from "./_pessoa";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<Response> {
  const borda = await bordaDosComentarios(req, "leitura");
  if (!borda.ok) return borda.response;
  const pessoa = pessoaQueAprova(borda);
  if ("response" in pessoa) return pessoa.response;

  const filtros = filtrosDaFilaSchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!filtros.success) {
    return fail("validation_error", traduzir("Filtros inválidos.", borda.idioma), 422, { requestId: borda.requestId });
  }
  try {
    const r = await listarSugestoes(borda.db, borda.org, filtros.data, borda.quem);
    return ok(r.sugestoes, { requestId: borda.requestId, meta: { cursor: null, has_more: r.tem_mais } });
  } catch (erro) {
    return recusaDosComentarios(erro, borda);
  }
}
