/**
 * O catálogo financeiro: contas, formas de pagamento, plano de contas, regras de
 * comissão, recorrências e, desde a 9904, fornecedores.
 *
 * ⚠️ COM SESSÃO usa o client de SESSÃO: a RLS já diz quem lê (a organização) e
 * quem escreve (manager+), e repetir a regra aqui criaria uma segunda fonte da
 * mesma verdade. `resolveAuthDual` (GET) e `requireRole` (escritas) são só a
 * borda de autenticação.
 *
 * ⚠️ COM TOKEN só a LEITURA (`mcp:read`, Spec 33 R2, doc 376): o client é a
 * service role e a RLS deixa de proteger, então o GET filtra `organization_id`
 * da linha do token. POST, PATCH e DELETE seguem só de sessão e recusam o
 * Bearer com 401 no `requireRole` — abrir a escrita por token é fatia própria.
 *
 * ⚠️ DELETE INATIVA, não apaga. Conta com lançamento é história; apagá-la
 * deixaria o lançamento órfão ou o levaria junto. É a mesma decisão de
 * `agenda/tipos`, e a razão é igual: o passado não se reescreve porque alguém
 * parou de usar uma forma de pagamento.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { ok, fail } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { moedaDaOrganizacao } from "@/lib/catalogo/moeda-da-org";
import {
  COLUNAS_POR_ENTIDADE,
  ENTIDADES_DO_CATALOGO,
  ROTULO_DA_ENTIDADE,
  SCHEMA_POR_ENTIDADE,
  ehEntidadeDoCatalogo,
  lerAlteracao,
  temColunaDeMoeda,
} from "@/lib/financeiro/catalogo";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { traduzir } from "@/lib/i18n/dicionario";
import { moduloDaEmpresaLigado } from "@/lib/organizacao/capacidades";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ tipo: string }> };

/** Resolve a entidade do path, ou devolve a resposta de recusa. */
async function entidade(ctx: Ctx, requestId: string, organizacaoId: string) {
  const { tipo } = await ctx.params;
  if (!ehEntidadeDoCatalogo(tipo)) {
    return {
      ok: false as const,
      response: fail("not_found", "Catálogo desconhecido.", 404, { requestId }),
    };
  }
  // #1907: `commission_rules` é tabela do módulo `financeiro` (a comanda). Sem ele
  // instalado ela não existe, e este catálogo também não — 404, como as rotas de
  // comandas. As outras entidades são do caixa, que é núcleo.
  if (
    tipo === "regras_de_comissao" &&
    !(await moduloDaEmpresaLigado(createAdminClient(), organizacaoId, "comandas"))
  ) {
    return {
      ok: false as const,
      response: fail("not_found", "Catálogo desconhecido.", 404, { requestId }),
    };
  }
  return { ok: true as const, tipo, tabela: ENTIDADES_DO_CATALOGO[tipo] };
}

export async function GET(req: NextRequest, ctx: Ctx): Promise<Response> {
  const requestId = randomUUID();

  // Leitura do catálogo: sessão OU token `mcp:read`. O papel mínimo é o da sessão.
  const authz = await resolveAuthDual(req, {
    requestId,
    resource: "financeiro",
    role: "viewer",
    scope: "mcp:read",
  });
  if (!authz.ok) return authz.response;
  // #5178 — o módulo agora responde pela EMPRESA, abaixo do teto da instalação.
  const e = await entidade(ctx, requestId, authz.organizationId);
  if (!e.ok) return e.response;
  const teto = await tetoDeEscritaDoToken(authz, "financeiro_catalogo", requestId);
  if (teto) return teto;

  const supabase = authz.supabase;
  // `inativos=1` para quem precisa ver o que saiu de uso — a tela normal não
  // mostra, mas o histórico existe e alguém vai perguntar por ele.
  const incluirInativos = new URL(req.url).searchParams.get("inativos") === "1";
  let q = supabase
    .from(e.tabela)
    .select(COLUNAS_POR_ENTIDADE[e.tipo])
    .eq("organization_id", authz.organizationId)
    .order("name", { ascending: true })
    .limit(500);
  if (!incluirInativos) q = q.eq("is_active", true);

  const { data, error } = await q;
  if (error) return fail("internal_error", error.message, 500, { requestId });
  return ok(data ?? [], { requestId });
}

