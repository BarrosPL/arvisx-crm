import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * O "NOVO LANÇAMENTO" DO FATURAMENTO LIGA O CLIENTE E O NEGÓCIO (teste da conta
 * modelo, 24/12/2026, B4).
 *
 * A rota já aceitava `contact_id` e `crm_lead_id` (9850), mas o diálogo não
 * tinha onde escolher, e lançar com o Faturamento filtrado por um cliente
 * gravava o lançamento SOLTO — ele sumia da lista que a tela mostrava.
 *
 *  1. buscar o cliente, escolher o negócio dele e lançar manda os dois ids;
 *  2. sem escolher nada, o corpo continua sem vínculo (o lançamento avulso);
 *  3. aberto com `?contact_id=`, o cliente do filtro já vem escolhido;
 *  4. aberto com `?crm_lead_id=`, o negócio e o cliente dele já vêm escolhidos.
 *
 * SABOTAGEM: tirar o espalhamento de `contact_id`/`crm_lead_id` no `onCriar`
 * derruba 1, 3 e 4; tirar `vinculo={vinculo}` do `_client.tsx` derruba 3 e 4.
 */

vi.mock("@/lib/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));

import { Faturamento } from "@/app/app/faturamento/_client";
import { apiClient } from "@/lib/api/client";

const CONTA = "cccccccc-0000-4000-8000-000000000001";
const CARLA = "aaaaaaaa-0000-4000-8000-000000000001";
const NEGOCIO = "bbbbbbbb-0000-4000-8000-000000000001";

const RELATORIO = {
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
};

const contatoCarla = { id: CARLA, name: "Carla Teste", display_name: null, phone_number: "+5511999990000" };

function responder() {
  vi.mocked(apiClient.get).mockImplementation(async (url: string) => {
    if (url.startsWith("/api/v1/financeiro/catalogo/contas")) return { data: [{ id: CONTA, name: "Caixa" }] };
    if (url.startsWith("/api/v1/financeiro/lancamentos")) return { data: [] };
    if (url.startsWith("/api/v1/reports/financeiro")) return { data: RELATORIO };
    if (url.startsWith("/api/v1/reports/comercial")) return { data: { sem_dados: true } };
    if (url === `/api/v1/contacts/${CARLA}/crm-summary`) {
      return {
        data: {
          leads: [
            {
              id: NEGOCIO,
              title: "Limpeza de 2 split",
              status: "open",
              crm_pipelines: { name: "Comercial" },
              crm_stages: { name: "Em negociação" },
            },
          ],
        },
      };
    }
    if (url === `/api/v1/contacts/${CARLA}`) return { data: contatoCarla };
    if (url === `/api/v1/leads/${NEGOCIO}`) return { data: { id: NEGOCIO, contact_id: CARLA } };
    if (url.startsWith("/api/v1/contacts?")) {
      const busca = new URL(url, "http://x").searchParams.get("search");
      return { data: busca && "carla".startsWith(busca.toLowerCase()) ? [contatoCarla] : [] };
    }
    return { data: [] };
  });
}

function montar(filtroInicial?: Parameters<typeof Faturamento>[0]["filtroInicial"]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <Faturamento podeLancar moedaDaOrg="BRL" filtroInicial={filtroInicial} />
    </QueryClientProvider>,
  );
}

async function preencherELancar() {
  fireEvent.change(screen.getByTestId("lancamento-descricao"), { target: { value: "Sinal" } });
  fireEvent.change(screen.getByTestId("lancamento-valor"), { target: { value: "135,00" } });
  await screen.findByRole("option", { name: "Caixa" });
  fireEvent.change(screen.getByTestId("lancamento-conta"), { target: { value: CONTA } });
  fireEvent.click(screen.getByTestId("incluir-lancamento"));
  await waitFor(() => expect(apiClient.post).toHaveBeenCalled());
  return vi.mocked(apiClient.post).mock.calls[0]![1] as Record<string, unknown>;
}

beforeEach(() => {
  vi.mocked(apiClient.get).mockReset();
  vi.mocked(apiClient.post).mockReset();
  vi.mocked(apiClient.post).mockResolvedValue({ data: {} });
  responder();
  window.history.replaceState(null, "", "/app/faturamento");
});

describe("Novo lançamento com cliente e negócio", () => {
  it("busca o cliente, escolhe o negócio dele e manda os dois ids", async () => {
    montar();
    fireEvent.click(screen.getByTestId("abrir-lancamento"));
    fireEvent.change(await screen.findByTestId("lancamento-cliente-busca"), { target: { value: "Car" } });
    fireEvent.click(await screen.findByTestId(`lancamento-cliente-${CARLA}`));
    expect(screen.getByTestId("lancamento-cliente-escolhido").textContent).toContain("Carla Teste");

    await screen.findByRole("option", { name: "Limpeza de 2 split · Comercial · Em negociação" });
    fireEvent.change(screen.getByTestId("lancamento-negocio"), { target: { value: NEGOCIO } });

    const corpo = await preencherELancar();
    expect(corpo).toMatchObject({ contact_id: CARLA, crm_lead_id: NEGOCIO, amount_cents: 13_500 });
  });

  it("sem escolher, o lançamento continua avulso", async () => {
    montar();
    fireEvent.click(screen.getByTestId("abrir-lancamento"));
    await screen.findByTestId("lancamento-cliente-busca");
    const corpo = await preencherELancar();
    expect(corpo).not.toHaveProperty("contact_id");
    expect(corpo).not.toHaveProperty("crm_lead_id");
  });

  it("com o Faturamento filtrado pelo cliente, o lançamento nasce dele", async () => {
    montar({ vencidos: false, vinculo: { contact_id: CARLA } });
    fireEvent.click(screen.getByTestId("abrir-lancamento"));
    expect((await screen.findByTestId("lancamento-cliente-escolhido")).textContent).toContain("Carla Teste");
    const corpo = await preencherELancar();
    expect(corpo).toMatchObject({ contact_id: CARLA });
    expect(corpo).not.toHaveProperty("crm_lead_id");
  });

  it("com o Faturamento filtrado pelo negócio, vêm o negócio e o cliente dele", async () => {
    montar({ vencidos: false, vinculo: { crm_lead_id: NEGOCIO } });
    fireEvent.click(screen.getByTestId("abrir-lancamento"));
    await screen.findByTestId("lancamento-cliente-escolhido");
    await screen.findByRole("option", { name: "Limpeza de 2 split · Comercial · Em negociação" });
    expect((screen.getByTestId("lancamento-negocio") as HTMLSelectElement).value).toBe(NEGOCIO);
    const corpo = await preencherELancar();
    expect(corpo).toMatchObject({ contact_id: CARLA, crm_lead_id: NEGOCIO });
  });
});
