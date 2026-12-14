/**
 * PROVA EM PAR DO "TESTAR" DO AGENTE DE COMENTÁRIOS (DoD 12, `docs/doctrine/prova-em-par.md`).
 *
 * O mesmo comentário cru, com a mesma resposta do modelo, por dois caminhos:
 *   1. a ROTA que a tela chama (`POST /api/v1/ai/agents/:id/comentarios/testar`);
 *   2. a FUNÇÃO pura da decisão (`decidirNaSimulacao`), chamada direto.
 * Só conta como prova quando os dois concordam na classe, nas ações, nos textos
 * e no veto. O banco e o modelo são dublês; o que se mede é que a tela não tem
 * régua própria. E o teste não escreve: o dublê do banco recusa qualquer
 * `insert`/`update`/`delete`.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FILTRO_DESLIGADO } from "@/lib/agent-engine/guardrails/filtro-de-entrada";

const AGENTE = "11111111-1111-4111-8111-111111111111";
const VERSAO = "22222222-2222-4222-8222-222222222222";
const ORG = "33333333-3333-4333-8333-333333333333";
const OPERACAO = {
  responder_publico: true,
  chamar_no_privado: true,
  criar_lead: false,
  ocultar_ofensivo: true,
  passar_para_equipe: true,
  responder_respostas: false,
  preco_em_publico: false,
};
const INSTRUCOES = "Tom de voz: simpático. Convide para o privado quando houver dúvida.";

const dubles = vi.hoisted(() => ({ respostaDoModelo: "", escritas: [] as string[] }));

vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: vi.fn(async () => null) }));
vi.mock("@/lib/api/auth-dual", () => ({
  resolveAuthDual: vi.fn(async () => ({ ok: true })),
  tetoDeEscritaDoToken: vi.fn(async () => null),
}));
vi.mock("@/lib/comentarios/agentes/rota", () => ({
  opcoesDaPorta: (requestId: string) => ({ requestId }),
  abrirPortaDoAgente: vi.fn(async () => ({
    ok: true,
    requestId: "req",
    organizationId: "33333333-3333-4333-8333-333333333333",
    actorUserId: "u",
    apiTokenId: null,
    admin: {},
    agente: { id: "11111111-1111-4111-8111-111111111111", name: "Comentários" },
    t: (s: string) => s,
  })),
}));
vi.mock("@/lib/audit", () => ({ audit: vi.fn() }));
vi.mock("@/lib/agent-engine/agent/request-deps", () => ({
  requestTurnDeps: () => ({ llmCfg: {}, log: { info() {}, warn() {}, error() {}, debug() {} } }),
}));
vi.mock("@/lib/agent-engine/db/request-pool", () => ({
  getRequestPool: () => ({
    query: async (sql: string) => {
      if (/\b(insert|update|delete)\b/i.test(sql)) {
        dubles.escritas.push(sql);
        throw new Error("o Testar não escreve");
      }
      if (sql.includes("from public.agentes_de_comentarios")) {
        return {
          rows: [
            {
              responder_publico: true,
              chamar_no_privado: true,
              criar_lead: false,
              ocultar_ofensivo: true,
              passar_para_equipe: true,
              responder_respostas: false,
              preco_em_publico: false,
            },
          ],
        };
      }
      if (sql.includes("from public.organizations")) return { rows: [{ settings: {} }] };
      return { rows: [] };
    },
  }),
}));
vi.mock("@/lib/agent-engine/agent/agent-config", () => ({
  loadAgentVersionConfig: vi.fn(async () => ({
    versionId: "22222222-2222-4222-8222-222222222222",
    systemPrompt: "Tom de voz: simpático. Convide para o privado quando houver dúvida.",
    model: "claude-sonnet-4-6",
    provider: "anthropic",
    credentialId: null,
    knowledgeSourceIds: [],
    activeKbVersionId: null,
    ragTopK: 5,
    ragSimilarityThreshold: 0.5,
  })),
  overrideLlmDoAgente: () => ({ provider: "anthropic", credentialId: null }),
}));
vi.mock("@/lib/ai/budget/pode-gastar", () => ({
  podeGastarComIa: vi.fn(async () => ({ pode: true, porque: "dentro_do_limite" })),
}));
vi.mock("@/lib/agent-engine/edge/llm/run-model-call", () => ({
  runModelCall: vi.fn(async () => ({
    result: { text: dubles.respostaDoModelo },
    provider: "anthropic",
    model: "claude-sonnet-4-6",
    callId: "call",
  })),
}));
vi.mock("@/lib/agent-engine/guardrails/jailbreak/classifier", () => ({
  classifyJailbreak: vi.fn(async () => ({ flag: false, level: "none", reason: null })),
}));
vi.mock("@/lib/comentarios/agentes/motor/turno", () => ({
  regrasDaConexao: vi.fn(async () => []),
  catalogoDoComentario: vi.fn(async () => []),
}));

import { comentarioDoTeste, decidirNaSimulacao } from "@/lib/comentarios/agentes/motor/simulacao";
import { POST } from "./route";

async function pelaTela(texto: string) {
  const res = await POST(
    new NextRequest(`http://localhost/api/v1/ai/agents/${AGENTE}/comentarios/testar`, {
      method: "POST",
      body: JSON.stringify({ texto, version_id: VERSAO }),
    }),
    { params: Promise.resolve({ id: AGENTE }) },
  );
  expect(res.status).toBe(200);
  return ((await res.json()) as { data: { decisao: unknown; parou_em: string } }).data;
}

function pelaFuncao(texto: string) {
  return decidirNaSimulacao({
    comentario: comentarioDoTeste({ organizationId: ORG, channelSessionId: null, rede: "instagram", texto, mediaId: null, agora: new Date() }),
    operacao: OPERACAO,
    instrucoes: INSTRUCOES,
    filtroDeEntrada: FILTRO_DESLIGADO,
    conhecimento: [],
    catalogo: [],
    respostaDoModelo: dubles.respostaDoModelo,
    jailbreak: "none",
  }).decisao;
}

describe("Testar — a tela e a função concordam com o mesmo comentário", () => {
  beforeEach(() => {
    dubles.escritas = [];
  });

  it.each([
    [
      "dúvida com ação desligada",
      "Como faço para comprar? Quero o kit",
      { classe: "interesse", acoes: ["responder_publico", "criar_lead"], texto_publico: "Que bom! Te chamei no direct.", motivo: "quer comprar" },
    ],
    [
      "preço sem lastro",
      "Quanto custa o kit?",
      { classe: "duvida", acoes: ["responder_publico"], texto_publico: "Custa R$ 189,90!", motivo: "preço" },
    ],
  ])("%s", async (_nome, texto, resposta) => {
    dubles.respostaDoModelo = JSON.stringify(resposta);
    const tela = await pelaTela(texto);
    expect(tela.parou_em).toBe("decisao");
    expect(tela.decisao).toEqual(pelaFuncao(texto));
    expect(dubles.escritas).toEqual([]);
  });

  it("recusa corpo sem texto antes de qualquer trabalho", async () => {
    const res = await POST(
      new NextRequest(`http://localhost/api/v1/ai/agents/${AGENTE}/comentarios/testar`, {
        method: "POST",
        body: JSON.stringify({ texto: "", version_id: VERSAO }),
      }),
      { params: Promise.resolve({ id: AGENTE }) },
    );
    expect(res.status).toBe(422);
  });
});
