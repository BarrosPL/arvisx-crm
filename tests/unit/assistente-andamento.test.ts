import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { andamentoDaFerramenta, frasesDeAndamento, FRASE_PADRAO_DE_ANDAMENTO } from "@/lib/assistente/andamento";
import { DICIONARIO } from "@/lib/i18n/dicionario";

describe("a frase de andamento do Vix", () => {
  it("toda frase tem espanhol (o painel a traduz com t())", () => {
    for (const f of frasesDeAndamento()) expect(DICIONARIO[f]?.es, f).toBeTruthy();
  });

  it("ferramenta sem frase própria cai na genérica, nunca em vazio", () => {
    expect(andamentoDaFerramenta("ferramenta_que_nao_existe")).toBe(FRASE_PADRAO_DE_ANDAMENTO);
    expect(andamentoDaFerramenta("crm_find_free_slots")).toBe("Procurando horários livres…");
  });

  it("toda leitura e escrita do catálogo do Vix tem a sua frase", () => {
    const raiz = process.cwd();
    const fontes = ["proprias.ts", "construtor.ts", "escritas.ts", "mcp.ts"].map((a) =>
      readFileSync(join(raiz, "lib/assistente/capacidades", a), "utf8"),
    );
    const nomes = new Set<string>();
    for (const f of fontes) {
      for (const m of f.matchAll(/(?:^|\s)nome:\s*"([a-z_]+)"/gm)) nomes.add(m[1]!);
      for (const m of f.matchAll(/ferramenta:\s*"([a-z_]+)"/g)) nomes.add(m[1]!);
    }
    expect(nomes.size).toBeGreaterThan(30);
    const sem = [...nomes].filter((n) => andamentoDaFerramenta(n) === FRASE_PADRAO_DE_ANDAMENTO);
    expect(sem, `sem frase de andamento: ${sem.join(", ")}`).toEqual([]);
  });
});
