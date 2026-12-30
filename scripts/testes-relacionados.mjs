#!/usr/bin/env node
// QUAIS TESTES UNITÁRIOS ALCANÇAM ESTES ARQUIVOS? — o "related" do CI rápido.
//
// Recebe caminhos de arquivo (argumentos ou entrada padrão, um por linha) e
// imprime, um por linha, os arquivos `*.test.ts(x)` do projeto `produto` do
// vitest que importam algum deles — direta ou TRANSITIVAMENTE —, mais os
// próprios arquivos de teste da lista.
//
// Por que não `vitest related`: ele transforma os ~4.000 arquivos de teste
// para montar o grafo antes de rodar o primeiro, e medido nesta árvore
// (27/12/2026, Windows) passou de 10 min sem terminar. Aqui o grafo é de
// TEXTO: lê os `import`/`export … from`/`import()`/`require()`/`vi.mock()`
// de cada arquivo, resolve `@/` e caminho relativo, e anda ao contrário a
// partir dos arquivos mudados. Leva segundos.
//
// O que ele NÃO enxerga (e é por isso que a `main` roda a suíte inteira):
// import montado em tempo de execução (`import(\`./${x}\`)`), teste que lê
// arquivo com `readFileSync` em vez de importar, e alias que não seja `@/`.
// As cercas — que são justamente os testes que leem arquivo — rodam inteiras
// em todo PR (`pnpm cercas`), fora desta lista.
//
// Com `--invariantes`, a mesma pergunta para `tests/invariants/` (o `test:db`):
// imprime os testes de invariante que alcançam os arquivos. O CI rápido usa
// isso para decidir se o PR precisa do `invariants`.
//
// Uso: node scripts/testes-relacionados.mjs lib/a.ts lib/b.ts
//      printf '%s\n' lib/a.ts | node scripts/testes-relacionados.mjs
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, normalize, relative, sep } from "node:path";

const RAIZ = process.cwd();
const PASTAS = [
  "app",
  "components",
  "hooks",
  "lib",
  "workers",
  "tests",
  "types",
  "content",
  "curso",
];
const IGNORAR = new Set(["node_modules", ".next", "dist", ".git"]);
const EXTS = [".ts", ".tsx", ".js", ".mjs", ".cjs", ".jsx", ".json"];
// Fora do projeto `produto` (vitest.config.ts → exclude): não são unit.
const FORA = [/^tests\/(e2e|invariants|mysql|journeys|fotos)\//, /^experiments\//, /^\.claude\//];

const barra = (p) => p.split(sep).join("/");

function listar(dir, saida) {
  let entradas;
  try {
    entradas = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entradas) {
    if (IGNORAR.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) listar(p, saida);
    else if (/\.(tsx?|jsx?|mjs|cjs)$/.test(e.name)) saida.push(barra(relative(RAIZ, p)));
  }
}

function resolver(origem, especificador) {
  let base;
  if (especificador.startsWith("@/")) base = especificador.slice(2);
  else if (especificador.startsWith("."))
    base = barra(normalize(join(dirname(origem), especificador)));
  else return null;
  const candidatos = [base, ...EXTS.map((x) => base + x), ...EXTS.map((x) => `${base}/index${x}`)];
  // `./x.js` apontando para `x.ts` (ESM com extensão de saída).
  if (/\.(m?js|jsx)$/.test(base)) {
    const semExt = base.replace(/\.(m?js|jsx)$/, "");
    candidatos.push(semExt + ".ts", semExt + ".tsx");
  }
  for (const c of candidatos) {
    try {
      if (statSync(join(RAIZ, c)).isFile()) return c;
    } catch {
      /* não existe */
    }
  }
  return null;
}

const RE_IMPORT =
  /(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)|vi\.(?:mock|doMock|importActual)\(\s*['"]([^'"]+)['"]/g;

function main() {
  const invariantes = process.argv.includes("--invariantes");
  let pedidos = process.argv.slice(2).filter((a) => a !== "--invariantes");
  if (pedidos.length === 0 && !process.stdin.isTTY) {
    pedidos = readFileSync(0, "utf8").split(/\r?\n/);
  }
  pedidos = pedidos
    .map((p) => p.trim())
    .filter(Boolean)
    .map(barra);

  const arquivos = [];
  for (const p of PASTAS) listar(join(RAIZ, p), arquivos);
  for (const f of readdirSync(RAIZ)) if (/\.(tsx?|mjs)$/.test(f)) arquivos.push(f);

  // Grafo ao contrário: quem importa cada arquivo.
  const importadoPor = new Map();
  for (const a of arquivos) {
    let texto;
    try {
      texto = readFileSync(join(RAIZ, a), "utf8");
    } catch {
      continue;
    }
    for (const m of texto.matchAll(RE_IMPORT)) {
      const esp = m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5];
      const alvo = esp && resolver(a, esp);
      if (!alvo || alvo === a) continue;
      if (!importadoPor.has(alvo)) importadoPor.set(alvo, new Set());
      importadoPor.get(alvo).add(a);
    }
  }

  const visto = new Set();
  const fila = pedidos.filter((p) => existsSync(join(RAIZ, p)));
  for (const p of fila) visto.add(p);
  while (fila.length) {
    const atual = fila.pop();
    for (const quem of importadoPor.get(atual) ?? []) {
      if (!visto.has(quem)) {
        visto.add(quem);
        fila.push(quem);
      }
    }
  }

  const testes = [...visto]
    .filter((a) => /\.test\.tsx?$/.test(a))
    .filter((a) =>
      invariantes ? a.startsWith("tests/invariants/") : !FORA.some((re) => re.test(a)),
    )
    .sort();
  process.stdout.write(testes.join("\n") + (testes.length ? "\n" : ""));
}

main();
