/**
 * O "…" de linha no celular (regra 621 do protótipo mobile-novo): só nasce
 * quando a tela é sabidamente de celular, e cada opção da folha chama a MESMA
 * função do item do menu do desktop.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MenuDaLinhaNoCelular } from "./MenuDaLinhaNoCelular";

function simularLargura(celular: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => ({
      matches: celular && consulta.includes("64rem"),
      media: consulta,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MenuDaLinhaNoCelular", () => {
  it("sem matchMedia (servidor, jsdom) nada é desenhado: o HTML do desktop não muda", () => {
    const { container } = render(
      <MenuDaLinhaNoCelular opcoes={[{ rotulo: "Renomear", aoEscolher: vi.fn() }]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("no computador também não aparece", () => {
    simularLargura(false);
    const { container } = render(
      <MenuDaLinhaNoCelular opcoes={[{ rotulo: "Renomear", aoEscolher: vi.fn() }]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("no celular abre a folha e a opção chama a função do menu", () => {
    simularLargura(true);
    const renomear = vi.fn();
    const excluir = vi.fn();
    render(
      <MenuDaLinhaNoCelular
        titulo="Retomar orçamento parado"
        opcoes={[
          { rotulo: "Renomear", aoEscolher: renomear },
          { rotulo: "Excluir", aoEscolher: excluir, perigo: true },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mais ações" }));
    expect(screen.getByText("Retomar orçamento parado")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(excluir).toHaveBeenCalledTimes(1);
    expect(renomear).not.toHaveBeenCalled();
  });

  it("sem opção, nada aparece nem no celular", () => {
    simularLargura(true);
    const { container } = render(<MenuDaLinhaNoCelular opcoes={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
