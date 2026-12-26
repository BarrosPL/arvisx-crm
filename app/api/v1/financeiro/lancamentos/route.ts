/**
 * OS LANÇAMENTOS — o dinheiro que não veio de comanda.
 *
 * Até aqui `financial_entries` só nascia de `fn_finalizar_comanda`. Consequência
 * prática: o relatório de faturamento tinha uma linha "Saiu" que era zero para
 * sempre, porque não havia como registrar aluguel, material ou salário. Metade
 * do financeiro existia.
 *
 * ⚠️ SÓ ENTRADA MANUAL, nunca de comanda. `origin` é gravado como `'manual'` e
 * não vem do corpo: deixar quem chama escolher `'sale'` permitiria criar uma
 * entrada que o relatório conta como venda sem existir comanda nenhuma por trás.
 *
 * ⚠️ CLIENT DE SESSÃO na escrita. A RLS já diz que escrever exige `agent`, e a
 * rota cobra o mesmo degrau de propósito — pedir `manager` aqui criaria uma
 * segunda régua.
 *
 * A REGRA mora em `lib/financeiro/lancamentos.ts` (a mesma que o MCP usa): o
 * schema, a conferência de conta/plano/contato/negócio da organização, a moeda
 * e o filtro (`contact_id`, `crm_lead_id`, `currency`, `status=pending|paid|overdue`,
 * este no fuso da organização). A moeda do lançamento é a da CONTA; o corpo pode
 * nomeá-la (`currency`), e moeda diferente da conta é 422 (migration 9854). A rota resolve quem chama, audita e responde.
 *
 * ⚠️ COM TOKEN só a LEITURA (`mcp:read`, Spec 33 R2, doc 376): o GET usa a
 * service role e filtra `organization_id` da linha do token. O POST segue só de
 * sessão e recusa o Bearer com 401 no `requireRole`.
 */
import { randomUUID } from "node:crypto";

import type { NextRequest } from "next/server";
import { z } from "zod";

import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { ok, fail } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import {
  COLUNAS_DO_LANCAMENTO,
  LIMITE_DA_LISTAGEM,
  aplicarFiltroDeLancamentos,
  criarLancamento,
  criarLancamentoSchema,
  filtroDeLancamentosSchema,
  hojeNaOrganizacao,
} from "@/lib/financeiro/lancamentos";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  // Leitura do extrato: sessão OU token `mcp:read`.
  const authz = await resolveAuthDual(req, {
    requestId,
    resource: "financeiro",
    role: "viewer",
    scope: "mcp:read",
  });
  if (!authz.ok) return authz.response;
  const teto = await tetoDeEscritaDoToken(authz, "financeiro_lancamentos_listar", requestId);
  if (teto) return teto;

  const url = new URL(req.url);
  const lido = filtroDeLancamentosSchema.safeParse(Object.fromEntries(url.searchParams));
  if (!lido.success) {
    return fail("validation_failed", lido.error.issues[0]?.message ?? "filtro inválido", 422, {
      requestId,
    });
  }
  // Com `page`, a rota responde a página pedida e o total (o rodapé da tela
  // precisa dele). Sem `page`, o contrato antigo: os mais recentes até o teto.
  const pageRaw = url.searchParams.get("page");
  const pagina =
    pageRaw === null
      ? null
      : z
          .object({
            page: z.coerce.number().int().min(1).max(100000),
            limit: z.coerce.number().int().min(1).max(100).default(20),
            order_dir: z.enum(["asc", "desc"]).default("desc"),
          })
          .safeParse({
            page: pageRaw,
            limit: url.searchParams.get("limit") ?? undefined,
            order_dir: url.searchParams.get("order_dir") ?? undefined,
          });
  if (pagina && !pagina.success)
    return fail("validation_failed", "Paginação inválida.", 422, { requestId });

  const supabase = authz.supabase;
  // "Vencido" é dia civil da ORGANIZAÇÃO, não do servidor (ver hojeNaOrganizacao).
  const hoje =
    lido.data.status === "overdue" ? await hojeNaOrganizacao(supabase, authz.organizationId) : null;

  // #4845 — o extrato é da EMPRESA ATIVA. A RLS de `financial_entries` libera
  // todas as empresas de que a pessoa é membro, então o caixa da empresa A
  // listava o dinheiro da B.
  let base = supabase
    .from("financial_entries")
    .select(COLUNAS_DO_LANCAMENTO, pagina?.success ? { count: "exact" } : undefined)
    .eq("organization_id", authz.organizationId);
  if (pagina?.success) {
    const { page, limit, order_dir } = pagina.data;
    const inicio = (page - 1) * limit;
    base = base
      .order("entry_date", { ascending: order_dir === "asc" })
      .order("id", { ascending: true })
      .range(inicio, inicio + limit - 1);
  } else {
    base = base.order("entry_date", { ascending: false }).limit(LIMITE_DA_LISTAGEM);
  }
  const q = aplicarFiltroDeLancamentos(base, lido.data, hoje);

  const { data, error, count } = await q;
  if (pagina?.success && error?.code === "PGRST103") {
    const contagem = supabase
      .from("financial_entries")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", authz.organizationId);
    const { count: total, error: falha } = await aplicarFiltroDeLancamentos(contagem, lido.data, hoje);
    if (falha || total === null)
      return fail("internal_error", falha?.message ?? "Falha ao contar lançamentos.", 500, {
        requestId,
      });
    return ok([], {
      requestId,
      meta: { total, page: pagina.data.page, page_size: pagina.data.limit },
    });
  }
  if (error) return fail("internal_error", error.message, 500, { requestId });

  return ok(data ?? [], {
    requestId,
    ...(pagina?.success
      ? { meta: { total: count ?? 0, page: pagina.data.page, page_size: pagina.data.limit } }
      : {}),
  });
}

export async function POST(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const authz = await requireRole("agent", { requestId, resource: "financeiro" });
  if (!authz.ok) return authz.response;

  const lido = criarLancamentoSchema.safeParse(await req.json().catch(() => ({})));
  if (!lido.success) {
    return fail("validation_failed", lido.error.issues[0]?.message ?? "corpo inválido", 422, {
      requestId,
    });
  }

  const supabase = await createClient();
  const feito = await criarLancamento(supabase, {
    orgId: authz.org.orgId,
    userId: authz.user.id,
    dados: lido.data,
  });
  if (!feito.ok) return fail(feito.code, feito.message, feito.status, { requestId });
  const data = feito.data;

  await audit({
    action: "financeiro.lancamento_criado",
    actorUserId: authz.user.id,
    organizationId: authz.org.orgId,
    resourceType: "financial_entry",
    resourceId: data.id,
    requestId,
    metadata: {
      direction: data.direction,
      amount_cents: data.amount_cents,
      currency: data.currency,
      status: data.status,
      installment_number: data.installment_number,
      installment_count: data.installment_count,
      source_ref: data.source_ref,
      contact_id: data.contact_id,
      crm_lead_id: data.crm_lead_id,
    },
  });

  return ok(data, { requestId });
}