export async function POST(req: NextRequest, ctx: Ctx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();

  const authz = await requireRole("manager", { requestId, resource: "financeiro" });
  if (!authz.ok) return authz.response;
  // #5178 — o módulo agora responde pela EMPRESA, abaixo do teto da instalação.
  const e = await entidade(ctx, requestId, authz.org.orgId);
  if (!e.ok) return e.response;
  const t = (texto: string) => traduzir(texto, authz.user.idioma);

  const lido = SCHEMA_POR_ENTIDADE[e.tipo].safeParse(await req.json().catch(() => ({})));
  if (!lido.success) {
    return fail("validation_failed", t(lido.error.issues[0]?.message ?? "corpo inválido"), 422, {
      requestId,
    });
  }

  const supabase = await createClient();

  // ─── A MOEDA: DA ORGANIZAÇÃO, DA CONTA ESCOLHIDA OU DA CONTA DO MOLDE ──
  //
  // `financial_accounts.currency` e `recurring_entries.currency` têm
  // `default 'BRL'` no banco, e nenhum dos dois schemas declara o campo: sem
  // esta linha a conta e o molde de uma organização em dólar nasciam em real —
  // e o cron da recorrência copiava essa moeda para cada lançamento do mês, para
  // sempre. O leitor é o mesmo do cadastro de produto (`moedaDaOrganizacao`),
  // porque são a mesma pergunta: qual é a moeda desta organização.
  const linha: Record<string, unknown> = {
    ...lido.data,
    organization_id: authz.org.orgId,
  };
  //
  // Migration 9854: a CONTA pode nascer em outra moeda (o corpo a escolhe, e o
  // schema valida ISO-4217 com centavos); sem escolha, a da organização. A
  // RECORRÊNCIA nasce na moeda da sua conta — o cron copia essa moeda para cada
  // lançamento do mês, e ele tem de cair na mesma unidade da conta.
  if (temColunaDeMoeda(e.tipo)) {
    linha.currency =
      (await moedaPedidaOuDaConta(supabase, e.tipo, lido.data as Record<string, unknown>, authz.org.orgId)) ??
      (await moedaDaOrganizacao(supabase, authz.org.orgId));
  }

  const { data, error } = await supabase
    .from(e.tabela)
    .insert(linha)
    .select(COLUNAS_POR_ENTIDADE[e.tipo])
    .single();

  if (error) {
    // 23505 é o nome repetido entre os ATIVOS — recusa esperada, não erro.
    if (error.code === "23505") {
      return fail("conflict", `${t(ROTULO_DA_ENTIDADE[e.tipo])}: ${t("esse nome já existe.")}`, 409, {
        requestId,
      });
    }
    // 23503 é a FK: forma de pagamento apontando para conta que não é da
    // organização, ou que não existe.
    if (error.code === "23503") {
      return fail("validation_failed", t(mensagemDaReferencia(e.tipo)), 422, {
        requestId,
      });
    }
    return fail("internal_error", error.message, 500, { requestId });
  }

  void audit({
    action: "financeiro.catalogo_criado",
    actorUserId: authz.user.id,
    organizationId: authz.org.orgId,
    resourceType: e.tabela,
    // ⚠️ Cast por `unknown`: `lib/database.types.ts` ainda não conhece estas
    // três tabelas, porque ele é gerado a partir de um banco que já tem a
    // migration aplicada — e ela nasce neste mesmo PR. Regenerar os tipos é o
    // passo seguinte ao merge, e aí estes casts saem. Registrado aqui para não
    // virar `any` esquecido.
    resourceId: (data as unknown as { id: string }).id,
    requestId,
    metadata: { tipo: e.tipo, nome: lido.data.name },
  });

  return ok(data, { requestId, status: 201 });
}

/**
 * A moeda que a linha nova do catálogo leva, quando não é a da organização:
 * a escolhida para a conta, ou a da conta apontada pela recorrência. `null`
 * deixa quem chama cair na da organização.
 */
async function moedaPedidaOuDaConta(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tipo: string,
  dados: Record<string, unknown>,
  orgId: string,
): Promise<string | null> {
  if (tipo === "contas") return typeof dados.currency === "string" ? dados.currency : null;
  if (tipo === "recorrencias" && typeof dados.account_id === "string") {
    const { data } = await supabase
      .from("financial_accounts")
      .select("currency")
      .eq("id", dados.account_id)
      .eq("organization_id", orgId)
      .maybeSingle();
    return (data as { currency?: string | null } | null)?.currency ?? null;
  }
  return null;
}

/**
 * A recusa da FK (23503), com o nome do que estava errado: no fornecedor é a
 * categoria padrão (trigger `fn_fornecedor_categoria_da_organizacao`, migration
 * 9904); nas outras entidades, a conta.
 */
function mensagemDaReferencia(tipo: string): string {
  return tipo === "fornecedores"
    ? "A categoria padrão precisa ser um plano de contas de saída desta organização."
    : "A conta informada não existe nesta organização.";
}

const alterarSchema = z.object({ id: z.string().uuid() }).passthrough();

