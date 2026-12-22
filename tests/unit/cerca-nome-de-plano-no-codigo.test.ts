/**
 * CERCA: NOME DE PLANO NÃO SE ESCREVE NO CÓDIGO.
 *
 * O nome, o preço, os limites e os textos de cada plano vêm do cadastro
 * (`cobranca_planos`, tela /admin/cobranca). Quando o código escreve o nome de
 * um plano, ele fica errado no dia em que a vitrine muda — e mudou: Essencial,
 * Standard e Premium saíram em 27/11/2026, e a interface continuou dizendo
 * "Os agentes de IA estão no Standard e no Premium." para quem assina Start,
 * Growth ou Scale (limpeza de 22/12/2026, `docs/arvisx/PLANOS.md`).
 *
 * O que esta cerca reprova: o nome de um plano, passado ou atual, usado COMO
 * NOME DE PLANO ("plano Premium", "no Standard", "o Essencial, o Standard ou o
 * Premium", "(Premium)", "Standard" sozinho num texto) em qualquer arquivo de
 * código do produto — interface, i18n, servidor e comentários. Comentário entra
 * de propósito: o comentário "ArvisX: o Essencial" foi o que manteve viva a
 * ideia de que existe um plano sem IA no código.
 *
 * O que fica de fora, e por quê:
 *  - testes (`*.test.*`, `*.spec.*`, `tests/`): usam os planos antigos como
 *    cenário do mecanismo de telas por plano, que continua valendo;
 *  - `docs/`, `evidence/`, migrations e scripts SQL: são registro histórico;
 *  - as traduções em JSON (`lib/i18n/traducoes/*.json`): o valor traduzido usa
 *    palavras comuns em inglês ("Start", "Standard price"); a CHAVE delas é o
 *    texto em português, que já é varrido onde é usado e no `dicionario.ts`.
 *
 * Um nome que não é de plano (o tema "Premium aveludado", a "tarifa Standard"
 * de um provedor de IA) não casa com os padrões abaixo e não precisa de
 * exceção. Se um dia precisar, entra em `EXCECOES` com o motivo; a lista só
 * encolhe — exceção que não casa mais reprova, para não ficar como licença.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = process.cwd();
const PASTAS = ["app", "components", "lib", "hooks", "workers"];
const ARQUIVOS_SOLTOS = ["proxy.ts"];
const EXTENSOES = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const FORA = /(\.test\.|\.spec\.|__tests__|[\\/]node_modules[\\/])/;

const NOMES = "Essencial|Standard|Premium|Start|Growth|Scale";
const ASPA = `["“'\`]?`;

/** Os jeitos de escrever um nome de plano como plano (pt, es, en). */
export const PADROES: readonly RegExp[] = [
  // "plano Premium", "planos Standard e Premium", "plan Premium" (es/en)
  new RegExp(`\\bplan(?:o|os|es|s)?\\s+(?:o\\s+|el\\s+|the\\s+)?${ASPA}(?:${NOMES})\\b`),
  // "o Essencial", "no Premium", "do Standard", "ao Growth", "el Standard", "the Scale plan"
  new RegExp(`(?:^|[^\\p{L}])(?:o|no|do|ao|um|pelo|el|del|en el|the)\\s+${ASPA}(?:${NOMES})\\b`, "u"),
  // "Standard e Premium", "Essencial, o Standard ou o Premium", "Start or Growth"
  new RegExp(`\\b(?:${NOMES})${ASPA}\\s*(?:,|\\be\\b|\\bou\\b|\\by\\b|\\band\\b|\\bor\\b)\\s*(?:o\\s+|no\\s+|el\\s+|the\\s+)?${ASPA}(?:${NOMES})\\b`),
  // "Equipe de IA pronta (Premium)"
  new RegExp(`\\(\\s*(?:${NOMES})\\s*\\)`),
  // o nome sozinho como texto: "Standard" em JSX ou num literal inteiro
  new RegExp(`>\\s*(?:${NOMES})\\s*<`),
  new RegExp(`(["'\`])(?:${NOMES})\\1`),
];

