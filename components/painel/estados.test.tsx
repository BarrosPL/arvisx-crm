import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EsqueletoDoPainel } from "./EsqueletoDoPainel";
import { EstadoVazio } from "./EstadoVazio";

describe("<EstadoVazio>", () => {
  it("texto padrão e texto da tela", () => {
    const { rerender, container } = render(<EstadoVazio />);
    expect(container.textContent).toBe("Sem dados no período");
    rerender(<EstadoVazio texto="Nenhuma venda no período." />);
    expect(container.textContent).toBe("Nenhuma venda no período.");
  });
});

describe("<EsqueletoDoPainel>", () => {
  it("números: um cartão por quantidade, anunciado como carregando", () => {
    render(<EsqueletoDoPainel forma="numeros" quantidade={3} testId="e" />);
    const e = screen.getByTestId("e");
    expect(e.getAttribute("aria-busy")).toBe("true");
    expect(e.textContent).toContain("Carregando…");
    expect(e.querySelectorAll(":scope > div")).toHaveLength(3);
  });

  it("ranking e gráfico usam o Skeleton do app", () => {
    const { container, rerender } = render(<EsqueletoDoPainel forma="ranking" quantidade={2} />);
    expect(container.querySelectorAll("[data-esqueleto]").length).toBe(6);
    rerender(<EsqueletoDoPainel forma="grafico" />);
    expect(container.querySelectorAll("[data-esqueleto]").length).toBe(1);
  });
});
