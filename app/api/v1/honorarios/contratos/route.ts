/**
 * CONTRATOS DE HONORÁRIOS — o modelo de cobrança do caso (fixo, êxito ou misto).
 *
 * Módulo opcional (ADR-0002): as tabelas só existem depois que o administrador da instalação
 * instala `honorarios` em `/admin/modulos`. Enquanto não instalado, o Postgres devolve 42P01
 * (tabela inexistente) — traduzido aqui para uma mensagem clara, nunca um 500 cru.
 *
 * ⚠️ CLIENT DE SESSÃO. A RLS da migration 0480 já exige `manager`+ para escrever; a rota cobra
 * o mesmo degrau por clareza de mensagem, não como segunda régua de autoridade.
 */
import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { lerPaginaNumerada } from "@/lib/api/pagina-numerada";
import { ok, fail } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { pessoaisEntre, semLinhasPessoais } from "@/lib/inbox/contato-e-pessoal";
import { moduloDaEmpresaLigado } from "@/lib/organizacao/capacidades";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const MODULO_NAO_INSTALADO =
  "O módulo de honorários não está instalado nesta instalação. Peça ao administrador para " +
  "instalar em Configurações da instalação › Módulos.";

function moduloNaoInstalado(error: { code?: string } | null): boolean {
  return error?.code === "42P01";
}

const criarSchema = z
  .object({
    lead_id: z.string().uuid().nullish(),
    modelo: z.enum(["fixo", "exito", "misto"]),
    valor_fixo_cents: z.number().int().min(1).nullish(),
    percentual_exito: z.number().min(0.01).max(100).nullish(),
    repasse_advogado_pct: z.number().min(0).max(100).nullish(),
  })
  .refine(
    (v) =>
      (v.modelo === "fixo" && v.valor_fixo_cents != null) ||
      (v.modelo === "exito" && v.percentual_exito != null) ||
      (v.modelo === "misto" && v.valor_fixo_cents != null && v.percentual_exito != null),
    { message: "O modelo escolhido exige o valor/percentual correspondente." },
  );

