import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SecaoDoPainel, SecoesDoPainelProvider } from "./SecaoDoPainel";

/**
 * A FICHA DO CONTATO NO CELULAR (protótipo `mobile-novo`): as seções do dia a
 * dia nascem abertas e as secundárias recolhidas; um toque abre. No
 * computador (e no jsdom sem o dublê) nada disso muda: tudo nasce aberto.
 */
vi.mock("@/lib/ui/tela-larga", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useTelaDeCelular: () => true,
}));

function montar() {
  render(
    <SecoesDoPainelProvider>
      <SecaoDoPainel id="contato" titulo="Contato">
        <p>corpo do contato</p>
      </SecaoDoPainel>
      <SecaoDoPainel id="followup" titulo="Follow-up">
        <p>corpo do follow-up</p>
      </SecaoDoPainel>
    </SecoesDoPainelProvider>,
  );
}

describe("seções da ficha no celular", () => {
  it("Contato nasce aberta; Follow-up nasce recolhida", () => {
    montar();
    expect(screen.getByRole("button", { name: "Contato" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: "Follow-up" }).getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("corpo do follow-up").closest("[hidden]")).not.toBeNull();
  });

  it("um toque abre a secundária, sem gravar na memória do computador", () => {
    window.localStorage.clear();
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Follow-up" }));
    expect(screen.getByRole("button", { name: "Follow-up" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("corpo do follow-up").closest("[hidden]")).toBeNull();
    expect(window.localStorage.getItem("inbox_secoes_fechadas")).toBeNull();
  });
});