/** Arquivo (relativo, com `/`) → motivo. Vazia hoje; só encolhe. */
const EXCECOES: Readonly<Record<string, string>> = {};

function listar(pasta: string): string[] {
  const abs = path.join(RAIZ, pasta);
  if (!fs.existsSync(abs)) return [];
  const saida: string[] = [];
  for (const entrada of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = `${pasta}/${entrada.name}`;
    if (FORA.test(rel)) continue;
    if (entrada.isDirectory()) saida.push(...listar(rel));
    else if (EXTENSOES.test(entrada.name)) saida.push(rel);
  }
  return saida;
}

const ALGUM_NOME = new RegExp(`\\b(?:${NOMES})\\b`);

function achados(texto: string): string[] {
  // Filtro barato antes da varredura por linha: quase nenhum arquivo tem um dos nomes.
  if (!ALGUM_NOME.test(texto)) return [];
  const linhas = texto.split("\n");
  const saida: string[] = [];
  linhas.forEach((linha, i) => {
    if (PADROES.some((p) => p.test(linha))) saida.push(`${i + 1}: ${linha.trim().slice(0, 160)}`);
  });
  return saida;
}

describe("cerca: nome de plano não se escreve no código do produto", () => {
  it("os padrões pegam o que já esteve no código e deixam passar o que não é plano", () => {
    const pega = [
      "Os agentes de IA estão no Standard e no Premium.",
      "Agentes de IA estão nos planos Standard e Premium.",
      "A Equipe de IA pronta está no plano Premium: SDR",
      "Assinar o Essencial, o Standard ou o Premium:",
      "// Plano sem IA (ArvisX: o Essencial): o quadro sai DIRETO",
      "// Equipe de IA pronta (Premium): o questionário salvo",
      '<SelectItem value="standard">Standard</SelectItem>',
      "Los agentes de IA están en los planes Standard y Premium.",
      "Tudo do Growth, com franquia maior",
      'nome: "Scale",',
    ];
    const passa = [
      'categoria: "Premium aveludado",',
      "// tabela Standard de developers.openai.com/api/docs/pricing",
      "// Start with the offset from before either occurrence",
      " * Starter, Pro, Scale e Business concordam entre si",
      "Os agentes de IA não estão no plano da sua empresa.",
      "Assinar um plano:",
    ];
    for (const s of pega) expect(achados(s), s).not.toEqual([]);
    for (const s of passa) expect(achados(s), s).toEqual([]);
  });

  it("nenhum arquivo de código do produto escreve nome de plano", () => {
    const arquivos = [...PASTAS.flatMap(listar), ...ARQUIVOS_SOLTOS.filter((f) => fs.existsSync(path.join(RAIZ, f)))];
    expect(arquivos.length).toBeGreaterThan(1000);
    const reprovados: string[] = [];
    for (const rel of arquivos) {
      if (rel in EXCECOES) continue;
      const encontrados = achados(fs.readFileSync(path.join(RAIZ, rel), "utf8"));
      for (const a of encontrados) reprovados.push(`${rel}:${a}`);
    }
    expect(
      reprovados,
      "Nome de plano no código. O nome vem do cadastro (cobranca_planos); escreva o texto sem nomear plano.",
    ).toEqual([]);
    // Lê milhares de arquivos: em máquina carregada (a suíte de cercas em paralelo) passa dos 15 s padrão.
  }, 120_000);

  it("toda exceção ainda casa (a lista só encolhe)", () => {
    for (const [rel, motivo] of Object.entries(EXCECOES)) {
      expect(motivo.trim().length, rel).toBeGreaterThan(10);
      const abs = path.join(RAIZ, rel);
      expect(fs.existsSync(abs), rel).toBe(true);
      expect(achados(fs.readFileSync(abs, "utf8")), rel).not.toEqual([]);
    }
  });
});
