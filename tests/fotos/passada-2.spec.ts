/**
 * FOTOS DA 2ª PASSADA DO VISUAL (integração `integracao/visual2-vix`).
 *
 * Não é teste de comportamento: é a câmera. Loga como o dono da seed do e2e
 * (`e2e-dono`, admin da organização e dono do servidor, para alcançar também
 * `/admin`) e fotografa cada tela listada nas notas da integração, em 1440 e
 * 390 px, no claro e no escuro. Tela sem dado é fotografada no estado que
 * houver; tela que falha ao abrir vira uma linha em `falhas.json`, e a volta
 * segue. Só reprova se não conseguir entrar.
 *
 * Saída: `fotos-passada-2/<rota>-<largura>-<tema>.png`, publicada pelo
 * workflow `.github/workflows/fotos-visual.yml` como o artefato `fotos-passada-2`.
 *
 * Fora de `tests/e2e/` e com configuração própria (`playwright.fotos.config.ts`)
 * de propósito: não entra em nenhuma parte do e2e obrigatório.
 *
 * FILTRO (`FOTOS_ROTAS=<arquivo>`, o workflow liga sozinho quando existe
 * `tests/fotos/rotas-<frente>.txt`): uma linha por foto; vazias e `#` ignoradas.
 *   /app/inbox                  → rota fixa (qualquer rota do app vale)
 *   /app/inbox/:id              → o detalhe da lista (o 1º item) + todos os extras
 *   /app/ai/agents/:id?aba=teste → o detalhe só com aquele extra
 *   /app/pipelines/:id?lead     → o lead aberto por cima do funil e a página do lead
 *   vix                         → o Vix aberto (HUD) e o modo guia
 *   inbox-etiquetas             → popovers "+N" e "+" do cabeçalho da conversa
 *   suspensa (ou /account-suspended) → a tela de conta suspensa, entrando com o
 *                                 usuário da 2ª organização (suspensa) do seed
 *   funil-arquivado             → a página do funil arquivado (1º arquivado da org)
 *   inbox-rolagem               → na conversa aberta: o fio e o painel do contato
 *                                 em topo/meio/fim (no 390, abre a Ficha antes)
 *   carregando:/app/inbox       → o `loading.tsx` da rota: entra por outra tela,
 *                                 segura a resposta da navegação e fotografa o
 *                                 esqueleto. Arquivo: `carregando_app_inbox-…png`
 * Sufixos (em qualquer linha de rota, na ordem, quantos quiser):
 *   ::rolar=<seletor>   além da foto normal, 3 fotos do contêiner com rolagem
 *                       própria (topo, meio, fim; vertical ou horizontal, o que
 *                       ele tiver). Seletor do Playwright (css, `role=…`, `text=…`);
 *                       se o elemento não rola, vale o 1º descendente ou ancestral
 *                       que rola. Arquivo: `<rota>~rolar<N>-topo|meio|fim-…png`.
 *   ::clicar=<seletor>  clica antes do próximo `::rolar` (se não estiver visível
 *                       nesta largura, só segue). Ex.:
 *   /app/inbox/:id ::rolar=[aria-label="Mensagens da conversa"]:visible ::clicar=[data-testid=acao-abrir-ficha]:visible ::rolar=aside.overflow-y-auto:visible
 *   /app/pipelines/:id ::rolar=main
 *   ::fotografar       foto da página inteira como ela está AGORA (depois dos
 *                       `::clicar` anteriores), sem rolar nada — para diálogo ou
 *                       menu que cabe na tela. Arquivo: `<rota>~foto<N>-…png`. Ex.:
 *   /app/contacts/:id ::clicar=[aria-label="Mais ações do contato"]:visible ::clicar=[data-testid=juntar-com-outra-ficha]:visible ::fotografar
 *   ::abrir=<seletor>   clica (janela, gaveta, menu), fotografa o que abriu e fecha
 *                       com Esc. Sem elemento visível e habilitado, registra em
 *                       `falhas.json` e segue. Arquivo: `<rota>~abrir<N>-…png`. Ex.:
 *   /app/prospecting ::abrir=[aria-label="Ações da campanha"] ::clicar=[aria-label="Ações da campanha"] ::abrir=[data-testid=baixar-lista]
 * Sempre 1440 e 390, claro e escuro.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { createClient } from "@supabase/supabase-js";

import { credenciaisSupabaseDeTeste } from "../../scripts/lib/env-de-teste";
import { lerCreds, loginComoDono } from "../e2e/helpers/login-admin";
import type { Browser } from "@playwright/test";

import { test, type Page } from "../e2e/helpers/test";

const SAIDA = "fotos-passada-2";
const LARGURAS = [1440, 390] as const;
const TEMAS = [
  { nome: "claro", valor: "light" },
  { nome: "escuro", valor: "dark" },
] as const;

/** As telas das seções "Prints"/"Capturas" das notas da integração. */
const ROTAS_FIXAS = [
  // IA
  "/app/ai",
  "/app/ai/agents",
  "/app/ai/followups",
  "/app/ai/followups?aba=fila",
  "/app/ai/atendimento",
  "/app/ai/knowledge/sources",
  "/app/ai/usage",
  // Funil e contatos
  "/app/pipelines",
  "/app/kanban?lista=1",
  "/app/contacts",
  // Inbox
  "/app/inbox",
  "/app/inbox/comentarios",
  // Agenda, propostas e tarefas
  "/app/proposals",
  "/app/proposals/novo",
  "/app/tasks",
  "/app/tasks/planos",
  "/app/agenda",
  "/app/agenda/avisos",
  // Operação
  "/app/templates",
  "/app/radar",
  "/app/activities",
  "/app/webhooks",
  "/app/webhooks?aba=automacoes",
  "/app/campaigns",
  "/app/campaigns/new",
  "/app/campaigns/settings",
  "/app/prospecting",
  "/app/ads/meta",
  "/app/connections",
  "/app/calls",
  "/app/companies",
  "/app/people",
  "/app/imports",
  "/app/products",
  "/app/extensions",
  "/app/integracao-dados",
  "/app/cadencias",
  // Configurações e casca
  "/app/settings",
  "/app/settings/tenant",
  "/app/settings/api-tokens",
  "/app/settings/profile",
  "/app/settings/billing",
  "/app/settings/marca",
  "/app/settings/notifications",
  "/app/settings/tenant/financeiro",
  "/app/settings/tenant/pipelines",
  "/app/settings/atendimento",
  "/app/analise",
  "/app/crm",
  "/app/faturamento",
  "/app/comandas",
  "/app/honorarios",
  "/app/fora-do-plano",
  "/app/lgpd/requests",
  "/app/ajuda",
  "/admin/dashboard",
];

