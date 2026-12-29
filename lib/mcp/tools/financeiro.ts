/**
 * FERRAMENTAS DO FINANCEIRO (spec "Financeiro: 4 ajustes para o Augusto", item 4).
 *
 * O módulo de lançamentos (`financial_entries`) já tinha tela (`/app/faturamento`) e
 * API REST (`/api/v1/financeiro/lancamentos`), e nenhuma das ferramentas do MCP
 * era do financeiro: o agente financeiro externo continuava na XFIN. Aqui ficam
 * as que ele precisa — consultar contas e categorias, ver o resumo do
 * período, listar, lançar, dar baixa, estornar e, desde a 9854, editar o
 * vencimento de um pendente e cancelar um pendente.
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
 *  - A MOEDA É A DA CONTA (migration 9854): a conta nasce numa moeda (padrão: a da
 *    organização) e o lançamento herda a dela; o argumento `currency` pode
 *    nomeá-la, e moeda diferente da conta é recusada. Totais nunca somam moedas.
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
 * ─── Uma regra só (spec, F1) ────────────────────────────────────────────────
 *
 * Filtro, criação e baixa são as funções de `lib/financeiro/lancamentos.ts`, as
 * MESMAS da API REST; o estorno é `lib/financeiro/estorno.ts`. Aqui fica só o que
 * é da porta: permissão, turno, idempotência, auditoria e a tradução do desfecho
 * numa recusa que o agente entende.
 *
 * `organization_id` SEMPRE do contexto (linha do token), nunca do argumento. O
 * cliente é o admin (service role): TODA consulta filtra `organization_id` à mão.
 */
import { z } from "zod";

import { ESCOPO_FINANCEIRO_ESCRITA } from "@/lib/api/escopos-do-token";
import { audit } from "@/lib/audit";
import { moedaDaOrganizacao } from "@/lib/catalogo/moeda-da-org";
import { estornarLancamento } from "@/lib/financeiro/estorno";
import {
  aplicarFiltroDeLancamentos,
  cancelarLancamento,
  COLUNAS_DO_LANCAMENTO,
  criarLancamento,
  criarLancamentoSchema,
  darBaixa,
  darBaixaSchema,
  editarPendente,
  editarPendenteSchema,
  filtroDeLancamentosSchema,
  hojeNaOrganizacao,
  LIMITE_DA_LISTAGEM,
  PROVEDORES_EXTERNOS,
  type Desfecho,
} from "@/lib/financeiro/lancamentos";
import { saldoDasContas } from "@/lib/financeiro/saldos";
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

/** Padrão da listagem; o teto é o da API (`LIMITE_DA_LISTAGEM`). */
const LIMITE_PADRAO_DA_LISTA = 100;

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
function hojeDaOrganizacao(ctx: McpContext): Promise<string> {
  return hojeNaOrganizacao(ctx.supabase, ctx.organizationId);
}

/** Um desfecho recusado da regra (`lib/financeiro`) virando recusa para o agente. */
function recusaDoDesfecho(d: Extract<Desfecho<never>, { ok: false }>, naoEncontrado = LANCAMENTO_NAO_ENCONTRADO) {
  if (d.status === 404) return naoEncontrado;
  if (d.status === 422) return recusa("dados_invalidos", `${d.message} Nada foi gravado.`);
  if (d.status === 409) return recusa("conflito", `${d.message} Nada foi alterado.`);
  return recusa("nao_gravou", "não consegui gravar agora; nada foi alterado. Tente de novo em instantes.");
}

