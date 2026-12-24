import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CelulaDoPainel, FaixaDeNumeros, GradeDoPainel } from "./GradeDoPainel";

describe("<GradeDoPainel>", () => {
  it("empilha no celular e usa 12 colunas no computador", () => {
    render(
      <GradeDoPainel data-testid="g">
        <CelulaDoPainel colunas={4} data-testid="c">
          x
        </CelulaDoPainel>
      </GradeDoPainel>,
    );
    expect(screen.getByTestId("g").className).toContain("grid-cols-1");
    expect(screen.getByTestId("g").className).toContain("lg:grid-cols-12");
    expect(screen.getByTestId("c").className).toContain("lg:col-span-4");
  });

  it("faixa de números: 2 no celular, N no computador; grupo nomeado", () => {
    render(
      <FaixaDeNumeros colunas={3} rotulo="Números">
        <div />
      </FaixaDeNumeros>,
    );
    const g = screen.getByRole("group", { name: "Números" });
    expect(g.className).toContain("grid-cols-2");
    expect(g.className).toContain("lg:grid-cols-3");
  });
});
