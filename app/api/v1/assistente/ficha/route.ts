/**
 * /api/v1/assistente/ficha — a FICHA DO NEGÓCIO do Vix (decisão do dono de
 * 25/12/2026, Fase 1 do Vix, item 4).
 *
 *   GET   qualquer membro da empresa lê (a RLS da tabela é a de leitura dos
 *         membros); `pode_editar` diz se a tela mostra o formulário.
 *   PATCH só o ADMINISTRADOR grava, só os campos enviados (schema estrito),
 *         com a chave de serviço (a tabela não tem policy de escrita) e a
 *         organização da SESSÃO. Auditado com os NOMES dos campos, nunca o texto.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/wrappers";
import { diferencaDaFicha, gravarFicha, lerFicha, mudancaDaFichaSchema } from "@/lib/assistente/ficha";
import { auditarVix } from "@/lib/assistente/servidor";
import { requireRole } from "@/lib/auth/require-role";
import { traduzir } from "@/lib/i18n/dicionario";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("viewer", { requestId, resource: "assistente" });
  if (!authz.ok) return authz.response;
  const { user, org } = authz;
  try {
    const ficha = await lerFicha(await createClient(), org.orgId);
    return ok({ ficha, pode_editar: org.role === "admin" }, { requestId, headers: { "Cache-Control": "no-store" } });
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
    const admin = createAdminClient();
    const antes = await lerFicha(admin, org.orgId);
    const mudancas = diferencaDaFicha(antes, lido.data);
    if (mudancas.length === 0) return ok({ ficha: antes }, { requestId });
    const ficha = await gravarFicha(
      admin,
      org.orgId,
      user.id,
      Object.fromEntries(mudancas.map((m) => [m.campo, m.depois])),
    );
    auditarVix("assistente.ficha_alterada", { orgId: org.orgId, userId: user.id, requestId }, {
      metadata: { via: "tela", campos: mudancas.map((m) => m.campo) },
    });
    return ok({ ficha }, { requestId });
  } catch {
    return fail("internal_error", t("Não foi possível salvar."), 500, { requestId });
  }
}
