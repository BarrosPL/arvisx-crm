import { expect, type Locator, type Page } from "@playwright/test";

/**
 * As abas de ÁREA do protótipo (`components/shell/AbasDaArea.tsx`): uma faixa de
 * LINKS acima da tela (ex.: Automações · Webhooks · Leads recebidos · Atividade ·
 * Follow-ups · Fila). Substituíram as abas internas (`role="tab"`) de Webhooks e
 * Follow-ups na rodada de fidelidade. A aba atual leva `aria-current="page"`.
 */
export function abaDaArea(page: Page, area: "agentes" | "atendimento" | "automacoes", rotulo: string): Locator {
  return page.getByTestId(`abas-da-area-${area}`).getByRole("link", { name: rotulo, exact: true });
}

/** Clica na aba e espera a tela dela virar a atual (a troca é navegação, não estado). */
export async function irParaAbaDaArea(
  page: Page,
  area: "agentes" | "atendimento" | "automacoes",
  rotulo: string,
): Promise<void> {
  const aba = abaDaArea(page, area, rotulo);
  await expect(aba).toBeVisible({ timeout: 30_000 });
  await aba.click();
  await expect(aba).toHaveAttribute("aria-current", "page", { timeout: 30_000 });
}
