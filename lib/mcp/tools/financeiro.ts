/**
 * FERRAMENTAS DO FINANCEIRO (spec "Financeiro: 4 ajustes para o Augusto", item 4).
 *
 * O módulo de lançamentos (`financial_entries`) já tinha tela (`/app/faturamento`) e
 * API REST (`/api/v1/financeiro/lancamentos`), e nenhuma das ferramentas do MCP
 * era do financeiro: o agente financeiro externo continuava na XFIN. Aqui ficam
 * as seis que ele precisa — consultar contas e categorias, ver o resumo do
 * período, listar, lançar, dar baixa e estornar.
 *
 * ─── As regras são as da casa, não novas ────────────────────────────────────
 *
 *  - PAGO É IMUTÁVEL (trigger `fn_lancamento_pago_e_imutavel`). A baixa só leva
 *    pendente a pago; depois disso a referência externa e a prova também não mudam.
 *  - ESTORNO É CONTRA-LANÇAMENTO: uma linha nova, de direção oposta, `origin =
 *    'reversal'`, apontando para a original em `reverses_entry_id` — o mesmo
 *    desenho de `fn_estornar_comanda`. A original nunca é tocada.
 *  - O SALDO É DERIVADO: o resumo é `fn_relatorio_financeiro`, a MESMA função da
 *    tela de Faturamento. Nada é somado aqui que a função não some.
 *  - A MOEDA É DA ORGANIZAÇÃO (`moedaDaOrganizacao`), nunca do argumento.
 *
 * ─── Quem pode ──────────────────────────────────────────────────────────────
 *
 *  - Leitura: escopo `mcp:read`.
 *  - Escrita: escopo `mcp:write` E, no token de integração, a permissão
 *    `area.financeiro.escrita` (`ESCOPO_FINANCEIRO_ESCRITA`) — quem emite o token
 *    decide separadamente se a integração mexe em dinheiro. Papel `agent`, o
 *    mesmo das rotas POST/PATCH de lançamento.
 *  - Num turno de atendimento (`contatoDoTurno`), as escritas recusam e o resumo
 *    também: dinheiro da empresa não é assunto da conversa com um cliente. A
 *    listagem, no turno, só mostra os lançamentos do contato da conversa.
 *
 * `organization_id` SEMPRE do contexto (linha do token), nunca do argumento. O
 * cliente é o admin (service role): TODA consulta filtra `organization_id` à mão.
 */
import { z } from "zod";

import { ESCOPO_FINANCEIRO_ESCRITA } from "@/lib/api/escopos-do-token";
import { audit } from "@/lib/audit";
import { moedaDaOrganizacao } from "@/lib/catalogo/moeda-da-org";
import { dataIsoNoFuso, fusoDaOrganizacao } from "@/lib/propostas/data-no-fuso";
import { periodoPassaDoTeto, JANELA_MAXIMA_DIAS } from "@/lib/relatorios/janela";
import { auditoriaDoContexto } from "../ator-do-contexto";
import { exigeEscopoDoTokenDeIntegracao } from "../escopo-do-token";
import { comChaveDoPedido } from "../idempotencia";
import { recusa } from "../negocio-do-contexto";
import type { McpContext, McpToolDefinition } from "../types";

// ---------------------------------------------------------------------------
// peças comuns
// ---------------------------------------------------------------------------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Teto da listagem, o mesmo da rota GET. */
export const LIMITE_MAXIMO_DA_LISTA = 500;
const LIMITE_PADRAO_DA_LISTA = 100;

/** As colunas que a listagem devolve (as da rota GET). */
const COLUNAS_DO_LANCAMENTO =
  "id, account_id, account_plan_id, sale_id, direction, amount_cents, currency, description, " +
  "entry_date, status, paid_at, origin, reverses_entry_id, created_at";

function ehUuid(v: unknown): v is string {
  return typeof v === "string" && UUID.test(v);
}

