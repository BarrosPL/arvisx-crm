// Mede o cabeçalho do celular com o CSS de produção, antes e depois do ajuste.
// Uso: node medir.mjs <caminho do playwright>
import { createServer } from "node:http";
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(process.argv[2] + "/");
const { chromium } = require("@playwright/test");

const DIR = new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const HTML_CLASSES =
  "bH1v_G_variable Ae8ApW_variable _7L_gaq_variable gU5UEq_variable jvCUWW_variable bDnpdq_variable _3mGl6a_variable Fs56iG_variable AKUoya_variable iPcJLq_variable Nrgo9G_variable iTMjIW_variable pFM3sW_variable _6ce4oq_variable _47TuHa_variable SOZVFa_variable";
const BOTAO =
  "relative inline-grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-text-muted no-underline";

const CENARIOS = [
  { nome: "Conversas (4 botões)", titulo: "Conversas", botoes: 4 },
  { nome: "Funil de vendas (3 botões)", titulo: "Funil de vendas", botoes: 3 },
  { nome: "Funil + Configurar (4 botões)", titulo: "Funil de vendas", botoes: 4 },
  { nome: "Contatos (2 botões)", titulo: "Contatos", botoes: 2 },
  { nome: "Tarefas (3 botões)", titulo: "Tarefas", botoes: 3 },
  { nome: "Cadências com voltar (1 botão)", titulo: "Cadências", botoes: 1, voltar: true },
  { nome: "Negócio de nome longo (2 botões)", titulo: "Maria Aparecida dos Santos Albuquerque — renovação de residência", botoes: 2 },
];

function pagina(c, depois) {
  const botoes = Array.from({ length: c.botoes }, (_, i) => `<button class="${BOTAO}" aria-label="b${i}">●</button>`).join("");
  const voltar = c.voltar ? `<a class="${BOTAO} -ml-3 h-11 w-11" aria-label="voltar">‹</a>` : "";
  return `<!doctype html><html lang="pt-BR" class="${HTML_CLASSES}" data-theme="light"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/_next/static/chunks/2hpuaqe7z04fx.css"><link rel="stylesheet" href="/_next/static/chunks/0vt_hlun0uebk.css"><link rel="stylesheet" href="/_next/static/chunks/2jamj472johg0.css">
<script src="/tqc.js"></script></head>
<body class="min-h-dvh bg-bg font-sans text-text antialiased">
<header class="folha-topo sticky top-0 z-20 flex h-14 items-center gap-0 pt-1.5 pr-2 pl-4 lg:hidden" data-casca="topo">
${voltar}
<div id="t" class="min-w-0 flex-1 font-display leading-[1.05] font-[650] tracking-[-0.025em] text-text truncate text-[30px]">${c.titulo}</div>
<div class="flex shrink-0 items-center" data-testid="topo-busca"><div class="flex items-center empty:hidden" data-acoes-da-tela="">${botoes}</div>
<button class="relative grid h-11 w-11 place-items-center rounded-full" aria-label="vix">◎</button></div>
</header>
<script>
window.aplicar = () => {
  const el = document.getElementById("t");
  const a = TQC.medirAjuste(el, el.textContent, 30);
  el.style.fontSize = a.px + "px";
  if (a.duasLinhas) { el.classList.remove("truncate"); el.classList.add("line-clamp-2", "break-words"); }
  return a;
};
</script></body></html>`;
}

const srv = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname.startsWith("/c/")) {
    const [, , i, modo] = url.pathname.split("/");
    res.setHeader("content-type", "text/html; charset=utf-8");
    return res.end(pagina(CENARIOS[+i], modo === "depois"));
  }
  const f = join(DIR, url.pathname);
  if (!existsSync(f)) { res.statusCode = 404; return res.end(); }
  const tipos = { ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2" };
  res.setHeader("content-type", tipos[extname(f)] ?? "application/octet-stream");
  res.end(readFileSync(f));
});
await new Promise((r) => srv.listen(8791, r));

const browser = await chromium.launch({ channel: "chrome" });
const linhas = [];
mkdirSync(join(DIR, "shots"), { recursive: true });
for (const largura of [360, 375, 390]) {
  const ctx = await browser.newContext({ viewport: { width: largura, height: 200 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  for (const [i, c] of CENARIOS.entries()) {
    for (const modo of ["antes", "depois"]) {
      await page.goto(`http://localhost:8791/c/${i}/${modo}`);
      await page.evaluate(() => document.fonts.ready);
      const fam = await page.evaluate(() => getComputedStyle(document.getElementById("t")).fontFamily.split(",")[0]);
      let ajuste = null;
      if (modo === "depois") ajuste = await page.evaluate(() => window.aplicar());
      const m = await page.evaluate(() => {
        const el = document.getElementById("t");
        const h = document.querySelector("header");
        const fora = [...h.querySelectorAll("*")].filter((e) => {
          const b = e.getBoundingClientRect();
          return b.width > 0 && (b.right > innerWidth + 0.5 || b.left < -0.5 || b.bottom > h.getBoundingClientRect().bottom + 0.5);
        }).length;
        return {
          fonte: getComputedStyle(el).fontSize,
          cortadoNaLargura: el.scrollWidth > el.clientWidth + 0.5,
          cortadoNaAltura: (() => {
            const c = el.cloneNode(true);
            c.classList.remove("line-clamp-2", "truncate");
            Object.assign(c.style, { position: "absolute", visibility: "hidden", width: el.clientWidth + "px", whiteSpace: "normal" });
            document.body.appendChild(c);
            const linhas = Math.round(c.getBoundingClientRect().height / parseFloat(getComputedStyle(c).lineHeight));
            c.remove();
            return linhas > 2;
          })(),
          caixa: Math.round(el.clientWidth),
          altura: Math.round(el.getBoundingClientRect().height),
          fora,
        };
      });
      await page.locator("header").screenshot({ path: join(DIR, "shots", `${largura}-${i}-${modo}.png`) });
      linhas.push({ largura, cenario: c.nome, modo, fam, ...m, duasLinhas: ajuste?.duasLinhas ?? false });
    }
  }
  await ctx.close();
}
await browser.close();
srv.close();
writeFileSync(join(DIR, "medidas.json"), JSON.stringify(linhas, null, 1));
for (const l of linhas)
  console.log(
    `${l.largura} | ${l.cenario.padEnd(34)} | ${l.modo.padEnd(6)} | ${l.fonte.padEnd(5)} | caixa ${String(l.caixa).padStart(3)} | cortado ${l.cortadoNaLargura || (l.duasLinhas && l.cortadoNaAltura) ? "SIM" : "não"} | 2 linhas ${l.duasLinhas ? "sim" : "não"} | fora da tela ${l.fora} | ${l.fam}`,
  );