/** A primeira mensagem de um Zod que falhou, para a recusa dizer o campo. */
function primeiroErro(e: z.ZodError): string {
  const i = e.issues[0];
  return i ? `${i.path.join(".") || "pedido"}: ${i.message}` : "pedido inválido";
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
    "account_id e o account_plan_id de financeiro_lancar saem daqui (a moeda vem da conta). " +
    "Escolha a categoria com a mesma direção do lançamento. Traz também os fornecedores (para quem a " +
    "empresa paga, cadastro do Financeiro separado dos contatos): o supplier_id de um lançamento de " +
    "saída sai daqui, e a categoria padrão do fornecedor (default_account_plan_id) é a sugestão de categoria.",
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
    let fornecedoresQ = ctx.supabase
      .from("financial_suppliers")
      .select("id, name, document, email, phone, default_account_plan_id, notes, is_active")
      .eq("organization_id", ctx.organizationId)
      .order("name", { ascending: true });
    if (!input.incluir_inativas) {
      contasQ = contasQ.eq("is_active", true);
      categoriasQ = categoriasQ.eq("is_active", true);
      fornecedoresQ = fornecedoresQ.eq("is_active", true);
    }
    const [contas, categorias, fornecedores] = await Promise.all([contasQ, categoriasQ, fornecedoresQ]);
    if (contas.error || categorias.error || fornecedores.error) return CONSULTA_FALHOU;
    return { contas: contas.data ?? [], categorias: categorias.data ?? [], fornecedores: fornecedores.data ?? [] };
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
    "e o total por forma de pagamento. Traz também o SALDO ATUAL de cada conta (saldo_das_contas: " +
    "saldo inicial + entradas pagas − saídas pagas, na moeda da conta) — use para responder 'quanto " +
    "tenho no banco X'. Valores em centavos (_cents) com a moeda ISO (currency); " +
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

    // O saldo de cada conta (migration 9904): a MESMA leitura da Visão geral.
    const saldos = await saldoDasContas(ctx.supabase, ctx.organizationId);
    if (!saldos.ok) return CONSULTA_FALHOU;

    return {
      de,
      ate,
      moeda_da_empresa: moedaDaOrg,
      por_moeda: porMoeda,
      saldo_das_contas: saldos.data.filter((c) => c.is_active),
    };
  },
};

// ---------------------------------------------------------------------------
// financeiro_listar_lancamentos
// ---------------------------------------------------------------------------

const SITUACAO_PARA_STATUS = { pendente: "pending", pago: "paid", vencido: "overdue" } as const;

