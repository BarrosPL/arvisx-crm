/**
 * CONTATOS EM CARTÃO NO CELULAR (ADR-0006, fase F3; desenho do protótipo
 * `mobile-novo`, `#/contatos`, desde 23/12/2026) — medido por geometria.
 *
 * Abaixo de `lg`, a lista de contatos é um cartão por contato (protótipo de
 * celular), e não mais a tabela com classes `max-md:`. O que esta spec mede é o
 * MESMO que media antes, o que isso promete a quem atende com o celular na mão:
 *
 * 1. nada rola para o lado — nem a página, nem o `<main>`;
 * 2. não há cabeçalho de tabela e cada cartão fica dentro da tela;
 * 3. o cartão leva à ficha com um alvo de toque maior que 44 px; a conversa e o
 *    "⋯" são quadrados de 44 px, e o "⋯" alcança Editar e Excluir (numa folha
 *    de baixo, como no protótipo); a caixa de seleção pega o toque 20 px além
 *    do centro;
 * 4. "Todos", na barra de lote, faz o papel da caixa do cabeçalho da tabela;
 * 5. no computador volta a ser a tabela de sempre.
 *
 * Teste reescrito em 23/12/2026 (frente celular CRM): antes media `tbody tr`,
 * `thead` com `display: none` e o botão "Selecionar todos os contatos
 * visíveis"; o desenho novo tira a tabela do celular e liga a seleção pelo
 * botão "Selecionar contatos" do cabeçalho. As provas são as mesmas.
 *
 * ⚠️ EMULAÇÃO, DECLARADA: Chromium de computador com `isMobile` + `hasTouch`.
 * Prova a regra da tela, não o Safari do iPhone.
 *
 * Um login (agent) num caso só: ver `e2e-dois-logins-nao-cabem-no-teto-padrao`.
 */
import { randomInt } from "node:crypto";
import { mkdirSync } from "node:fs";
import * as path from "node:path";

import { test, type Locator } from "./helpers/test";

import { admin, creds, expect, insere, login, type Creds } from "./qa-l12-comum";

const EVIDENCIA = path.join(process.cwd(), "evidence", "contatos-em-cartao-no-celular-20261021");

/** O piso de alvo de toque, o mesmo de `celular-cabe-na-tela.spec.ts`. */
const PISO_DE_TOQUE = 44;

/** Só letras: a busca também casa dígitos com o telefone de outros contatos. */
const MARCA = `${Date.now()}`.slice(-7).replace(/\d/g, (d) => "bcdfghjklm".charAt(Number(d)));
const ANA = `Ana Cartao ${MARCA}`;
const BRUNO = `Bruno ${MARCA} Albuquerque de Vasconcelos Figueiredo`;

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: "pt-BR" });

async function medir(alvo: Locator) {
  return alvo.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, width: r.width, height: r.height };
  });
}

