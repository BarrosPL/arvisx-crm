import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PainelDosRelatorios } from "./PainelDosRelatorios";

const valor = (id: string) => screen.getByTestId(id).querySelector("[data-valor]")?.textContent;

describe("<PainelDosRelatorios>", () => {
  it("soma as mesmas linhas da tabela e conta os automáticos", () => {
    render(
      <PainelDosRelatorios
        linhas={[
          { dia: "2026-12-21", novas: 1200, comEntrada: 3000 },
          // "não registrado" na tabela: fica fora da soma, nunca vira número inventado.
          { dia: "2026-12-22", novas: null, comEntrada: null },
          { dia: "2026-12-23", novas: 30, comEntrada: 81 },
        ]}
        automaticos={2}
        diasDaJanela={4}
      />,
    );
    expect(valor("relatorios-numero-salvos")).toBe("3");
    expect(screen.getByTestId("relatorios-numero-salvos").textContent).toContain(
      "Nos últimos 4 dias · 2 automáticos",
    );
    expect(valor("relatorios-numero-novas")).toBe("1.230");
    expect(
      screen.getByTestId("relatorios-numero-novas").getAttribute("data-destaque"),
    ).not.toBeNull();
    expect(screen.getByTestId("relatorios-numero-novas").textContent).toContain(
      "Soma dos 3 relatórios da tabela",
    );
    expect(valor("relatorios-numero-com-entrada")).toBe("3.081");
    expect(screen.getByRole("heading", { name: "Dia a dia" })).toBeTruthy();
  });
});
