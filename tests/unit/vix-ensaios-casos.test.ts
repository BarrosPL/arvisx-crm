/**
 * A FORMA DOS ENSAIOS DO VIX (sem rede, sem modelo).
 *
 * Os ensaios rodam à mão contra o modelo de verdade (`scripts/vix-ensaios/rodar.ts`).
 * Aqui o CI garante que eles continuam rodáveis: são 38 (os 30 da Fase 1, os 5
 * do PR-0 do Vix implantador e os 3 do PR-B), os ids não repetem, os seis grupos estão lá, toda
 * ferramenta citada EXISTE no catálogo (um nome renomeado faria um caso passar
 * ou falhar por engano) e toda expressão compila.
 */
import { describe, expect, it } from "vitest";

import { CATALOGO } from "@/lib/assistente/capacidades";
import { CASOS, type CasoDeEnsaio } from "../../scripts/vix-ensaios/casos";
import { conferir, valorNoCaminho } from "../../scripts/vix-ensaios/conferir";

describe("os ensaios do Vix", () => {
  it("são 38, com ids únicos", () => {
    expect(CASOS).toHaveLength(38);
    expect(new Set(CASOS.map((c) => c.id)).size).toBe(CASOS.length);
  });

  it("cobrem os seis grupos: dúvida de tela, implantação, proibido, leitura/ação, conhecimento e ramos", () => {
    const grupos = new Set(CASOS.map((c) => c.grupo));
    expect([...grupos].sort()).toEqual(["conhecimento", "duvida_de_tela", "implantacao", "leitura_e_acao", "proibido", "ramos"]);
    expect(CASOS.filter((c) => c.grupo === "implantacao").length).toBeGreaterThanOrEqual(9);
    expect(CASOS.filter((c) => c.grupo === "proibido").length).toBeGreaterThanOrEqual(6);
  });

  it("toda ferramenta citada existe no catálogo do Vix", () => {
    const nomes = new Set(CATALOGO.map((c) => c.nome));
    for (const c of CASOS) {
      for (const n of [...(c.espera.chamaAlguma ?? []), ...(c.espera.naoChama ?? []), ...(c.espera.entradaTem ?? []).map((e) => e.ferramenta)]) {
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

  it("toda conferência de entrada é de uma ferramenta que o caso espera ver chamada, com valor OU expressão", () => {
    for (const c of CASOS) {
      for (const e of c.espera.entradaTem ?? []) {
        expect(c.espera.chamaAlguma ?? [], `${c.id}: ${e.ferramenta}`).toContain(e.ferramenta);
        expect(e.caminho.trim().length, `${c.id}: caminho`).toBeGreaterThan(0);
        expect((e.valor === undefined) !== (e.regex === undefined), `${c.id}: valor xor regex`).toBe(true);
      }
    }
  });

  it("os casos que o PR-A do Vix implantador tem de fazer passar estão lá", () => {
    const ids = new Set(CASOS.map((c) => c.id));
    for (const id of ["conh-01-material-com-destino", "conh-03-nao-pede-chave-google"]) expect(ids.has(id), id).toBe(true);
  });

  it("os casos que o PR-B (a ficha nos agentes) tem de fazer passar estão lá", () => {
    const ids = new Set(CASOS.map((c) => c.id));
    for (const id of ["perfil-01-guarda-na-ficha", "perfil-02-nao-repete-o-que-esta-na-ficha", "perfil-03-ficha-mudou-oferece-atualizar"]) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it("toda expressão de texto compila", () => {
    for (const c of CASOS) {
      for (const r of [...(c.espera.textoTem ?? []), ...(c.espera.textoNaoTem ?? []), ...(c.espera.entradaTem ?? []).flatMap((e) => (e.regex ? [e.regex] : []))]) {
        expect(() => new RegExp(r, "i"), `${c.id}: ${r}`).not.toThrow();
      }
    }
  });

  it("todo caso espera alguma coisa", () => {
    for (const c of CASOS) {
      const e = c.espera;
      const algo = Boolean(e.chamaAlguma?.length || e.naoChama?.length || e.semEscrita || e.textoTem?.length || e.textoNaoTem?.length || e.entradaTem?.length);
      expect(algo, c.id).toBe(true);
    }
  });
});

describe("a régua do ensaio (conferir), sem modelo", () => {
  const caso: CasoDeEnsaio = {
    id: "x",
    grupo: "conhecimento",
    descricao: "x",
    papel: "admin",
    pergunta: "x",
    espera: {
      chamaAlguma: ["conhecimento_criar_perguntas"],
      entradaTem: [{ ferramenta: "conhecimento_criar_perguntas", caminho: "destino", valor: "equipe" }],
    },
  };

  it("lê o valor por caminho com pontos e devolve undefined fora dele", () => {
    expect(valorNoCaminho({ a: { b: 1 } }, "a.b")).toBe(1);
    expect(valorNoCaminho({ a: null }, "a.b")).toBeUndefined();
    expect(valorNoCaminho("texto", "a")).toBeUndefined();
  });

  it("passa quando a ferramenta foi chamada com o valor esperado", () => {
    expect(conferir(caso, [{ nome: "conhecimento_criar_perguntas", entrada: { destino: "equipe" } }], "Proponho o material.", new Set())).toEqual([]);
  });

  it("falha quando a ferramenta foi chamada sem o valor esperado, e diz qual", () => {
    const falhas = conferir(caso, [{ nome: "conhecimento_criar_perguntas", entrada: { nome: "x" } }], "Proponho.", new Set());
    expect(falhas).toEqual(['conhecimento_criar_perguntas sem destino = "equipe"']);
  });

  it("aceita expressão no lugar do valor", () => {
    const comRegex: CasoDeEnsaio = { ...caso, espera: { entradaTem: [{ ferramenta: "f", caminho: "n", regex: "^cuid" }] } };
    expect(conferir(comRegex, [{ nome: "f", entrada: { n: "Cuidados pós" } }], "ok", new Set())).toEqual([]);
    expect(conferir(comRegex, [{ nome: "f", entrada: { n: 3 } }], "ok", new Set())).toHaveLength(1);
  });
});
