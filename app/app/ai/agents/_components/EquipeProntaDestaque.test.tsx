import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { EVENTO_ABRIR_O_VIX, definirVixPresente } from "@/components/assistente/presenca";

import { EquipeProntaDestaque } from "./EquipeProntaDestaque";

describe("EquipeProntaDestaque", () => {
  it("vazio: mostra os quatro agentes e leva à tela da equipe pronta", () => {
    render(<EquipeProntaDestaque modo="vazio" />);
    const bloco = screen.getByTestId("equipe-pronta-destaque");
    expect(bloco).toHaveAttribute("data-modo", "vazio");
    for (const nome of ["Atendimento", "Agendamento", "Propostas", "Recuperação de vendas"]) {
      expect(screen.getByText(nome)).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: /Montar minha equipe em minutos/ })).toHaveAttribute("href", "/app/ai/equipe-pronta");
    expect(screen.getByText(/Nada fala com os seus clientes antes disso/)).toBeInTheDocument();
  });

  it("compacto: cartão do protótipo, com os quatro papéis em etiqueta e sem os ícones da grade", () => {
    render(<EquipeProntaDestaque modo="compacto" />);
    expect(screen.getByTestId("equipe-pronta-destaque")).toHaveAttribute("data-modo", "compacto");
    expect(screen.getByText("Retoma quem parou de responder.")).toBeInTheDocument();
    expect(screen.queryByText("Recomendado para começar")).toBeNull();
    expect(screen.getByRole("link", { name: /Montar minha equipe em minutos/ })).toBeInTheDocument();
  });

  it("o botão do Vix só aparece com o painel montado e abre o Vix", async () => {
    render(<EquipeProntaDestaque modo="vazio" />);
    expect(screen.queryByRole("button", { name: /Quero que o Vix me guie/ })).toBeNull();
    act(() => definirVixPresente(true));
    const aoAbrir = vi.fn();
    window.addEventListener(EVENTO_ABRIR_O_VIX, aoAbrir);
    await userEvent.setup().click(await screen.findByRole("button", { name: /Quero que o Vix me guie/ }));
    expect(aoAbrir).toHaveBeenCalledTimes(1);
    window.removeEventListener(EVENTO_ABRIR_O_VIX, aoAbrir);
    act(() => definirVixPresente(false));
  });
});
