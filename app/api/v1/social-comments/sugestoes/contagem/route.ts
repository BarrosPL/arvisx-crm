/**
 * GET /api/v1/social-comments/sugestoes/contagem — quantas sugestões do agente
 * de comentários esperam alguém. É o número do item "Comentários" no menu e do
 * atalho do Inbox (P3). Gerente para cima, por sessão.
 */
import type { NextRequest } from "next/server";

import { ok } from "@/lib/api/wrappers";
import { contarSugestoes } from "@/lib/comentarios/agentes/aprovacao";

import { bordaDosComentarios, recusaDosComentarios } from "../../_borda";
import { pessoaQueAprova } from "../_pessoa";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<Response> {
  const borda = await bordaDosComentarios(req, "leitura");
  if (!borda.ok) return borda.response;
  const pessoa = pessoaQueAprova(borda);
  if ("response" in pessoa) return pessoa.response;
  try {
    return ok({ aguardando: await contarSugestoes(borda.db, borda.org, borda.quem) }, { requestId: borda.requestId });
  } catch (erro) {
    return recusaDosComentarios(erro, borda);
  }
}
