/**
 * ArvisX — A VENDA PAGA SEGUE PARA O ATENDIMENTO POR REGRA, E CONTINUA GANHA.
 *
 * O caso: a Sophia (agente de vendas externo, via MCP) levava a venda paga do
 * funil de vendas para o de atendimento com uma troca DIRETA de funil — que cria
 * um card novo e ENCERRA o original — e depois marcava o ganho à mão, como
 * contorno. O produto já tem o caminho certo (#2769): a regra da empresa
 * `lead.won` → `create_or_move_lead` noutro funil cria a CONTINUAÇÃO e deixa o
 * negócio de origem GANHO, intocado. O comportamento da ação está preso em
 * `lib/automation/actions/create-or-move-lead.test.ts` e o do motor em
 * `tests/unit/gatilhos-de-lead-nao-fecham-laco.test.ts`.
 *
 * O que faltava era o agente SABER disso: a descrição de `crm_move_lead_stage`
 * só dizia que levar para outro funil é proibido. Este arquivo prende:
 *
 *   1. a regra "ganhou → criar/mover lead" é aceita na porta (schema) e não é
 *      tratada como laço — e SÓ ela, no ganho;
 *   2. a descrição da ferramenta aponta o caminho: mover para a etapa de ganho,
 *      e a automação de ganho abre o card no outro funil com o original ganho.
 */
import { describe, expect, it } from "vitest";

import { acoesQueFechamLaco } from "@/lib/schemas/webhooks";
import { crmMoveLeadStage } from "@/lib/mcp/tools/leads";

const UUID = "11111111-1111-4111-8111-111111111111";
const CONTINUAR = { type: "create_or_move_lead", config: { pipeline_id: UUID, stage_id: UUID } };

describe("ArvisX — ganho continua no outro funil pela regra da empresa", () => {
  it("lead.won → create_or_move_lead é regra válida (não fecha laço)", () => {
    expect(acoesQueFechamLaco("lead.won", [CONTINUAR])).toEqual([]);
  });

  it("CONTROLE: no lead.lost a mesma ação continua vetada", () => {
    expect(acoesQueFechamLaco("lead.lost", [CONTINUAR])).toEqual(["create_or_move_lead"]);
  });

  it("a descrição de crm_move_lead_stage ensina o caminho do ganho", () => {
    const d = crmMoveLeadStage.description;
    expect(d).toMatch(/etapa de ganho/);
    expect(d).toMatch(/automação de ganho/);
    expect(d).toMatch(/continua ganho/);
  });
});
