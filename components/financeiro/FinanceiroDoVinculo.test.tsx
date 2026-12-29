/**
 * O BLOCO "FINANCEIRO" do cliente e do negócio.
 *
 *  1. com lançamentos: em aberto, pago (por moeda), vencidos destacados com link
 *     para o Faturamento filtrado, e a lista curta;
 *  2. vazio: estado curto na ficha; some na gaveta (`ocultarVazio`);
 *  3. sem acesso: sem organização ativa, ou o GET recusando 403, não aparece.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as renderCru, screen } from "@testing-library/react";
import type { ReactElement } from "react";

import { ApiError } from "@/lib/api/types";

const org = vi.hoisted(() => ({
  atual: { role: "viewer", timezone: "America/Sao_Paulo", currency: "BRL" } as
    | { role: string; timezone: string; currency: string }
    | null,
}));
const consulta = vi.hoisted(() => ({ atual: {} as Record<string, unknown> }));

vi.mock("@/hooks/financeiro/useLancamentosDoVinculo", () => ({
  useLancamentosDoVinculo: () => consulta.atual,
}));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (texto: string) => texto }));
vi.mock("@/hooks/i18n/useLocaleDeData", () => ({ useTagDeIdioma: () => "pt-BR" }));

import { FinanceiroDoVinculo } from "./FinanceiroDoVinculo";

const render = (ui: ReactElement) =>
  renderCru(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

// 24/12/2026 às 22h em São Paulo — em UTC já é 25/12. A conta que vence dia 24
// NÃO pode aparecer vencida: "hoje" é o dia da organização.
const AGORA = new Date("2026-12-25T01:00:00Z");

const linha = (p: Record<string, unknown>) => ({
  direction: "in",
  amount_cents: 1000,
  currency: "BRL",
  description: "Parcela",
  entry_date: "2026-12-30",
  status: "pending",
  ...p,
});

const moldura = (conteudo: React.ReactNode) => <section data-testid="moldura">{conteudo}</section>;

beforeEach(() => {
  org.atual = { role: "viewer", timezone: "America/Sao_Paulo", currency: "BRL" };
  consulta.atual = { isLoading: false, isError: false, data: [] };
});

describe("FinanceiroDoVinculo", () => {
  it("mostra em aberto, pago por moeda, vencidos e a lista curta", () => {
    consulta.atual = {
      isLoading: false,
      isError: false,
      data: [
        linha({ id: "1", amount_cents: 10_000, entry_date: "2026-12-20", description: "Entrada" }),
        linha({ id: "2", amount_cents: 5_000, entry_date: "2026-12-24", description: "Hoje" }),
        linha({ id: "3", amount_cents: 7_000, status: "paid", currency: "EUR", description: "Paga" }),
      ],
    };
    render(<FinanceiroDoVinculo org={org.atual} vinculo={{ crm_lead_id: "n1" }} moldura={moldura} agora={AGORA} />);

    expect(screen.getByTestId("financeiro-em-aberto").textContent).toMatch(/150,00/);
    expect(screen.getByTestId("financeiro-pago").textContent).toMatch(/70,00/);
    expect(screen.getByTestId("financeiro-pago").textContent).toMatch(/€/);

    const vencido = screen.getByTestId("financeiro-vencido");
    expect(vencido.textContent).toContain("1 vencido");
    expect(vencido.textContent).toMatch(/100,00/);
    expect(vencido.getAttribute("href")).toBe("/app/financeiro/a-receber?crm_lead_id=n1&situacao=vencidos");

    expect(screen.getByTestId("financeiro-lancamento-1").textContent).toContain("Vencido");
    expect(screen.getByTestId("financeiro-lancamento-2").textContent).toContain("A pagar");
    expect(screen.getByTestId("financeiro-lancamento-3").textContent).toContain("Pago");
    expect(screen.getByTestId("financeiro-ver-no-faturamento").getAttribute("href")).toBe(
      "/app/financeiro/a-receber?crm_lead_id=n1&situacao=todos",
    );
  });

  it("sem vencido, não há faixa de vencidos", () => {
    consulta.atual = { isLoading: false, isError: false, data: [linha({ id: "1" })] };
    render(<FinanceiroDoVinculo org={org.atual} vinculo={{ contact_id: "c1" }} moldura={moldura} agora={AGORA} />);
    expect(screen.queryByTestId("financeiro-vencido")).toBeNull();
    expect(screen.getByTestId("financeiro-pago").textContent).toBe("—");
  });

  it("vazio na ficha: estado curto dentro da moldura", () => {
    render(<FinanceiroDoVinculo org={org.atual} vinculo={{ contact_id: "c1" }} moldura={moldura} />);
    expect(screen.getByTestId("moldura")).toBeTruthy();
    expect(screen.getByTestId("financeiro-do-vinculo-vazio").textContent).toBe("Nenhum lançamento ligado.");
  });

  it("vazio na gaveta: o bloco some", () => {
    render(<FinanceiroDoVinculo org={org.atual} vinculo={{ crm_lead_id: "n1" }} moldura={moldura} ocultarVazio />);
    expect(screen.queryByTestId("moldura")).toBeNull();
  });

  it("sem o cliente de consulta (QueryClientProvider): não aparece e não lança", () => {
    consulta.atual = { isLoading: false, isError: false, data: [linha({ id: "1" })] };
    renderCru(<FinanceiroDoVinculo org={org.atual} vinculo={{ crm_lead_id: "n1" }} moldura={moldura} />);
    expect(screen.queryByTestId("moldura")).toBeNull();
  });

  it("sem organização ativa: não aparece", () => {
    org.atual = null;
    render(<FinanceiroDoVinculo org={org.atual} vinculo={{ crm_lead_id: "n1" }} moldura={moldura} />);
    expect(screen.queryByTestId("moldura")).toBeNull();
  });

  it("GET recusando acesso (403): não aparece", () => {
    consulta.atual = {
      isLoading: false,
      isError: true,
      error: new ApiError(403, "forbidden", undefined, "req"),
      data: undefined,
    };
    render(<FinanceiroDoVinculo org={org.atual} vinculo={{ crm_lead_id: "n1" }} moldura={moldura} />);
    expect(screen.queryByTestId("moldura")).toBeNull();
  });

  it("outro erro (rede, 5xx): o bloco some e não derruba a ficha", () => {
    consulta.atual = {
      isLoading: false,
      isError: true,
      error: new ApiError(500, "internal_error", undefined, "req"),
    };
    render(<FinanceiroDoVinculo org={org.atual} vinculo={{ crm_lead_id: "n1" }} moldura={moldura} />);
    expect(screen.queryByTestId("moldura")).toBeNull();
  });
});