export async function PATCH(req: NextRequest, ctx: Ctx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();

  const authz = await requireRole("manager", { requestId, resource: "financeiro" });
  if (!authz.ok) return authz.response;
  // #5178 — o módulo agora responde pela EMPRESA, abaixo do teto da instalação.
  const e = await entidade(ctx, requestId, authz.org.orgId);
  if (!e.ok) return e.response;
  const t = (texto: string) => traduzir(texto, authz.user.idioma);

  const corpo = await req.json().catch(() => ({}));
  const base = alterarSchema.safeParse(corpo);
  if (!base.success) return fail("validation_failed", t("id inválido."), 422, { requestId });

  // Cada campo opcional: alterar um não obriga a reenviar os outros. E só o que
  // veio no corpo é gravado — ver `lerAlteracao`.
  const { id: _id, ...resto } = corpo as Record<string, unknown>;
  const lido = lerAlteracao(e.tipo, resto);
  if (!lido.ok) return fail("validation_failed", t(lido.mensagem), 422, { requestId });
  const campos = lido.campos;
  if (Object.keys(campos).length === 0) {
    return fail("validation_failed", t("Nenhum campo para alterar."), 422, { requestId });
  }

  const supabase = await createClient();
  // A recorrência que troca de conta passa a lançar na moeda da conta nova (9854).
  if (e.tipo === "recorrencias" && typeof campos.account_id === "string") {
    const moeda = await moedaPedidaOuDaConta(supabase, e.tipo, campos, authz.org.orgId);
    if (moeda) campos.currency = moeda;
  }
  const { data, error } = await supabase
    .from(e.tabela)
    .update(campos)
    .eq("id", base.data.id)
    .eq("organization_id", authz.org.orgId)
    .select(COLUNAS_POR_ENTIDADE[e.tipo])
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return fail("conflict", `${t(ROTULO_DA_ENTIDADE[e.tipo])}: ${t("esse nome já existe.")}`, 409, {
        requestId,
      });
    }
    // Os mesmos da criação: 23503 é conta de outra organização (ou inexistente),
    // 23514 é a regra de comissão que ficaria sem alvo. Recusa, não erro.
    if (error.code === "23503") {
      return fail("validation_failed", t(mensagemDaReferencia(e.tipo)), 422, {
        requestId,
      });
    }
    if (error.code === "23514") {
      return fail("validation_failed", t("Escolha ao menos uma pessoa ou um serviço."), 422, {
        requestId,
      });
    }
    return fail("internal_error", error.message, 500, { requestId });
  }
  if (!data) return fail("not_found", t("Não encontrado."), 404, { requestId });

  void audit({
    action: "financeiro.catalogo_alterado",
    actorUserId: authz.user.id,
    organizationId: authz.org.orgId,
    resourceType: e.tabela,
    resourceId: base.data.id,
    requestId,
    metadata: { tipo: e.tipo, campos: Object.keys(campos) },
  });

  return ok(data, { requestId });
}

export async function DELETE(req: NextRequest, ctx: Ctx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();

  const authz = await requireRole("manager", { requestId, resource: "financeiro" });
  if (!authz.ok) return authz.response;
  // #5178 — o módulo agora responde pela EMPRESA, abaixo do teto da instalação.
  const e = await entidade(ctx, requestId, authz.org.orgId);
  if (!e.ok) return e.response;
  const t = (texto: string) => traduzir(texto, authz.user.idioma);

  const lido = z
    .object({ id: z.string().uuid() })
    .safeParse(await req.json().catch(() => ({})));
  if (!lido.success) return fail("validation_failed", t("id inválido."), 422, { requestId });

  // INATIVA. Ver o cabeçalho: o passado não se reescreve.
  const supabase = await createClient();
  // Na recorrência, desligar pelo catálogo é decisão da equipe: zera a marca de
  // "desligado pela perda", e o re-ganho do negócio não o religa (#4256).
  const desliga = e.tipo === "recorrencias" ? { is_active: false, desativada_pela_perda: false } : { is_active: false };
  const { data, error } = await supabase
    .from(e.tabela)
    .update(desliga)
    .eq("id", lido.data.id)
    .eq("organization_id", authz.org.orgId)
    .select("id")
    .maybeSingle();

  if (error) return fail("internal_error", error.message, 500, { requestId });
  if (!data) return fail("not_found", t("Não encontrado."), 404, { requestId });

  void audit({
    action: "financeiro.catalogo_inativado",
    actorUserId: authz.user.id,
    organizationId: authz.org.orgId,
    resourceType: e.tabela,
    resourceId: lido.data.id,
    requestId,
    metadata: { tipo: e.tipo },
  });

  return ok({ id: lido.data.id, is_active: false }, { requestId });
}
