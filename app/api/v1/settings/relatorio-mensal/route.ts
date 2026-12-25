/**
 * /api/v1/settings/relatorio-mensal — a configuração do relatório mensal
 * (migration 9854; Configurações › Relatório mensal).
 *
 *  - GET (manager+): a configuração, com o padrão quando não há linha.
 *  - PUT (admin): `{ ligado, emails_extras, whatsapp_ligado }`, validado pelo
 *    schema de `lib/relatorio-mensal/configuracao.ts`. Upsert na linha da
 *    organização da SESSÃO (nunca do corpo); audita `relatorio_mensal.configurado`.
 */
import { randomUUID } from "node:crypto";

import type { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { traduzir } from "@/lib/i18n/dicionario";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { logger } from "@/lib/logger";
import {
  configuracaoDoRelatorioMensalSchema,
  lerConfiguracaoDoRelatorioMensal,
} from "@/lib/relatorio-mensal/configuracao";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "relatorio_mensal" });
  if (!authz.ok) return authz.response;
  try {
    return ok(await lerConfiguracaoDoRelatorioMensal(createAdminClient(), authz.org.orgId), { requestId });
  } catch (err) {
    logger.error("relatorio-mensal: configuração ilegível", { organization_id: authz.org.orgId, causa: err instanceof Error ? err.message : String(err) });
    return fail("internal_error", traduzir("Não deu para ler a configuração.", authz.user.idioma), 500, { requestId });
  }
}

export async function PUT(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;
  const requestId = randomUUID();
  const authz = await requireRole("admin", { requestId, resource: "relatorio_mensal" });
  if (!authz.ok) return authz.response;
  const t = (texto: string) => traduzir(texto, authz.user.idioma);
  const orgId = authz.org.orgId;

  const parsed = configuracaoDoRelatorioMensalSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return fail("validation_failed", t(parsed.error.issues[0]?.message ?? "Payload inválido."), 422, {
      requestId,
      details: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: t(i.message) })),
    });
  }
  const config = { ...parsed.data, emails_extras: [...new Set(parsed.data.emails_extras)] };
  const { error } = await createAdminClient()
    .from("config_relatorio_mensal")
    .upsert({ organization_id: orgId, ...config, atualizado_por: authz.user.id }, { onConflict: "organization_id" });
  if (error) return fail("internal_error", t("Não deu para salvar a configuração."), 500, { requestId });
  void audit({
    action: "relatorio_mensal.configurado",
    organizationId: orgId,
    actorUserId: authz.user.id,
    resourceType: "relatorio_mensal",
    resourceId: orgId,
    requestId,
    // Quantos e-mails, nunca quais: endereço é dado pessoal.
    metadata: { ligado: config.ligado, emails_extras: config.emails_extras.length, whatsapp_ligado: config.whatsapp_ligado },
  });
  return ok(config, { requestId });
}