/**
 * Telas de detalhe: o primeiro link da lista que casa com o padrão. Sem item na
 * lista, a tela de detalhe fica de fora (registrada em `falhas.json`).
 */
const DETALHES: Array<{
  lista: string;
  padrao: RegExp;
  extras?: string[];
  /** Tabela onde achar o 1º id pelo banco (a lista nem sempre é feita de links). */
  tabela?: string;
}> = [
  {
    lista: "/app/pipelines",
    padrao: /^\/app\/pipelines\/[0-9a-f-]{36}$/,
    tabela: "crm_pipelines",
    extras: ["?visao=lista", "?visao=calendario"],
  },
  { lista: "/app/contacts", padrao: /^\/app\/contacts\/[0-9a-f-]{36}$/ },
  { lista: "/app/proposals", padrao: /^\/app\/proposals\/[0-9a-f-]{36}$/, tabela: "crm_proposals" },
  {
    lista: "/app/ai/agents",
    padrao: /^\/app\/ai\/agents\/[0-9a-f-]{36}$/,
    extras: [
      "?aba=teste",
      "?aba=capacidades",
      "?aba=execucoes",
      "?aba=historico",
      "?aba=propostas",
    ],
  },
  { lista: "/app/campaigns", padrao: /^\/app\/campaigns\/[0-9a-f-]{36}$/, tabela: "campaigns" },
  { lista: "/app/companies", padrao: /^\/app\/companies\/[0-9a-f-]{36}$/, tabela: "companies" },
  { lista: "/app/people", padrao: /^\/app\/people\/[0-9a-f-]{36}$/, tabela: "people" },
  { lista: "/app/imports", padrao: /^\/app\/imports\/[0-9a-f-]{36}$/, tabela: "import_batches" },
  { lista: "/app/cadencias", padrao: /^\/app\/cadencias\/[0-9a-f-]{36}$/, tabela: "email_cadences" },
  { lista: "/app/integracao-dados", padrao: /^\/app\/integracao-dados\/[^/?#]+$/ },
  // A conversa da escalação, cujo contato ganha 6 etiquetas: o cabeçalho com tags.
  { lista: "/app/inbox", padrao: /^\/app\/inbox\/[0-9a-f-]{36}$/, tabela: "conversations" },
];

type Passo = { tipo: "rolar" | "clicar" | "fotografar" | "abrir"; seletor: string };

/** O que `inbox-rolagem` quer dizer: o fio e o painel do contato da conversa aberta. */
const PASSOS_DA_ROLAGEM_DO_INBOX: Passo[] = [
  { tipo: "rolar", seletor: '[aria-label="Mensagens da conversa"]:visible' },
  { tipo: "clicar", seletor: "[data-testid=acao-abrir-ficha]:visible" },
  { tipo: "rolar", seletor: "aside.overflow-y-auto:visible" },
];

/** As linhas do filtro (sem os sufixos `::`), ou `null` (sem filtro: tudo), e os passos de cada uma. */
const { FILTRO, PASSOS } = ((): { FILTRO: string[] | null; PASSOS: Map<string, Passo[]> } => {
  const passos = new Map<string, Passo[]>();
  const arq = process.env.FOTOS_ROTAS;
  if (!arq || !existsSync(arq)) return { FILTRO: null, PASSOS: passos };
  const linhas: string[] = [];
  for (const crua of readFileSync(arq, "utf8").split(/\r?\n/)) {
    // `#` só comenta no começo da linha ou depois de espaço: seletor pode ter `#id`.
    const [base, ...sufixos] = crua
      .replace(/(^|\s)#.*$/, "")
      .trim()
      .split(/\s+::/);
    if (!base) continue;
    const lista = passos.get(base) ?? [];
    for (const sufixo of sufixos) {
      const m = /^(rolar|clicar|abrir)=(.+)$/.exec(sufixo.trim());
      if (m) lista.push({ tipo: m[1] as Passo["tipo"], seletor: m[2]!.trim() });
      else if (sufixo.trim() === "fotografar") lista.push({ tipo: "fotografar", seletor: "" });
    }
    if (lista.length) passos.set(base, lista);
    if (base === "inbox-rolagem") {
      if (!linhas.includes("/app/inbox/:id")) linhas.push("/app/inbox/:id");
      passos.set("/app/inbox/:id", [
        ...(passos.get("/app/inbox/:id") ?? []),
        ...PASSOS_DA_ROLAGEM_DO_INBOX,
      ]);
    }
    if (!linhas.includes(base)) linhas.push(base);
  }
  return { FILTRO: linhas, PASSOS: passos };
})();

const quer = (linha: string): boolean => FILTRO === null || FILTRO.includes(linha);

/** Rotas fixas a fotografar: as do filtro que não são detalhe nem atalho. */
function rotasFixas(): string[] {
  if (FILTRO === null) return ROTAS_FIXAS;
  return FILTRO.filter(
    (l) => l.startsWith("/") && !l.includes(":id") && !(l in OUTRAS_CONTAS),
  );
}

/** O que fotografar de um detalhe: base, extras e (funil) o lead. */
function pedidoDoDetalhe(d: { lista: string; extras?: string[] }): {
  base: boolean;
  extras: string[];
  lead: boolean;
} | null {
  const todos = { base: true, extras: d.extras ?? [], lead: d.lista === "/app/pipelines" };
  if (FILTRO === null) return todos;
  const prefixo = `${d.lista}/:id`;
  const linhas = FILTRO.filter((l) => l === prefixo || l.startsWith(`${prefixo}?`));
  if (linhas.length === 0) return null;
  if (linhas.includes(prefixo)) return todos;
  const extras = linhas.map((l) => l.slice(prefixo.length)).filter((e) => e !== "?lead");
  return { base: false, extras, lead: linhas.includes(`${prefixo}?lead`) };
}

const falhas: Array<{ rota: string; largura: number; erro: string }> = [];

function nomeDoArquivo(rota: string, largura: number, tema: string): string {
  const limpa = rota
    .replace(/^\//, "")
    .replace(/[/?&=]+/g, "_")
    .replace(/[^a-zA-Z0-9_.-]/g, "-");
  return `${limpa || "raiz"}-${largura}-${tema}.png`;
}

async function assentar(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => undefined);
  await page.waitForTimeout(600);
}

async function aplicarTema(page: Page, valor: string, esperaMs = 250): Promise<void> {
  await page.evaluate((v) => {
    try {
      window.localStorage.setItem("deskcomm-theme", v);
    } catch {
      /* sem storage: o atributo basta */
    }
    document.documentElement.setAttribute("data-theme", v);
  }, valor);
  await page.waitForTimeout(esperaMs);
}

async function fotografarAqui(page: Page, rotulo: string, largura: number, esperaMs = 250): Promise<void> {
  for (const tema of TEMAS) {
    await aplicarTema(page, tema.valor, esperaMs);
    await page.screenshot({
      path: join(SAIDA, nomeDoArquivo(rotulo, largura, tema.nome)),
      fullPage: true,
    });
  }
}

/**
 * O ESTADO "CARREGANDO" de uma rota (o `loading.tsx` dela). Uma navegação
 * direta já chega pronta do servidor; o esqueleto só aparece na navegação pelo
 * app. Então a foto entra por outra tela, segura a resposta RSC da rota (as
 * de pré-carga passam, porque são elas que trazem o `loading.tsx`), clica no
 * link da rota e fotografa enquanto o esqueleto está na tela.
 */
async function fotografarCarregando(page: Page, rota: string, largura: number): Promise<void> {
  const caminho = rota.split("?")[0]!;
  let soltar: () => void = () => undefined;
  const segura = new Promise<void>((r) => {
    soltar = r;
  });
  // Toda requisição de dados da rota (RSC), venha como vier: a navegação do
  // App Router manda o cabeçalho `rsc: 1`; o documento inteiro não é tocado.
  const vistas: string[] = [];
  const ehDaRota = (url: URL) => url.pathname === caminho;
  const segurar = async (route: import("@playwright/test").Route) => {
    const cabecalhos = route.request().headers();
    vistas.push(`${route.request().resourceType()} ${route.request().url().slice(-60)} rsc=${cabecalhos["rsc"] ?? ""} pf=${cabecalhos["next-router-prefetch"] ?? ""}/${cabecalhos["next-router-segment-prefetch"] ?? ""}`);
    if (route.request().resourceType() === "document" || !cabecalhos["rsc"]) {
      await route.continue().catch(() => undefined);
      return;
    }
    if (cabecalhos["next-router-prefetch"] || cabecalhos["next-router-segment-prefetch"]) {
      await route.continue().catch(() => undefined);
      return;
    }
    await segura;
    await route.continue().catch(() => undefined);
  };
  try {
    await page.route(ehDaRota, segurar);
    await page.goto("/app/agenda", { timeout: 45_000 });
    await assentar(page);
    const link = page.locator(`a[href="${rota}"]:visible`).first();
    if (!(await link.isVisible({ timeout: 5_000 }).catch(() => false))) {
      falhas.push({ rota: `carregando:${rota}`, largura, erro: "sem link visível para a rota" });
      return;
    }
    await link.click();
    await page.locator('[aria-busy="true"] [data-esqueleto]').first().waitFor({ timeout: 10_000 });
    await page.waitForTimeout(300);
    await fotografarAqui(page, `carregando${rota}`, largura);
  } catch (erro) {
    falhas.push({
      rota: `carregando:${rota}`,
      largura,
      erro: `${String(erro).slice(0, 200)} | vistas: ${vistas.slice(0, 8).join(" ; ")}`,
    });
    // A tela como ficou, para saber o que apareceu no lugar do esqueleto.
    await fotografarAqui(page, `carregando-falhou${rota}`, largura).catch(() => undefined);
  } finally {
    soltar();
    await page.unroute(ehDaRota, segurar).catch(() => undefined);
  }
}

/**
 * Rola o contêiner até topo, meio e fim e fotografa cada um: o `fullPage` não
 * desce em área com rolagem própria (fio da conversa, painel, quadro do funil).
 */
async function rolarEFotografar(
  page: Page,
  rota: string,
  largura: number,
  seletor: string,
  n: number,
): Promise<void> {
  const alvo = page.locator(seletor).first();
  if (!(await alvo.isVisible({ timeout: 5_000 }).catch(() => false))) {
    falhas.push({
      rota: `${rota} ::rolar=${seletor}`,
      largura,
      erro: "seletor sem elemento visível",
    });
    return;
  }
  for (const posicao of ["topo", "meio", "fim"] as const) {
    const rolou = await alvo.evaluate((el, pos) => {
      const podeRolar = (e: Element) => {
        const st = getComputedStyle(e);
        const y = e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(st.overflowY);
        const x = e.scrollWidth > e.clientWidth + 1 && /(auto|scroll)/.test(st.overflowX);
        return y || x;
      };
      let s: Element | null = podeRolar(el) ? el : null;
      if (!s) s = Array.from(el.querySelectorAll("*")).find(podeRolar) ?? null;
      for (let p = el.parentElement; !s && p; p = p.parentElement) if (podeRolar(p)) s = p;
      if (!s) return false;
      const st = getComputedStyle(s);
      const vertical = s.scrollHeight > s.clientHeight + 1 && /(auto|scroll)/.test(st.overflowY);
      const max = vertical ? s.scrollHeight - s.clientHeight : s.scrollWidth - s.clientWidth;
      const valor = pos === "topo" ? 0 : pos === "meio" ? Math.round(max / 2) : max;
      if (vertical) s.scrollTop = valor;
      else s.scrollLeft = valor;
      return true;
    }, posicao);
    if (!rolou) {
      falhas.push({
        rota: `${rota} ::rolar=${seletor}`,
        largura,
        erro: "nada rola ali nesta largura",
      });
      return;
    }
    await page.waitForTimeout(700);
    await fotografarAqui(page, `${rota}~rolar${n}-${posicao}`, largura);
  }
}

/**
 * Abre uma janela, gaveta ou menu pelo seletor, fotografa e fecha com Esc: a foto da
 * tela não mostra o que só aparece depois de um clique.
 */
async function abrirEFotografar(
  page: Page,
  rota: string,
  largura: number,
  seletor: string,
  n: number,
): Promise<void> {
  const alvo = page.locator(seletor).first();
  const pronto =
    (await alvo.isVisible({ timeout: 5_000 }).catch(() => false)) &&
    (await alvo.isEnabled().catch(() => false)) &&
    (await alvo.getAttribute("aria-disabled").catch(() => null)) !== "true";
  if (!pronto) {
    falhas.push({
      rota: `${rota} ::abrir=${seletor}`,
      largura,
      erro: "seletor sem elemento visível e habilitado",
    });
    await page.keyboard.press("Escape").catch(() => undefined);
    return;
  }
  await alvo.click();
  await assentar(page);
  await fotografarAqui(page, `${rota}~abrir${n}`, largura);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
}

async function fotografar(
  page: Page,
  rota: string,
  largura: number,
  chave: string = rota,
): Promise<void> {
  try {
    await page.goto(rota, { timeout: 45_000 });
    await assentar(page);
    await fotografarAqui(page, rota, largura);
    let n = 0;
    let fotos = 0;
    let aberturas = 0;
    for (const passo of PASSOS.get(chave) ?? []) {
      if (passo.tipo === "fotografar") {
        fotos += 1;
        await fotografarAqui(page, `${rota}~foto${fotos}`, largura);
      } else if (passo.tipo === "abrir") {
        aberturas += 1;
        await abrirEFotografar(page, rota, largura, passo.seletor, aberturas);
      } else if (passo.tipo === "clicar") {
        const botao = page.locator(passo.seletor).first();
        if (await botao.isVisible({ timeout: 3_000 }).catch(() => false)) {
          await botao.click();
          await assentar(page);
        }
      } else {
        n += 1;
        await rolarEFotografar(page, rota, largura, passo.seletor, n);
      }
    }
  } catch (erro) {
    falhas.push({ rota, largura, erro: String(erro).slice(0, 300) });
  }
}

async function primeiroDetalhe(page: Page, lista: string, padrao: RegExp): Promise<string | null> {
  try {
    await page.goto(lista, { timeout: 45_000 });
    await assentar(page);
    const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href") ?? ""));
    return hrefs.map((h) => h.split("#")[0]!).find((h) => padrao.test(h.split("?")[0]!)) ?? null;
  } catch {
    return null;
  }
}

function banco() {
  const cred = credenciaisSupabaseDeTeste();
  return createClient(cred.url, cred.serviceRole, { auth: { persistSession: false } });
}

/** O que `scripts/seed-fotos.ts` registrou: a conversa completa, o funil e o lead. */
function doSeedDasFotos(): { conversation_id?: string; pipeline_id?: string; lead_id?: string } {
  return (lerCreds() as unknown as { fotos?: Record<string, string> }).fotos ?? {};
}

/** O 1º id da organização numa tabela (a conversa: a do contato com etiquetas). */
async function primeiroIdNoBanco(tabela: string, orgId: string): Promise<string | null> {
  const db = banco();
  const fotos = doSeedDasFotos();
  if (tabela === "conversations" && fotos.conversation_id) return fotos.conversation_id;
  if (tabela === "crm_pipelines" && fotos.pipeline_id) return fotos.pipeline_id;
  if (tabela === "conversations") {
    const contato = await db
      .from("contacts")
      .select("id")
      .eq("organization_id", orgId)
      .eq("phone_number", "+5531977776666")
      .maybeSingle();
    const contactId = (contato.data as { id: string } | null)?.id;
    if (contactId) {
      const conversa = await db
        .from("conversations")
        .select("id")
        .eq("organization_id", orgId)
        .eq("contact_id", contactId)
        .limit(1)
        .maybeSingle();
      const id = (conversa.data as { id: string } | null)?.id;
      if (id) return id;
    }
  }
  const linha = await db
    .from(tabela)
    .select("id")
    .eq("organization_id", orgId)
    .limit(1)
    .maybeSingle();
  return (linha.data as { id: string } | null)?.id ?? null;
}

/** Liga o Vix para a organização da seed e põe etiquetas na conversa da escalação. */
async function prepararDados(): Promise<{ orgId: string | null }> {
  const db = banco();
  // A organização do dono vem do `.e2e-creds.json` (o seed grava `org_id`); o
  // nome não serve de chave — outras specs criam organizações com o mesmo nome.
  const doSeed = (lerCreds() as unknown as { org_id?: string }).org_id ?? null;
  const porNome = doSeed
    ? null
    : await db
        .from("organizations")
        .select("id")
        .eq("name", "E2E Test Org")
        .order("created_at")
        .limit(1)
        .maybeSingle();
  const orgId = doSeed ?? (porNome?.data as { id: string } | null)?.id ?? null;
  if (!orgId) {
    falhas.push({ rota: "preparo", largura: 0, erro: "organização 'E2E Test Org' não encontrada" });
    return { orgId };
  }
  const anota = (passo: string, erro: { message: string } | null) => {
    if (erro) falhas.push({ rota: `preparo: ${passo}`, largura: 0, erro: erro.message });
  };
  // O mesmo que `tests/e2e/assistente-painel-pela-tela.spec.ts` faz para ligar o Vix.
  anota(
    "VIX_PAGADOR",
    (
      await db.from("platform_config").upsert(
        {
          chave: "VIX_PAGADOR",
          valor: "chave_plataforma",
          eh_segredo: false,
          semeado_do_env: false,
        },
        { onConflict: "chave" },
      )
    ).error,
  );
  anota(
    "assistente_estado_da_empresa",
    (
      await db
        .from("assistente_estado_da_empresa")
        .upsert(
          { organization_id: orgId, ligado: true, isenta: true },
          { onConflict: "organization_id" },
        )
    ).error,
  );
  // Cabeçalho do inbox com etiquetas: 6 etiquetas no contato da escalação.
  anota(
    "etiquetas",
    (
      await db
        .from("contacts")
        .update({
          tags: [
            "VIP",
            "Retorno",
            "Orçamento enviado",
            "Pós-venda",
            "Indicação",
            "Prioridade alta",
          ],
        })
        .eq("organization_id", orgId)
        .eq("phone_number", "+5531977776666")
    ).error,
  );
  return { orgId };
}

async function abrirOVixPeloMenu(page: Page, celular: boolean): Promise<boolean> {
  const entrada = page.getByTestId("menu-perguntar-ao-vix");
  // A entrada só aparece quando o painel do Vix monta, e o estado da empresa
  // chega depois da 1ª pintura: recarrega até ela existir (no máx. ~60 s).
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    if (celular) break;
    if (
      await entrada
        .first()
        .isVisible({ timeout: 10_000 })
        .catch(() => false)
    )
      break;
    await page.reload();
    await assentar(page);
  }
  if (
    !(await entrada
      .first()
      .isVisible()
      .catch(() => false))
  ) {
    // Celular: a entrada mora na gaveta do "Mais"/hambúrguer.
    const mais = page
      .getByRole("button", { name: "Mais" })
      .or(page.getByRole("button", { name: "Abrir navegação" }));
    await mais
      .first()
      .click({ timeout: 5_000 })
      .catch(() => undefined);
  }
  const visivel = entrada.filter({ visible: true }).first();
  if (!(await visivel.isVisible({ timeout: 5_000 }).catch(() => false))) return false;
  await visivel.click();
  return page
    .getByTestId("vix-painel")
    .isVisible({ timeout: 10_000 })
    .catch(() => false);
}

async function fotografarEtiquetas(page: Page, conversa: string, largura: number): Promise<void> {
  const popovers = [
    { testId: "etiquetas-mais", rotulo: "inbox-etiquetas-mais" },
    { testId: "etiquetas-adicionar", rotulo: "inbox-etiquetas-adicionar" },
  ];
  for (const p of popovers) {
    try {
      await page.goto(conversa, { timeout: 45_000 });
      await assentar(page);
      const botao = page.getByTestId(p.testId).filter({ visible: true }).first();
      if (await botao.isVisible({ timeout: 8_000 }).catch(() => false)) {
        await botao.click();
      } else if (p.testId === "etiquetas-adicionar") {
        // Cabeçalho estreito: o "+" some e o "Adicionar etiqueta" mora na lista do "+N".
        const mais = page.getByTestId("etiquetas-mais").filter({ visible: true }).first();
        if (!(await mais.isVisible({ timeout: 3_000 }).catch(() => false))) {
          falhas.push({ rota: p.rotulo, largura, erro: "sem '+' nem '+N' visíveis" });
          continue;
        }
        await mais.click();
        await page
          .getByTestId("etiquetas-popover")
          .getByRole("button", { name: "Adicionar etiqueta" })
          .first()
          .click({ timeout: 5_000 });
      } else {
        falhas.push({ rota: p.rotulo, largura, erro: `sem [data-testid=${p.testId}] visível` });
        continue;
      }
      await page
        .getByTestId("etiquetas-popover")
        .waitFor({ timeout: 5_000 })
        .catch(() => undefined);
      await page.waitForTimeout(300);
      await fotografarAqui(page, p.rotulo, largura);
    } catch (erro) {
      falhas.push({ rota: p.rotulo, largura, erro: String(erro).slice(0, 300) });
    }
  }
}

/**
 * Telas que pedem OUTRA conta do seed (a principal nunca muda de estado):
 * rota → chave do `.e2e-creds.json` com o e-mail dessa conta.
 * - `/account-suspended`: a 2ª organização, suspensa;
 * - `/cobranca/contratar`: organização com o primeiro pagamento pendente;
 * - `/onboarding`: organização que ainda não concluiu o onboarding.
 */
const OUTRAS_CONTAS: Record<string, string> = {
  "/account-suspended": "fotos_suspensa",
  "/cobranca/contratar": "fotos_contratar",
  "/onboarding": "fotos_onboarding",
  // Os passos seguintes do roteiro, abertos direto pela rota (sem o roteiro
  // guiado ligado, cada passo abre mesmo com os anteriores por fazer).
  "/onboarding/connect-whatsapp": "fotos_onboarding",
  "/onboarding/connect-nuvemshop": "fotos_onboarding",
  "/onboarding/setup-ai": "fotos_onboarding",
  "/onboarding/funil": "fotos_onboarding",
  "/onboarding/testar": "fotos_onboarding",
  "/onboarding/invite-team": "fotos_onboarding",
  "/onboarding/done": "fotos_onboarding",
};

/** Fotografa `rota` numa sessão própria, entrando com a conta do seed da `chave`. */
async function fotografarComOutraConta(
  browser: Browser,
  largura: number,
  rota: string,
  chave: string,
): Promise<void> {
  const creds = lerCreds() as unknown as Record<string, unknown> & { password?: string };
  const conta = creds[chave] as { email?: string } | undefined;
  if (!conta?.email || !creds.password) {
    falhas.push({ rota, largura, erro: `sem ${chave} no .e2e-creds.json` });
    return;
  }
  const contexto = await browser.newContext({
    viewport: { width: largura, height: largura === 390 ? 844 : 900 },
    locale: "pt-BR",
    reducedMotion: "reduce",
  });
  try {
    const page = await contexto.newPage();
    await page.goto("/login");
    await page.locator("#email").fill(conta.email);
    await page.locator("#password").fill(creds.password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
    await page.goto(rota, { timeout: 45_000 });
    await assentar(page);
    await fotografarAqui(page, rota, largura);
  } catch (erro) {
    falhas.push({ rota, largura, erro: String(erro).slice(0, 300) });
  } finally {
    await contexto.close();
  }
}

test.describe.serial("fotos da 2ª passada", () => {
  let orgId: string | null = null;

  test.beforeAll(async () => {
    mkdirSync(SAIDA, { recursive: true });
    // O que o seed das fotos não conseguiu montar entra no mesmo relatório.
    const doPreparo = join(SAIDA, "preparo-falhas.json");
    if (existsSync(doPreparo)) {
      try {
        falhas.push(...(JSON.parse(readFileSync(doPreparo, "utf8")) as typeof falhas));
      } catch {
        /* arquivo torto: segue sem ele */
      }
    }
    ({ orgId } = await prepararDados());
  });

  test.afterAll(() => {
    writeFileSync(join(SAIDA, "falhas.json"), JSON.stringify(falhas, null, 2));
  });

  for (const largura of LARGURAS) {
    test(`todas as telas em ${largura}px`, async ({ browser }) => {
      test.setTimeout(55 * 60_000);
      const contexto = await browser.newContext({
        viewport: { width: largura, height: largura === 390 ? 844 : 900 },
        locale: "pt-BR",
        reducedMotion: "reduce",
      });
      if (orgId) {
        // O Vix não abre sozinho com as boas-vindas no meio das fotos.
        await contexto.addInitScript(
          (chave) => window.localStorage.setItem(chave, "1"),
          `vix:boas-vindas:${orgId}`,
        );
        // Nem o balão "Próximo passo" por cima das telas: "Depois" foi hoje
        // (AAAA-MM-DD do aparelho, o formato de `diaDeHoje`).
        await contexto.addInitScript((chave) => {
          const d = new Date();
          const dois = (n: number) => String(n).padStart(2, "0");
          window.localStorage.setItem(
            chave,
            `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`,
          );
        }, `vix:convite-dispensado:${orgId}`);
      }
      const page = await contexto.newPage();
      await loginComoDono(page, lerCreds());

      for (const rota of rotasFixas()) await fotografar(page, rota, largura);

      // Os esqueletos pedidos no filtro (`carregando:<rota>`).
      for (const linha of FILTRO ?? []) {
        if (linha.startsWith("carregando:")) {
          await fotografarCarregando(page, linha.slice("carregando:".length), largura);
        }
      }

      for (const d of DETALHES) {
        const pedido = pedidoDoDetalhe(d);
        if (!pedido) continue;
        const doBanco =
          d.tabela && orgId ? await primeiroIdNoBanco(d.tabela, orgId).catch(() => null) : null;
        const href = doBanco
          ? `${d.lista}/${doBanco}`
          : await primeiroDetalhe(page, d.lista, d.padrao);
        if (!href) {
          falhas.push({ rota: `${d.lista} (detalhe)`, largura, erro: "lista sem item para abrir" });
          continue;
        }
        const base = href.split("?")[0]!;
        const chave = `${d.lista}/:id`;
        if (pedido.base) await fotografar(page, base, largura, chave);
        for (const extra of pedido.extras) {
          await fotografar(page, `${base}${extra}`, largura, `${chave}${extra}`);
        }
        // Lead aberto por cima do funil (?lead=) e a página do lead.
        if (pedido.lead) {
          if (!pedido.base) await fotografar(page, base, largura);
          const leadDoSeed = doSeedDasFotos().lead_id;
          const lead = leadDoSeed
            ? [`${base}?lead=${leadDoSeed}`]
            : await page
                .$$eval("a[href*='lead=']", (as) => as.map((a) => a.getAttribute("href") ?? ""))
                .catch(() => [] as string[]);
          const comLead = lead.find((h) => h.startsWith("/app/pipelines/"));
          if (comLead) {
            await fotografar(page, comLead, largura);
            const leadId = new URL(comLead, "http://x").searchParams.get("lead");
            if (leadId) await fotografar(page, `/app/leads/${leadId}/pagina`, largura);
          }
        }
        // Cabeçalho da conversa: a lista "+N" e o "+" (Contato | Só esta conversa).
        if (d.lista === "/app/inbox" && quer("inbox-etiquetas")) {
          await fotografarEtiquetas(page, base, largura);
        }
      }

      // O Vix aberto (HUD em tela cheia), pelo "Perguntar ao Vix" do menu.
      if (quer("vix")) {
        try {
          await page.goto("/app/inbox", { timeout: 45_000 });
          await assentar(page);
          if (await abrirOVixPeloMenu(page, largura === 390)) {
            await assentar(page);
            // O HUD entra animado e as cores dele mudam com transição: 250 ms pegava a troca de
            // tema no meio (cartões ainda escuros na foto do claro).
            await fotografarAqui(page, "vix-aberto", largura, 1500);
            // Modo guia, quando a implantação oferece "Me leva até lá".
            const guia = page.getByRole("button", { name: "Me leva até lá" }).first();
            if (await guia.isVisible({ timeout: 3_000 }).catch(() => false)) {
              await guia.click();
              await assentar(page);
              await fotografarAqui(page, "vix-modo-guia", largura, 1500);
            } else {
              falhas.push({
                rota: "vix-modo-guia",
                largura,
                erro: "sem 'Me leva até lá' nesta conta",
              });
            }
          } else {
            falhas.push({
              rota: "vix-aberto",
              largura,
              erro: "'Perguntar ao Vix' não abriu o painel",
            });
          }
        } catch (erro) {
          falhas.push({ rota: "vix-aberto", largura, erro: String(erro).slice(0, 300) });
        }
      }

      // O funil arquivado (funil-contatos-b): a página de leitura que o "Abrir"
      // da gaveta "Funis arquivados" leva. O id vem do banco (slug do seed).
      if (quer("funil-arquivado") && orgId) {
        try {
          const { data: arquivado } = await banco()
            .from("crm_pipelines")
            .select("id")
            .eq("organization_id", orgId)
            .eq("is_archived", true)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (arquivado?.id) {
            await page.goto(`/app/pipelines/${arquivado.id}`, { timeout: 45_000 });
            await assentar(page);
            await fotografarAqui(page, "funil-arquivado", largura);
          } else {
            falhas.push({ rota: "funil-arquivado", largura, erro: "sem funil arquivado no banco" });
          }
        } catch (erro) {
          falhas.push({ rota: "funil-arquivado", largura, erro: String(erro).slice(0, 300) });
        }
      }

      await contexto.close();

      for (const [rota, chave] of Object.entries(OUTRAS_CONTAS)) {
        if (quer(rota) || (rota === "/account-suspended" && quer("suspensa"))) {
          await fotografarComOutraConta(browser, largura, rota, chave);
        }
      }
    });
  }
});
