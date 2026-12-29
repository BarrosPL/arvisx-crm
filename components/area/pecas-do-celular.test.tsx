/**
 * As peças do celular das telas 22 a 61 (protótipo mobile-novo): a folha de
 * "Mais ações (n)" chama a MESMA função do botão do desktop, a folha das abas
 * troca de aba, e a seção recolhível esconde e mostra o conteúdo. Sem
 * `matchMedia` (jsdom) a largura lida é "estreita", que é o desenho do celular.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// ArvisX: com o jsdom 31.3 o `matchMedia` responde pela largura (1024px é tela
// larga). Estes casos medem o desenho do celular, como no jsdom anterior.
vi.mock("@/lib/ui/tela-larga", async (original) => ({
  ...(await original<object>()),
  useTelaLarga: () => false,
}));

import { BotaoMaisAbas, BotaoMaisAcoes } from "./FolhaDeOpcoes";
import { SecaoRecolhivelNoCelular } from "./SecaoRecolhivelNoCelular";

describe("peças do celular", () => {
  it("'Mais ações (n)' conta as opções e cada opção chama a função do botão", () => {
    const pausar = vi.fn();
    const excluir = vi.fn();
    render(
      <BotaoMaisAcoes
        opcoes={[
          { rotulo: "Pausar", aoEscolher: pausar },
          { rotulo: "Excluir", aoEscolher: excluir, perigo: true },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mais ações (2)" }));
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(excluir).toHaveBeenCalledTimes(1);
    expect(pausar).not.toHaveBeenCalled();
  });

  it("sem opção, o botão não aparece", () => {
    const { container } = render(<BotaoMaisAcoes opcoes={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("a folha das abas marca a atual e troca para a escolhida", () => {
    const trocar = vi.fn();
    render(
      <BotaoMaisAbas
        aoEscolher={trocar}
        abas={[
          { valor: "a", rotulo: "Configuração", atual: true },
          { valor: "b", rotulo: "Histórico", atual: false },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mais abas" }));
    expect(screen.getByRole("button", { name: "Configuração" })).toHaveAttribute("aria-current", "true");
    fireEvent.click(screen.getByRole("button", { name: "Histórico" }));
    expect(trocar).toHaveBeenCalledWith("b");
  });

  it("a seção recolhível começa aberta e recolhe pelo título", () => {
    render(
      <SecaoRecolhivelNoCelular tituloId="s1" titulo="Os números do período">
        <a href="/x">Vendas</a>
      </SecaoRecolhivelNoCelular>,
    );
    const titulo = screen.getByRole("button", { name: "Os números do período" });
    expect(titulo).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Vendas" })).toBeVisible();
    fireEvent.click(titulo);
    expect(titulo).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Vendas" })).toBeNull();
  });
});
