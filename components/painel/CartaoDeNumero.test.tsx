import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CartaoDeNumero } from "./CartaoDeNumero";
import { caminhoDaMiniCurva } from "./MiniCurva";

describe("<CartaoDeNumero>", () => {
  it("mostra rótulo, valor, nota e variação", () => {
    render(
      <CartaoDeNumero
        testId="c"
        rotulo="Conversão"
        valor="62,2%"
        nota="23 ganhos · 14 perdidos"
        variacao={{ texto: "+12,4%", sentido: "alta" }}
      />,
    );
    const c = screen.getByTestId("c");
    expect(c.textContent).toContain("Conversão");
    expect(c.querySelector("[data-valor]")?.textContent).toBe("62,2%");
    expect(c.textContent).toContain("23 ganhos · 14 perdidos");
    expect(c.textContent).toContain("▲");
  });

  it("sem valor mostra o traço, nunca um zero inventado", () => {
    render(<CartaoDeNumero testId="c" rotulo="Ticket médio" valor={null} />);
    expect(screen.getByTestId("c").querySelector("[data-valor]")?.textContent).toBe("—");
  });

  it("zero é dado, não vazio", () => {
    render(<CartaoDeNumero testId="c" rotulo="Vendas" valor={0} />);
    expect(screen.getByTestId("c").querySelector("[data-valor]")?.textContent).toBe("0");
  });

  it("carregando troca o número pelo esqueleto", () => {
    render(<CartaoDeNumero testId="c" rotulo="Vendas" valor="10" carregando />);
    const c = screen.getByTestId("c");
    expect(c.querySelector("[data-valor]")).toBeNull();
    expect(c.querySelector("[data-esqueleto]")).not.toBeNull();
  });

  it("destaque e mini-curva", () => {
    render(
      <CartaoDeNumero testId="c" rotulo="Valor vendido" valor="€ 1" destaque curva={[0, 2, 1]} />,
    );
    const c = screen.getByTestId("c");
    expect(c.hasAttribute("data-destaque")).toBe(true);
    expect(c.querySelector("[data-mini-curva]")).not.toBeNull();
  });
});

describe("caminhoDaMiniCurva", () => {
  it("menos de 2 pontos não desenha", () => {
    expect(caminhoDaMiniCurva([5])).toBe("");
  });
  it("tudo zero não divide por zero", () => {
    expect(caminhoDaMiniCurva([0, 0, 0])).not.toContain("NaN");
  });
});
