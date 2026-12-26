import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * O FILTRO "VENCIDOS" DO FATURAMENTO (spec do financeiro, item 3).
 *
 *  1. ligado, a lista pede `status=overdue` SEM período (a conta que venceu no
 *     mês passado e segue em aberto tem de aparecer) e mostra o total por
 *     moeda, separado em a receber e a pagar — moedas nunca se somam;
 *  2. desligado, a lista volta ao período;
 *  3. o link do bloco "Financeiro" (`?crm_lead_id=…&situacao=vencidos`) abre a
 *     tela já filtrada, e "Limpar filtro" tira só o negócio.
 */

vi.mock("@/lib/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));

import { Faturamento } from "@/app/app/faturamento/_client";
import { apiClient } from "@/lib/api/client";
import { filtroDaUrlDoFaturamento } from "@/lib/financeiro/resumo-do-vinculo";

const semNbsp = (s: string) => s.replace(/[  ]/g, " ");
const NEGOCIO = "bbbbbbbb-0000-4000-8000-000000000001";

const VENCIDOS = [
  { id: "v1", direction: "in", amount_cents: 10_000, currency: "BRL", description: "Parcela 1", entry_date: "2026-11-10", status: "pending", origin: "manual" },
  { id: "v2", direction: "in", amount_cents: 5_000, currency: "EUR", description: "Parcela EUR", entry_date: "2026-12-01", status: "pending", origin: "manual" },
  { id: "v3", direction: "out", amount_cents: 2_500, currency: "BRL", description: "Aluguel", entry_date: "2026-12-05", status: "pending", origin: "manual" },
];

function responder() {
  vi.mocked(apiClient.get).mockImplementation(async (url: string) => {
    if (url.startsWith("/api/v1/financeiro/lancamentos")) {
      const p = new URL(url, "http://localhost").searchParams;
      return { data: p.get("status") === "overdue" ? VENCIDOS : [] };
    }
    if (url.startsWith("/api/v1/reports/comercial")) return { data: { sem_dados: true } };
    if (url.startsWith("/api/v1/reports/financeiro")) {
      return {
        data: {
          de: "2026-12-01",
          ate: "2026-12-24",
          entradas_cents: 0,
          saidas_cents: 0,
          saldo_cents: 0,
          comandas_finalizadas: 0,
          comandas_estornadas: 0,
          faturado_cents: 0,
          ticket_medio_cents: 0,
          por_forma: [],
          por_profissional: [],
          por_servico: [],
          por_cliente: [],
        },
      };
    }
    return { data: [] };
  });
}

const urlsDaLista = () =>
  vi
    .mocked(apiClient.get)
    .mock.calls.map(([url]) => url as string)
    .filter((u) => u.startsWith("/api/v1/financeiro/lancamentos"));

const semPaginacao = (u: string) => u.replace(/&?page=\d+&limit=\d+&order_dir=(asc|desc)$/, "");

function montar(filtroInicial?: Parameters<typeof Faturamento>[0]["filtroInicial"]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <Faturamento podeLancar={false} moedaDaOrg="BRL" filtroInicial={filtroInicial} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(apiClient.get).mockReset();
  responder();
  window.history.replaceState(null, "", "/app/faturamento");
});

describe("filtro Vencidos", () => {
  it("pede status=overdue sem período e soma por moeda, a receber e a pagar", async () => {
    montar();
    await waitFor(() => expect(urlsDaLista().some((u) => u.includes("de="))).toBe(true));
    expect(screen.queryByTestId("numero-vencidos-a-receber")).toBeNull();

    fireEvent.click(screen.getByTestId("filtro-vencidos"));
    expect(screen.getByTestId("filtro-vencidos").getAttribute("aria-pressed")).toBe("true");

    await screen.findByText("Parcela 1");
    const ultima = urlsDaLista().at(-1)!;
    expect(ultima).toContain("status=overdue");
    expect(ultima).not.toContain("de=");

    const aReceber = semNbsp(screen.getByTestId("numero-vencidos-a-receber").textContent ?? "");
    expect(aReceber).toContain("R$ 100,00");
    expect(aReceber).toContain("50,00");
    expect(aReceber).toContain("€");
    expect(aReceber).not.toContain("150,00");
    expect(semNbsp(screen.getByTestId("numero-vencidos-a-pagar").textContent ?? "")).toContain("R$ 25,00");

    const lista = screen.getByTestId("lancamentos-do-periodo");
    expect(within(lista).getByText("Lançamentos vencidos")).toBeTruthy();
    expect(within(lista).getAllByText("Vencido")).toHaveLength(3);
    expect(window.location.search).toBe("?situacao=vencidos");
  });

  it("desligado, a lista volta ao período", async () => {
    montar({ vencidos: true, vinculo: null });
    await screen.findByText("Parcela 1");
    fireEvent.click(screen.getByTestId("filtro-todos"));
    await waitFor(() => expect(urlsDaLista().at(-1)).toContain("de="));
    expect(urlsDaLista().at(-1)).not.toContain("status=");
    expect(screen.queryByTestId("numero-vencidos-a-receber")).toBeNull();
  });

  it("o link do bloco abre filtrado pelo negócio; limpar tira só o negócio", async () => {
    const filtro = filtroDaUrlDoFaturamento({ crm_lead_id: NEGOCIO, situacao: "vencidos" });
    montar(filtro);
    await screen.findByText("Parcela 1");
    // A lista ficou paginada no upstream (page/limit/order_dir no fim); o filtro do vínculo vem antes.
    expect(semPaginacao(urlsDaLista()[0]!)).toBe(`/api/v1/financeiro/lancamentos?crm_lead_id=${NEGOCIO}&status=overdue`);
    expect(screen.getByText("Lançamentos vencidos do negócio")).toBeTruthy();

    fireEvent.click(screen.getByTestId("limpar-filtro-do-vinculo"));
    await waitFor(() => expect(semPaginacao(urlsDaLista().at(-1)!)).toBe("/api/v1/financeiro/lancamentos?status=overdue"));
    expect(screen.queryByTestId("filtro-do-vinculo")).toBeNull();
  });

  it("id que não é UUID na URL é ignorado", () => {
    expect(filtroDaUrlDoFaturamento({ contact_id: "abc", situacao: "x" })).toEqual({
      vencidos: false,
      vinculo: null,
    });
  });
});
