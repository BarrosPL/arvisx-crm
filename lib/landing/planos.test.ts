import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

import { gradeDaVitrine, precoDaVitrine, type PlanoDaVitrine } from "./planos";

const p = (id: string, intervalo: string, preco: number, limites: [number | null, number | null, number | null], extra: Partial<PlanoDaVitrine> = {}): PlanoDaVitrine => ({
  id,
  nome: id,
  preco_cents: preco,
  moeda: "EUR",
  intervalo,
  max_canais: limites[0],
  max_assentos: limites[1],
  franquia_conversas_ia: limites[2],
  descricao_curta: null,
  para_quem: null,
  destaques: [],
  como_funciona: null,
  inclui_agentes_arvisx: false,
  telas: [],
  ...extra,
});

describe("gradeDaVitrine: o anual é o lado 'Anual' do cartão do mensal", () => {
  it("pareia pelos limites, um anual por mensal, e diz quando o anual custa 10×", () => {
    const g = gradeDaVitrine([
      p("a", "mes", 100, [3, 5, 300]),
      p("b", "mes", 200, [6, 10, 800]),
      p("b-ano", "ano", 2000, [6, 10, 800]),
      p("a-ano", "ano", 1000, [3, 5, 300]),
    ]);
    expect(g.cartoes.map((c) => [c.mensal.id, c.anual?.id, c.dezVezes])).toEqual([
      ["a", "a-ano", true],
      ["b", "b-ano", true],
    ]);
    expect(g.temAnual).toBe(true);
    expect(g.todosDezVezes).toBe(true);
    expect([g.maiorCanais, g.maiorPessoas]).toEqual([6, 10]);
  });

  it("limites iguais em dois mensais: desempata pelo nome; sem desempate, o anual fica fora", () => {
    const iguais: [number, number, number] = [3, 5, 300];
    const comNome = gradeDaVitrine([
      p("x", "mes", 100, iguais, { nome: "Alfa" }),
      p("y", "mes", 150, iguais, { nome: "Beta" }),
      p("y-ano", "ano", 1500, iguais, { nome: "Beta anual" }),
    ]);
    expect(comNome.cartoes.map((c) => c.anual?.id ?? null)).toEqual([null, "y-ano"]);
    const semNome = gradeDaVitrine([
      p("x", "mes", 100, iguais, { nome: "Alfa" }),
      p("y", "mes", 150, iguais, { nome: "Beta" }),
      p("z", "ano", 1500, iguais, { nome: "Gama" }),
    ]);
    expect(semNome.temAnual).toBe(false);
  });

  it("limites diferentes: vale o nome com a mesma moeda; moeda diferente não pareia", () => {
    const g = gradeDaVitrine([
      p("m", "mes", 100, [3, 5, 300], { nome: "Alfa" }),
      p("m-ano", "ano", 1100, [3, 5, 400], { nome: "Alfa (anual)" }),
    ]);
    expect(g.cartoes[0]!.anual?.id).toBe("m-ano");
    expect(g.cartoes[0]!.dezVezes).toBe(false);
    expect(g.todosDezVezes).toBe(false);
    const outraMoeda = gradeDaVitrine([
      p("m", "mes", 100, [3, 5, 300], { nome: "Alfa" }),
      p("m-ano", "ano", 1000, [3, 5, 300], { nome: "Alfa", moeda: "BRL" }),
    ]);
    expect(outraMoeda.temAnual).toBe(false);
  });

  it("sem anual: sem chave; limite nulo não entra no 'Mais de'; o serviço sob medida também não", () => {
    const g = gradeDaVitrine([
      p("a", "mes", 100, [3, null, 300]),
      p("s", "mes", 900, [99, 99, null], { inclui_agentes_arvisx: true }),
    ]);
    expect(g.temAnual).toBe(false);
    expect(g.todosDezVezes).toBe(false);
    expect([g.maiorCanais, g.maiorPessoas]).toEqual([3, null]);
  });
});

/** O `Intl` separa o símbolo com espaço inseparável; o teste compara o texto lido. */
const lido = (cents: number, moeda: string) => precoDaVitrine(cents, moeda).replace(/\s/g, " ");

describe("precoDaVitrine", () => {
  it("euro: centavos quando há, inteiro sem ',00' e milhar agrupado", () => {
    expect(lido(14790, "EUR")).toBe("147,90 €");
    expect(lido(147900, "EUR")).toBe("1.479 €");
    expect(lido(12325, "EUR")).toBe("123,25 €");
    expect(lido(3900, "EUR")).toBe("39 €");
  });

  it("outras moedas seguem a convenção delas", () => {
    expect(lido(149900, "BRL")).toBe("R$ 1.499");
    expect(lido(149950, "USD")).toBe("$1,499.50");
  });
});
