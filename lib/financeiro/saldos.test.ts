import { describe, expect, it, vi } from "vitest";

import { criarLancamentoSchema, filtroDeLancamentosSchema } from "./lancamentos";
import { filtroDosTotaisSchema, saldoDasContas, somarDias, totaisDaSelecao } from "./saldos";

const ORG = "11111111-1111-4111-8111-111111111111";
const CONTA = "22222222-2222-4222-8222-222222222222";
const FORNECEDOR = "33333333-3333-4333-8333-333333333333";

/** Um client falso: a organização diz o fuso; o rpc devolve o que o teste manda. */
function client(linhas: unknown[]) {
  const rpc = vi.fn(async () => ({ data: linhas, error: null }));
  const from = vi.fn(() => ({
    select: () => ({
      eq: () => ({ maybeSingle: async () => ({ data: { timezone: "America/Sao_Paulo" }, error: null }) }),
    }),
  }));
  return { rpc, from } as unknown as Parameters<typeof saldoDasContas>[0] & { rpc: typeof rpc };
}

describe("somarDias", () => {
  it("atravessa o fim do mês e do ano sem fuso", () => {
    expect(somarDias("2026-12-30", 30)).toBe("2027-01-29");
    expect(somarDias("2026-02-28", 1)).toBe("2026-03-01");
  });
});

describe("saldoDasContas", () => {
  it("devolve cada conta na moeda dela, sem somar moedas", async () => {
    const c = client([
      { account_id: CONTA, name: "Itaú", kind: "bank", currency: "brl", is_active: true, opening_balance_cents: "100", entradas_cents: "500", saidas_cents: "200", saldo_cents: "400" },
      { account_id: "x", name: "Caixa EUR", kind: "cash", currency: "EUR", is_active: true, opening_balance_cents: 0, entradas_cents: 0, saidas_cents: 0, saldo_cents: 0 },
    ]);
    const r = await saldoDasContas(c, ORG);
    expect(c.rpc).toHaveBeenCalledWith("fn_financeiro_saldo_das_contas", { p_org: ORG });
    expect(r.ok && r.data.map((l) => [l.currency, l.saldo_cents])).toEqual([
      ["BRL", 400],
      ["EUR", 0],
    ]);
  });
});

describe("totaisDaSelecao", () => {
  it("vence_em_dias vira de hoje (fuso da empresa) até hoje + N", async () => {
    const c = client([{ currency: "BRL", aberto_qtd: 2, aberto_cents: 300, vencido_qtd: 0, vencido_cents: 0, pago_qtd: 0, pago_cents: 0 }]);
    const filtro = filtroDosTotaisSchema.parse({ direction: "in", vence_em_dias: "30" });
    const r = await totaisDaSelecao(c, ORG, filtro, new Date("2026-12-31T01:00:00Z"));
    // 01h UTC do dia 31 ainda é dia 30 em São Paulo.
    expect(c.rpc).toHaveBeenCalledWith(
      "fn_financeiro_totais_da_selecao",
      expect.objectContaining({ p_org: ORG, p_hoje: "2026-12-30", p_de: "2026-12-30", p_ate: "2027-01-29", p_direction: "in" }),
    );
    expect(r.ok && r.data.por_moeda[0]).toMatchObject({ currency: "BRL", aberto_qtd: 2, aberto_cents: 300 });
  });

  it("passa conta e fornecedor ao banco e recusa período invertido", async () => {
    const c = client([]);
    const ok = await totaisDaSelecao(c, ORG, filtroDosTotaisSchema.parse({ account_id: CONTA, supplier_id: FORNECEDOR }));
    expect(ok.ok).toBe(true);
    expect(c.rpc).toHaveBeenCalledWith(
      "fn_financeiro_totais_da_selecao",
      expect.objectContaining({ p_account: CONTA, p_supplier: FORNECEDOR, p_de: null, p_ate: null }),
    );
    const invertido = await totaisDaSelecao(c, ORG, filtroDosTotaisSchema.parse({ de: "2026-12-10", ate: "2026-12-01" }));
    expect(invertido).toMatchObject({ ok: false, status: 422 });
  });

  it("o filtro dos totais não aceita situação (devolve as três de uma vez)", () => {
    expect(filtroDosTotaisSchema.parse({ status: "paid" })).not.toHaveProperty("status");
  });
});

describe("fornecedor no lançamento (9904)", () => {
  const base = { account_id: CONTA, amount_cents: 100, description: "Aluguel", entry_date: "2026-12-30" };

  it("aceita fornecedor na saída e recusa na entrada", () => {
    expect(criarLancamentoSchema.safeParse({ ...base, direction: "out", supplier_id: FORNECEDOR }).success).toBe(true);
    expect(criarLancamentoSchema.safeParse({ ...base, direction: "in", supplier_id: FORNECEDOR }).success).toBe(false);
  });

  it("a lista filtra por direção, conta e fornecedor", () => {
    expect(filtroDeLancamentosSchema.parse({ direction: "out", account_id: CONTA, supplier_id: FORNECEDOR })).toMatchObject({
      direction: "out",
      account_id: CONTA,
      supplier_id: FORNECEDOR,
    });
    expect(filtroDeLancamentosSchema.safeParse({ direction: "lado" }).success).toBe(false);
  });
});
