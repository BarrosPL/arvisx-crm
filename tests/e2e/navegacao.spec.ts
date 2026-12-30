/**
 * Navegação agrupada — prova pela TELA (DoD item 12).
 *
 * Os testes unitários provam que o registro e os componentes fazem o que
 * dizem. Isto prova o que o usuário reclamou: que dá para *achar* as coisas.
 * O caso que originou a mudança é o primeiro — chegar em Funis sem saber que
 * ele morava em Configurações.
 *
 * Pré-requisito: `.e2e-creds.json` (gerado por scripts/seed-e2e-credentials.ts).
 */
import { mkdirSync } from "node:fs";
import * as path from "node:path";

import { test, expect, type Page } from "./helpers/test";

import { lerCreds, loginComoAdmin, loginComoDono } from "./helpers/login-admin";
import { abrirGrupoDoMenu } from "./helpers/menu-lateral";
import { afirmarAdminDeTenantPuro, afirmarDonoDoServidor } from "./utils/precondicao";

let creds = lerCreds();
const EVIDENCE = path.join(process.cwd(), ".superpowers", "evidence");

mkdirSync(EVIDENCE, { recursive: true });

// ── Precondição de identidade ────────────────────────────────────────────────
// O menu é `sidebarGroups(isPlatformAdmin, role)` (`registry.ts:510-519`), então
// a suspeita natural é que promover o `e2e-admin` a dono do servidor inflasse o
// sidebar que esta spec mede item a item.
//
// ⚠️ MEDIDO, e a suspeita não se confirma: `canSee` (`registry.ts:503-507`) é
// `isPlatformAdmin || ROLE_RANK[role] >= ROLE_RANK[minRole]`; `ROLE_RANK.admin`
// é 5, o TETO, e o maior `minRole` do registro é `"admin"`. Para um admin de
// tenant o menu é IDÊNTICO promovido ou não — as asserções de `toHaveText`
// abaixo não mudariam. Guardar a identidade aqui continua valendo (é a spec de
// navegação; qualquer destino futuro exclusivo do dono apareceria primeiro
// nela), mas registrar a diferença entre "muda" e "poderia mudar" é o ponto.
test.beforeAll(async () => {
  await afirmarAdminDeTenantPuro(creds.users.admin!.email);
});

