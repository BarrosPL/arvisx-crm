import { describe, expect, it } from "vitest";

import { resumoDoDesempenho } from "./resumo-do-desempenho";

function atendente(won: number, lost: number, comAgente: number, conversas: number) {
  return {
    won,
    lost,
    won_with_agent: comAgente,
    conversations_handled: conversas,
  };
}

describe("resumoDoDesempenho — os 4 cartões são a soma da tabela por atendente", () => {
  it("soma as linhas e a linha «Sem atendente»", () => {
    const r = resumoDoDesempenho(
      [atendente(14, 9, 6, 212), atendente(9, 5, 3, 148), atendente(6, 7, 2, 97)],
      { won: 2, lost: 1 },
    );
    expect(r).toEqual({
      ganhos: 31,
      perdidos: 22,
      comAgente: 11,
      ganhosSemAtendente: 2,
      perdidosSemAtendente: 1,
      taxaDeGanho: 31 / 53,
      conversas: 457,
      vazio: false,
    });
  });

  it("sem negócio fechado a taxa é nula («—»), nunca 0%", () => {
    const r = resumoDoDesempenho([atendente(0, 0, 0, 12)], { won: 0, lost: 0 });
    expect(r.taxaDeGanho).toBeNull();
    expect(r.vazio).toBe(false);
  });

  it("tabela vazia é vazio (a fileira some, como a tabela diz «Sem atividade»)", () => {
    expect(resumoDoDesempenho([], { won: 0, lost: 0 }).vazio).toBe(true);
  });

  it("servidor sem a 9671 (sem won_with_agent) conta zero com agente, sem quebrar", () => {
    const r = resumoDoDesempenho(
      [{ won: 3, lost: 1, conversations_handled: 5 } as never],
      { won: 0, lost: 0 },
    );
    expect(r.comAgente).toBe(0);
    expect(r.ganhos).toBe(3);
  });
});
