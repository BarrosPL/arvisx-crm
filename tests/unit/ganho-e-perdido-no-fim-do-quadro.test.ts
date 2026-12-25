/**
 * GANHO E PERDIDO FICAM NO FIM DO QUADRO (teste da conta modelo, 24/12/2026, B5).
 *
 * O defeito medido: num funil criado com Novo, Em andamento, Ganho e Perdido
 * (posições 1000 a 4000), as etapas que chegam depois — a Equipe pronta, o
 * pacote de funil, a "Nova etapa" — podem cair DEPOIS da posição do Ganho e do
 * Perdido. Configurações › Etapas mostra ganho e perda sempre por último ("Fim
 * do funil, sempre por último"); o quadro e o "Mover para" ordenavam só por
 * `position` e punham as duas colunas no meio.
 *
 * A régua única (`lib/kanban/ordem-das-etapas.ts`) passa a ser a mesma de
 * Configurações: abertas por `position`, depois o ganho, depois a perda.
 */
import { describe, expect, it } from "vitest";

import { etapasParaMover, ordenarEtapasDoFunil } from "@/lib/kanban/ordem-das-etapas";
import type { Stage } from "@/lib/kanban/types";

function etapa(id: string, position: number, extra: Partial<Stage> = {}): Stage {
  return {
    id,
    organization_id: "o-1",
    pipeline_id: "p-1",
    name: id,
    slug: id,
    position,
    color: null,
    is_won: false,
    is_lost: false,
    is_archived: false,
    expected_duration_hours: null,
    ...extra,
  };
}

// As posições do funil da captura 09: Ganho e Perdido no meio das abertas.
const FUNIL: Stage[] = [
  etapa("novo", 1000),
  etapa("em_atendimento", 1500),
  etapa("ganho", 3000, { is_won: true }),
  etapa("perdido", 4000, { is_lost: true }),
  etapa("qualificado", 5000),
  etapa("agendado", 6000),
];

describe("ganho e perdido no fim do quadro", () => {
  it("as colunas: abertas por posição, depois Ganho, depois Perdido", () => {
    expect(ordenarEtapasDoFunil(FUNIL).map((e) => e.id)).toEqual([
      "novo",
      "em_atendimento",
      "qualificado",
      "agendado",
      "ganho",
      "perdido",
    ]);
  });

  it("o seletor do card segue a mesma ordem", () => {
    expect(etapasParaMover(FUNIL, "novo").map((e) => e.id)).toEqual([
      "em_atendimento",
      "qualificado",
      "agendado",
      "ganho",
      "perdido",
    ]);
  });

  it("perda antes do ganho na posição: o ganho continua antes da perda", () => {
    const funil = [etapa("perdido", 10, { is_lost: true }), etapa("ganho", 20, { is_won: true }), etapa("a", 30)];
    expect(ordenarEtapasDoFunil(funil).map((e) => e.id)).toEqual(["a", "ganho", "perdido"]);
  });

  it("funil sem desfecho no meio: nada muda", () => {
    const funil = [etapa("b", 2000), etapa("a", 1000), etapa("c", 3000)];
    expect(ordenarEtapasDoFunil(funil).map((e) => e.id)).toEqual(["a", "b", "c"]);
  });
});
