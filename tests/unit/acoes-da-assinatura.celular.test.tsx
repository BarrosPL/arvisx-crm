/**
 * Plano e cobrança no celular (protótipo mobile-novo `#/configuracoes/plano`):
 * o grupo de botões muda com o estado da assinatura; até 4 ficam à vista
 * (contando o "Abrir a fatura") e o resto vai para "Mais ações (n)". As opções
 * da folha fazem o MESMO que os botões que elas substituem no celular.
 *
 * O jsdom não aplica CSS: "fica fora no celular" é a classe `max-lg:hidden`
 * no botão, e o botão "Mais ações" (que é `lg:hidden`) existe no DOM.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ post: vi.fn(), refresh: vi.fn(), push: vi.fn(), replace: vi.fn(), abrir: vi.fn(), showApiError: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh, push: h.push, replace: h.replace }) }));
vi.mock("@/lib/api/client", () => ({ apiClient: { post: h.post } }));
vi.mock("@/lib/cobranca/navegar", () => ({ abrirNoNavegador: h.abrir }));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: h.showApiError }));

import { AcoesDaAssinatura, type PropsDasAcoes } from "@/components/cobranca/AcoesDaAssinatura";
import type { PlanoDoComparativo, PlanoParaTroca } from "@/lib/cobranca/painel";

const PLANO = { id: "plano-a", nome: "Essencial", preco_cents: 4990, moeda: "BRL" as const, intervalo: "mes", max_assentos: null, max_canais: null, teto_ia_usd_cents: null };
const PRO = { id: "plano-b", nome: "Profissional", preco_cents: 9990, moeda: "BRL" as const, intervalo: "mes", max_assentos: 3, max_canais: 5, teto_ia_usd_cents: 1000 };
const noComparativo = (plano: PlanoParaTroca, atual = false): PlanoDoComparativo => ({
  ...plano, atual, descricao_curta: null, para_quem: null, destaques: [], limites: [], como_funciona: null,
  inclui_agentes_arvisx: false, telas: [], excedente: {},
});
const acoes = (p: Partial<PropsDasAcoes> = {}): PropsDasAcoes => ({
  estado: "ativa", temProvedor: true, assinaturasVivas: 1, linkDePagamento: null, cancelaNoFim: false,
  planosParaTroca: [PRO], planoAtual: PLANO, periodoPagoDesde: "2026-10-01T12:00:00Z", proximoVencimento: "2026-11-01T12:00:00Z",
  trocaPagamentoUrl: null, trocaStatus: null, instanteCalculo: "2026-10-13T12:00:00Z", voltouDoCheckout: false, noHub: false, provedor: "stripe", documentoDoCadastro: null,
  comparativo: { planos: [noComparativo(PLANO, true), noComparativo(PRO)], atual: noComparativo(PLANO, true) }, ...p,
});

/** Seis botões no grupo: Pagar agora, ajuste, Já paguei, Gerenciar, Trocar e Cancelar. */
const SEIS = acoes({
  linkDePagamento: "https://pay.example/fatura",
  trocaStatus: "aguardando_pagamento",
  trocaPagamentoUrl: "https://pay.example/upgrade",
});

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("Plano e cobrança no celular: até 4 botões à vista", () => {
  it("com 3 botões no grupo não há 'Mais ações' e nenhum sai do celular", () => {
    render(<AcoesDaAssinatura {...acoes()} />);
    expect(screen.queryByTestId("assinatura-mais-acoes")).toBeNull();
    for (const nome of ["Gerenciar pagamento", "Trocar de plano", "Cancelar assinatura"]) {
      expect(screen.getByRole("button", { name: nome }).className).not.toContain("max-lg:hidden");
    }
  });

  it("com 6 botões, 'Já paguei' e o ajuste vão para 'Mais ações (2)'; a ação do momento fica à vista", () => {
    render(<AcoesDaAssinatura {...SEIS} />);
    expect(screen.getByTestId("assinatura-mais-acoes").textContent).toBe("Mais ações (2)");
    expect(screen.getByRole("button", { name: "Já paguei" }).className).toContain("max-lg:hidden");
    expect(screen.getByRole("link", { name: "Pagar ajuste do upgrade" }).className).toContain("max-lg:hidden");
    expect(screen.getByRole("link", { name: "Pagar agora" }).className).not.toContain("max-lg:hidden");
    for (const nome of ["Gerenciar pagamento", "Trocar de plano", "Cancelar assinatura"]) {
      expect(screen.getByRole("button", { name: nome }).className).not.toContain("max-lg:hidden");
    }
  });

  it("'Já paguei' na folha relê o provedor, como o botão", async () => {
    h.post.mockRejectedValue(new Error("rede"));
    render(<AcoesDaAssinatura {...SEIS} />);
    await userEvent.click(screen.getByTestId("assinatura-mais-acoes"));
    const folha = await screen.findByTestId("assinatura-mais-acoes-folha");
    await userEvent.click(Array.from(folha.querySelectorAll("button")).find((b) => b.textContent === "Já paguei")!);
    await waitFor(() => expect(h.post).toHaveBeenCalledWith(expect.stringContaining("/sincronizar"), {}));
  });

  it("o ajuste na folha abre o MESMO link numa aba nova", async () => {
    const abrir = vi.spyOn(window, "open").mockReturnValue(null);
    render(<AcoesDaAssinatura {...SEIS} />);
    await userEvent.click(screen.getByTestId("assinatura-mais-acoes"));
    const folha = await screen.findByTestId("assinatura-mais-acoes-folha");
    await userEvent.click(Array.from(folha.querySelectorAll("button")).find((b) => b.textContent === "Pagar ajuste do upgrade")!);
    expect(abrir).toHaveBeenCalledWith("https://pay.example/upgrade", "_blank", "noopener,noreferrer");
    abrir.mockRestore();
  });

  it("Asaas em dia: 'Adiantar a próxima mensalidade' é o primeiro a ir para a folha", () => {
    render(
      <AcoesDaAssinatura
        {...acoes({
          provedor: "asaas",
          linkDePagamento: "https://pay.example/proxima",
          trocaStatus: "aguardando_pagamento",
          trocaPagamentoUrl: "https://pay.example/upgrade",
        })}
      />,
    );
    expect(screen.getByRole("link", { name: "Adiantar a próxima mensalidade" }).className).toContain("max-lg:hidden");
  });
});
