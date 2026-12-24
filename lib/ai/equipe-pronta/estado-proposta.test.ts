import { describe, expect, it } from "vitest";

import type { PerfilDoNegocio } from "@/lib/schemas/equipe-pronta";

import { itemDaProposta, PROPOSTAS_DESLIGADAS } from "./estado";

/**
 * O ITEM "PROPOSTA" DO CHECKLIST DA EQUIPE PRONTA confere o que de fato decide
 * se a proposta sai (teste da conta modelo, 24/12/2026, B10).
 *
 * Com "Ligar propostas comerciais para esta organização" desligado, o agente de
 * Propostas não cria rascunho e a IA responde "vou deixar para a equipe
 * confirmar" — e o checklist mostrava verde, porque só olhava o modelo.
 *
 * SABOTAGEM: tirar a leitura de `settings.proposals.enabled` derruba o primeiro
 * caso (volta a dizer verde com as propostas desligadas).
 */

const ORG = "11111111-1111-4111-8111-111111111111";
const usa = { proposta: { usa: true } } as unknown as PerfilDoNegocio;
const naoUsa = { proposta: { usa: false } } as unknown as PerfilDoNegocio;

/** Um `db.query` que responde pela tabela consultada. */
function banco(propostasLigadas: boolean | null, modeloAtivo: boolean | null) {
  const consultas: string[] = [];
  return {
    consultas,
    db: {
      query: async (texto: string) => {
        consultas.push(texto);
        if (texto.includes("from organizations")) {
          return { rows: propostasLigadas === null ? [] : [{ ligadas: propostasLigadas }] };
        }
        if (texto.includes("from proposal_templates")) {
          return { rows: modeloAtivo === null ? [] : [{ is_active: modeloAtivo }] };
        }
        throw new Error(`consulta inesperada: ${texto}`);
      },
    } as never,
  };
}

describe("itemDaProposta", () => {
  it("propostas desligadas na empresa: vermelho, apontando onde se liga", async () => {
    const { db } = banco(false, null);
    const item = await itemDaProposta(db, ORG, usa);
    expect(item).toEqual({
      id: "modelo_de_proposta",
      ok: false,
      texto: PROPOSTAS_DESLIGADAS,
      link: "/app/settings/tenant/proposals",
    });
  });

  it("empresa sem a chave gravada conta como desligada (o padrão da tela)", async () => {
    const { db } = banco(null, null);
    expect((await itemDaProposta(db, ORG, usa))?.ok).toBe(false);
  });

  it("ligadas e com o modelo da plataforma: verde", async () => {
    const { db } = banco(true, null);
    const item = await itemDaProposta(db, ORG, usa);
    expect(item?.ok).toBe(true);
    expect(item?.texto).toBe('O modelo "Proposta comercial" está disponível.');
  });

  it("ligadas, mas a cópia do modelo está desativada: vermelho pelo modelo", async () => {
    const { db } = banco(true, false);
    const item = await itemDaProposta(db, ORG, usa);
    expect(item?.ok).toBe(false);
    expect(item?.link).toBe("/app/settings/tenant/proposals/modelos");
  });

  it("empresa que não usa proposta: o item sai da lista, sem consultar nada", async () => {
    const { db, consultas } = banco(false, false);
    expect(await itemDaProposta(db, ORG, naoUsa)).toBeNull();
    expect(consultas).toEqual([]);
  });
});