/** `AAAA-MM-DD` que existe no calendário (2026-02-30 não passa). */
function ehData(v: unknown): v is string {
  if (typeof v !== "string" || !DATA.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const NO_TURNO = recusa(
  "financeiro_fora_do_atendimento",
  "esta é uma conversa com um cliente: o financeiro da empresa não é lido nem alterado daqui. " +
    "Lançar, dar baixa, estornar e ver o resumo do caixa são tarefas fora do atendimento.",
);

const CONSULTA_FALHOU = recusa(
  "consulta_indisponivel",
  "não consegui consultar o financeiro agora; nada foi alterado. Tente de novo em instantes.",
);

const LANCAMENTO_NAO_ENCONTRADO = recusa(
  "lancamento_nao_encontrado",
  "não existe lançamento com esse id nesta empresa. Confira o id em financeiro_listar_lancamentos.",
);

/** O dia de hoje no fuso da ORGANIZAÇÃO — é ele que decide o que está vencido. */
async function hojeDaOrganizacao(ctx: McpContext): Promise<string> {
  const fuso = await fusoDaOrganizacao(ctx.supabase, ctx.organizationId);
  return dataIsoNoFuso(new Date(), fuso);
}

/** Barra a escrita: permissão do token e turno de atendimento. Lança no 403. */
function portaoDaEscrita(ctx: McpContext): ReturnType<typeof recusa> | null {
  exigeEscopoDoTokenDeIntegracao(ctx, ESCOPO_FINANCEIRO_ESCRITA);
  if (ctx.contatoDoTurno) return NO_TURNO;
  return null;
}

// ---------------------------------------------------------------------------
// financeiro_contas_e_categorias
// ---------------------------------------------------------------------------

const contasInputShape = {
  incluir_inativas: z
    .boolean()
    .optional()
    .describe("true para trazer também as contas e categorias desativadas. Padrão: só as ativas."),
};

export const financeiroContasECategorias: McpToolDefinition<typeof contasInputShape> = {
  name: "financeiro_contas_e_categorias",
  description:
    "Lista as contas financeiras da empresa (caixa, banco; com a moeda) e as categorias do plano " +
    "de contas (cada uma é de entrada 'in' ou de saída 'out'). Use antes de lançar: o " +
    "account_id e o account_plan_id de financeiro_lancar saem daqui. Escolha a categoria com a " +
    "mesma direção do lançamento.",
  inputSchema: contasInputShape,
  category: "read",
  requiresRole: "agent",
  requiresScope: "mcp:read",
  handler: async (input, ctx) => {
    let contasQ = ctx.supabase
      .from("financial_accounts")
      .select("id, name, kind, currency, is_active")
      .eq("organization_id", ctx.organizationId)
      .order("name", { ascending: true });
    let categoriasQ = ctx.supabase
      .from("account_plans")
      .select("id, name, direction, is_active")
      .eq("organization_id", ctx.organizationId)
      .order("name", { ascending: true });
    if (!input.incluir_inativas) {
      contasQ = contasQ.eq("is_active", true);
      categoriasQ = categoriasQ.eq("is_active", true);
    }
    const [contas, categorias] = await Promise.all([contasQ, categoriasQ]);
    if (contas.error || categorias.error) return CONSULTA_FALHOU;
    return { contas: contas.data ?? [], categorias: categorias.data ?? [] };
  },
};

// ---------------------------------------------------------------------------
// financeiro_resumo
// ---------------------------------------------------------------------------

const resumoInputShape = {
  de: z.string().optional().describe("Primeiro dia do período, AAAA-MM-DD. Padrão: dia 1º do mês corrente."),
  ate: z.string().optional().describe("Último dia do período (incluído), AAAA-MM-DD. Padrão: hoje."),
};

/** As chaves por moeda que o resumo devolve — os totais da tela, sem os rankings. */
interface TotaisDoRelatorio {
  entradas_cents?: number;
  saidas_cents?: number;
  saldo_cents?: number;
  faturado_cents?: number;
  comandas_finalizadas?: number;
  comandas_estornadas?: number;
  ticket_medio_cents?: number;
  por_forma?: unknown[];
}

function totaisDaMoeda(currency: string, t: TotaisDoRelatorio) {
  return {
    currency,
    entradas_cents: t.entradas_cents ?? 0,
    saidas_cents: t.saidas_cents ?? 0,
    saldo_cents: t.saldo_cents ?? 0,
    faturado_cents: t.faturado_cents ?? 0,
    comandas_finalizadas: t.comandas_finalizadas ?? 0,
    comandas_estornadas: t.comandas_estornadas ?? 0,
    ticket_medio_cents: t.ticket_medio_cents ?? 0,
    por_forma_de_pagamento: t.por_forma ?? [],
  };
}

export const financeiroResumo: McpToolDefinition<typeof resumoInputShape> = {
  name: "financeiro_resumo",
  description:
    "O resumo do período, separado por moeda — o mesmo da tela Faturamento: quanto entrou, quanto " +
    "saiu e o saldo (só lançamentos PAGOS, pela data do lançamento), mais o faturado em comandas " +
    "e o total por forma de pagamento. Valores em centavos (_cents) com a moeda ISO (currency); " +
    "nunca some moedas diferentes. Período de até 400 dias.",
  inputSchema: resumoInputShape,
  category: "read",
  requiresRole: "agent",
  requiresScope: "mcp:read",
  handler: async (input, ctx) => {
    if (ctx.contatoDoTurno) return NO_TURNO;

    const hoje = await hojeDaOrganizacao(ctx);
    const de = input.de ?? `${hoje.slice(0, 7)}-01`;
    const ate = input.ate ?? hoje;
    if (!ehData(de) || !ehData(ate)) {
      return recusa("periodo_invalido", "use datas no formato AAAA-MM-DD (ex.: 2026-12-01).");
    }
    if (de > ate) {
      // Invertido devolveria zero em tudo, e zero lê como "não faturamos nada".
      return recusa("periodo_invalido", "a data inicial (de) é depois da final (ate).");
    }
    if (periodoPassaDoTeto(de, ate)) {
      return recusa("periodo_invalido", `o período não pode passar de ${JANELA_MAXIMA_DIAS} dias.`);
    }

    const { data, error } = await ctx.supabase.rpc("fn_relatorio_financeiro", {
      p_org: ctx.organizationId,
      p_de: de,
      p_ate: ate,
    });
    if (error) return CONSULTA_FALHOU;

    const relatorio = (data ?? {}) as TotaisDoRelatorio & { por_moeda?: Record<string, TotaisDoRelatorio> };
    const moedaDaOrg = await moedaDaOrganizacao(ctx.supabase, ctx.organizationId);
    const blocos = Object.entries(relatorio.por_moeda ?? {});
    // Período sem movimento: um bloco zerado na moeda da empresa, como a tela.
    const porMoeda =
      blocos.length === 0
        ? [totaisDaMoeda(moedaDaOrg, relatorio)]
        : blocos
            .sort(([a], [b]) => (a === moedaDaOrg ? -1 : b === moedaDaOrg ? 1 : a.localeCompare(b)))
            .map(([moeda, t]) => totaisDaMoeda(moeda, t));

    return { de, ate, moeda_da_empresa: moedaDaOrg, por_moeda: porMoeda };
  },
};

// ---------------------------------------------------------------------------
// financeiro_listar_lancamentos
// ---------------------------------------------------------------------------

const listarInputShape = {
  de: z.string().optional().describe("Desde esta data do lançamento, AAAA-MM-DD."),
  ate: z.string().optional().describe("Até esta data do lançamento (incluída), AAAA-MM-DD."),
  situacao: z
    .enum(["pendente", "pago", "vencido"])
    .optional()
    .describe("pendente = a pagar/receber; pago = já baixado; vencido = pendente com data antes de hoje."),
  direcao: z.enum(["in", "out"]).optional().describe("in = entrada (receber), out = saída (pagar)."),
  limite: z.number().int().min(1).max(LIMITE_MAXIMO_DA_LISTA).optional().describe("Máximo de linhas. Padrão 100."),
};

type LinhaDoLancamento = {
  amount_cents: number;
  currency: string;
  direction: "in" | "out";
};

/** Soma das linhas DEVOLVIDAS, por moeda e direção — nunca entre moedas. */
function totaisDasLinhas(linhas: LinhaDoLancamento[]) {
  const porMoeda = new Map<string, { currency: string; entradas_cents: number; saidas_cents: number }>();
  for (const l of linhas) {
    const t = porMoeda.get(l.currency) ?? { currency: l.currency, entradas_cents: 0, saidas_cents: 0 };
    if (l.direction === "in") t.entradas_cents += l.amount_cents;
    else t.saidas_cents += l.amount_cents;
    porMoeda.set(l.currency, t);
  }
  return [...porMoeda.values()];
}

export const financeiroListarLancamentos: McpToolDefinition<typeof listarInputShape> = {
  name: "financeiro_listar_lancamentos",
  description:
    "Lista os lançamentos financeiros (contas a pagar e a receber), do mais recente ao mais antigo, " +
    "com filtros de período, situação (pendente, pago ou vencido) e direção. Use para achar o id " +
    "antes de dar baixa ou estornar, e para responder o que está em aberto. Valores em centavos " +
    "(_cents) com a moeda (currency); os totais vêm por moeda e somam só as linhas devolvidas " +
    "(truncado = true quando há mais).",
  inputSchema: listarInputShape,
  category: "read",
  requiresRole: "agent",
  requiresScope: "mcp:read",
  handler: async (input, ctx) => {
    for (const [campo, valor] of [
      ["de", input.de],
      ["ate", input.ate],
    ] as const) {
      if (valor !== undefined && !ehData(valor)) {
        return recusa("filtro_invalido", `${campo} precisa ser uma data AAAA-MM-DD.`);
      }
    }
    if (input.de && input.ate && input.de > input.ate) {
      return recusa("filtro_invalido", "a data inicial (de) é depois da final (ate).");
    }

    // Num turno de atendimento o caixa da empresa não aparece: só o que é do
    // cliente da conversa — e isso exige o vínculo do lançamento com o contato.
    if (ctx.contatoDoTurno) return NO_TURNO;

    const limite = input.limite ?? LIMITE_PADRAO_DA_LISTA;
    let q = ctx.supabase
      .from("financial_entries")
      .select(COLUNAS_DO_LANCAMENTO)
      .eq("organization_id", ctx.organizationId)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      // Um a mais, para saber se a lista foi cortada sem contar a tabela.
      .limit(limite + 1);

    if (input.de) q = q.gte("entry_date", input.de);
    if (input.ate) q = q.lte("entry_date", input.ate);
    if (input.direcao) q = q.eq("direction", input.direcao);
    if (input.situacao === "pago") q = q.eq("status", "paid");
    if (input.situacao === "pendente") q = q.eq("status", "pending");
    if (input.situacao === "vencido") {
      q = q.eq("status", "pending").lt("entry_date", await hojeDaOrganizacao(ctx));
    }

    const { data, error } = await q;
    if (error) return CONSULTA_FALHOU;
    const linhas = (data ?? []) as unknown as Array<LinhaDoLancamento & Record<string, unknown>>;
    const truncado = linhas.length > limite;
    const devolvidas = truncado ? linhas.slice(0, limite) : linhas;
    return {
      lancamentos: devolvidas,
      total_por_moeda: totaisDasLinhas(devolvidas),
      truncado,
    };
  },
};

// ---------------------------------------------------------------------------
// financeiro_lancar
// ---------------------------------------------------------------------------

const lancarInputShape = {
  account_id: z.string().describe("A conta onde o dinheiro entra ou sai (id de financeiro_contas_e_categorias)."),
  account_plan_id: z
    .string()
    .optional()
    .describe("A categoria do plano de contas, com a mesma direção do lançamento (opcional)."),
  direction: z.enum(["in", "out"]).describe("in = entrada (a receber), out = saída (a pagar)."),
  amount_cents: z
    .number()
    .int()
    .min(1)
    .max(1_000_000_000)
    .describe("Valor em centavos, sempre positivo (R$ 150,00 = 15000). Quem dá o sinal é direction."),
  description: z.string().min(1).max(300).describe("O que é (ex.: 'Aluguel de dezembro')."),
  entry_date: z.string().optional().describe("Data do lançamento (vencimento), AAAA-MM-DD. Padrão: hoje."),
  status: z
    .enum(["pending", "paid"])
    .optional()
    .describe("pending = a pagar/receber (padrão); paid = já pago. Pago não muda mais."),
};

export const financeiroLancar: McpToolDefinition<typeof lancarInputShape> = {
  name: "financeiro_lancar",
  description:
    "Cria um lançamento financeiro manual: uma conta a receber (direction 'in') ou a pagar ('out'). " +
    "Valor em centavos (amount_cents) na moeda da empresa. Nasce pendente, a não ser que " +
    "status seja 'paid' — e pago não muda mais (para desfazer, financeiro_estornar). Pegue " +
    "account_id e account_plan_id em financeiro_contas_e_categorias. Exige no token a permissão " +
    "area.financeiro.escrita. Envie a Idempotency-Key para repetir com segurança.",
  inputSchema: lancarInputShape,
  category: "write",
  // Paridade com `POST /api/v1/financeiro/lancamentos`, que exige `agent`.
  requiresRole: "agent",
  requiresScope: "mcp:write",
  handler: async (input, ctx) => {
    const barrado = portaoDaEscrita(ctx);
    if (barrado) return barrado;

    if (!ehUuid(input.account_id) || (input.account_plan_id !== undefined && !ehUuid(input.account_plan_id))) {
      return recusa("conta_invalida", "account_id e account_plan_id são ids (de financeiro_contas_e_categorias).");
    }
    if (input.entry_date !== undefined && !ehData(input.entry_date)) {
      return recusa("data_invalida", "entry_date precisa ser uma data AAAA-MM-DD.");
    }

    return comChaveDoPedido(
      ctx,
      "financeiro_lancar",
      input,
      async () => {
        // ─── A CONTA E A CATEGORIA SÃO DESTA EMPRESA (#4845, mesma conferência da rota)
        const { data: conta, error: contaErr } = await ctx.supabase
          .from("financial_accounts")
          .select("id")
          .eq("organization_id", ctx.organizationId)
          .eq("id", input.account_id)
          .maybeSingle();
        if (contaErr) return CONSULTA_FALHOU;
        if (!conta) {
          return recusa(
            "conta_invalida",
            "a conta não existe nesta empresa. Escolha uma em financeiro_contas_e_categorias.",
          );
        }
        if (input.account_plan_id) {
          const { data: plano, error: planoErr } = await ctx.supabase
            .from("account_plans")
            .select("id")
            .eq("organization_id", ctx.organizationId)
            .eq("id", input.account_plan_id)
            .maybeSingle();
          if (planoErr) return CONSULTA_FALHOU;
          if (!plano) {
            return recusa(
              "categoria_invalida",
              "a categoria não existe nesta empresa. Escolha uma em financeiro_contas_e_categorias.",
            );
          }
        }

        const status = input.status ?? "pending";
        const entryDate = input.entry_date ?? (await hojeDaOrganizacao(ctx));
        // A moeda é da EMPRESA, nunca do argumento (#3379) — o esquema nem a declara.
        const moeda = await moedaDaOrganizacao(ctx.supabase, ctx.organizationId);

        const { data, error } = await ctx.supabase
          .from("financial_entries")
          .insert({
            organization_id: ctx.organizationId,
            currency: moeda,
            account_id: input.account_id,
            account_plan_id: input.account_plan_id ?? null,
            direction: input.direction,
            amount_cents: input.amount_cents,
            description: input.description,
            entry_date: entryDate,
            status,
            paid_at: status === "paid" ? new Date().toISOString() : null,
            origin: "manual",
            // Quem agiu é um token ou um agente, nunca `auth.users`: a autoria vai na auditoria.
            created_by_user_id: null,
          })
          .select("id, direction, amount_cents, currency, status, entry_date, paid_at")
          .single();

        if (error) {
          if (error.code === "23503") {
            return recusa("conta_invalida", "conta ou categoria inválida; nada foi lançado.");
          }
          return recusa("nao_gravou", "não consegui gravar o lançamento agora; nada foi lançado.");
        }

        const a = auditoriaDoContexto(ctx, {
          direction: data.direction,
          amount_cents: data.amount_cents,
          currency: data.currency,
          status: data.status,
        });
        await audit({
          action: "financeiro.lancamento_criado",
          organizationId: ctx.organizationId,
          actorUserId: a.actorUserId,
          actorApiTokenId: a.actorApiTokenId,
          resourceType: "financial_entry",
          resourceId: data.id,
          requestId: a.requestId,
          metadata: a.metadata,
        });

        return { lancado: true, lancamento: data };
      },
      { derivarDe: input },
    );
  },
};

// ---------------------------------------------------------------------------
// financeiro_dar_baixa
// ---------------------------------------------------------------------------

const baixaInputShape = {
  entry_id: z.string().describe("O lançamento pendente que foi pago (id de financeiro_listar_lancamentos)."),
};

export const financeiroDarBaixa: McpToolDefinition<typeof baixaInputShape> = {
  name: "financeiro_dar_baixa",
  description:
    "Dá baixa num lançamento pendente: marca como pago agora. Pago não volta a pendente e não " +
    "muda mais; se já estava pago, nada é alterado e o retorno diz motivo 'ja_pago'. Exige no " +
    "token a permissão area.financeiro.escrita.",
  inputSchema: baixaInputShape,
  category: "write",
  // Paridade com `PATCH /api/v1/financeiro/lancamentos/[id]`, que exige `agent`.
  requiresRole: "agent",
  requiresScope: "mcp:write",
  handler: async (input, ctx) => {
    const barrado = portaoDaEscrita(ctx);
    if (barrado) return barrado;
    if (!ehUuid(input.entry_id)) return LANCAMENTO_NAO_ENCONTRADO;

    const { data: atual, error: atualErr } = await ctx.supabase
      .from("financial_entries")
      .select("id, status, paid_at, amount_cents, direction, currency")
      .eq("organization_id", ctx.organizationId)
      .eq("id", input.entry_id)
      .maybeSingle();
    if (atualErr) return CONSULTA_FALHOU;
    if (!atual) return LANCAMENTO_NAO_ENCONTRADO;
    if (atual.status === "paid") return jaPago(atual.id, atual.paid_at);

    const agora = new Date().toISOString();
    const { data: pago, error } = await ctx.supabase
      .from("financial_entries")
      .update({ status: "paid", paid_at: agora, updated_at: agora })
      .eq("organization_id", ctx.organizationId)
      .eq("id", atual.id)
      // Só pendente vira pago: duas baixas ao mesmo tempo, uma só grava.
      .eq("status", "pending")
      .select("id, status, paid_at")
      .maybeSingle();
    if (error) return recusa("nao_gravou", "não consegui dar a baixa agora; nada foi alterado.");
    if (!pago) return jaPago(atual.id, null);

    const a = auditoriaDoContexto(ctx, {
      amount_cents: atual.amount_cents,
      direction: atual.direction,
      currency: atual.currency,
    });
    await audit({
      action: "financeiro.lancamento_pago",
      organizationId: ctx.organizationId,
      actorUserId: a.actorUserId,
      actorApiTokenId: a.actorApiTokenId,
      resourceType: "financial_entry",
      resourceId: atual.id,
      requestId: a.requestId,
      metadata: a.metadata,
    });

    return { baixado: true, lancamento: pago };
  },
};

function jaPago(id: string, paidAt: string | null) {
  return recusa(
    "ja_pago",
    "este lançamento já estava pago; nada foi alterado. Não dê baixa de novo — se o pagamento " +
      "foi registrado errado, use financeiro_estornar.",
    { entry_id: id, ...(paidAt ? { paid_at: paidAt } : {}) },
  );
}

// ---------------------------------------------------------------------------
// financeiro_estornar
// ---------------------------------------------------------------------------

const estornarInputShape = {
  entry_id: z.string().describe("O lançamento PAGO a estornar (id de financeiro_listar_lancamentos)."),
  motivo: z.string().min(1).max(200).describe("Por que está estornando (vai na descrição do estorno)."),
};

export const financeiroEstornar: McpToolDefinition<typeof estornarInputShape> = {
  name: "financeiro_estornar",
  description:
    "Estorna um lançamento PAGO criando o contra-lançamento: uma linha nova, já paga, com o mesmo " +
    "valor, conta e moeda e a direção oposta, ligada à original — a original não é apagada nem " +
    "alterada, e o saldo volta ao que era. Só lançamento manual; o de comanda se estorna pela " +
    "comanda. Pendente não se estorna (ainda não é dinheiro). Exige no token a permissão " +
    "area.financeiro.escrita.",
  inputSchema: estornarInputShape,
  category: "write",
  requiresRole: "agent",
  requiresScope: "mcp:write",
  handler: async (input, ctx) => {
    const barrado = portaoDaEscrita(ctx);
    if (barrado) return barrado;
    if (!ehUuid(input.entry_id)) return LANCAMENTO_NAO_ENCONTRADO;

    const { data: orig, error: origErr } = await ctx.supabase
      .from("financial_entries")
      .select("id, account_id, account_plan_id, direction, amount_cents, currency, description, status, origin")
      .eq("organization_id", ctx.organizationId)
      .eq("id", input.entry_id)
      .maybeSingle();
    if (origErr) return CONSULTA_FALHOU;
    if (!orig) return LANCAMENTO_NAO_ENCONTRADO;

    if (orig.status !== "paid") {
      return recusa(
        "pendente_nao_se_estorna",
        "este lançamento ainda está pendente — não é dinheiro que passou, então não há o que " +
          "estornar. Se foi lançado por engano, peça a uma pessoa para apagá-lo na tela Faturamento.",
      );
    }
    if (orig.origin === "reversal") {
      return recusa(
        "estorno_nao_se_estorna",
        "este lançamento já é um estorno. Para refazer o valor, crie um lançamento novo com financeiro_lancar.",
      );
    }
    if (orig.origin === "sale") {
      return recusa(
        "lancamento_de_comanda",
        "este lançamento veio de uma comanda: o estorno é da comanda inteira, feito por uma pessoa na tela de Comandas.",
      );
    }

    const { data: anterior, error: anteriorErr } = await ctx.supabase
      .from("financial_entries")
      .select("id")
      .eq("organization_id", ctx.organizationId)
      .eq("reverses_entry_id", orig.id)
      .limit(1)
      .maybeSingle();
    if (anteriorErr) return CONSULTA_FALHOU;
    if (anterior) {
      return recusa("ja_estornado", "este lançamento já foi estornado; nada foi feito de novo.", {
        entry_id: orig.id,
        estorno_id: anterior.id,
      });
    }

    return comChaveDoPedido(
      ctx,
      "financeiro_estornar",
      input,
      async () => {
        const agora = new Date().toISOString();
        const descricaoOriginal = orig.description ? `${orig.description} — ` : "";
        const { data, error } = await ctx.supabase
          .from("financial_entries")
          .insert({
            organization_id: ctx.organizationId,
            account_id: orig.account_id,
            account_plan_id: orig.account_plan_id,
            direction: orig.direction === "in" ? "out" : "in",
            amount_cents: orig.amount_cents,
            currency: orig.currency,
            description: `Estorno: ${descricaoOriginal}${input.motivo}`.slice(0, 300),
            entry_date: await hojeDaOrganizacao(ctx),
            status: "paid",
            paid_at: agora,
            origin: "reversal",
            reverses_entry_id: orig.id,
            created_by_user_id: null,
          })
          .select("id, direction, amount_cents, currency, status, entry_date, paid_at, reverses_entry_id")
          .single();
        if (error) return recusa("nao_gravou", "não consegui gravar o estorno agora; nada foi alterado.");

        const a = auditoriaDoContexto(ctx, {
          reverses_entry_id: orig.id,
          amount_cents: orig.amount_cents,
          currency: orig.currency,
          motivo: input.motivo,
        });
        await audit({
          action: "financeiro.lancamento_estornado",
          organizationId: ctx.organizationId,
          actorUserId: a.actorUserId,
          actorApiTokenId: a.actorApiTokenId,
          resourceType: "financial_entry",
          resourceId: data.id,
          requestId: a.requestId,
          metadata: a.metadata,
        });

        return { estornado: true, estorno: data, lancamento_original_id: orig.id };
      },
      { derivarDe: input },
    );
  },
};

export const financeiroTools = [
  financeiroContasECategorias,
  financeiroResumo,
  financeiroListarLancamentos,
  financeiroLancar,
  financeiroDarBaixa,
  financeiroEstornar,
] as const;
