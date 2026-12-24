/**
 * O PAINEL DO META ADS (protótipo `docs/arvisx/prototipo/dashboards/meta-ads.html`).
 *
 * Prova que os números do painel são SOMA das linhas que a tabela já recebeu —
 * sem dado novo —, que ausência não vira zero, e que o resultado e o custo por
 * resultado ficam só no indicador principal (conversas não somam com alcance).
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PainelDasCampanhas } from "@/app/app/ads/meta/_components/PainelDasCampanhas";
import { resumirCampanhas } from "@/app/app/ads/meta/_components/resumo-das-campanhas";
import type { LinhaDeCampanha } from "@/lib/plataformas-de-anuncio/types";

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (texto: string) => texto }));

afterEach(cleanup);

function linha(campanhaId: string, ajustes: Partial<LinhaDeCampanha> = {}): LinhaDeCampanha {
  return {
    campanhaId,
    nome: campanhaId,
    status: "ACTIVE",
    veiculacao: "ACTIVE",
    objetivo: "OUTCOME_ENGAGEMENT",
    criadaEm: null,
    iniciadaEm: null,
    resultado: { valor: null, custoPorResultado: null, indicador: null },
    gasto: null,
    impressoes: null,
    alcance: null,
    cpm: null,
    ctr: null,
    connectRate: null,
    frequencia: null,
    cpc: null,
    hookRate: null,
    thruPlays: null,
    ...ajustes,
  };
}

const conversa = "actions:onsite_conversion.messaging_conversation_started_7d";
const alcance = "reach";

const LINHAS: LinhaDeCampanha[] = [
  linha("Cozinhas", {
    gasto: 437.9,
    impressoes: 48210,
    resultado: { valor: 64, custoPorResultado: 6.84, indicador: conversa },
  }),
  linha("Roupeiros", {
    gasto: 316.7,
    impressoes: 35870,
    resultado: { valor: 39, custoPorResultado: 8.12, indicador: conversa },
  }),
  linha("Black Friday", {
    status: "PAUSED",
    gasto: 218.9,
    impressoes: 26480,
    resultado: { valor: 22, custoPorResultado: 9.95, indicador: conversa },
  }),
  linha("Atelier", {
    gasto: 72.1,
    impressoes: 31020,
    resultado: { valor: 18230, custoPorResultado: 0.004, indicador: alcance },
  }),
  // Não veiculou: sem gasto e sem impressões. Não entra como zero.
  linha("Rascunho", { status: "PAUSED" }),
];

describe("resumirCampanhas", () => {
  it("soma gasto e impressões só do que foi medido", () => {
    const r = resumirCampanhas(LINHAS);
    expect(r.quantidade).toBe(5);
    expect(r.ativas).toBe(3);
    expect(r.gasto).toBeCloseTo(437.9 + 316.7 + 218.9 + 72.1, 6);
    expect(r.impressoes).toBe(48210 + 35870 + 26480 + 31020);
  });

  it("sem nenhuma medição, o total é nulo (vira '—'), nunca zero", () => {
    const r = resumirCampanhas([linha("a"), linha("b")]);
    expect(r.gasto).toBeNull();
    expect(r.impressoes).toBeNull();
    expect(r.indicadorPrincipal).toBeNull();
    expect(r.resultadosDoPrincipal).toBeNull();
  });

  it("resultado e custo ficam no indicador que mais campanhas usam", () => {
    const r = resumirCampanhas(LINHAS);
    expect(r.resultadosDoPrincipal).toBe(64 + 39 + 22);
    expect(r.custoDoPrincipal.map((l) => l.campanhaId)).toEqual([
      "Cozinhas",
      "Roupeiros",
      "Black Friday",
    ]);
  });

  it("ordena o gasto do maior para o menor e deixa de fora quem não gastou", () => {
    const r = resumirCampanhas(LINHAS);
    expect(r.porGasto.map((l) => l.campanhaId)).toEqual([
      "Cozinhas",
      "Roupeiros",
      "Black Friday",
      "Atelier",
    ]);
  });

  it("empate de quantidade vai para o indicador que mais gastou", () => {
    const r = resumirCampanhas([
      linha("x", { gasto: 5, resultado: { valor: 1, custoPorResultado: 5, indicador: conversa } }),
      linha("y", {
        gasto: 50,
        resultado: { valor: 900, custoPorResultado: 0.05, indicador: alcance },
      }),
    ]);
    expect(r.resultadosDoPrincipal).toBe(900);
  });
});

describe("PainelDasCampanhas", () => {
  it("desenha os quatro números e as duas barras", () => {
    render(<PainelDasCampanhas linhas={LINHAS} moeda="EUR" />);
    const gasto = screen.getByTestId("meta-ads-total-gasto");
    expect(gasto.textContent).toContain("1.045,60");
    expect(gasto.textContent).toContain("Soma das 5 campanhas da tabela");
    expect(screen.getByTestId("meta-ads-total-campanhas").textContent).toContain(
      "3 com status Ativa",
    );
    expect(screen.getByTestId("meta-ads-total-resultados").textContent).toContain("125");

    const porGasto = screen.getByTestId("meta-ads-gasto-por-campanha");
    expect(within(porGasto).getByText("Cozinhas")).toBeTruthy();
    expect(within(porGasto).queryByText("Rascunho")).toBeNull();

    const custo = screen.getByTestId("meta-ads-custo-por-resultado");
    expect(within(custo).queryByText("Atelier")).toBeNull();
    expect(within(custo).getByText("Black Friday")).toBeTruthy();
  });
});
