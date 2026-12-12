import { expect, type Locator } from "@playwright/test";

/** Mede antes do clique: o scroll automático do Playwright esconderia a regressão do PR #5424. */
export async function conferirAlvoDoCanvas(alvo: Locator) {
  // ArvisX: 0.999, não 1. O zoom fracionário do React Flow faz o IntersectionObserver devolver
  // 0,9999998 para uma caixa inteira à vista (medido no PR #44, casca "Folha"). A regressão do
  // #5424 é caixa atrás de barra, bem abaixo disso, e o centro ainda precisa receber o clique.
  await expect(alvo).toBeInViewport({ ratio: 0.999 });
  await expect.poll(
    () => alvo.evaluate((el) => {
      const caixa = el.getBoundingClientRect();
      const centro = document.elementFromPoint(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
      return el.contains(centro);
    }),
    { message: `O centro de ${alvo} precisa receber o clique` },
  ).toBe(true);
}
