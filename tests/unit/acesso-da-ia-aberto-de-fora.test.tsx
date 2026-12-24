/**
 * O PAINEL "ACESSO DA IA" ABERTO DE FORA (celular, protótipo `#/conexoes/social`).
 *
 * No celular a opção "Acesso da IA" mora na folha "Mais ações" do cartão da
 * conexão; ela abre o MESMO painel que o botão "Configurar acesso da IA" abre
 * no computador, e relê o acesso do canal como o clique do botão faz. O botão
 * em si leva `classeDoBotao` para sair do cartão no celular.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

const CANAL = "33333333-3333-4333-8333-333333333333";

const api = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ apiClient: api }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));

import { ChannelAiAccess } from "@/components/connections/ChannelAiAccess";

function Cartao() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)}>
        opção da folha
      </button>
      <ChannelAiAccess
        channelId={CANAL}
        phoneTesting={false}
        aberto={aberto}
        aoMudarAberto={setAberto}
        classeDoBotao="max-lg:hidden"
      />
    </>
  );
}

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <Cartao />
    </QueryClientProvider>,
  );
}

describe("acesso da IA aberto pela folha do celular", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { mode: "pre_go_live", test_phone_numbers: [] } });
  });

  it("o botão do cartão sai no celular", async () => {
    montar();
    expect(await screen.findByRole("button", { name: /Configurar acesso da IA/ })).toHaveClass("max-lg:hidden");
  });

  it("a opção abre o mesmo painel e relê o acesso do canal", async () => {
    montar();
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "opção da folha" }));
    expect(await screen.findByText("Acesso da IA nesta rede")).toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
  });

  it("o botão do computador continua relendo uma vez só", async () => {
    montar();
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: /Configurar acesso da IA/ }));
    expect(await screen.findByText("Acesso da IA nesta rede")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 30));
    expect(api.get).toHaveBeenCalledTimes(2);
  });
});
