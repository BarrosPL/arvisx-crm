import { fireEvent, screen, within } from "@testing-library/react";

/**
 * Troca a campanha aberta da Prospecção pelo seletor ao lado de "Suas
 * campanhas" (protótipo `#/prospeccao`, 22/12): a lista de botões agrupada por
 * nicho virou os grupos do seletor.
 */
export async function escolherCampanha(nome: RegExp): Promise<void> {
  const seletor = await screen.findByRole("combobox", { name: "Campanha aberta" });
  const opcao = (await within(seletor).findByRole("option", { name: nome })) as HTMLOptionElement;
  fireEvent.change(seletor, { target: { value: opcao.value } });
}
