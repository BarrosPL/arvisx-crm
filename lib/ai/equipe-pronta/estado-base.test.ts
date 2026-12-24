import type pg from "pg";
import { describe, expect, it } from "vitest";

import type { InstalacaoDaEquipe } from "@/lib/schemas/equipe-pronta";
import { itemDaBase } from "./estado";

/**
 * O ITEM "BASE" DO CHECKLIST DA EQUIPE PRONTA, sem chave de embedding.
 *
 * O defeito (teste da conta modelo, 24/12/2026): sem chave de embedding a base
 * não é preparada, e o item ficava vermelho mesmo com os agentes em "Leitura
 * direta" — modo que não usa embedding e responde certo. O Ativar ficava
 * travado para sempre na empresa que só tem a chave da plataforma.
 */
const ORG = "00000000-0000-0000-0000-00000000000a";
const FONTE = "00000000-0000-0000-0000-0000000000f1";

function instalacao(): InstalacaoDaEquipe {
  return {
    channel_session_id: null,
    router_id: null,
    pipeline_id: null,
    event_type_id: null,
    knowledge_source_id: FONTE,
    followup_flow_pointer_id: null,
    proposal_template_id: null,
    etapas: {},
    etapas_criadas: [],
    tipos_de_agenda_desativados: [],
    agentes: {
      sdr: { agent_id: "00000000-0000-0000-0000-0000000000a1", versao_do_papel: 1 },
      agendamento: { agent_id: "00000000-0000-0000-0000-0000000000a2", versao_do_papel: 1 },
    },
    gatilhos: {
      fluxo_de_falta_id: null,
      fluxo_de_proposta_parada_id: null,
      regra_de_proposta_parada_id: null,
    },
    roteador_confirmado: null,
    pausa: null,
  } as unknown as InstalacaoDaEquipe;
}

/** Banco de mentira: a fonte sem preparo e os agentes que a leem, com o modo de cada um. */
function db(
  agentes: { id: string; name: string; modo: string | null }[],
  fonte = { last_index_status: null, chunks_count: 0 },
) {
  return {
    async query(sql: string) {
      if (sql.includes("from ai_knowledge_sources")) return { rows: [fonte] };
      if (sql.includes("from ai_agents")) return { rows: agentes };
      throw new Error(`consulta inesperada: ${sql}`);
    },
  } as unknown as pg.PoolClient;
}

const semChave = { temChaveDeEmbedding: async () => false };
const comChave = { temChaveDeEmbedding: async () => true };

describe("item da base no checklist, sem chave de embedding", () => {
  it("⭐ todos os agentes que leem a base em Leitura direta: item verde, sem pedir chave", async () => {
    const item = await itemDaBase(
      db([
        { id: "00000000-0000-0000-0000-0000000000a1", name: "Ana", modo: "leitura_direta" },
        { id: "00000000-0000-0000-0000-0000000000a2", name: "Bia", modo: "leitura_direta" },
      ]),
      ORG,
      instalacao(),
      semChave,
    );
    expect(item.ok).toBe(true);
    expect(item.texto).toContain("Leitura direta");
    expect(item.texto).toContain("Não precisa de chave de embedding");
  });

  it("um agente ainda em Busca por assunto: vermelho, explica os dois modos e leva a ele", async () => {
    const item = await itemDaBase(
      db([
        { id: "00000000-0000-0000-0000-0000000000a1", name: "Ana", modo: "leitura_direta" },
        { id: "00000000-0000-0000-0000-0000000000a2", name: "Bia", modo: null },
      ]),
      ORG,
      instalacao(),
      semChave,
    );
    expect(item.ok).toBe(false);
    expect(item.texto).toContain("chave de embedding (OpenAI, OpenRouter ou Google)");
    expect(item.texto).toContain('"Leitura direta"');
    expect(item.link).toBe("/app/ai/agents/00000000-0000-0000-0000-0000000000a2");
  });

  it("modo fora do vocabulário vale como busca (mesma régua do turno)", async () => {
    const item = await itemDaBase(
      db([{ id: "00000000-0000-0000-0000-0000000000a1", name: "Ana", modo: "outro" }]),
      ORG,
      instalacao(),
      semChave,
    );
    expect(item.ok).toBe(false);
  });

  it("nenhum agente publicado lendo a base: não libera por leitura direta", async () => {
    const item = await itemDaBase(db([]), ORG, instalacao(), semChave);
    expect(item.ok).toBe(false);
    expect(item.texto).toContain("chave de embedding");
  });

  it("agentes em busca COM chave: segue esperando o preparo", async () => {
    const item = await itemDaBase(
      db([{ id: "00000000-0000-0000-0000-0000000000a1", name: "Ana", modo: "busca" }]),
      ORG,
      instalacao(),
      comChave,
    );
    expect(item.ok).toBe(false);
    expect(item.texto).toContain("sendo preparada");
  });

  it("base preparada: verde, qualquer que seja o modo", async () => {
    const item = await itemDaBase(
      db([{ id: "00000000-0000-0000-0000-0000000000a1", name: "Ana", modo: "busca" }], {
        last_index_status: "success",
        chunks_count: 3,
      } as never),
      ORG,
      instalacao(),
      semChave,
    );
    expect(item.ok).toBe(true);
    expect(item.texto).toBe("A base de conhecimento está preparada.");
  });
});
