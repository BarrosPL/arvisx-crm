import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ListaDeRespostas } from "@/app/app/templates/_components/ListaDeRespostas";
import type { MessageTemplate } from "@/hooks/inbox/useMessageTemplates";

const TEMPLATES = [
  { id: "1", title: "Boas-vindas", body: "Oi {{primeiro_nome}}", shortcut: "oi", owner_user_id: null },
] as unknown as MessageTemplate[];

describe("Respostas rápidas — dica nos botões de ação (#7030)", () => {
  // ArvisX: no visual Órbita, Editar e Excluir moram no menu "⋯" da linha (como
  // no protótipo `#/respostas`). O botão que se vê na linha é o "Ações de {nome}":
  // é ele que precisa da dica (`title` igual ao `aria-label`); dentro do menu,
  // Editar e Excluir são itens com o próprio texto escrito.
  it("o botão de ações exibe `title` igual ao `aria-label`, e o menu traz Editar e Excluir", async () => {
    render(
      <ListaDeRespostas
        templates={TEMPLATES}
        grupos={[]}
        podeMover={() => true}
        onEditar={() => {}}
        onExcluir={() => {}}
        aoSoltar={() => {}}
      />,
    );

    const nome = "Ações de Boas-vindas";
    const botao = screen.getByRole("button", { name: nome });
    expect(botao.getAttribute("title")).toBe(nome);

    fireEvent.pointerDown(botao, { button: 0, ctrlKey: false, pointerType: "mouse" });
    for (const item of ["Editar resposta rápida", "Excluir resposta rápida"]) {
      expect(await screen.findByRole("menuitem", { name: item })).toBeTruthy();
    }
  });
});
