/**
 * O RESUMO FINANCEIRO DE UM CLIENTE OU NEGÓCIO — o bloco "Financeiro" da ficha
 * do contato e do negócio (migration 9850: `financial_entries.contact_id` e
 * `crm_lead_id`).
 *
 * Pura: recebe as linhas que o GET `/api/v1/financeiro/lancamentos` já devolveu
 * (filtradas por `contact_id` ou `crm_lead_id`) e o dia de hoje no fuso da
 * organização, e só SOMA o que veio. Nenhuma consulta nova.
 *
 * ⚠️ MOEDAS DIFERENTES NÃO SE SOMAM (#1531): cada total é um mapa moeda →
 * centavos, escrito com `formatSomaPorMoeda` (lib/money.ts), como o Faturamento.
 *
 * ⚠️ O SINAL VEM DE `direction`. Entrada soma, saída subtrai: o estorno é um
 * contra-lançamento (direção oposta), e somar os dois em valor absoluto
 * mostraria pago em dobro um dinheiro que foi devolvido.
 *
 * "Vencido" é a MESMA régua do `status=overdue` do GET
 * (`aplicarFiltroDeLancamentos`): pendente com `entry_date` antes de hoje, no
 * fuso da organização (`hojeNaOrganizacao`). Comparar `yyyy-MM-dd` como texto é
 * comparar datas.
 */
import type { LinhaDeLancamento } from "./lancamentos";

/** O que o bloco precisa de cada linha — o subconjunto de `COLUNAS_DO_LANCAMENTO`. */
export type LancamentoDoVinculo = Pick<
  LinhaDeLancamento,
  "id" | "direction" | "amount_cents" | "currency" | "description" | "entry_date" | "status"
>;

export type ResumoDoVinculo = {
  /** Pendentes (vencidos inclusive), por moeda. */
  emAberto: Map<string, number>;
  /** Só os pendentes vencidos, por moeda. */
  vencido: Map<string, number>;
  /** Pagos, por moeda. */
  pago: Map<string, number>;
  quantidadeVencidos: number;
  /** Os mais recentes primeiro (a ordem do GET), até `limite`. */
  ultimos: LancamentoDoVinculo[];
  /** Quantas linhas vieram ao todo. */
  total: number;
};

/** Quantas linhas a lista curta do bloco mostra. */
export const ULTIMOS_DO_BLOCO = 5;

export function estaVencido(l: Pick<LancamentoDoVinculo, "status" | "entry_date">, hoje: string): boolean {
  return l.status === "pending" && l.entry_date < hoje;
}

function somar(mapa: Map<string, number>, l: LancamentoDoVinculo): void {
  const moeda = (l.currency || "BRL").toUpperCase();
  const sinal = l.direction === "out" ? -1 : 1;
  mapa.set(moeda, (mapa.get(moeda) ?? 0) + sinal * l.amount_cents);
}

export function resumirLancamentos(
  linhas: readonly LancamentoDoVinculo[],
  hoje: string,
  limite: number = ULTIMOS_DO_BLOCO,
): ResumoDoVinculo {
  const emAberto = new Map<string, number>();
  const vencido = new Map<string, number>();
  const pago = new Map<string, number>();
  let quantidadeVencidos = 0;
  for (const l of linhas) {
    if (l.status === "paid") {
      somar(pago, l);
      continue;
    }
    somar(emAberto, l);
    if (estaVencido(l, hoje)) {
      somar(vencido, l);
      quantidadeVencidos += 1;
    }
  }
  return {
    emAberto,
    vencido,
    pago,
    quantidadeVencidos,
    ultimos: linhas.slice(0, limite),
    total: linhas.length,
  };
}

/** O vínculo do bloco: o cliente OU o negócio. */
export type VinculoFinanceiro = { contact_id: string } | { crm_lead_id: string };

/** A query string do GET (e do link para o Faturamento) para o vínculo. */
export function parametrosDoVinculo(vinculo: VinculoFinanceiro): string {
  return "contact_id" in vinculo
    ? `contact_id=${encodeURIComponent(vinculo.contact_id)}`
    : `crm_lead_id=${encodeURIComponent(vinculo.crm_lead_id)}`;
}

/**
 * Financeiro › A receber filtrado pelo vínculo: todas as situações, ou só os
 * vencidos. Era o Faturamento até a fase 1 do Módulo Financeiro (30/12/2026);
 * o endereço antigo redireciona para cá com a mesma query.
 */
export function hrefDoFaturamento(vinculo: VinculoFinanceiro, opcoes: { vencidos?: boolean } = {}): string {
  const base = `/app/financeiro/a-receber?${parametrosDoVinculo(vinculo)}`;
  return `${base}&situacao=${opcoes.vencidos ? "vencidos" : "todos"}`;
}

/**
 * Soma por moeda das linhas de UMA direção, em valor absoluto — o total do
 * filtro "Vencidos" do Faturamento, que separa o que se tem a receber (`in`)
 * do que se tem a pagar (`out`): somar os dois com sinal daria um número que
 * não é nenhum dos dois.
 */
export function somaPorMoedaDaDirecao(
  linhas: readonly Pick<LancamentoDoVinculo, "direction" | "amount_cents" | "currency">[],
  direction: "in" | "out",
): Map<string, number> {
  const mapa = new Map<string, number>();
  for (const l of linhas) {
    if (l.direction !== direction) continue;
    const moeda = (l.currency || "BRL").toUpperCase();
    mapa.set(moeda, (mapa.get(moeda) ?? 0) + l.amount_cents);
  }
  return mapa;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type FiltroDaUrlDoFaturamento = {
  vencidos: boolean;
  vinculo: VinculoFinanceiro | null;
};

/**
 * Lê `?situacao=vencidos&contact_id=|crm_lead_id=` (os links do bloco). Id que
 * não é UUID é ignorado — o GET recusaria com 422 e a tela abriria em erro por
 * causa de um link colado pela metade.
 */
export function filtroDaUrlDoFaturamento(
  params: Record<string, string | string[] | undefined>,
): FiltroDaUrlDoFaturamento {
  const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const contato = um(params.contact_id);
  const negocio = um(params.crm_lead_id);
  const vinculo: VinculoFinanceiro | null =
    negocio && UUID.test(negocio)
      ? { crm_lead_id: negocio }
      : contato && UUID.test(contato)
        ? { contact_id: contato }
        : null;
  return { vencidos: um(params.situacao) === "vencidos", vinculo };
}
