import { describe, expect, it } from "vitest";

import { marcasDoEixo } from "./serie";

describe("marcasDoEixo", () => {
  it("máximo pequeno: todo inteiro, sem pular (o caso 4, 2, 1, 0)", () => {
    expect(marcasDoEixo(3)).toEqual({ ticks: [0, 1, 2, 3], domain: [0, 3] });
    expect(marcasDoEixo(4).ticks).toEqual([0, 1, 2, 3, 4]);
  });
  it("passo 1, 2 ou 5 × 10ⁿ, no máximo 5 intervalos, uniforme", () => {
    expect(marcasDoEixo(7).ticks).toEqual([0, 2, 4, 6, 8]);
    expect(marcasDoEixo(38_500).ticks).toEqual([0, 10_000, 20_000, 30_000, 40_000]);
    for (const m of [1, 9, 13, 99, 1234, 50_001]) {
      const { ticks, domain } = marcasDoEixo(m);
      expect(ticks.length - 1).toBeLessThanOrEqual(5);
      expect(domain[1]).toBeGreaterThanOrEqual(m);
      const passos = new Set(ticks.slice(1).map((v, i) => v - ticks[i]!));
      expect(passos.size).toBe(1);
    }
  });
  it("sem dado: eixo 0 a 1, nunca vazio", () => {
    expect(marcasDoEixo(0)).toEqual({ ticks: [0, 1], domain: [0, 1] });
  });
});
