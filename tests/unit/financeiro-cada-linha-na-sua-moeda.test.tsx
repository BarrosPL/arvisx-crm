import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * LANÇAMENTO E RECORRÊNCIA SÃO ESCRITOS NA MOEDA DA PRÓPRIA LINHA (#1531).
 *
 * `financial_entries.currency` e `recurring_entries.currency` existem desde que
 * o módulo financeiro nasceu, mas as duas listas escreviam todo valor em "BRL"
 * fixo: um lançamento de 50,00 € aparecia como R$ 50,00 — outro número, com o
 * mesmo ar de certo. A linha em real é a prova de que quem opera só em real não
 * vê diferença. As listas agora moram em Financeiro › A receber e em
 * Financeiro › Ajustes › Recorrências (fase 1 do Módulo Financeiro).
 */

vi.mock("@/lib/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("@/hooks/auth/AuthProvider", () => ({ useMoedaDaOrgAtiva: () => "BRL" }));

import { AjustesDoFinanceiro } from "@/app/app/financeiro/ajustes/_catalogo";
import { TitulosDoFinanceiro } from "@/app/app/financeiro/_titulos";
import { apiClient } from "@/lib/api/client";

/** O `Intl` separa símbolo e número com espaço inseparável; o teste lê espaço. */
const semNbsp = (s: string) => s.replace(/[  ]/g, " ");

const lancamento = (id: string, currency: string, description: string) => ({
  id,
  account_id: null,
  account_plan_id: null,
  contact_id: null,
  crm_lead_id: null,
  supplier_id: null,
  direction: "in",
  amount_cents: 5000,
  currency,
  description,
  entry_date: "2026-01-10",
  status: "paid",
  origin: "manual",
  proof_url: null,
  installment_number: null,
  installment_count: null,
});
const recorrencia = (id: string, currency: string, name: string) => ({
  id,
  name,
  account_id: "aaaaaaaa-0000-4000-8000-000000000001",
  direction: "out",
  amount_cents: 5000,
  currency,
  day_of_month: 5,
});

beforeEach(() => {
  vi.mocked(apiClient.get).mockImplementation(async (url: string) => {
    if (url.startsWith("/api/v1/financeiro/lancamentos/totais"))
      return { data: { hoje: "2026-02-01", de: null, ate: null, por_moeda: [] } };
    if (url.startsWith("/api/v1/financeiro/lancamentos?"))
      return {
        data: [lancamento("l-brl", "BRL", "Aluguel da sala"), lancamento("l-eur", "EUR", "Material importado")],
        meta: { total: 2 },
      };
    if (url.endsWith("/catalogo/recorrencias"))
      return { data: [recorrencia("r-brl", "BRL", "Aluguel"), recorrencia("r-eur", "EUR", "Licença anual")] };
    return { data: [] };
  });
});
afterEach(cleanup);

const montar = (ui: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {ui}
    </QueryClientProvider>,
  );

const linhaDe = async (dentro: HTMLElement, texto: string) =>
  semNbsp((await within(dentro).findByText(texto, { exact: false })).closest("tr")?.textContent ?? "");

describe("A receber", () => {
  const abrir = async () => {
    montar(
      <TitulosDoFinanceiro direcao="in" podeLancar={false} moedaDaOrg="BRL" situacaoInicial="todos" vinculoInicial={null} />,
    );
    // A tabela do computador (o cartão do celular repete o texto, escondido por CSS).
    return (await screen.findByTestId("lista-de-titulos")).querySelector("table") as HTMLElement;
  };

  it("o lançamento em real sai em real", async () => {
    expect(await linhaDe(await abrir(), "Aluguel da sala")).toContain("R$ 50,00");
  });

  it("o lançamento em euro sai em euro, e não em real", async () => {
    const linha = await linhaDe(await abrir(), "Material importado");
    expect(linha).toContain("50,00 €");
    expect(linha).not.toContain("R$");
  });
});

describe("Ajustes › Recorrências", () => {
  const abrir = async () => {
    montar(<AjustesDoFinanceiro secao="recorrencias" podeEditar={false} />);
    return await screen.findByTestId("tabela-do-catalogo");
  };

  it("a recorrência em real sai em real", async () => {
    expect(await linhaDe(await abrir(), "Aluguel")).toContain("R$ 50,00");
  });

  it("a recorrência em euro sai em euro, e não em real", async () => {
    const linha = await linhaDe(await abrir(), "Licença anual");
    expect(linha).toContain("50,00 €");
    expect(linha).not.toContain("R$");
  });
});
