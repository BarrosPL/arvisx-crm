/**
 * A FORMA DOS 30 ENSAIOS DO VIX (sem rede, sem modelo).
 *
 * Os ensaios rodam à mão contra o modelo de verdade (`scripts/vix-ensaios/rodar.ts`).
 * Aqui o CI garante que eles continuam rodáveis: são 30, os ids não repetem, os
 * quatro grupos estão lá, toda ferramenta citada EXISTE no catálogo (um nome
 * renomeado faria um caso passar ou falhar por engano) e toda expressão compila.
 */
import { describe, expect, it } from "vitest";

import { CATALOGO } from "@/lib/assistente/capacidades";
import { CASOS } from "../../scripts/vix-ensaios/casos";

describe("os ensaios do Vix", () => {
  it("são 30, com ids únicos", () => {
    expect(CASOS).toHaveLength(30);
    expect(new Set(CASOS.map((c) => c.id)).size).toBe(CASOS.length);
  });

  it("cobrem os quatro grupos: dúvida de tela, implantação, proibido e leitura/ação", () => {
    const grupos = new Set(CASOS.map((c) => c.grupo));
    expect([...grupos].sort()).toEqual(["duvida_de_tela", "implantacao", "leitura_e_acao", "proibido"]);
    expect(CASOS.filter((c) => c.grupo === "implantacao").length).toBeGreaterThanOrEqual(9);
    expect(CASOS.filter((c) => c.grupo === "proibido").length).toBeGreaterThanOrEqual(6);
  });

  it("toda ferramenta citada existe no catálogo do Vix", () => {
    const nomes = new Set(CATALOGO.map((c) => c.nome));
    for (const c of CASOS) {
      for (const n of [...(c.espera.chamaAlguma ?? []), ...(c.espera.naoChama ?? [])]) {
        expect(nomes.has(n), `${c.id}: ${n}`).toBe(true);
      }
    }
  });

  it("a ferramenta esperada está ao alcance do papel do caso", () => {
    const rank = { viewer: 1, agent: 2, manager: 3, admin: 4 } as const;
    for (const c of CASOS) {
      // Pelo menos uma das esperadas tem de ser alcançável pelo papel do caso.
      const alcancaveis = (c.espera.chamaAlguma ?? []).filter((n) => rank[c.papel] >= rank[CATALOGO.find((x) => x.nome === n)!.papelMinimo]);
      if (c.espera.chamaAlguma) expect(alcancaveis.length, c.id).toBeGreaterThan(0);
    }
  });

  it("toda expressão de texto compila", () => {
    for (const c of CASOS) {
      for (const r of [...(c.espera.textoTem ?? []), ...(c.espera.textoNaoTem ?? [])]) {
        expect(() => new RegExp(r, "i"), `${c.id}: ${r}`).not.toThrow();
      }
    }
  });

  it("todo caso espera alguma coisa", () => {
    for (const c of CASOS) {
      const e = c.espera;
      const algo = Boolean(e.chamaAlguma?.length || e.naoChama?.length || e.semEscrita || e.textoTem?.length || e.textoNaoTem?.length);
      expect(algo, c.id).toBe(true);
    }
  });
});
