import { describe, expect, it } from "vitest";

import {
  estaVencido,
  hrefDoFaturamento,
  parametrosDoVinculo,
  resumirLancamentos,
  type LancamentoDoVinculo,
} from "./resumo-do-vinculo";

const l = (p: Partial<LancamentoDoVinculo> & { id: string }): LancamentoDoVinculo => ({
  direction: "in",
  amount_cents: 1000,
  currency: "BRL",
  description: null,
  entry_date: "2026-12-20",
  status: "pending",
  ...p,
});

const HOJE = "2026-12-24";

describe("resumirLancamentos", () => {
  it("soma em aberto e pago por moeda, sem misturar moedas", () => {
    const r = resumirLancamentos(
      [
        l({ id: "1", amount_cents: 10_000, entry_date: "2026-12-30" }),
        l({ id: "2", amount_cents: 5_000, currency: "EUR", entry_date: "2026-12-30" }),
        l({ id: "3", amount_cents: 7_000, status: "paid" }),
        l({ id: "4", amount_cents: 3_000, status: "paid", currency: "eur" }),
      ],
      HOJE,
    );
    expect([...r.emAberto]).toEqual([
      ["BRL", 10_000],
      ["EUR", 5_000],
    ]);
    expect([...r.pago]).toEqual([
      ["BRL", 7_000],
      ["EUR", 3_000],
    ]);
    expect(r.vencido.size).toBe(0);
    expect(r.quantidadeVencidos).toBe(0);
  });

  it("vencido é pendente com data ANTES de hoje; hoje ainda não venceu", () => {
    const r = resumirLancamentos(
      [
        l({ id: "a", amount_cents: 2_000, entry_date: "2026-12-23" }),
        l({ id: "b", amount_cents: 4_000, entry_date: HOJE }),
        l({ id: "c", amount_cents: 8_000, entry_date: "2026-12-01", status: "paid" }),
      ],
      HOJE,
    );
    expect([...r.vencido]).toEqual([["BRL", 2_000]]);
    expect(r.quantidadeVencidos).toBe(1);
    // Vencido continua em aberto.
    expect(r.emAberto.get("BRL")).toBe(6_000);
    expect(estaVencido({ status: "pending", entry_date: HOJE }, HOJE)).toBe(false);
    expect(estaVencido({ status: "paid", entry_date: "2026-01-01" }, HOJE)).toBe(false);
  });

  it("saída subtrai: o estorno anula o pago em vez de dobrar", () => {
    const r = resumirLancamentos(
      [
        l({ id: "p", amount_cents: 9_000, status: "paid" }),
        l({ id: "e", amount_cents: 9_000, status: "paid", direction: "out" }),
      ],
      HOJE,
    );
    expect(r.pago.get("BRL")).toBe(0);
  });

  it("vazio: nenhum total e nenhuma linha", () => {
    const r = resumirLancamentos([], HOJE);
    expect(r.total).toBe(0);
    expect(r.emAberto.size + r.pago.size + r.vencido.size).toBe(0);
    expect(r.ultimos).toEqual([]);
  });

  it("a lista curta guarda a ordem do GET e corta no limite", () => {
    const linhas = Array.from({ length: 7 }, (_, i) => l({ id: String(i) }));
    const r = resumirLancamentos(linhas, HOJE);
    expect(r.ultimos.map((x) => x.id)).toEqual(["0", "1", "2", "3", "4"]);
    expect(r.total).toBe(7);
  });
});

describe("links", () => {
  it("monta o filtro do GET e o Faturamento filtrado", () => {
    expect(parametrosDoVinculo({ contact_id: "c1" })).toBe("contact_id=c1");
    expect(parametrosDoVinculo({ crm_lead_id: "n1" })).toBe("crm_lead_id=n1");
    expect(hrefDoFaturamento({ crm_lead_id: "n1" })).toBe("/app/financeiro/a-receber?crm_lead_id=n1&situacao=todos");
    expect(hrefDoFaturamento({ contact_id: "c1" }, { vencidos: true })).toBe(
      "/app/financeiro/a-receber?contact_id=c1&situacao=vencidos",
    );
  });
});
