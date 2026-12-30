import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * FINANCEIRO › A RECEBER e A PAGAR (fase 1 do Módulo Financeiro, protótipo
 * `financeiro/`, telas aprovadas pelo Lucas em 30/12/2026). O que era a lista de
 * lançamentos do Faturamento mudou de lugar para cá, e nada sumiu:
 *
 *  1. "Vencidos" pede `status=overdue` SEM período (a conta que venceu no mês
 *     passado e segue em aberto tem de aparecer), e a URL guarda a situação;
 *  2. os números vêm do servidor (`/lancamentos/totais`) por moeda, e moedas
 *     nunca se somam;
 *  3. o "Receber"/"Pagar" e o "…" são dois alvos de 44px no celular (ADR-0006);
 *  4. a coluna de ações tem título;
 *  5. "Novo a pagar" manda saída, o fornecedor e a categoria padrão dele;
 *  6. o "…" do pendente manual edita o vencimento (PATCH) e cancela (DELETE);
 *  7. o vínculo da URL (ficha do negócio) filtra a lista.
 */

vi.mock("@/lib/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));

import { situacaoDaUrl } from "@/app/app/financeiro/_situacao-dos-titulos";
import { TitulosDoFinanceiro, valorPorMoeda } from "@/app/app/financeiro/_titulos";
import { apiClient } from "@/lib/api/client";
import type { VinculoFinanceiro } from "@/lib/financeiro/resumo-do-vinculo";

const semNbsp = (s: string) => s.replace(/[  ]/g, " ");
const CONTA = "cccccccc-0000-4000-8000-000000000001";
const FORNECEDOR = "dddddddd-0000-4000-8000-000000000001";
const PLANO_ALUGUEL = "eeeeeeee-0000-4000-8000-000000000001";
const NEGOCIO = "bbbbbbbb-0000-4000-8000-000000000001";

const titulo = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  account_id: CONTA,
  account_plan_id: null,
  contact_id: null,
  crm_lead_id: null,
  supplier_id: null,
  direction: "in",
  amount_cents: 10_000,
  currency: "BRL",
  description: `Título ${id}`,
  entry_date: "2026-12-10",
  status: "pending",
  origin: "manual",
  proof_url: null,
  installment_number: null,
  installment_count: null,
  ...extra,
});

const TOTAIS = {
  hoje: "2026-12-29",
  de: null,
  ate: null,
  por_moeda: [
    { currency: "BRL", aberto_qtd: 3, aberto_cents: 30_000, vencido_qtd: 1, vencido_cents: 10_000, pago_qtd: 1, pago_cents: 5_000 },
    { currency: "EUR", aberto_qtd: 1, aberto_cents: 12_000, vencido_qtd: 0, vencido_cents: 0, pago_qtd: 0, pago_cents: 0 },
  ],
};

function responder(linhas = [titulo("t1"), titulo("t2", { entry_date: "2027-01-05", installment_number: 2, installment_count: 4 })]) {
  vi.mocked(apiClient.get).mockImplementation(async (url: string) => {
    if (url.startsWith("/api/v1/financeiro/lancamentos/totais")) return { data: TOTAIS };
    if (url.startsWith("/api/v1/financeiro/lancamentos?")) return { data: linhas, meta: { total: 45 } };
    if (url.endsWith("/catalogo/contas")) return { data: [{ id: CONTA, name: "Banco principal", currency: "BRL" }] };
    if (url.endsWith("/catalogo/planos_de_conta"))
      return { data: [{ id: PLANO_ALUGUEL, name: "Aluguel", direction: "out" }] };
    if (url.endsWith("/catalogo/fornecedores"))
      return { data: [{ id: FORNECEDOR, name: "Imobiliária Exemplo", default_account_plan_id: PLANO_ALUGUEL, is_active: true }] };
    if (url.startsWith(`/api/v1/leads/${NEGOCIO}`)) return { data: { id: NEGOCIO, title: "Instalação", contact_id: null } };
    return { data: [] };
  });
}

