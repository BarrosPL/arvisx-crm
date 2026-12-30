/**
 * O NÚMERO DO CARTÃO CABE NO CARTÃO (fotos de 24/12, 1440 px): "R$ 1.778,00"
 * passava da borda direita do cartão de destaque Faturado.
 *
 * jsdom não calcula layout, então o teste cobra a REGRA: o cartão é
 * `@container`, o número tem teto proporcional à largura do cartão (`cqi`) que
 * fica menor quanto mais longo o texto, o tamanho do desenho continua sendo o
 * teto de cima (`min()`), e a rede `overflow-wrap:anywhere` impede vazar.
 * (A coluna "Ações" da lista de títulos é cobrada em `financeiro-titulos.test.tsx`.)
 */
import { describe, expect, it } from "vitest";

import { classeDoNumeroQueCabe } from "@/app/app/financeiro/relatorios/_numero-que-cabe";

const tetoEmCqi = (classe: string) => {
  const casado = /lg:\[&_\[data-valor\]\]:text-\[length:min\([\d.]+rem,([\d.]+)cqi\)\]/.exec(classe);
  expect(casado, classe).not.toBeNull();
  return Number(casado![1]);
};

describe("número que cabe no cartão", () => {
  it("o cartão é container e o número nunca vaza", () => {
    const classe = classeDoNumeroQueCabe("R$ 1.778,00", true);
    expect(classe).toContain("@container");
    expect(classe).toContain("[&_[data-valor]]:[overflow-wrap:anywhere]");
  });

  it("destaque mantém 2,6rem como teto no computador e 1,75rem no celular", () => {
    const classe = classeDoNumeroQueCabe("R$ 1.778,00", true);
    expect(classe).toContain("lg:[&_[data-valor]]:text-[length:min(2.6rem,");
    expect(classe).toMatch(/(^| )\[&_\[data-valor\]\]:text-\[length:min\(1\.75rem,/);
  });

  it("texto mais longo ganha teto menor; 11 caracteres cabem em ~16cqi", () => {
    const curto = tetoEmCqi(classeDoNumeroQueCabe("R$ 592,67", true));
    const medio = tetoEmCqi(classeDoNumeroQueCabe("R$ 1.778,00", true));
    const longo = tetoEmCqi(classeDoNumeroQueCabe("R$ 123.456,78", true));
    const enorme = tetoEmCqi(classeDoNumeroQueCabe("R$ 12.345.678,90", true));
    expect(curto).toBeGreaterThan(medio);
    expect(medio).toBeGreaterThan(longo);
    expect(longo).toBeGreaterThan(enorme);
    // Dígito tabular ≈ 0,55em: N caracteres cabem com 100 / (N × 0,55) cqi.
    for (const texto of ["R$ 592,67", "R$ 1.778,00", "R$ 123.456,78", "R$ 12.345.678,90"]) {
      expect(tetoEmCqi(classeDoNumeroQueCabe(texto, true))).toBeLessThanOrEqual(
        100 / (texto.length * 0.55),
      );
    }
  });
});
