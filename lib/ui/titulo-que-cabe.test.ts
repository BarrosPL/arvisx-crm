/**
 * A régua do título do cabeçalho do celular: os três degraus de
 * `ajusteQueCabe`. A medida em pixel de verdade (fonte, largura da caixa) é do
 * navegador — `tests/e2e/celular-cabe-na-tela.spec.ts` mede o cabeçalho a 360
 * e 390px; aqui fica a decisão, com uma régua fingida de 15px por caractere a
 * 30px (proporcional ao tamanho).
 */
import { describe, expect, it } from "vitest";

import { PISO_DO_TITULO, ajusteQueCabe } from "./titulo-que-cabe";

/** Largura do texto: `n` caracteres de meia letra-eme cada. */
function regua(caracteres: number, caixa: number) {
  return (px: number) => caracteres * px * 0.5 <= caixa;
}

describe("ajusteQueCabe", () => {
  it("cabe no tamanho do desenho: fica nele, numa linha", () => {
    expect(ajusteQueCabe(regua(6, 200), 30)).toEqual({ px: 30, duasLinhas: false });
  });

  it("não cabe a 30px: o maior tamanho que cabe, entre 30 e o piso", () => {
    // "Conversas" (9) numa caixa de 131px — a conta do topo de Conversas a 375px.
    expect(ajusteQueCabe(regua(9, 131), 30)).toEqual({ px: 29, duasLinhas: false });
    // "Funil de vendas" (15) em 175px.
    expect(ajusteQueCabe(regua(15, 175), 30)).toEqual({ px: 23, duasLinhas: false });
  });

  it("nem no piso cabe numa linha: o piso, em duas linhas", () => {
    expect(ajusteQueCabe(regua(40, 131), 30)).toEqual({ px: PISO_DO_TITULO, duasLinhas: true });
  });

  it("tela rolada (20px) não cresce, e não desce abaixo do piso", () => {
    expect(ajusteQueCabe(regua(6, 200), 20)).toEqual({ px: 20, duasLinhas: false });
    expect(ajusteQueCabe(regua(30, 131), 20)).toEqual({ px: 20, duasLinhas: true });
  });
});
