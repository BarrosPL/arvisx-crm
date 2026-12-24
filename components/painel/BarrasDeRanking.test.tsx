import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BarrasDeRanking, largurasDoRanking } from "./BarrasDeRanking";

describe("largurasDoRanking", () => {
  it("relativo ao maior", () => {
    expect(largurasDoRanking([10, 5, 0])).toEqual([100, 50, 0]);
  });
  it("máximo informado e tudo zero", () => {
    expect(largurasDoRanking([10], 40)).toEqual([25]);
    expect(largurasDoRanking([0, 0])).toEqual([0, 0]);
  });
});

describe("<BarrasDeRanking>", () => {
  it("desenha uma linha por item com o valor em texto", () => {
    render(
      <BarrasDeRanking
        testId="r"
        linhas={[
          { rotulo: "natal", valor: 18400, exibicao: "€ 18.400", depois: "· 9" },
          { rotulo: "indicação", valor: 9200 },
        ]}
      />,
    );
    const itens = screen.getByTestId("r").querySelectorAll("li");
    expect(itens).toHaveLength(2);
    expect(itens[0]?.textContent).toContain("€ 18.400");
    expect(itens[1]?.textContent).toContain("9.200");
    expect(itens[1]?.querySelector("[data-largura]")?.getAttribute("data-largura")).toBe("50.0");
  });

  it("linha clicável vira botão", () => {
    const aoClicar = vi.fn();
    render(<BarrasDeRanking linhas={[{ rotulo: "natal", valor: 1, aoClicar, dica: "Filtrar" }]} />);
    fireEvent.click(screen.getByRole("button", { name: /natal/ }));
    expect(aoClicar).toHaveBeenCalledOnce();
  });

  it("sem linhas mostra o estado vazio", () => {
    const { container } = render(<BarrasDeRanking linhas={[]} />);
    expect(container.querySelector("[data-estado-vazio]")?.textContent).toBe(
      "Sem dados no período",
    );
  });
});