export async function GET(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  // Leitura: sessão OU token `mcp:read`. O papel mínimo é o da sessão.
  const authz = await resolveAuthDual(req, {
    requestId,
    resource: "honorarios_contratos",
    role: "viewer",
    scope: "mcp:read",
  });
  if (!authz.ok) return authz.response;
  // #5178 — o módulo de TABELA pergunta pela EMPRESA: instalação ligada E a
  // empresa não desligou (`settings.honorarios.ativa`). Desligado = 404, a mesma
  // resposta do módulo não instalado.
  if (!(await moduloDaEmpresaLigado(createAdminClient(), authz.organizationId, "honorarios"))) {
    return fail("not_found", "Not found.", 404, { requestId });
  }
  const teto = await tetoDeEscritaDoToken(authz, "honorarios_contratos_listar", requestId);
  if (teto) return teto;

  const url = new URL(req.url);
  const leadId = url.searchParams.get("lead_id");
  // Com `page`, a página pedida e o total (o rodapé da tela). Sem `page`, o
  // contrato antigo — os 200 mais recentes — que token e MCP já consomem.
  const pagina = lerPaginaNumerada(url.searchParams);
  if (pagina && !pagina.success)
    return fail("validation_failed", "Paginação inválida.", 422, { requestId });
  const modoPagina = pagina?.success === true;
  const paginaPedida = modoPagina ? pagina.data.page : 1;
  const porPagina = modoPagina ? pagina.data.per_page : 20;

  const supabase = authz.supabase;
  // #4845 — a lista é da EMPRESA ATIVA, e o `lead_id` NÃO substitui isto: o id do
  // negócio de outra empresa passava pela RLS (a pessoa é membro das duas) e
  // devolvia o contrato dela. Com o filtro, um `lead_id` de fora devolve lista
  // vazia em vez do contrato alheio.
  let q = supabase
    .from("honorarios_contratos")
    .select(
      "id, lead_id, modelo, valor_fixo_cents, percentual_exito, repasse_advogado_pct, created_at",
      modoPagina ? { count: "exact" } : undefined,
    )
    .eq("organization_id", authz.organizationId)
    .order("created_at", { ascending: false })
    // `id` desempata: dois contratos no mesmo instante não trocam de página.
    .order("id", { ascending: false });
  q = modoPagina
    ? q.range((paginaPedida - 1) * porPagina, paginaPedida * porPagina - 1)
    : q.limit(200);
  if (leadId) q = q.eq("lead_id", leadId);

  const { data, error, count } = await q;
  const porToken = authz.via === "token";
  // Por token, o negócio de contato pessoal responde como o que não existe: lista vazia e total zero.
  if (
    porToken &&
    leadId &&
    (!error || error.code === "PGRST103") &&
    (await pessoaisEntre(authz.organizationId, "crm_leads", [leadId])).size > 0
  ) {
    const meta = { total: 0, page: paginaPedida, per_page: porPagina, total_pages: 1 };
    return ok([], { requestId, ...(modoPagina ? { meta } : {}) });
  }
  if (modoPagina && error?.code === "PGRST103") {
    let contagem = supabase
      .from("honorarios_contratos")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", authz.organizationId);
    if (leadId) contagem = contagem.eq("lead_id", leadId);
    const { count: total, error: erroContagem } = await contagem;
    if (erroContagem || total === null)
      return fail("internal_error", erroContagem?.message ?? "Erro ao contar contratos.", 500, {
        requestId,
      });
    return ok([], {
      requestId,
      meta: {
        total,
        page: paginaPedida,
        per_page: porPagina,
        total_pages: Math.max(1, Math.ceil(total / porPagina)),
      },
    });
  }
  if (error) {
    if (moduloNaoInstalado(error)) {
      return fail("module_not_installed", MODULO_NAO_INSTALADO, 409, { requestId });
    }
    return fail("internal_error", error.message, 500, { requestId });
  }

  // O total é o da empresa: é por ele que a paginação anda, mesmo com página de menos linhas.
  const linhas = porToken
    ? await semLinhasPessoais(authz.organizationId, data ?? [], { lead_id: "crm_leads" })
    : (data ?? []);
  const contratos = await comNomeEParcelas(supabase, authz.organizationId, linhas);
  if (modoPagina) {
    const total = count ?? 0;
    return ok(contratos, {
      requestId,
      meta: {
        total,
        page: paginaPedida,
        per_page: porPagina,
        total_pages: Math.max(1, Math.ceil(total / porPagina)),
      },
    });
  }
  return ok(contratos, { requestId });
}

type LinhaDoContrato = { id: string; lead_id: string | null };

/**
 * O que a tabela do protótipo (`#/honorarios`) mostra além do contrato cru: o
 * NOME (o título do negócio ligado) e "x de y pagas". Calculado na leitura
 * (DIRC "calcular"): nenhuma coluna nova. Falhar aqui não derruba a lista —
 * as duas colunas ficam `null` e a tela mostra o contrato sem elas.
 */
