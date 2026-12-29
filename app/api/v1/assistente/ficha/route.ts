/**
 * /api/v1/assistente/ficha — a FICHA DO NEGÓCIO do Vix (decisão do dono de
 * 25/12/2026, Fase 1 do Vix, item 4).
 *
 *   GET   qualquer membro da empresa lê (a RLS das tabelas é a de leitura dos
 *         membros): a ficha e o HISTÓRICO (migration 9902); `pode_editar` diz
 *         se a tela mostra o formulário e o "voltar".
 *   PATCH só o ADMINISTRADOR grava, só os campos enviados (schema estrito),
 *         por `gravarPerfil` (PR-B do "Vix implantador": uma transação com o
 *         histórico, origem "tela", e os espelhos no questionário da Equipe
 *         pronta) e a organização da SESSÃO. Auditado com os NOMES dos campos,
 *         nunca o texto. Com a Equipe pronta instalada, a resposta diz que ela
 *         ficou desatualizada: a ficha só chega aos agentes por versão nova.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/wrappers";
import { getRequestPool } from "@/lib/agent-engine/db/request-pool";
import { gravarPerfil, lerFicha, lerHistoricoDaFicha, mudancaDaFichaSchema, type PoolDoPerfil } from "@/lib/assistente/ficha";
import { auditarVix } from "@/lib/assistente/servidor";
import { requireRole } from "@/lib/auth/require-role";
import { traduzir } from "@/lib/i18n/dicionario";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("viewer", { requestId, resource: "assistente" });
  if (!authz.ok) return authz.response;
  const { user, org } = authz;
  try {
    const db = await createClient();
    const [ficha, historico] = await Promise.all([lerFicha(db, org.orgId), lerHistoricoDaFicha(db, org.orgId)]);
    return ok({ ficha, historico, pode_editar: org.role === "admin" }, { requestId, headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("internal_error", traduzir("Não foi possível carregar.", user.idioma), 500, { requestId });
  }
}

export async function PATCH(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("admin", { requestId, resource: "assistente" });
  if (!authz.ok) return authz.response;
  const { user, org } = authz;
  const t = (texto: string) => traduzir(texto, user.idioma);

  const lido = mudancaDaFichaSchema.safeParse(await req.json().catch(() => null));
  if (!lido.success) return fail("validation_failed", t("Dados inválidos."), 422, { requestId });

  try {
    const r = await gravarPerfil(getRequestPool() as unknown as PoolDoPerfil, org.orgId, user.id, "tela", lido.data);
    if (r.mudancas.length === 0) return ok({ ficha: r.ficha, equipe_desatualizada: false }, { requestId });
    auditarVix("assistente.ficha_alterada", { orgId: org.orgId, userId: user.id, requestId }, {
      metadata: { via: "tela", campos: r.mudancas.map((m) => m.campo) },
    });
    return ok({ ficha: r.ficha, equipe_desatualizada: r.equipeInstalada }, { requestId });
  } catch {
    return fail("internal_error", t("Não foi possível salvar."), 500, { requestId });
  }
}