const listarInputShape = {
  de: z.string().optional().describe("Desde esta data do lançamento, AAAA-MM-DD."),
  ate: z.string().optional().describe("Até esta data do lançamento (incluída), AAAA-MM-DD."),
  situacao: z
    .enum(["pendente", "pago", "vencido"])
    .optional()
    .describe("pendente = a pagar/receber; pago = já baixado; vencido = pendente com data antes de hoje."),
  direcao: z.enum(["in", "out"]).optional().describe("in = entrada (receber), out = saída (pagar)."),
  contact_id: z.string().optional().describe("Só os lançamentos deste contato (cliente)."),
  crm_lead_id: z.string().optional().describe("Só os lançamentos deste negócio."),
  moeda: z.string().optional().describe("Só desta moeda (ISO, ex.: EUR)."),
  account_id: z.string().optional().describe("Só os lançamentos desta conta (id de financeiro_contas_e_categorias)."),
  supplier_id: z
    .string()
    .optional()
    .describe("Só os lançamentos deste fornecedor (id de financeiro_contas_e_categorias, lista fornecedores)."),
  limite: z.number().int().min(1).max(LIMITE_DA_LISTAGEM).optional().describe("Máximo de linhas. Padrão 100."),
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

const OUTRO_CONTATO_NO_TURNO = recusa(
  "fora_da_conversa",
  "esta conversa é com outra pessoa — os lançamentos de outro cliente não são seus para ver; " +
    "siga a conversa com quem está falando.",
);

export const financeiroListarLancamentos: McpToolDefinition<typeof listarInputShape> = {
  name: "financeiro_listar_lancamentos",
  description:
    "Lista os lançamentos financeiros (contas a pagar e a receber), do mais recente ao mais antigo, " +
    "com filtros de período, situação (pendente, pago ou vencido), direção, moeda, conta, fornecedor, contato e negócio. Use " +
    "para achar o id antes de dar baixa ou estornar, e para responder o que está em aberto. Valores " +
    "em centavos (_cents) com a moeda (currency); os totais vêm por moeda e somam só as linhas " +
    "devolvidas (truncado = true quando há mais).",
  inputSchema: listarInputShape,
  category: "read",
  requiresRole: "agent",
  requiresScope: "mcp:read",
  handler: async (input, ctx) => {
    // Num turno de atendimento o caixa da empresa não aparece: só o que é do
    // cliente da conversa. Pedir outro contato é recusado, não traduzido.
    if (ctx.contatoDoTurno && input.contact_id && input.contact_id.toLowerCase() !== ctx.contatoDoTurno.toLowerCase()) {
      return OUTRO_CONTATO_NO_TURNO;
    }
    const lido = filtroDeLancamentosSchema.safeParse({
      de: input.de,
      ate: input.ate,
      status: input.situacao ? SITUACAO_PARA_STATUS[input.situacao] : undefined,
      contact_id: ctx.contatoDoTurno ?? input.contact_id,
      crm_lead_id: input.crm_lead_id,
      currency: input.moeda,
      direction: input.direcao,
      account_id: input.account_id,
      supplier_id: input.supplier_id,
    });
    if (!lido.success) return recusa("filtro_invalido", primeiroErro(lido.error));
    const filtro = lido.data;
    if (filtro.de && filtro.ate && filtro.de > filtro.ate) {
      return recusa("filtro_invalido", "a data inicial (de) é depois da final (ate).");
    }

    const limite = input.limite ?? LIMITE_PADRAO_DA_LISTA;
    const hoje = filtro.status === "overdue" ? await hojeDaOrganizacao(ctx) : null;
    const q = aplicarFiltroDeLancamentos(
      ctx.supabase
        .from("financial_entries")
        .select(COLUNAS_DO_LANCAMENTO)
        .eq("organization_id", ctx.organizationId)
        .order("entry_date", { ascending: false })
        .order("created_at", { ascending: false })
        // Um a mais, para saber se a lista foi cortada sem contar a tabela.
        .limit(limite + 1),
      filtro,
      hoje,
    );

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
  contact_id: z.string().optional().describe("O cliente deste lançamento (opcional)."),
  crm_lead_id: z
    .string()
    .optional()
    .describe("O negócio deste lançamento (opcional); sem contact_id, o contato vem do negócio."),
  supplier_id: z
    .string()
    .optional()
    .describe("Só em saída (out): o fornecedor do cadastro do Financeiro (id de financeiro_contas_e_categorias)."),
  currency: z.string().optional().describe("Moeda ISO; tem de ser a da conta (padrão)."),
  installment_number: z.number().int().optional().describe("Parcela n (com installment_count = m)."),
  installment_count: z.number().int().optional(),
  source_ref: z.string().optional().describe("Id no sistema de origem; único na empresa."),
  paid_on: z.string().optional().describe("Só pago: dia do pagamento AAAA-MM-DD."),
  external_provider: z.enum(PROVEDORES_EXTERNOS).optional().describe("Só pago: como em financeiro_dar_baixa."),
  external_ref: z.string().optional(),
  proof_url: z.string().optional(),
};

export const financeiroLancar: McpToolDefinition<typeof lancarInputShape> = {
  name: "financeiro_lancar",
  description:
    "Cria um lançamento financeiro manual: uma conta a receber (direction 'in') ou a pagar ('out'), " +
    "opcionalmente ligada a um contato e a um negócio (e, na saída, a um fornecedor). Valor em centavos (amount_cents) na moeda " +
    "da CONTA (conta em EUR = lançamento em EUR). Nasce pendente, a não ser que status seja 'paid' " +
    "— e pago não muda mais (para desfazer, financeiro_estornar). Pegue account_id e " +
    "account_plan_id em financeiro_contas_e_categorias. Exige no token a permissão " +
    "area.financeiro.escrita. Envie a Idempotency-Key para repetir com segurança.",
  inputSchema: lancarInputShape,
  category: "write",
  // Paridade com `POST /api/v1/financeiro/lancamentos`, que exige `agent`.
  requiresRole: "agent",
  requiresScope: "mcp:write",
  handler: async (input, ctx) => {
    const barrado = portaoDaEscrita(ctx);
    if (barrado) return barrado;
    if (input.entry_date !== undefined && !ehData(input.entry_date)) {
      return recusa("data_invalida", "entry_date precisa ser uma data AAAA-MM-DD.");
    }

    return comChaveDoPedido(
      ctx,
      "financeiro_lancar",
      input,
      async () => {
        // A MESMA validação da rota POST (`criarLancamentoSchema`).
        const lido = criarLancamentoSchema.safeParse({
          ...input,
          entry_date: input.entry_date ?? (await hojeDaOrganizacao(ctx)),
        });
        if (!lido.success) return recusa("dados_invalidos", `${primeiroErro(lido.error)}. Nada foi lançado.`);

        // Quem agiu é um token ou um agente, nunca `auth.users`: a autoria vai na auditoria.
        const r = await criarLancamento(ctx.supabase, {
          orgId: ctx.organizationId,
          userId: null,
          dados: lido.data,
        });
        if (!r.ok) {
          // A referência de origem repetida é a importação que já entrou: nomeia o lançamento.
          if (r.status === 409 && lido.data.source_ref) {
            const existente = await lancamentoDaOrigem(ctx, lido.data.source_ref);
            if (existente) {
              return recusa(
                "ja_lancado",
                `já existe um lançamento com a referência de origem "${lido.data.source_ref}" nesta empresa; ` +
                  "nada foi lançado. Não lance o mesmo título duas vezes.",
                { lancamento_id: existente },
              );
            }
          }
          return recusaDoDesfecho(r);
        }

        const a = auditoriaDoContexto(ctx, {
          direction: r.data.direction,
          amount_cents: r.data.amount_cents,
          currency: r.data.currency,
          status: r.data.status,
          contact_id: r.data.contact_id,
          crm_lead_id: r.data.crm_lead_id,
          supplier_id: r.data.supplier_id,
          installment_number: r.data.installment_number,
          installment_count: r.data.installment_count,
          source_ref: r.data.source_ref,
        });
        await audit({
          action: "financeiro.lancamento_criado",
          organizationId: ctx.organizationId,
          actorUserId: a.actorUserId,
          actorApiTokenId: a.actorApiTokenId,
          resourceType: "financial_entry",
          resourceId: r.data.id,
          requestId: a.requestId,
          metadata: a.metadata,
        });

        return { lancado: true, lancamento: r.data };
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
  external_provider: z
    .enum(PROVEDORES_EXTERNOS)
    .optional()
    .describe("Por onde o pagamento passou. Obrigatório quando houver external_ref."),
  external_ref: z
    .string()
    .optional()
    .describe("O identificador do pagamento no provedor (id da cobrança, end-to-end do Pix)."),
  proof_url: z.string().optional().describe("Endereço http(s) do comprovante."),
  paid_on: z.string().optional().describe("Dia do pagamento AAAA-MM-DD (passado ou hoje). Padrão: hoje."),
};

export const financeiroDarBaixa: McpToolDefinition<typeof baixaInputShape> = {
  name: "financeiro_dar_baixa",
  description:
    "Dá baixa num lançamento pendente: marca como pago, gravando junto por onde o pagamento " +
    "passou (external_provider), a referência dele no provedor (external_ref) e o comprovante " +
    "(proof_url). Depois de pago nada disso muda. Se já estava pago, o retorno diz motivo " +
    "'ja_pago'; se a mesma referência já deu baixa em outro lançamento, 'pagamento_ja_registrado' " +
    "— não dê baixa de novo. Exige no token a permissão area.financeiro.escrita.",
  inputSchema: baixaInputShape,
  category: "write",
  // Paridade com `PATCH /api/v1/financeiro/lancamentos/[id]`, que exige `agent`.
  requiresRole: "agent",
  requiresScope: "mcp:write",
  handler: async (input, ctx) => {
    const barrado = portaoDaEscrita(ctx);
    if (barrado) return barrado;
    if (!ehUuid(input.entry_id)) return LANCAMENTO_NAO_ENCONTRADO;

    // A MESMA validação do PATCH (`darBaixaSchema`): provedor junto da referência, comprovante http(s).
    const lido = darBaixaSchema.safeParse({
      pay: true,
      external_provider: input.external_provider,
      external_ref: input.external_ref,
      proof_url: input.proof_url,
      paid_on: input.paid_on,
    });
    if (!lido.success) return recusa("dados_invalidos", `${primeiroErro(lido.error)}. Nada foi alterado.`);

    const r = await darBaixa(ctx.supabase, { orgId: ctx.organizationId, id: input.entry_id, dados: lido.data });
    if (!r.ok) {
      if (r.status === 409) {
        // O índice único (organização, provedor, referência) recusou: este
        // pagamento já quitou OUTRO lançamento. Nomeia qual, para o agente não
        // repetir nem procurar.
        const outro = lido.data.external_ref
          ? await lancamentoDaReferencia(ctx, lido.data.external_provider ?? null, lido.data.external_ref)
          : null;
        if (outro && outro !== input.entry_id) {
          return recusa(
            "pagamento_ja_registrado",
            `este pagamento (${lido.data.external_provider} ${lido.data.external_ref}) já deu baixa em ` +
              "outro lançamento; nada foi alterado. Não registre o mesmo pagamento duas vezes.",
            { entry_id: input.entry_id, outro_lancamento_id: outro },
          );
        }
        return recusa("ja_pago", `${r.message} Nada foi alterado.`, { entry_id: input.entry_id });
      }
      return recusaDoDesfecho(r);
    }
    if (r.data.ja_pago) return jaPago(r.data.id);

    const a = auditoriaDoContexto(ctx, {
      amount_cents: r.data.amount_cents,
      direction: r.data.direction,
      external_provider: r.data.external_provider,
      external_ref: r.data.external_ref,
      has_proof: Boolean(r.data.proof_url),
      paid_at: r.data.paid_at,
    });
    await audit({
      action: "financeiro.lancamento_pago",
      organizationId: ctx.organizationId,
      actorUserId: a.actorUserId,
      actorApiTokenId: a.actorApiTokenId,
      resourceType: "financial_entry",
      resourceId: r.data.id,
      requestId: a.requestId,
      metadata: a.metadata,
    });

    return { baixado: true, lancamento: r.data };
  },
};

/** O lançamento DESTA organização que já carrega a referência externa. */
async function lancamentoDaReferencia(
  ctx: McpContext,
  provedor: string | null,
  referencia: string,
): Promise<string | null> {
  let q = ctx.supabase
    .from("financial_entries")
    .select("id")
    .eq("organization_id", ctx.organizationId)
    .eq("external_ref", referencia);
  if (provedor) q = q.eq("external_provider", provedor);
  const { data } = await q.limit(1).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}

/** O lançamento DESTA organização que já carrega a referência de origem. */
async function lancamentoDaOrigem(ctx: McpContext, referencia: string): Promise<string | null> {
  const { data } = await ctx.supabase
    .from("financial_entries")
    .select("id")
    .eq("organization_id", ctx.organizationId)
    .eq("source_ref", referencia.trim())
    .limit(1)
    .maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}

function jaPago(id: string) {
  return recusa(
    "ja_pago",
    "este lançamento já estava pago; nada foi alterado. Não dê baixa de novo — se o pagamento " +
      "foi registrado errado, use financeiro_estornar.",
    { entry_id: id },
  );
}

// ---------------------------------------------------------------------------
// financeiro_estornar
// ---------------------------------------------------------------------------

const estornarInputShape = {
  entry_id: z.string().describe("O lançamento PAGO a estornar (id de financeiro_listar_lancamentos)."),
  motivo: z.string().min(1).max(200).describe("Por que está estornando (vai na descrição do estorno)."),
};

/** O nome de cada recusa do estorno, para o agente. */
const MOTIVO_DO_ESTORNO = {
  pendente: "pendente_nao_se_estorna",
  ja_e_estorno: "estorno_nao_se_estorna",
  de_comanda: "lancamento_de_comanda",
  ja_estornado: "ja_estornado",
} as const;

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
  // O mesmo degrau de quem lança: estornar é registrar o lançamento contrário.
  requiresRole: "agent",
  requiresScope: "mcp:write",
  handler: async (input, ctx) => {
    const barrado = portaoDaEscrita(ctx);
    if (barrado) return barrado;
    if (!ehUuid(input.entry_id)) return LANCAMENTO_NAO_ENCONTRADO;

    return comChaveDoPedido(
      ctx,
      "financeiro_estornar",
      input,
      async () => {
        const r = await estornarLancamento(ctx.supabase, {
          orgId: ctx.organizationId,
          userId: null,
          id: input.entry_id,
          motivo: input.motivo,
        });
        if (!r.ok) {
          if (r.motivo && r.motivo !== "nao_encontrado") {
            return recusa(MOTIVO_DO_ESTORNO[r.motivo], `${r.message} Nada foi feito.`, {
              entry_id: input.entry_id,
              ...(r.estorno_id ? { estorno_id: r.estorno_id } : {}),
            });
          }
          return recusaDoDesfecho(r);
        }

        const a = auditoriaDoContexto(ctx, {
          reverses_entry_id: input.entry_id,
          amount_cents: r.data.amount_cents,
          currency: r.data.currency,
          motivo: input.motivo,
        });
        await audit({
          action: "financeiro.lancamento_estornado",
          organizationId: ctx.organizationId,
          actorUserId: a.actorUserId,
          actorApiTokenId: a.actorApiTokenId,
          resourceType: "financial_entry",
          resourceId: r.data.id,
          requestId: a.requestId,
          metadata: a.metadata,
        });

        return { estornado: true, estorno: r.data, lancamento_original_id: input.entry_id };
      },
      { derivarDe: input },
    );
  },
};

// ---------------------------------------------------------------------------
// financeiro_editar_pendente e financeiro_cancelar (migration 9854)
// ---------------------------------------------------------------------------

/** O nome de cada recusa de pendente, para o agente. */
const MOTIVO_DO_PENDENTE = { ja_pago: "ja_pago", nao_manual: "lancamento_de_comanda" } as const;

const editarInputShape = {
  entry_id: z.string().describe("O lançamento PENDENTE a editar (id de financeiro_listar_lancamentos)."),
  entry_date: z.string().optional().describe("O novo vencimento, AAAA-MM-DD."),
  description: z.string().optional().describe("A nova descrição."),
};

export const financeiroEditarPendente: McpToolDefinition<typeof editarInputShape> = {
  name: "financeiro_editar_pendente",
  description:
    "Corrige o vencimento (entry_date) e/ou a descrição de um lançamento PENDENTE. Pago não muda " +
    "(para desfazer, financeiro_estornar); valor, conta e moeda também não — título com valor " +
    "errado se cancela (financeiro_cancelar) e se lança de novo. Exige no token a permissão " +
    "area.financeiro.escrita.",
  inputSchema: editarInputShape,
  category: "write",
  // Paridade com `PATCH /api/v1/financeiro/lancamentos/[id]`, que exige `agent`.
  requiresRole: "agent",
  requiresScope: "mcp:write",
  handler: async (input, ctx) => {
    const barrado = portaoDaEscrita(ctx);
    if (barrado) return barrado;
    if (!ehUuid(input.entry_id)) return LANCAMENTO_NAO_ENCONTRADO;

    // A MESMA validação do PATCH (`editarPendenteSchema`).
    const lido = editarPendenteSchema.safeParse({
      ...(input.entry_date !== undefined ? { entry_date: input.entry_date } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
    });
    if (!lido.success) return recusa("dados_invalidos", `${primeiroErro(lido.error)}. Nada foi alterado.`);

    const r = await editarPendente(ctx.supabase, { orgId: ctx.organizationId, id: input.entry_id, dados: lido.data });
    if (!r.ok) {
      if (r.motivo) {
        return recusa(MOTIVO_DO_PENDENTE[r.motivo], `${r.message} Nada foi alterado.`, { entry_id: input.entry_id });
      }
      return recusaDoDesfecho(r);
    }

    const a = auditoriaDoContexto(ctx, {
      entry_date_anterior: r.data.entry_date_anterior,
      entry_date: r.data.entry_date,
      descricao_mudou: lido.data.description !== undefined,
    });
    await audit({
      action: "financeiro.lancamento_editado",
      organizationId: ctx.organizationId,
      actorUserId: a.actorUserId,
      actorApiTokenId: a.actorApiTokenId,
      resourceType: "financial_entry",
      resourceId: r.data.id,
      requestId: a.requestId,
      metadata: a.metadata,
    });

    return {
      editado: true,
      lancamento: { id: r.data.id, entry_date: r.data.entry_date, description: r.data.description },
    };
  },
};

const cancelarInputShape = {
  entry_id: z.string().describe("O lançamento PENDENTE a cancelar (id de financeiro_listar_lancamentos)."),
  motivo: z.string().min(1).max(200).describe("Por que está cancelando (vai no registro de auditoria)."),
};

export const financeiroCancelar: McpToolDefinition<typeof cancelarInputShape> = {
  name: "financeiro_cancelar",
  description:
    "Cancela um lançamento PENDENTE lançado à mão: ele sai da lista e do a receber/a pagar, e o " +
    "registro de auditoria guarda que existiu e o motivo. Pago não se cancela (use " +
    "financeiro_estornar); o de comanda se desfaz pela comanda. Exige no token a permissão " +
    "area.financeiro.escrita.",
  inputSchema: cancelarInputShape,
  category: "write",
  // Paridade com `DELETE /api/v1/financeiro/lancamentos/[id]`, que exige `agent`.
  requiresRole: "agent",
  requiresScope: "mcp:write",
  handler: async (input, ctx) => {
    const barrado = portaoDaEscrita(ctx);
    if (barrado) return barrado;
    if (!ehUuid(input.entry_id)) return LANCAMENTO_NAO_ENCONTRADO;

    const r = await cancelarLancamento(ctx.supabase, { orgId: ctx.organizationId, id: input.entry_id });
    if (!r.ok) {
      if (r.motivo) {
        return recusa(MOTIVO_DO_PENDENTE[r.motivo], `${r.message} Nada foi feito.`, { entry_id: input.entry_id });
      }
      return recusaDoDesfecho(r);
    }

    const a = auditoriaDoContexto(ctx, {
      amount_cents: r.data.amount_cents,
      currency: r.data.currency,
      motivo: input.motivo,
    });
    await audit({
      action: "financeiro.lancamento_removido",
      organizationId: ctx.organizationId,
      actorUserId: a.actorUserId,
      actorApiTokenId: a.actorApiTokenId,
      resourceType: "financial_entry",
      resourceId: input.entry_id,
      requestId: a.requestId,
      metadata: a.metadata,
    });

    return { cancelado: true, entry_id: input.entry_id };
  },
};

export const financeiroTools = [
  financeiroContasECategorias,
  financeiroResumo,
  financeiroListarLancamentos,
  financeiroLancar,
  financeiroDarBaixa,
  financeiroEstornar,
  financeiroEditarPendente,
  financeiroCancelar,
] as const;
