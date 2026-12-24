import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BarrasPorDia } from "./BarrasPorDia";
import { CurvaDoPeriodo } from "./CurvaDoPeriodo";
import { CartaoDoPainel } from "./CartaoDoPainel";
import { dadosDoGrafico, larguraDoEixo, linhasDaTabela, temDado } from "./serie";
import { corDaSerie, COR_ANTERIOR } from "./paleta";
import { formatosDoPainel } from "./formatos";
import { Legenda } from "./Legenda";

const ROTULOS = ["01 dez", "02 dez", "03 dez"];

describe("série (comum aos gráficos)", () => {
  it("monta os pontos e trata ausente como 0", () => {
    expect(dadosDoGrafico(ROTULOS, [{ nome: "A", valores: [1, null, 3] }])).toEqual([
      { i: 0, s0: 1 },
      { i: 1, s0: 0 },
      { i: 2, s0: 3 },
    ]);
  });
  it("tudo zero ou sem ponto não tem dado", () => {
    expect(temDado(ROTULOS, [{ nome: "A", valores: [0, 0, 0] }])).toBe(false);
    expect(temDado([], [{ nome: "A", valores: [] }])).toBe(false);
    expect(temDado(ROTULOS, [{ nome: "A", valores: [0, 2, 0] }])).toBe(true);
  });
  it("tabela pula os dias zerados e soma o total", () => {
    const linhas = linhasDaTabela(
      ROTULOS,
      [
        { nome: "A", valores: [1, 0, 2] },
        { nome: "B", valores: [3, 0, 0] },
      ],
      String,
      true,
    );
    expect(linhas).toEqual([
      ["01 dez", "1", "3", "4"],
      ["03 dez", "2", "0", "2"],
    ]);
  });
  it("eixo Y cabe o rótulo mais longo", () => {
    expect(larguraDoEixo(100000, (v) => `€ ${v}`)).toBeGreaterThan(
      larguraDoEixo(10, (v) => `€ ${v}`),
    );
  });
});

describe("<CurvaDoPeriodo>", () => {
  it("gráfico nomeado + tabela equivalente com os mesmos números", () => {
    render(
      <CurvaDoPeriodo
        testId="c"
        titulo="Vendas por dia"
        rotulos={ROTULOS}
        series={[{ nome: "Valor", valores: [1850, 0, 3400] }]}
        formatarValor={(v) => `€ ${v}`}
      />,
    );
    expect(screen.getByRole("group", { name: "Vendas por dia" })).toBeTruthy();
    const tabela = screen.getByRole("table");
    expect(tabela.textContent).toContain("€ 1850");
    expect(tabela.textContent).toContain("€ 3400");
    expect(tabela.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(screen.getByText("Ver em tabela")).toBeTruthy();
  });

  it("uma série não leva legenda; duas levam", () => {
    const { container, rerender } = render(
      <CurvaDoPeriodo titulo="x" rotulos={ROTULOS} series={[{ nome: "A", valores: [1, 2, 3] }]} />,
    );
    expect(container.querySelector("ul")).toBeNull();
    rerender(
      <CurvaDoPeriodo
        titulo="x"
        rotulos={ROTULOS}
        series={[
          { nome: "A", valores: [1, 2, 3] },
          { nome: "B", valores: [1, 1, 1], tracejada: true },
        ]}
      />,
    );
    expect(container.querySelectorAll("ul > li")).toHaveLength(2);
  });

  it("sem dado vira estado vazio com o texto da tela", () => {
    const { container } = render(
      <CurvaDoPeriodo
        titulo="x"
        rotulos={ROTULOS}
        series={[{ nome: "A", valores: [0, 0, 0] }]}
        textoVazio="Nenhuma venda no período."
      />,
    );
    expect(container.querySelector("[data-estado-vazio]")?.textContent).toBe(
      "Nenhuma venda no período.",
    );
  });
});

describe("<BarrasPorDia>", () => {
  it("empilhadas: legenda e coluna Total na tabela", () => {
    render(
      <BarrasPorDia
        titulo="Conversas por dia"
        empilhadas
        rotulos={ROTULOS}
        series={[
          { nome: "Meta Ads", valores: [2, 1, 0] },
          { nome: "Google Ads", valores: [1, 0, 0] },
        ]}
      />,
    );
    const tabela = screen.getByRole("table");
    expect(tabela.querySelector("thead")?.textContent).toContain("Total");
    expect(tabela.querySelector("tbody tr")?.textContent).toBe("01 dez213");
    expect(screen.getAllByText("Meta Ads").length).toBeGreaterThan(1);
  });

  it("sem tabela quando a tela já tem a sua", () => {
    render(
      <BarrasPorDia
        titulo="x"
        semTabela
        rotulos={ROTULOS}
        series={[{ nome: "A", valores: [1, 2, 3] }]}
      />,
    );
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("paleta, formatos, legenda e cartão", () => {
  it("ordem fixa; da 6ª em diante é 'Outros'", () => {
    expect(corDaSerie(0)).toBe("var(--color-grafico-1)");
    expect(corDaSerie(5)).toBe(COR_ANTERIOR);
  });
  it("formatos pt-BR reusam o dinheiro do app", () => {
    const f = formatosDoPainel("pt-BR");
    expect(f.inteiro(1234)).toBe("1.234");
    expect(f.inteiro(null)).toBe("—");
    expect(f.porcentagem(0.622)).toBe("62,2%");
    expect(f.dinheiro(123456, "EUR")).toMatch(/1.?234,56/);
    expect(f.dinheiroCompacto(1250000, "EUR")).toContain("mil");
  });
  it("legenda mostra o valor em texto", () => {
    const { container } = render(<Legenda itens={[{ rotulo: "A", cor: "red", valor: "10%" }]} />);
    expect(container.textContent).toBe("A10%");
  });
  it("cartão do painel: título, ferramentas e rodapé", () => {
    render(
      <CartaoDoPainel
        titulo="Vendas (23)"
        ferramentas={<button type="button">Valor</button>}
        rodape="Mostrando 5 de 23"
      >
        corpo
      </CartaoDoPainel>,
    );
    expect(screen.getByRole("heading", { name: "Vendas (23)" })).toBeTruthy();
    expect(screen.getByText("Mostrando 5 de 23")).toBeTruthy();
  });
});