async function comNomeEParcelas<T extends LinhaDoContrato>(
  // As tabelas do módulo nascem pela função provisionadora (ADR-0002) e não
  // estão nos tipos gerados: o cliente entra sem o esquema tipado.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  organizationId: string,
  contratos: T[],
): Promise<Array<T & { nome: string | null; parcelas_total: number | null; parcelas_pagas: number | null }>> {
  const vazio = contratos.map((c) => ({ ...c, nome: null, parcelas_total: null, parcelas_pagas: null }));
  if (contratos.length === 0) return vazio;
  try {
    const ids = contratos.map((c) => c.id);
    const leadIds = [...new Set(contratos.map((c) => c.lead_id).filter((x): x is string => !!x))];
    const [parcelas, leads] = await Promise.all([
      supabase
        .from("honorarios_parcelas")
        .select("contrato_id, status")
        .eq("organization_id", organizationId)
        .in("contrato_id", ids),
      leadIds.length
        ? supabase.from("crm_leads").select("id, title").eq("organization_id", organizationId).in("id", leadIds)
        : Promise.resolve({ data: [] as Array<{ id: string; title: string | null }>, error: null }),
    ]);
    if (parcelas.error || leads.error) return vazio;
    const titulo = new Map(
      ((leads.data ?? []) as Array<{ id: string; title: string | null }>).map((l) => [l.id, l.title]),
    );
    const contagem = new Map<string, { total: number; pagas: number }>();
    for (const p of (parcelas.data ?? []) as Array<{ contrato_id: string; status: string }>) {
      const c = contagem.get(p.contrato_id) ?? { total: 0, pagas: 0 };
      c.total += 1;
      if (p.status === "pago") c.pagas += 1;
      contagem.set(p.contrato_id, c);
    }
    return contratos.map((c) => ({
      ...c,
      nome: (c.lead_id ? titulo.get(c.lead_id) : null) ?? null,
      parcelas_total: contagem.get(c.id)?.total ?? 0,
      parcelas_pagas: contagem.get(c.id)?.pagas ?? 0,
    }));
  } catch {
    return vazio;
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const authz = await requireRole("manager", { requestId, resource: "honorarios_contratos" });
  if (!authz.ok) return authz.response;
  // #5178 — o módulo de TABELA pergunta pela EMPRESA: instalação ligada E a
  // empresa não desligou (`settings.honorarios.ativa`). Desligado = 404, a mesma
  // resposta do módulo não instalado.
  if (!(await moduloDaEmpresaLigado(createAdminClient(), authz.org.orgId, "honorarios"))) {
    return fail("not_found", "Not found.", 404, { requestId });
  }

  const lido = criarSchema.safeParse(await req.json().catch(() => ({})));
  if (!lido.success) {
    return fail("validation_failed", lido.error.issues[0]?.message ?? "corpo inválido", 422, {
      requestId,
    });
  }

  const supabase = await createClient();

  // A FK de `lead_id` é conferida pelo dono da tabela, por cima da RLS: sem esta
  // leitura (com a sessão, recortada pela RLS) o contrato aceitaria o lead de
  // outra organização.
  if (lido.data.lead_id) {
    const { data: lead } = await supabase
      .from("crm_leads")
      .select("id")
      .eq("id", lido.data.lead_id)
      .eq("organization_id", authz.org.orgId)
      .maybeSingle();
    if (!lead) {
      return fail("validation_failed", "Lead inválido para esta organização.", 422, {
        requestId,
      });
    }
  }

  const { data, error } = await supabase
    .from("honorarios_contratos")
    .insert({
      organization_id: authz.org.orgId,
      lead_id: lido.data.lead_id ?? null,
      modelo: lido.data.modelo,
      valor_fixo_cents: lido.data.valor_fixo_cents ?? null,
      percentual_exito: lido.data.percentual_exito ?? null,
      repasse_advogado_pct: lido.data.repasse_advogado_pct ?? null,
    })
    .select("id, lead_id, modelo, valor_fixo_cents, percentual_exito, repasse_advogado_pct")
    .single();

  if (error) {
    if (moduloNaoInstalado(error)) {
      return fail("module_not_installed", MODULO_NAO_INSTALADO, 409, { requestId });
    }
    if (error.code === "23503") {
      return fail("validation_failed", "Lead inválido para esta organização.", 422, {
        requestId,
      });
    }
    return fail("internal_error", error.message, 500, { requestId });
  }

  await audit({
    action: "honorarios.contrato_criado",
    actorUserId: authz.user.id,
    organizationId: authz.org.orgId,
    resourceType: "honorarios_contrato",
    resourceId: data.id,
    requestId,
    metadata: { modelo: data.modelo, lead_id: data.lead_id },
  });

  return ok(data, { requestId });
}
