import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ALVOS_DE_BOTAO, botoesDaTela, procurarBotao } from "@/lib/assistente/alvos";
import { NAV_CATALOG } from "@/lib/navigation/catalogo";
import { DICIONARIO } from "@/lib/i18n/dicionario";

const RAIZ = process.cwd();

/**
 * OS BOTÕES QUE O VIX APONTA EXISTEM DE VERDADE.
 *
 * O anel do Vix procura o botão pelo texto que a pessoa lê. Se alguém renomear
 * "Novo funil" na tela, o Vix passaria a apontar para o nada sem nada quebrar.
 * Esta cerca derruba o build no lugar: cada alvo precisa (1) estar numa tela do
 * catálogo de navegação, (2) estar escrito como `t("<texto>")` no arquivo
 * declarado e (3) ter espanhol, porque o painel procura o texto JÁ traduzido.
 */
describe("alvos de botão do Vix", () => {
  it.each(ALVOS_DE_BOTAO.map((a) => [a.rotulo, a] as const))("%s existe na tela %s", (_nome, alvo) => {
    const arquivo = join(RAIZ, alvo.arquivo);
    expect(existsSync(arquivo), `${alvo.arquivo} não existe`).toBe(true);
    expect(readFileSync(arquivo, "utf8")).toContain(`t("${alvo.rotulo}")`);
  });

  it("toda tela dos alvos está no catálogo de navegação", () => {
    const hrefs = new Set<string>(NAV_CATALOG.map((n) => n.href));
    for (const a of ALVOS_DE_BOTAO) expect(hrefs.has(a.tela), `${a.tela} fora do catálogo`).toBe(true);
  });

  it("todo texto de botão tem espanhol (o painel procura o texto traduzido)", () => {
    for (const a of ALVOS_DE_BOTAO) expect(DICIONARIO[a.rotulo]?.es, a.rotulo).toBeTruthy();
  });

  it("não há dois alvos iguais na mesma tela", () => {
    const chaves = ALVOS_DE_BOTAO.map((a) => `${a.tela}|${a.rotulo}`);
    expect(new Set(chaves).size).toBe(chaves.length);
  });

  it("procurarBotao aceita acento, caixa e parte do nome, e recusa o que não está na lista", () => {
    expect(procurarBotao("/app/contacts", "importar csv")).toBe("Importar CSV");
    expect(procurarBotao("/app/contacts", "Novo contato")).toBe("Novo contato");
    expect(procurarBotao("/app/kanban", "apagar tudo")).toBeNull();
    expect(procurarBotao("/app/kanban", "Importar CSV")).toBeNull();
    expect(procurarBotao("/app/kanban", "x")).toBeNull();
    expect(botoesDaTela("/app/contacts")).toEqual(["Novo contato", "Importar CSV"]);
    expect(botoesDaTela("/app/inexistente")).toEqual([]);
  });
});
