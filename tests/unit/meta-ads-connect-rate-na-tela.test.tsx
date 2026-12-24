/**
 * A COLUNA CONNECT RATE NO DOM — a prova que o curl não dá.
 *
 * `meta-ads-tabela-de-campanhas.test.ts` prova a CONTA e
 * `meta-ads-connect-rate-no-pedido.test.ts` prova que os dois números chegam no
 * payload. Nenhum dos dois prova que existe uma coluna na tela: o componente
 * poderia ignorar o campo novo e a suíte ficaria verde. Este arquivo renderiza a
 * tabela de verdade e cobra o que quem usa vê — rótulo na posição certa,
 * percentual formatado como as vizinhas, e "—" onde não houve medição.
 *
 * O tradutor entra como identidade porque em pt-BR a chave do dicionário É o
 * texto — mesmo idioma do mock usado nas outras telas.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TabelaDeCampanhas } from "@/app/app/ads/meta/_components/TabelaDeCampanhas";
import type { LinhaDeCampanha } from "@/lib/plataformas-de-anuncio/types";

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (texto: string) => texto }));

afterEach(cleanup);

/** Uma linha da campanha que veiculou — números do fixture de sondagem. */
function linha(ajustes: Partial<LinhaDeCampanha> = {}): LinhaDeCampanha {
  return {
    campanhaId: "120254402954150350",
    nome: "Cadastro: Agenda Cheia",
    status: "ACTIVE",
    veiculacao: "ACTIVE",
    objetivo: "OUTCOME_LEADS",
    criadaEm: "2026-03-02T08:15:00+0000",
    iniciadaEm: "2026-03-03T08:15:00+0000",
    resultado: {
      valor: 13,
      custoPorResultado: 28.05,
      indicador: "actions:offsite_conversion.fb_pixel_lead",
    },
    gasto: 364.63,
    impressoes: 21281,
    alcance: 13894,
    cpm: 17.13,
    ctr: 2.02,
    connectRate: 70,
    frequencia: 1.53,
    cpc: 0.85,
    hookRate: 1.95,
    thruPlays: 7,
    ...ajustes,
  };
}

function rotulosDasColunas(): string[] {
  return screen.getAllByRole("columnheader").map((th) => (th.textContent ?? "").trim());
}

describe("Connect rate na tela", () => {
  it("nasce entre o CTR e a Frequência, e a tabela fica com 16 colunas", () => {
    render(<TabelaDeCampanhas linhas={[linha()]} moeda="BRL" />);

    const rotulos = rotulosDasColunas();
    // A coluna nova não empurrou nenhuma vizinha para fora.
    // 16 desde a coluna "Início" (#3911), logo depois da Veiculação.
    expect(rotulos).toHaveLength(16);
    expect(rotulos[11]).toBe("Connect rate");
    expect(rotulos[10]).toBe("CTR");
    expect(rotulos[12]).toBe("Frequência");
  });

  it("leva a fórmula no `title`, como o Hook Rate leva o numerador", () => {
    render(<TabelaDeCampanhas linhas={[linha()]} moeda="BRL" />);

    const coluna = screen
      .getAllByRole("columnheader")
      .find((th) => (th.textContent ?? "").includes("Connect rate"));

    expect(coluna?.getAttribute("title")).toBe("Visualizações da página ÷ cliques no link");
  });

  it("formata o percentual como as colunas de porcentagem vizinhas", () => {
    render(<TabelaDeCampanhas linhas={[linha({ connectRate: 70 })]} moeda="BRL" />);

    expect(screen.getByText("70,00%")).toBeTruthy();
  });

  it("mostra “—” quando não houve medição — nunca 0,00%", () => {
    render(<TabelaDeCampanhas linhas={[linha({ connectRate: null })]} moeda="BRL" />);

    const corpo = screen.getAllByRole("row")[1];
    if (!corpo) throw new Error("esperava a linha da campanha");
    const celulas = within(corpo).getAllByRole("cell");

    // Campanha, Status, Veiculação, Início, Resultado, Custo por Resultado,
    // Valor Gasto, Impressões, Alcance, CPM, CTR → o Connect rate é a décima segunda.
    expect(celulas[11]?.textContent).toBe("—");
    expect(within(corpo).queryByText("0,00%")).toBeNull();
  });
});

/**
 * A COLUNA DO NOME NO CELULAR (ADR-0006, F4). A 1ª coluna é `sticky` e tinha
 * `max-w-[22rem]` (352px): a 390px ela cobria a tela inteira e os números rolavam
 * por baixo dela. O teto vai também no `<span>`, porque `max-width` em célula de
 * tabela automática não tem efeito definido pelo CSS — quem segura o `truncate`
 * é o bloco de dentro.
 *
 * Painel do Meta Ads (24/12/2026): abaixo de `lg` a tabela deixou de rolar para
 * o lado e cada campanha virou um CARTÃO com as 16 métricas rotuladas (protótipo
 * `dashboards/meta-ads.html`). O nome é o título do cartão, linha inteira: sem
 * `sticky`, sem teto e sem `truncate` no celular — cortar o nome ali esconderia
 * o único texto que diz de que campanha é o cartão. O que esta prova seguia
 * medindo (nada cobre os números) continua valendo: o `sticky` e o teto de
 * 22rem só existem de `lg` para cima, onde há tabela que rola.
 */
describe("o nome da campanha no celular", () => {
  it("só de lg para cima a 1ª célula fica presa e o nome para em 22rem", () => {
    render(<TabelaDeCampanhas linhas={[linha()]} moeda="BRL" />);

    const nome = screen.getByTitle("Cadastro: Agenda Cheia");
    const celula = nome.closest("td");
    if (!celula) throw new Error("esperava o nome dentro de uma célula");

    expect(celula.classList.contains("lg:sticky")).toBe(true);
    expect(celula.classList.contains("sticky")).toBe(false);
    for (const el of [celula, nome]) {
      expect(el.classList.contains("lg:max-w-[22rem]")).toBe(true);
      expect(el.classList.contains("max-w-[22rem]")).toBe(false);
    }
    expect(nome.classList.contains("lg:truncate")).toBe(true);
    expect(nome.classList.contains("truncate")).toBe(false);
  });

  it("no celular cada célula de número leva o rótulo da coluna (cartão com 16 métricas)", () => {
    render(<TabelaDeCampanhas linhas={[linha()]} moeda="BRL" />);
    const corpo = screen.getAllByRole("row")[1];
    if (!corpo) throw new Error("esperava a linha da campanha");
    const rotulos = within(corpo)
      .getAllByRole("cell")
      .slice(1)
      .map((c) => c.getAttribute("data-l"));
    expect(rotulos).toEqual([
      "Status",
      "Veiculação",
      "Início",
      "Resultado",
      "Custo por Resultado",
      "Valor Gasto",
      "Impressões",
      "Alcance",
      "CPM",
      "CTR",
      "Connect rate",
      "Frequência",
      "CPC",
      "Hook Rate (reproduções)",
      "ThruPlays",
    ]);
  });
});
