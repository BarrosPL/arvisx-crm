/**
 * POST /api/v1/social-comments/sugestoes/:id/descartar { revision }
 *
 * Descarta a sugestão do agente de comentários: a decisão vira `descartada` e o
 * comentário volta a `novo`, para a equipe responder pela tela. Nada sai para a
 * rede. 409 `sugestao_alterada` quando outra pessoa mexeu antes.
 */
import type { NextRequest } from "next/server";

import { ok } from "@/lib/api/wrappers";
import { descartarSugestao } from "@/lib/comentarios/agentes/aprovacao";
import { descartarSugestaoSchema } from "@/lib/comentarios/agentes/fila";
import { requireSupportWrite } from "@/lib/impersonate/support";

import { bordaDosComentarios, corpo, idDoCaminho, recusaDosComentarios } from "../../../_borda";
import { pessoaQueAprova } from "../../_pessoa";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const borda = await bordaDosComentarios(req, "escrita");
  if (!borda.ok) return borda.response;
  const pessoa = pessoaQueAprova(borda);
  if ("response" in pessoa) return pessoa.response;
  const alvo = idDoCaminho((await ctx.params).id, borda);
  if ("response" in alvo) return alvo.response;
  const entrada = await corpo(req, descartarSugestaoSchema, borda);
  if ("response" in entrada) return entrada.response;
  try {
    return ok(await descartarSugestao(borda.db, borda.org, alvo.id, entrada.dados, pessoa.quem), {
      requestId: borda.requestId,
    });
  } catch (erro) {
    return recusaDosComentarios(erro, borda);
  }
}
