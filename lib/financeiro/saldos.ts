/**
 * AS LEITURAS SOMADAS DO FINANCEIRO (migration 9904): o saldo de cada conta e
 * os totais da seleção de A receber / A pagar.
 *
 * Quem chama: a API REST (`/api/v1/financeiro/saldos`,
 * `/api/v1/financeiro/lancamentos/totais`) e as ferramentas do MCP
 * (`financeiro_resumo`, `financeiro_listar_lancamentos`). As duas portas leem
 * pelas MESMAS funções, e quem soma é o banco (`fn_financeiro_saldo_das_contas`
 * e `fn_financeiro_totais_da_selecao`): a tela nunca soma a página que vê.
 *
 * ⚠️ MOEDAS NÃO SE SOMAM. Cada saldo está na moeda da conta; cada total vem
 * numa linha por moeda. Nada aqui junta duas moedas.
 *
 * ⚠️ A ORGANIZAÇÃO vem de fonte confiável (sessão ou linha do token) e vai
 * como parâmetro; com a service role ela é a única cerca, com a sessão a RLS é
 * o piso.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { filtroDeLancamentosSchema, hojeNaOrganizacao, type Desfecho } from "./lancamentos";

/** O saldo corrente de uma conta: saldo inicial + entradas pagas − saídas pagas. */
export type SaldoDaConta = {
  account_id: string;
  name: string;
  kind: "cash" | "bank" | "other" | string;
  currency: string;
  is_active: boolean;
  opening_balance_cents: number;
  entradas_cents: number;
  saidas_cents: number;
  saldo_cents: number;
};

/** O total de uma moeda dentro da seleção. */
export type TotaisDaMoeda = {
  currency: string;
  /** Pendentes, vencidos inclusos. */
  aberto_qtd: number;
  aberto_cents: number;
  /** Pendentes com vencimento antes de hoje (dia civil da organização). */
  vencido_qtd: number;
  vencido_cents: number;
  /** Pagos (recebidos, na lista de entradas). */
  pago_qtd: number;
  pago_cents: number;
};

/** O total da seleção por moeda, e o dia que decidiu o que está vencido. */
export type TotaisDaSelecao = { hoje: string; de: string | null; ate: string | null; por_moeda: TotaisDaMoeda[] };

/** O teto da janela "vence nos próximos N dias" (a Visão geral usa 30). */
export const JANELA_MAXIMA_DE_VENCIMENTO = 366;

/**
 * O filtro dos totais: o MESMO do GET de lançamentos, mais `vence_em_dias`
 * (de hoje até hoje + N, no fuso da organização — a Visão geral pede 30).
 * `status` não entra: os totais devolvem as três situações de uma vez.
 */
export const filtroDosTotaisSchema = filtroDeLancamentosSchema.omit({ status: true }).extend({
  vence_em_dias: z.preprocess(
    (v) => (v === "" || v === null ? undefined : v),
    z.coerce.number().int().min(0).max(JANELA_MAXIMA_DE_VENCIMENTO).optional(),
  ),
});
export type FiltroDosTotais = z.infer<typeof filtroDosTotaisSchema>;

const numero = (v: unknown): number => {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : 0;
  return Number.isFinite(n) ? n : 0;
};

/** O dia `AAAA-MM-DD` somado de `dias` (aritmética de calendário em UTC, sem fuso). */
export function somarDias(dia: string, dias: number): string {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * O saldo de cada conta da organização (ativas primeiro, por nome). Inclui as
 * inativas: dinheiro que ficou numa conta desativada continua sendo dinheiro;
 * quem mostra decide se as lista.
 */
export async function saldoDasContas(
  supabase: SupabaseClient,
  orgId: string,
): Promise<Desfecho<SaldoDaConta[]>> {
  const { data, error } = await supabase.rpc("fn_financeiro_saldo_das_contas", { p_org: orgId });
  if (error) return { ok: false, status: 500, code: "internal_error", message: error.message };
  const linhas = (data ?? []) as Array<Record<string, unknown>>;
  return {
    ok: true,
    data: linhas.map((l) => ({
      account_id: String(l.account_id),
      name: String(l.name ?? ""),
      kind: String(l.kind ?? "other"),
      currency: String(l.currency ?? "").toUpperCase(),
      is_active: l.is_active !== false,
      opening_balance_cents: numero(l.opening_balance_cents),
      entradas_cents: numero(l.entradas_cents),
      saidas_cents: numero(l.saidas_cents),
      saldo_cents: numero(l.saldo_cents),
    })),
  };
}

/**
 * Os totais da seleção (em aberto, vencido e pago), por moeda.
 *
 * "Vencido" é pendente com vencimento antes de HOJE no fuso da organização — a
 * mesma régua do `status=overdue` do GET. Com `vence_em_dias`, o período vira
 * de hoje a hoje + N (o que vence nos próximos dias, sem os vencidos).
 */
export async function totaisDaSelecao(
  supabase: SupabaseClient,
  orgId: string,
  filtro: FiltroDosTotais,
  agora: Date = new Date(),
): Promise<Desfecho<TotaisDaSelecao>> {
  const hoje = await hojeNaOrganizacao(supabase, orgId, agora);
  const de = filtro.vence_em_dias !== undefined ? hoje : (filtro.de ?? null);
  const ate = filtro.vence_em_dias !== undefined ? somarDias(hoje, filtro.vence_em_dias) : (filtro.ate ?? null);
  if (de && ate && de > ate) {
    return { ok: false, status: 422, code: "validation_failed", message: "A data inicial (de) é depois da final (ate)." };
  }
  const { data, error } = await supabase.rpc("fn_financeiro_totais_da_selecao", {
    p_org: orgId,
    p_hoje: hoje,
    p_direction: filtro.direction ?? null,
    p_de: de,
    p_ate: ate,
    p_contact: filtro.contact_id ?? null,
    p_lead: filtro.crm_lead_id ?? null,
    p_account: filtro.account_id ?? null,
    p_supplier: filtro.supplier_id ?? null,
    p_currency: filtro.currency ?? null,
  });
  if (error) return { ok: false, status: 500, code: "internal_error", message: error.message };
  const linhas = (data ?? []) as Array<Record<string, unknown>>;
  return {
    ok: true,
    data: {
      hoje,
      de,
      ate,
      por_moeda: linhas.map((l) => ({
        currency: String(l.currency ?? "").toUpperCase(),
        aberto_qtd: numero(l.aberto_qtd),
        aberto_cents: numero(l.aberto_cents),
        vencido_qtd: numero(l.vencido_qtd),
        vencido_cents: numero(l.vencido_cents),
        pago_qtd: numero(l.pago_qtd),
        pago_cents: numero(l.pago_cents),
      })),
    },
  };
}