const urlsDaLista = () =>
  vi
    .mocked(apiClient.get)
    .mock.calls.map(([u]) => u as string)
    .filter((u) => u.startsWith("/api/v1/financeiro/lancamentos?"));

function montar(direcao: "in" | "out" = "in", vinculo: VinculoFinanceiro | null = null, situacao: "aberto" | "vencidos" = "aberto") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TitulosDoFinanceiro
        direcao={direcao}
        podeLancar
        moedaDaOrg="BRL"
        situacaoInicial={situacao}
        vinculoInicial={vinculo}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(apiClient.get).mockReset();
  vi.mocked(apiClient.post).mockReset().mockResolvedValue({ data: {} });
  vi.mocked(apiClient.patch).mockReset().mockResolvedValue({ data: {} });
  vi.mocked(apiClient.delete).mockReset().mockResolvedValue({ data: {} });
  responder();
  window.history.replaceState(null, "", "/app/financeiro/a-receber");
});
afterEach(cleanup);

describe("A receber", () => {
  it("abre em aberto, só entradas, por vencimento crescente", async () => {
    montar();
    await screen.findByTestId("lista-de-titulos");
    const u = new URL(urlsDaLista()[0]!, "http://x").searchParams;
    expect(u.get("direction")).toBe("in");
    expect(u.get("status")).toBe("pending");
    expect(u.get("order_dir")).toBe("asc");
  });

  it("Vencidos pede status=overdue sem período e a URL guarda a situação", async () => {
    montar();
    await screen.findByTestId("lista-de-titulos");
    fireEvent.change(screen.getByTestId("periodo-de"), { target: { value: "2026-12-01" } });
    await waitFor(() => expect(urlsDaLista().at(-1)).toContain("de=2026-12-01"));
    fireEvent.click(screen.getAllByTestId("filtro-vencidos")[0]!);
    await waitFor(() => expect(urlsDaLista().at(-1)).toContain("status=overdue"));
    expect(urlsDaLista().at(-1)).not.toContain("de=");
    expect(window.location.search).toBe("?situacao=vencidos");
  });

  it("os números vêm do servidor por moeda, e moedas não se somam", async () => {
    montar();
    const aberto = semNbsp((await screen.findByTestId("numero-em-aberto")).textContent ?? "");
    expect(aberto).toContain("R$ 300,00");
    expect(aberto).toContain("+ 120,00 €");
    expect(aberto).not.toContain("420,00");
    expect(semNbsp(screen.getByTestId("numero-vencido").textContent ?? "")).toContain("R$ 100,00");
    // A contagem das situações é a do servidor (4 em aberto, BRL + EUR são QUANTIDADES).
    expect(screen.getAllByTestId("filtro-aberto")[0]!.textContent).toContain("4");
  });

  it("Receber e o \"…\" são dois alvos de 44px; a coluna de ações tem título; parcela aparece", async () => {
    montar();
    const lista = await screen.findByTestId("lista-de-titulos");
    const linha = await within(lista).findByTestId("titulo-t1");
    const receber = within(linha).getByTestId("pagar-t1");
    const mais = within(linha).getByTestId("mais-t1");
    for (const botao of [receber, mais]) {
      expect(botao.classList.contains("h-11"), botao.textContent ?? "").toBe(true);
      expect(botao.classList.contains("lg:h-8")).toBe(true);
    }
    expect(receber).not.toBe(mais);
    expect(receber.textContent).toBe("Receber");
    expect(within(lista).getByRole("columnheader", { name: "Ações" })).toBeTruthy();
    expect(within(within(lista).getByTestId("titulo-t2")).getByText("2/4")).toBeTruthy();
    // O vencido (antes de hoje, 29/12) leva a etiqueta; o do ano que vem, não.
    expect(within(linha).getByText("Vencido")).toBeTruthy();
  });

  it("Receber dá baixa pelo PATCH { pay: true }", async () => {
    montar();
    fireEvent.click(await screen.findByTestId("pagar-t1"));
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/financeiro/lancamentos/t1", { pay: true }),
    );
  });

  it("a paginação é a do servidor (45 títulos)", async () => {
    montar();
    const lista = await screen.findByTestId("lista-de-titulos");
    expect(semNbsp(lista.textContent ?? "")).toContain("45");
  });

  it("o negócio da URL filtra a lista", async () => {
    montar("in", { crm_lead_id: NEGOCIO });
    await screen.findByTestId("lista-de-titulos");
    expect(urlsDaLista()[0]).toContain(`crm_lead_id=${NEGOCIO}`);
  });
});

