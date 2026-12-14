import { expect, type Page } from "@playwright/test";

/**
 * Abre um grupo do menu lateral se ele estiver fechado.
 *
 * Desde a etapa 1b do design "Órbita", os grupos do menu começam fechados fora
 * das telas deles (abrem por padrão só Atendimento, Vendas e CRM e o grupo da
 * tela atual), como no protótipo. O link de um grupo fechado continua na árvore
 * com `hidden` — então quem quer clicar nele abre o grupo antes, pelo título,
 * como a pessoa faria.
 */
export async function abrirGrupoDoMenu(page: Page, nome: string): Promise<void> {
  const botao = page
    .getByRole("navigation", { name: "Navegação principal" })
    .getByRole("button", { name: nome, exact: true });
  await expect(botao).toBeVisible({ timeout: 30_000 });
  if ((await botao.getAttribute("aria-expanded")) === "false") await botao.click();
}
