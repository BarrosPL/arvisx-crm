import { esperarARevelacaoNasCargas, test, expect } from "./helpers/test";

test("home returns 200 and no console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const res = await page.goto("/");
  expect(res?.status()).toBe(200);
  expect(errors).toEqual([]);
});

// Tarefa 8: a página inicial diz que a IA vem incluída nos planos. O que se mede
// é a página servida de verdade, nos dois idiomas que ela tem. Desde a landing v2
// (22/12/2026) a frase saiu do topo: o que a diz é a resposta de "Como funciona a
// IA?" e a faixa da IA (#ia, com as chaves em #suas-chaves).
for (const [idioma, incluida, antiga] of [
  ["pt-BR", "A IA vem incluída em todos os planos, com uma franquia mensal de conversas com IA.", /com as credenciais da sua empresa|a partir do (plano )?Standard|Do CRM, você paga só o plano/],
  ["es-ES", "La IA viene incluida en todos los planes, con una franquicia mensual de conversaciones con IA.", /con las credenciales de tu empresa|desde el plan Standard|Del CRM solo pagas el plan/],
] as const) {
  test(`a página inicial (${idioma}) diz que a IA vem incluída, e não traz mais a frase das credenciais`, async ({ browser }) => {
    const contexto = await browser.newContext({ locale: idioma });
    contexto.on("page", esperarARevelacaoNasCargas);
    try {
      const page = await contexto.newPage();
      const res = await page.goto("/");
      expect(res?.status()).toBe(200);
      const faq = (await page.locator("#faq").first().textContent()) ?? "";
      expect(faq).toContain(incluida);
      for (const seletor of [".hero", "#ia", "#suas-chaves", "#faq"]) {
        const trecho = (await page.locator(seletor).first().textContent()) ?? "";
        expect(trecho.length, `${seletor} veio vazio: a asserção de ausência não mediria nada`).toBeGreaterThan(100);
        expect(trecho, `${seletor} ainda traz a frase antiga`).not.toMatch(antiga);
      }
    } finally {
      await contexto.close();
    }
  });
}