describe("A pagar", () => {
  it("Novo a pagar manda saída, o fornecedor e a categoria padrão dele", async () => {
    window.history.replaceState(null, "", "/app/financeiro/a-pagar");
    montar("out");
    fireEvent.click(await screen.findByTestId("abrir-lancamento"));
    const dialogo = within(await screen.findByRole("dialog"));
    expect(dialogo.getByText("Novo a pagar")).toBeTruthy();
    // O tipo já vem da tela: não há o seletor Entrada/Saída.
    expect(dialogo.queryByTestId("lancamento-direcao")).toBeNull();
    await dialogo.findByRole("option", { name: "Imobiliária Exemplo" });
    fireEvent.change(dialogo.getByTestId("lancamento-fornecedor"), { target: { value: FORNECEDOR } });
    expect(dialogo.getByText(/A categoria padrão do fornecedor \(Aluguel\)/)).toBeTruthy();
    fireEvent.change(dialogo.getByTestId("lancamento-descricao"), { target: { value: "Aluguel janeiro" } });
    fireEvent.change(dialogo.getByTestId("lancamento-valor"), { target: { value: "3.800,00" } });
    fireEvent.change(dialogo.getByTestId("lancamento-conta"), { target: { value: CONTA } });
    // O título nasce em aberto: "Já pago" começa desmarcado.
    expect((dialogo.getByTestId("lancamento-ja-pago") as HTMLInputElement).checked).toBe(false);
    fireEvent.click(dialogo.getByTestId("incluir-lancamento"));
    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith(
        "/api/v1/financeiro/lancamentos",
        expect.objectContaining({
          direction: "out",
          supplier_id: FORNECEDOR,
          account_plan_id: PLANO_ALUGUEL,
          amount_cents: 380_000,
          status: "pending",
        }),
      ),
    );
  });

  it("o \"…\" edita o vencimento pelo PATCH e cancela pelo DELETE", async () => {
    responder([titulo("p1", { direction: "out" })]);
    montar("out");
    const mais = await screen.findByTestId("mais-p1");
    fireEvent.pointerDown(mais, { button: 0, pointerType: "mouse" });
    fireEvent.click(await screen.findByText("Editar vencimento"));
    const dialogo = within(await screen.findByRole("dialog"));
    fireEvent.change(dialogo.getByTestId("editar-vencimento-data"), { target: { value: "2027-01-20" } });
    fireEvent.click(dialogo.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/financeiro/lancamentos/p1", { entry_date: "2027-01-20" }),
    );

    fireEvent.pointerDown(await screen.findByTestId("mais-p1"), { button: 0, pointerType: "mouse" });
    fireEvent.click(await screen.findByTestId("cancelar-p1"));
    await waitFor(() => expect(apiClient.delete).toHaveBeenCalledWith("/api/v1/financeiro/lancamentos/p1"));
  });
});

describe("regras puras", () => {
  it("situacaoDaUrl aceita só as quatro situações", () => {
    expect(situacaoDaUrl("vencidos")).toBe("vencidos");
    expect(situacaoDaUrl(["pagos"])).toBe("pagos");
    expect(situacaoDaUrl("qualquer")).toBe("aberto");
    expect(situacaoDaUrl(undefined)).toBe("aberto");
  });

  it("valorPorMoeda põe a moeda da empresa primeiro e nunca soma", () => {
    const v = valorPorMoeda(TOTAIS.por_moeda, "aberto_cents", "EUR");
    expect(semNbsp(v.principal)).toBe("120,00 €");
    expect(semNbsp(v.outras ?? "")).toBe("+ R$ 300,00");
    expect(semNbsp(valorPorMoeda([], "pago_cents", "BRL").principal)).toBe("R$ 0,00");
  });
});
