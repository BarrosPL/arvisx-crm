/**
 * POST /api/v1/social-comments/sugestoes/:id/aprovar
 *   { revision, edicao?: { acoes?, texto_publico?, texto_privado? }, confirmar_avisos? }
 *
 * Aprova (ou edita e aprova) a sugestão do agente de comentários e executa as
 * ações pela regra de `lib/comentarios/acoes.ts`, com a pessoa como autora.
 * Recusas: 409 `sugestao_alterada` (outra pessoa mexeu antes — dois aprovadores
 * ao mesmo tempo), `sugestao_fechada`, `sugestao_vencida`, `sugestao_invalidada`;
 * 422 `avisos_na_edicao` (texto editado com dado pessoal ou palavrão — repetir
 * com `confirmar_avisos: true` segue assim mesmo, P10). A falha de uma ação NÃO
 * é recusa da rota: volta 200 com o `resultados` de cada ação.
 */
import type { NextRequest } from "next/server";

import { ok } from "@/lib/api/wrappers";
import { aprovarSugestao } from "@/lib/comentarios/agentes/aprovacao";
import { aprovarSugestaoSchema } from "@/lib/comentarios/agentes/fila";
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
  const entrada = await corpo(req, aprovarSugestaoSchema, borda);
  if ("response" in entrada) return entrada.response;
  try {
    const r = await aprovarSugestao(borda.db, borda.org, alvo.id, entrada.dados, pessoa.quem);
    return ok(r, { requestId: borda.requestId });
  } catch (erro) {
    return recusaDosComentarios(erro, borda);
  }
}
