import { expect, type Page } from "@playwright/test";

/**
 * O MENU DA CONTA no pé do menu lateral (protótipo `.nav__me`, rodada de
 * fidelidade de 21/12/2026).
 *
 * Idioma e tema eram botões ao lado do avatar (`seletor-de-idioma` mostrando
 * "PT"/"ES"; `ThemeToggle` com o nome "Tema: …"). No computador com o menu
 * aberto eles moram DENTRO do menu da conta (botão "…", `menu-da-conta`): o
 * idioma é o submenu "Idioma: <nome nativo>" (`seletor-de-idioma`) e o tema é o
 * item "Alternar tema" (`alternar-tema`). No topo do celular e com o menu
 * recolhido os botões antigos continuam; estes ajudantes servem aos dois.
 */

export type CodigoDeIdioma = "pt-BR" | "es" | "en";

/** O nome que o submenu mostra (`nomeNativo` de `lib/i18n/registro.ts`). */
export const NOME_NATIVO: Record<CodigoDeIdioma, string> = {
  "pt-BR": "Português (BR)",
  es: "Español",
  en: "English",
};

/** O código curto que o seletor antigo (topo/trilho) mostra. */
const CURTO: Record<CodigoDeIdioma, string> = { "pt-BR": "PT", es: "ES", en: "EN" };

const botaoAntigoDeIdioma = (page: Page) =>
  page.locator('button[data-testid="seletor-de-idioma"]:visible').first();

/** Abre o menu da conta (o "…" do pé do menu lateral). */
export async function abrirMenuDaConta(page: Page): Promise<void> {
  const gatilho = page.getByTestId("menu-da-conta");
  await expect(gatilho, "o menu da conta não está na tela").toBeVisible({ timeout: 30_000 });
  if ((await gatilho.getAttribute("aria-expanded")) !== "true") await gatilho.click();
  await expect(page.getByRole("menu")).toBeVisible();
}

/** O idioma em vigor, lido no próprio seletor (a sonda é o controle da pessoa). */
export async function idiomaEmVigor(page: Page): Promise<CodigoDeIdioma | null> {
  const antigo = botaoAntigoDeIdioma(page);
  if (await antigo.isVisible().catch(() => false)) {
    const texto = (await antigo.innerText()).trim();
    return (Object.keys(CURTO) as CodigoDeIdioma[]).find((c) => CURTO[c] === texto) ?? null;
  }
  await abrirMenuDaConta(page);
  const texto = (await page.getByRole("menu").getByTestId("seletor-de-idioma").innerText()).trim();
  await page.keyboard.press("Escape");
  return (Object.keys(NOME_NATIVO) as CodigoDeIdioma[]).find((c) => texto.endsWith(NOME_NATIVO[c])) ?? null;
}

/**
 * Escolhe o idioma pelo controle da tela. NÃO espera a recarga: quem chama
 * carimba o documento antes e espera o carimbo sumir (o seletor grava e
 * recarrega a página inteira).
 */
export async function clicarNoIdioma(page: Page, codigo: CodigoDeIdioma): Promise<void> {
  const antigo = botaoAntigoDeIdioma(page);
  if (await antigo.isVisible().catch(() => false)) {
    await antigo.click();
  } else {
    await abrirMenuDaConta(page);
    await page.getByRole("menu").getByTestId("seletor-de-idioma").click();
  }
  await page.getByTestId(`idioma-${codigo}`).click();
}

/** Afirma que o controle mostra o idioma pedido. */
export async function esperarIdiomaNoSeletor(page: Page, codigo: CodigoDeIdioma, mensagem?: string): Promise<void> {
  await expect.poll(() => idiomaEmVigor(page), { message: mensagem, timeout: 30_000 }).toBe(codigo);
}

async function temaDaPagina(page: Page): Promise<string | null> {
  return page.evaluate(() => document.documentElement.getAttribute("data-theme"));
}

/**
 * Põe o tema pedido CLICANDO no controle que a pessoa clica: o "Alternar tema"
 * do menu da conta (claro ↔ escuro) ou, onde ele ainda existe, o `ThemeToggle`
 * do topo ("Tema: …", claro → escuro → sistema). Com teto de cliques: um
 * controle que parou de funcionar reprova aqui.
 */
export async function escolherTemaPelaTela(page: Page, alvo: "dark" | "light"): Promise<void> {
  const antigo = page.getByRole("button", { name: /^Tema:/ });
  for (let i = 0; i < 4; i++) {
    if ((await temaDaPagina(page)) === alvo) return;
    if (await antigo.first().isVisible().catch(() => false)) {
      await antigo.first().click();
    } else {
      await abrirMenuDaConta(page);
      await page.getByTestId("alternar-tema").click();
    }
    // O `setTheme` escreve o atributo no mesmo tick do clique; a espera curta é
    // para o repaint, não para a lógica.
    await page.waitForTimeout(150);
  }
  if ((await temaDaPagina(page)) === alvo) return;
  throw new Error(`o controle de tema não chegou em "${alvo}" em 4 cliques (data-theme=${await temaDaPagina(page)})`);
}
