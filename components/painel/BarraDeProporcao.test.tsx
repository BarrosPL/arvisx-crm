import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BarraDeProporcao, fracoesDasPartes } from "./BarraDeProporcao";

describe("fracoesDasPartes", () => {
  it("calcula a fração de cada parte", () => {
    expect(fracoesDasPartes([3, 1])).toEqual([0.75, 0.25]);
  });
  it("total 0 dá tudo 0, sem NaN", () => {
    expect(fracoesDasPartes([0, 0])).toEqual([0, 0]);
  });
  it("negativo e NaN contam como 0", () => {
    expect(fracoesDasPartes([-5, Number.NaN, 2])).toEqual([0, 0, 1]);
  });
});

describe("<BarraDeProporcao>", () => {
  it("escreve o % de cada parte na legenda e no rótulo acessível", () => {
    render(
      <BarraDeProporcao
        testId="b"
        partes={[
          { rotulo: "Ganhos", valor: 23 },
          { rotulo: "Perdidos", valor: 14 },
        ]}
      />,
    );
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Ganhos 62%, Perdidos 38%");
    expect(screen.getByTestId("b").textContent).toContain("62%");
    expect(screen.getByTestId("b").querySelectorAll("[data-parte]")).toHaveLength(2);
  });

  it("total 0: trilho vazio e 0% na legenda", () => {
    render(
      <BarraDeProporcao
        testId="b"
        partes={[
          { rotulo: "A", valor: 0 },
          { rotulo: "B", valor: 0 },
        ]}
      />,
    );
    expect(screen.getByTestId("b").querySelectorAll("[data-parte]")).toHaveLength(0);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("A 0%, B 0%");
  });

  it("com formatarValor mostra o absoluto junto", () => {
    render(
      <BarraDeProporcao
        testId="b"
        partes={[{ rotulo: "A", valor: 1200 }]}
        formatarValor={(v) => `n${v}`}
      />,
    );
    expect(screen.getByTestId("b").textContent).toContain("n1200 · 100%");
  });
});