test.describe("contatos em cartão no celular", () => {
  test.describe.configure({ timeout: 180_000 });

  let c: Creds;
  const contatos: string[] = [];

  test.beforeAll(async () => {
    c = creds();
    contatos.push(
      await insere("contacts", {
        organization_id: c.org_id,
        name: ANA,
        email: `ana.cartao.${MARCA}@um-dominio-bem-comprido-de-teste.com.br`,
        phone_number: `+5511${randomInt(100000000, 1000000000)}`,
        tags: [`etiqueta-bem-comprida-${MARCA}`, `outra-etiqueta-longa-${MARCA}`],
      }),
    );
    contatos.push(await insere("contacts", { organization_id: c.org_id, name: BRUNO, tags: [] }));
  });

  test.afterAll(async () => {
    if (contatos.length) await admin.from("contacts").delete().in("id", contatos);
  });

  test("[P1] cabe na tela, o dedo alcança cada ação e o computador continua tabela", async ({ page }) => {
    mkdirSync(EVIDENCIA, { recursive: true });
    await login(page, c.users.agent!.email, c.password);
    // Sem toque emulado o `pointer-coarse:` da caixa não vale, e o caso mediria o mouse.
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);

    await page.goto("/app/contacts");
    await page.getByPlaceholder("Buscar por nome, email ou telefone…").fill(MARCA);
    const cartoes = page.locator('[data-testid^="cartao-do-contato-"]');
    await expect(cartoes).toHaveCount(2, { timeout: 30_000 });
    const cartaoDaAna = cartoes.filter({ hasText: ANA });
    await page.screenshot({ path: path.join(EVIDENCIA, "01-cartoes.png") });

    // 1. Nada rola para o lado.
    const rolagemDaPagina = await page.evaluate(
      () => document.body.scrollWidth - document.documentElement.clientWidth,
    );
    expect(rolagemDaPagina, "a página rola para o lado").toBeLessThanOrEqual(1);
    // O <main> do AppShell tem overflow-auto: o que estoura dentro da tela rola
    // nele, e o body não enxerga. É ele o rolador que a régua precisa medir.
    const rolagemDoMain = await page.locator("main").evaluate((m) => m.scrollWidth - m.clientWidth);
    expect(rolagemDoMain, "o conteúdo rola para o lado dentro do <main>").toBeLessThanOrEqual(1);

    // 2. Sem tabela, e cada cartão dentro da tela (o <main> tem 16 px de respiro).
    await expect(page.locator("thead")).toHaveCount(0);
    for (const cartao of await cartoes.all()) {
      const r = await medir(cartao);
      expect(r.left, "cartão passa da borda esquerda").toBeGreaterThanOrEqual(15);
      expect(r.right, "cartão passa da borda direita").toBeLessThanOrEqual(375);
    }

    // 3. Alvos de toque: o cartão inteiro leva à ficha; as ações são quadrados de 44 px.
    expect((await medir(cartaoDaAna)).height).toBeGreaterThanOrEqual(PISO_DE_TOQUE);
    await expect(cartaoDaAna.getByRole("link", { name: ANA })).toBeVisible();
    for (const rotulo of [`Iniciar conversa com ${ANA} no Inbox`, `Ações de ${ANA}`]) {
      const r = await medir(cartaoDaAna.getByRole("button", { name: rotulo }));
      expect(r.height, rotulo).toBeGreaterThanOrEqual(PISO_DE_TOQUE);
      expect(r.width, rotulo).toBeGreaterThanOrEqual(PISO_DE_TOQUE);
      expect(r.right, rotulo).toBeLessThanOrEqual(375);
    }
    // Editar e Excluir moram no "⋯" do cartão, numa folha de baixo (protótipo).
    await cartaoDaAna.getByRole("button", { name: `Ações de ${ANA}` }).tap();
    for (const rotulo of [`Editar contato ${ANA}`, `Excluir contato ${ANA}`]) {
      const item = page.getByRole("menuitem", { name: rotulo });
      await expect(item, rotulo).toBeVisible();
      const r = await medir(item);
      expect(r.right, rotulo).toBeLessThanOrEqual(390);
      expect(r.left, rotulo).toBeGreaterThanOrEqual(0);
      expect(r.height, rotulo).toBeGreaterThanOrEqual(PISO_DE_TOQUE);
    }
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menuitem", { name: `Editar contato ${ANA}` })).toHaveCount(0);

    // A seleção liga pelo botão do cabeçalho (protótipo: "Selecionar").
    await page.getByRole("button", { name: "Selecionar contatos" }).tap();
    const caixaDaAna = cartaoDaAna.getByRole("checkbox");
    const toque = await caixaDaAna.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const acerta = (x: number, y: number) => {
        const alvo = document.elementFromPoint(x, y);
        return alvo !== null && (alvo === el || el.contains(alvo));
      };
      return { cx, cy, acertos: [acerta(cx - 20, cy), acerta(cx + 20, cy), acerta(cx, cy - 20), acerta(cx, cy + 20)] };
    });
    expect(toque.acertos, "o toque a 20 px do centro da caixa (esq, dir, cima, baixo)").toEqual([
      true,
      true,
      true,
      true,
    ]);
    await page.touchscreen.tap(toque.cx + 20, toque.cy);
    await expect(caixaDaAna).toHaveAttribute("aria-checked", "true");
    const barra = page.getByTestId("barra-de-contatos-em-lote");
    await expect(barra).toBeVisible();
    await page.getByTestId("lote-limpar").tap();
    await expect(barra).toHaveCount(0);

    // 4. "Todos", na barra de lote, no lugar da caixa do cabeçalho da tabela.
    await page.getByRole("button", { name: "Selecionar contatos" }).tap();
    const todos = barra.getByRole("checkbox", { name: "Todos" });
    expect((await medir(todos)).height).toBeGreaterThanOrEqual(40);
    await todos.tap();
    for (const cartao of await cartoes.all()) {
      await expect(cartao.getByRole("checkbox")).toHaveAttribute("aria-checked", "true");
    }
    await page.screenshot({ path: path.join(EVIDENCIA, "02-todos-selecionados.png") });
    await page.getByTestId("lote-limpar").tap();
    await expect(barra).toHaveCount(0);

    // 5. Controle: no computador, a tabela de sempre.
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.locator("thead")).toBeVisible();
    await expect(cartoes).toHaveCount(0);
    const linhaDaAna = page.locator("tbody tr").filter({ hasText: ANA });
    // O botão de ações volta ao tamanho de sempre no computador (40 px do size=icon,
    // a altura do `.btn` do design "Órbita").
    const acoesNoComputador = await medir(linhaDaAna.getByRole("button", { name: `Ações de ${ANA}` }));
    expect(acoesNoComputador.height).toBe(40);
    await page.screenshot({ path: path.join(EVIDENCIA, "03-computador-tabela.png") });

    await page.setViewportSize({ width: 390, height: 844 });
    await cartaoDaAna.getByRole("link", { name: ANA }).tap();
    await page.waitForURL(new RegExp(`/app/contacts/${contatos[0]}`), { timeout: 30_000 });
  });
});