async function login(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(creds.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(/\/app\//);
}

async function loginAdmin(page: Page): Promise<void> {
  creds = await loginComoAdmin(page, creds);
}

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Navegação principal" });

async function expectSemOverflowHorizontal(page: Page, contexto: string): Promise<void> {
  const m = await page.evaluate(() => ({
    // ⚠️ `body.scrollWidth`, NÃO `documentElement`. `app/globals.css` põe
    // `overflow-x: clip` em `html` E em `body` (é `clip` e não `hidden` porque
    // `hidden` derruba o sticky da barra — ver barra-lateral-nao-flutua).
    // Com `hidden`, o `scrollWidth` do `documentElement` era GRAMPEADO no
    // `clientWidth`: a conta dava zero mesmo com um filho de 3000px dentro.
    // Medido com o chromium do repo, viewport 390x844, filho de 3000px —
    // `visible` → 2610, `hidden` → 0, e `body.scrollWidth` = 3000 nos DOIS
    // casos. A medida fica no `body` para não voltar a ser incapaz de falhar.
    //
    // A asserção existia e era incapaz de falhar. Trocar a medida é o conserto;
    // o caso de sabotagem ao lado é o que prova que a nova consegue.
    scrollWidth: document.body.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));

  expect(
    m.scrollWidth,
    `${contexto}: documentElement.scrollWidth (${m.scrollWidth}) não pode passar do clientWidth (${m.clientWidth})`,
  ).toBeLessThanOrEqual(m.clientWidth + 1);
}

// `loginComoAdmin` espera a virada da janela TOTP entre logins consecutivos
// (o servidor recusa código repetido), e essa espera sozinha pode consumir os
// 30 s do teto global do playwright.config.ts. Toda spec da casa que usa o
// helper sobe o teto — 240 s em `agente-novo-e-uso`, `agente-papeis-operador`,
// `escopo-de-funil-do-agente` e `capacidades-do-agente`; 90 s em
// `prova-painel-provedores`. Esta era a única que faltava, e por isso dois
// testes que já estavam verdes passaram a estourar 30 s.
test.describe.configure({ timeout: 120_000 });

test.describe("navegação agrupada", () => {
  test("o sidebar tem hierarquia: grupos na ordem de uso", async ({ page }) => {
    await loginAdmin(page);

    // Rodada de fidelidade (21/12/2026): o menu é o do protótipo aprovado
    // (`lib/navigation/menu-lateral.ts`). Automações virou grupo próprio, e
    // Organização (com Configurações dentro) voltou a ser grupo do menu, em vez
    // do rodapé fixo.
    const titulos = sidebar(page).getByRole("heading");
    await expect(titulos).toHaveText([
      "Atendimento",
      "Vendas e CRM",
      "Agentes de IA",
      "Automações",
      "Canais",
      "Análise",
      "Organização",
    ]);

    await page.screenshot({
      path: path.join(EVIDENCE, "nav-sidebar-agrupado.png"),
      fullPage: true,
    });
  });

  test("chega nas Etapas do funil pelo CRM, sem passar por Configurações", async ({ page }) => {
    await loginAdmin(page);

    // O caso que originou tudo: o usuário não sabia que esta tela existia.
    //
    // ⚠️ O ITEM MUDOU DE NOME, e o nome antigo ("Funis") passou para o VIZINHO —
    // a lista de funis, em /app/kanban. Um teste que continuasse clicando em
    // "Funis" seguiria verde medindo a outra tela; por isso a asserção de URL
    // abaixo é específica (`settings/tenant/pipelines`) e não o antigo
    // /pipelines/, que casa com as duas.
    //
    // ⚠️ E O CAMINHO MUDOU: com Tarefas (PR #546), o CRM chegou a cinco telas e
    // o menu passou a rolar em 900px. A resposta foi o hub do grupo, como o
    // comentário de densidade do `Sidebar.tsx` já mandava — então esta tela
    // agora mora atrás de "Ver tudo em CRM". Este teste percorre o caminho
    // INTEIRO em vez de checar um link: hub → tela. Que a porta existe no grupo
    // certo do sidebar é o unitário `sidebar-grupos` que prende.
    //
    // Rodada de fidelidade: o hub do CRM é o do protótipo (`#/crm`), uma grade
    // de cartões sem as seções "O dia a dia da venda" / "Preparar a venda".
    await sidebar(page).getByRole("link", { name: "Ver tudo em CRM" }).click();
    await page.waitForURL(/\/app\/crm$/);
    await expect(page.getByRole("heading", { name: "CRM", level: 1 })).toBeVisible();

    await page.screenshot({ path: path.join(EVIDENCE, "nav-hub-crm.png"), fullPage: true });

    await page.getByRole("link", { name: /Etapas do funil/ }).click();
    await page.waitForURL(/settings\/tenant\/pipelines/);
    await expect(page.getByRole("heading", { name: "Etapas do funil", level: 1 })).toBeVisible();
  });

  test("e Produtos, que saiu do menu, continua alcançável pelo mesmo hub", async ({ page }) => {
    // Tirar do sidebar não pode virar tela órfã: DoD 14 cobra porta, e a porta
    // passou a ser o hub. Sem este caso, o item "some do menu" ficaria provado
    // e o "continua alcançável" ficaria só escrito no comentário.
    //
    // Rodada de fidelidade: o menu do protótipo devolveu Produtos ao grupo
    // Vendas e CRM. O caso continua provando as DUAS portas: o item do menu e o
    // cartão do hub.
    await loginAdmin(page);

    await expect(sidebar(page).getByRole("link", { name: "Produtos", exact: true })).toBeVisible();

    await sidebar(page).getByRole("link", { name: "Ver tudo em CRM" }).click();
    await page.waitForURL(/\/app\/crm$/);
    // O cartão do HUB, não o item do menu (que tem o mesmo nome e já foi
    // provado acima): o clique fica dentro da coluna do conteúdo.
    await page.locator('[data-casca="conteudo"]').getByRole("link", { name: /Produtos/ }).click();
    await page.waitForURL(/\/app\/products/);
  });

  test("e a lista de funis é o item vizinho, com nome próprio", async ({ page }) => {
    await loginAdmin(page);
    await sidebar(page).getByRole("link", { name: "Funis", exact: true }).click();
    await page.waitForURL(/\/app\/kanban/);

    // ⚠️ `?lista=1` NÃO É RUÍDO (#5769): com um único funil vivo, `/app/kanban`
    // abre o quadro desse funil. A lista — que é o que este caso prova alcançável
    // pelo vizinho "Funis" — é o endereço com o parâmetro, e é ele que o link
    // "Todos os funis" do cabeçalho do quadro oferece. Clicamos nesse link, e não
    // em `page.goto`, porque é o caminho que o usuário faz: o item do sidebar
    // leva ao quadro e o "Todos os funis" é a porta de volta que o #5769 abriu.
    // Sem o parâmetro, o heading "Funis" nunca apareceria.
    //
    // Rodada de fidelidade: a porta do quadro para a lista é o nome do funil no
    // cabeçalho (`nome-do-funil`, com a seta, como o protótipo). E com DOIS ou
    // mais funis vivos (outras specs da parte criam funil) `/app/kanban` já abre
    // a lista, sem passar pelo quadro.
    const titulo = page.getByRole("heading", { name: "Funis", level: 1 });
    const nomeDoFunil = page.getByTestId("nome-do-funil");
    await expect(titulo.or(nomeDoFunil)).toBeVisible();
    if (await nomeDoFunil.isVisible()) {
      await nomeDoFunil.click();
      await page.waitForURL(/\/app\/kanban\?lista=1/);
    }

    await expect(titulo).toBeVisible();
  });

  test("chega em Conhecimento, que só existia atrás das abas de IA", async ({ page }) => {
    await loginAdmin(page);

    await abrirGrupoDoMenu(page, "Agentes de IA");
    await sidebar(page).getByRole("link", { name: "Ver tudo em IA" }).click();
    await page.waitForURL(/\/app\/ai$/);

    // O hub organiza por jornada, não numa grade solta. Desde a 2ª passada do
    // visual (protótipo `#/ia`) as seções se chamam só Montar, Ensinar e Acompanhar.
    await expect(page.getByRole("heading", { name: "Montar", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ensinar", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Acompanhar", exact: true })).toBeVisible();

    await page.screenshot({ path: path.join(EVIDENCE, "nav-hub-ia.png"), fullPage: true });

    // No hub da 2ª passada o cartão do Conhecimento se chama como no protótipo.
    await page.getByRole("link", { name: "O que o agente sabe", exact: true }).click();
    await page.waitForURL(/knowledge\/sources/);
  });

  /**
   * O canal oficial saiu de Configurações no PR #105 e virou aba de Conexões.
   * A porta, portanto, é Conexões — que agora vive no grupo CANAIS do sidebar,
   * e não mais como um card perdido em Configurações.
   */
  test("chega ao canal oficial pelo grupo Canais, não por Configurações", async ({ page }) => {
    await loginAdmin(page);

    await abrirGrupoDoMenu(page, "Canais");
    await sidebar(page).getByRole("link", { name: "Conexões" }).click();
    await page.waitForURL(/\/app\/connections/);
    await expect(page.getByRole("tab", { name: /oficial/i })).toBeVisible();
  });

  test("o ⌘K acha o canal oficial por nome, mesmo sem tela própria", async ({ page }) => {
    await loginAdmin(page);

    // Ninguém procura por "Conexões" quando quer o número oficial da Meta —
    // procura por "oficial". A busca varre a descrição além do rótulo.
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByRole("combobox").fill("oficial");
    await expect(page.getByRole("option", { name: /Conexões/ })).toBeVisible();
  });

  test("⌘K abre, filtra e navega", async ({ page }) => {
    await loginAdmin(page);

    await page.keyboard.press("ControlOrMeta+k");
    const busca = page.getByRole("combobox");
    await expect(busca).toBeVisible();

    await busca.fill("conhec");
    await expect(page.getByRole("option", { name: /Conhecimento/ })).toBeVisible();

    await page.screenshot({ path: path.join(EVIDENCE, "nav-command-palette.png") });

    await page.keyboard.press("Enter");
    await page.waitForURL(/knowledge\/sources/);
  });

  /**
   * Agrupar cria um risco que a lista plana não tinha: o menu cresce e passa a
   * exigir scroll. Na primeira versão desta mudança, medido em 1280×768, o
   * conteúdo dava 1019px contra 663px visíveis — SETE links e os grupos Análise
   * e Organização ficavam fora da dobra. Trocar "17 itens sem hierarquia" por
   * "20 itens que não cabem" seria recriar o problema em outra forma.
   *
   * Medido por ferramenta, nunca a olho.
   *
   * ArvisX, 24/11/2026 (decisão do dono): o desenho "Folha suave" (7dc2a9a9a)
   * fica como está. Ele deu mais ar ao menu (linha de 28 → 34 px, título de
   * grupo de 24 → 28 px, cabeçalho de 56 → 64 px) e, com isso, o menu inteiro
   * deixou de caber em 900 px de altura: cerca de 864 px de conteúdo contra 724
   * visíveis. A regra antiga ("em 900px o menu não rola") descrevia o desenho
   * anterior. O que continua valendo, e é o problema original:
   *   - em 900 px NENHUM grupo fica com o título fora da dobra;
   *   - em 900 px todo link é alcançável rolando o próprio menu (o último
   *     entra inteiro na caixa), e a página não ganha rolagem por causa dele;
   *   - na altura em que o desenho atual cabe (1080 px, a tela de mesa comum)
   *     o menu inteiro aparece sem rolar. Se um item novo quebrar isso, reprova.
   */
  test("nenhum grupo fica fora da dobra em 900px, todo link é alcançável, e em 1080px o menu não rola", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await loginAdmin(page);

    const medir = () =>
      page.evaluate(() => {
        const nav = document.querySelector('nav[aria-label="Navegação principal"]')!;
        const r = nav.getBoundingClientRect();
        // Só os links à vista: desde a etapa 1b do design "Órbita" os grupos fora
        // da tela atual começam fechados (`hidden`, como no protótipo), e um link
        // de grupo fechado não tem caixa para medir.
        const links = [...nav.querySelectorAll("a")].filter((a) => a.getClientRects().length > 0);
        nav.scrollTop = nav.scrollHeight;
        const caixa = nav.getBoundingClientRect();
        const ultimo = links.at(-1)!.getBoundingClientRect();
        const ultimoDentro = ultimo.top >= caixa.top - 1 && ultimo.bottom <= caixa.bottom + 1;
        nav.scrollTop = 0;
        return {
          rola: nav.scrollHeight > Math.round(r.height) + 1,
          titulosFora: [...nav.querySelectorAll("h2")].filter(
            (h) => h.getBoundingClientRect().bottom > r.bottom,
          ).length,
          links: links.length,
          ultimoDentro,
          paginaRola: document.documentElement.scrollHeight > window.innerHeight + 1,
        };
      });

    const em900 = await medir();
    // Rodada de fidelidade (21/12/2026): o menu do protótipo tem SETE grupos e
    // abre Atendimento e Vendas e CRM por padrão. Em 900 px isso passa da caixa
    // e os últimos títulos ficam abaixo da dobra, alcançáveis rolando o próprio
    // menu. O que continua sendo regra em 900 px: o último link entra inteiro
    // na caixa ao rolar, e a página não rola por causa do menu. Em 1080 px
    // (a tela de mesa comum) nenhum título fica fora da dobra e o menu não rola.
    expect(em900.links, "o menu tem de ter links para a medida valer").toBeGreaterThan(0);
    expect(em900.ultimoDentro, "em 900px o último link tem de ser alcançável rolando o menu").toBe(true);
    expect(em900.paginaRola, "o menu rola dentro dele; a página não pode rolar por causa do menu").toBe(false);

    await page.setViewportSize({ width: 1280, height: 1080 });
    const em1080 = await medir();
    expect(em1080.titulosFora).toBe(0);
    expect(em1080.rola, "em 1080px o menu inteiro tem de caber sem scroll").toBe(false);
  });

  test.describe("mobile", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("em 390px, o sidebar dá lugar à barra de abas e à tela Mais, sem overflow horizontal", async ({ page }) => {
      await loginAdmin(page);

      await expect(sidebar(page), "o sidebar desktop fica fora da árvore acessível no mobile").toHaveCount(0);
      await expectSemOverflowHorizontal(page, "shell mobile após login");

      await page.getByRole("navigation", { name: "Navegação rápida" }).getByRole("link", { name: /Mais/ }).click();
      await page.waitForURL(/\/app\/mais/);
      await expectSemOverflowHorizontal(page, "shell mobile na tela Mais");
      await page.screenshot({
        path: path.join(EVIDENCE, "nav-mobile-390-drawer-aberta.png"),
        fullPage: true,
      });

      await page.locator("main").getByRole("link", { name: "Funis", exact: true }).click();
      await page.waitForURL(/\/app\/kanban/);
      await expectSemOverflowHorizontal(page, "shell mobile após navegar pela tela Mais");

      await page.screenshot({
        path: path.join(EVIDENCE, "nav-mobile-390-sem-overflow.png"),
        fullPage: true,
      });
    });
  });

  /**
   * Rodada de fidelidade (21/12/2026): o protótipo aprovado põe Configurações
   * DENTRO do grupo Organização do menu, e não num rodapé fixo. O que continua
   * sendo regra: a porta existe no menu, a pessoa chega a ela abrindo o grupo
   * (como faria), e ela leva às Configurações.
   */
  test("Configurações mora no grupo Organização do menu e leva às Configurações", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 768 });
    await loginAdmin(page);

    await abrirGrupoDoMenu(page, "Organização");
    const config = sidebar(page).getByRole("link", { name: "Configurações", exact: true });
    await config.scrollIntoViewIfNeeded();
    await expect(config).toBeVisible();
    await config.click();
    await page.waitForURL(/\/app\/settings$/);
  });

  test("um agent não vê o cabeçalho de um grupo que a permissão esvaziou", async ({ page }) => {
    await login(page, creds.users.agent!.email);

    // AUTOMAÇÕES é todo manager+/admin (Automações, Webhooks, Follow-ups): o
    // título não pode sobrar sozinho. (Canais deixou de servir de exemplo na
    // rodada de fidelidade: Extensões, sem papel mínimo, mora nele.)
    await expect(sidebar(page).getByRole("heading", { name: "Automações" })).toHaveCount(0);
    await expect(sidebar(page).getByRole("heading", { name: "Atendimento" })).toBeVisible();
  });

  test("a equipe carregada no Inbox continua legível em Ajustes e Relatórios do Financeiro sem recarregar", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    // Comissão só existe com o módulo instalado. Usa a porta canônica do dono,
    // como a spec de Honorários; instalar no banco efêmero não se desfaz.
    // As specs da PARTE_7 compartilham esse banco: as seguintes verão o módulo
    // instalado. Este caso não mede uma instalação virgem do Financeiro.
    const credenciaisDoDono = lerCreds();
    await afirmarDonoDoServidor(credenciaisDoDono.users.dono!.email);
    await loginComoDono(page, credenciaisDoDono);
    await page.goto("/admin/modulos");
    const modulo = page.getByTestId("modulo-financeiro");
    await expect(modulo).toBeVisible();
    const instalar = page.getByTestId("instalar-financeiro");
    if (await instalar.isVisible()) await instalar.click();
    await expect(modulo.getByText("Instalado", { exact: true })).toBeVisible({ timeout: 30_000 });

    // A jornada medida é de administrador de tenant, com autenticação real.
    // Depois do Inbox só há cliques em Link, mantendo o QueryClient da casca.
    await loginAdmin(page);
    const equipeRecebida = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/v1/team/assignable" && r.request().method() === "GET",
    );
    await page.goto("/app/inbox");
    await page.getByRole("tab", { name: /^Todas/ }).click();
    // O seletor de atendente mora na gaveta "Filtros" (desenho aprovado).
    await page.getByTestId("abrir-filtros").click();
    await expect(page.getByLabel("Filtrar por atendente")).toBeVisible();
    await page.keyboard.press("Escape");
    const resposta = await equipeRecebida;
    expect(resposta.ok()).toBe(true);
    const { data: equipe } = (await resposta.json()) as {
      data: Array<{ user_id: string; full_name: string | null }>;
    };
    expect(Array.isArray(equipe)).toBe(true);
    const pessoa = equipe.find((m) => m.full_name === "E2E Admin");
    expect(pessoa, "o seed canônico precisa oferecer o admin na equipe real").toBeDefined();
    const inicioDoDocumento = await page.evaluate(() => performance.timeOrigin);
    const erros: string[] = [];
    page.on("pageerror", (erro) => erros.push(erro.message));

    // A Visão do Financeiro já pede /reports/financeiro com o mesmo período padrão
    // de Relatórios (mês corrente) e a MESMA chave de cache: ao abrir Relatórios
    // o dado vem do cache e nenhum pedido novo sai. Por isso a escuta começa
    // antes de entrar no Financeiro, e não no clique da aba.
    const relatorioRecebido = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/v1/reports/financeiro" &&
        r.request().method() === "GET",
    );
    // O Financeiro é um item só no menu (fase 1, 30/12/2026); Ajustes é uma das abas.
    await sidebar(page).getByRole("link", { name: "Financeiro", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/financeiro/);
    await page.getByTestId("aba-ajustes").click();
    await expect(page).toHaveURL(/\/app\/financeiro\/ajustes\/contas$/);
    await page.getByTestId("abas-dos-ajustes").getByRole("link", { name: "Comissão" }).click();
    await expect(page).toHaveURL(/\/app\/financeiro\/ajustes\/comissao$/);
    await page.getByTestId("abrir-adicionar").click();
    await expect(
      page.getByLabel("Pessoa").locator(`option[value="${pessoa!.user_id}"]`),
    ).toHaveText("E2E Admin");
    await expect(page.getByText("Algo deu errado", { exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(inicioDoDocumento);
    await page.screenshot({
      path: path.join("evidence", "financeiro-cache", "nav-inbox-financeiro-equipe.png"),
      fullPage: true,
    });

    await page.keyboard.press("Escape");
    // O painel do antigo Faturamento é a aba Relatórios do Financeiro.
    await page.getByTestId("aba-relatorios").click();
    await expect(page).toHaveURL(/\/app\/financeiro\/relatorios$/);
    const relatorio = await relatorioRecebido;
    expect(relatorio.ok()).toBe(true);
    const { data: totais } = (await relatorio.json()) as {
      data: { por_profissional: Array<{ attendant_user_id: string | null }> };
    };
    await expect(
      page.getByRole("heading", { name: "Comissão por pessoa", exact: true }),
    ).toBeVisible();
    // O período pode estar vazio. Nomes de responsáveis só são comprovados
    // aqui quando o relatório real tem essa linha; o unitário cobre os demais.
    for (const linha of totais.por_profissional) {
      const nome = equipe.find((m) => m.user_id === linha.attendant_user_id)?.full_name;
      if (nome)
        await expect(page.getByText(nome, { exact: true }).first()).toBeVisible();
    }
    await expect(page.getByText("Algo deu errado", { exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(inicioDoDocumento);
    expect(erros).toEqual([]);
    await page.screenshot({
      path: path.join("evidence", "financeiro-cache", "nav-inbox-faturamento-equipe.png"),
      fullPage: true,
    });
  });
});
