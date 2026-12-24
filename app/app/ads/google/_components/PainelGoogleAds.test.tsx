import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { IdiomaProvider } from "@/lib/i18n/IdiomaProvider";
import type { LinhaPainelGoogle } from "@/lib/plataformas-de-anuncio/google/painel";
import { PainelGoogleAds } from "./PainelGoogleAds";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const linha: LinhaPainelGoogle = {
  dia: "2026-10-08", conta: "1111111111", campanha: "Campanha Alpha", campanhaId: "20",
  grupo: "Grupo A", grupoId: "8", anuncio: "Exemplo", anuncioId: "9", palavraChave: "exemplo",
  moeda: "BRL", negocios: 2, ganhos: 1, perdidos: 0, valorGanhoCentavos: 5000,
};

it.each(["\u2009", "\u202F", " "])("normaliza os espaços do período sem mudar o texto visível (%j)", (espaco) => {
  vi.spyOn(Intl.DateTimeFormat.prototype, "formatRange")
    .mockReturnValue(`10 de set.${espaco}–${espaco}09 de out. de 2026`);
  render(<PainelGoogleAds hoje="2026-10-09" linhas={[linha]} />);
  expect(screen.getByText(/ · 1 resultado$/).textContent)
    .toBe("10 de set. – 09 de out. de 2026 · 1 resultado");
});

it("filtra os negócios da conta escolhida e mantém os nomes de campanha ao trocar o idioma", () => {
  render(<IdiomaProvider locale="es"><PainelGoogleAds hoje="2026-10-09" linhas={[
    linha, { ...linha, conta: "2222222222", campanha: "Campanha Beta" },
  ]} /></IdiomaProvider>);
  const tabela = within(screen.getByRole("table"));
  expect(tabela.getByText("Campanha Alpha")).toBeTruthy();
  expect(tabela.getByText("Campanha Beta")).toBeTruthy();
  const selecionarConta = screen.getAllByRole("combobox").find(c => within(c).queryByRole("option", { name: /111/ }));
  expect(selecionarConta).toBeDefined();
  fireEvent.change(selecionarConta!, { target: { value: "2222222222" } });
  expect(tabela.queryByText("Campanha Alpha")).toBeNull();
  expect(tabela.getByText("Campanha Beta")).toBeTruthy();
  expect(screen.getByRole("option", { name: "Todas las cuentas" })).toBeTruthy();
});

it("exibe nome resolvido com ID sem duplicar o sufixo de ID no subtítulo da linha", () => {
  render(
    <PainelGoogleAds
      hoje="2026-10-09"
      linhas={[
        {
          ...linha,
          campanha: "Cartão de Visita — SP (24296418390)",
          campanhaId: "24296418390",
        },
      ]}
    />,
  );
  const tabela = within(screen.getByRole("table"));
  expect(tabela.getByText("Cartão de Visita — SP (24296418390)")).toBeTruthy();
  expect(tabela.queryByText(/ID 24296418390/)).toBeNull();
});

it("mostra a Situação dos negócios em barra de proporção com número e porcentagem (no lugar da rosca)", () => {
  render(<PainelGoogleAds hoje="2026-10-09" linhas={[linha, { ...linha, campanha: "Campanha Beta", campanhaId: "21", ganhos: 0, perdidos: 1 }]} />);
  // 4 negócios: 1 ganho, 1 perdido, 2 em aberto.
  const barra = screen.getByRole("img", { name: "Ganhos 25%, Em aberto 50%, Perdidos 25%" });
  expect(barra).toBeTruthy();
  const itens = screen.getAllByRole("listitem").map((li) => li.textContent?.replace(/\s+/g, " ").trim());
  expect(itens).toEqual(expect.arrayContaining(["Ganhos1 · 25%", "Em aberto2 · 50%", "Perdidos1 · 25%"]));
  // As campanhas com mais negócios viram barras (ranking), na ordem do volume.
  const ranking = within(screen.getByRole("list", { name: "Campanhas com mais negócios" }));
  expect(ranking.getAllByRole("listitem")).toHaveLength(2);
});

it("os seletores de Conta e Período têm uma seta só (a do select global), sem a desenhada por cima", () => {
  render(<PainelGoogleAds hoje="2026-10-09" linhas={[linha]} />);
  for (const nome of ["Conta de anúncios", "Período de criação"]) {
    const caixa = screen.getByRole("combobox", { name: nome }).parentElement!;
    // Só o ícone da esquerda (prédio / calendário); a seta vem do `select` em app/globals.css.
    expect(caixa.querySelectorAll("svg")).toHaveLength(1);
  }
});
