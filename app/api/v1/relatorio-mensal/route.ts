/**
 * POST /api/v1/relatorio-mensal — "Gerar agora" o relatório de um mês fechado
 * (manager+), e opcionalmente enviá-lo já (admin).
 *
 * Corpo: `{ mes?: "AAAA-MM", enviar?: boolean }`. Sem `mes`, o último mês
 * fechado no fuso da organização. Regera POR CIMA da linha do mês (`on
 * conflict (organization_id, mes) do update`): repetir o clique substitui,
 * nunca duplica. `enviar` manda o e-mail (e o resumo no WhatsApp, se ligado)
 * como o cron faria. A organização vem da sessão; a escrita é pelo service
 * role com ela escrita.
 */
import { randomUUID } from "node:crypto";

import type { NextRequest } from "next/server";
import { z } from "zod";

import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { roleAtLeast } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { normalizarIdioma } from "@/lib/i18n/idiomas";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { logger } from "@/lib/logger";
import { MOEDA_PADRAO } from "@/lib/money";
import { enviarRelatorioMensal } from "@/lib/relatorio-mensal/enviar";
import { gravarRelatorioMensal, montarRelatorioDoMes } from "@/lib/relatorio-mensal/gerar";
import { ultimoMesFechado } from "@/lib/relatorio-mensal/periodo";
import { createAdminClient } from "@/lib/supabase/admin";
import { fusoUtilizavel } from "@/lib/tempo/fusos";

export const dynamic = "force-dynamic";

const corpoSchema = z.strictObject({
  mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  enviar: z.boolean().optional(),
});

export async function POST(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "relatorio_mensal" });
  if (!authz.ok) return authz.response;
  const t = (texto: string) => traduzir(texto, authz.user.idioma);
  const orgId = authz.org.orgId;

  let body: unknown = {};
  try {
    const texto = await req.text();
    body = texto.trim() === "" ? {} : JSON.parse(texto);
  } catch {
    return fail("validation_failed", t("JSON inválido."), 422, { requestId });
  }
  const parsed = corpoSchema.safeParse(body);
  if (!parsed.success) return fail("validation_failed", t("Payload inválido."), 422, { requestId });
  if (parsed.data.enviar && !roleAtLeast(authz.org.role, "admin")) {
    return fail("forbidden", t("Só quem administra a empresa pode enviar o relatório."), 403, { requestId });
  }

  const admin = createAdminClient();
  try {
    const { data: org, error } = await admin
      .from("organizations")
      .select("timezone, locale, currency")
      .eq("id", orgId)
      .maybeSingle();
    if (error || !org) throw new Error(`organização ilegível (${error?.code ?? "sem_linha"})`);
    const o = org as { timezone: string | null; locale: string | null; currency: string | null };
    const fuso = fusoUtilizavel(o.timezone);
    const fechado = ultimoMesFechado(new Date(), fuso);
    const mes = parsed.data.mes ?? fechado;
    if (mes > fechado) {
      return fail("validation_failed", t("Escolha um mês que já terminou."), 422, { requestId });
    }
    const conteudo = await montarRelatorioDoMes(admin, { orgId, mes, fuso, moeda: o.currency?.trim() || MOEDA_PADRAO });
    const r = await gravarRelatorioMensal(admin, { orgId, conteudo, geradoPor: "usuario", substituir: true });
    const entrega =
      parsed.data.enviar && r.id
        ? await enviarRelatorioMensal(admin, { orgId, idioma: normalizarIdioma(o.locale), relatorioId: r.id, conteudo })
        : null;
    void audit({
      action: "relatorio_mensal.gerado",
      organizationId: orgId,
      actorUserId: authz.user.id,
      resourceType: "relatorio_mensal",
      resourceId: r.id,
      requestId,
      metadata: { mes, gerado_por: "usuario", emails: entrega?.emails ?? 0, whatsapp: entrega?.whatsapp ?? false, erro: entrega?.erro ?? null },
    });
    return ok({ id: r.id, mes, entrega }, { requestId, status: 201 });
  } catch (err) {
    logger.error("relatorio-mensal: geração falhou", {
      organization_id: orgId,
      request_id: requestId,
      causa: err instanceof Error ? err.message : String(err),
    });
    return fail("internal_error", t("Não deu para gerar o relatório agora."), 500, { requestId });
  }
}
