/**
 * O AGENTE PAGO PELA CHAVE DA PLATAFORMA RODA SÓ NO HAIKU — a camada da API.
 *
 * Decisão do dono do produto em 27/12/2026. Versão sem `credential_id` com
 * outro modelo ou provedor é AJUSTADA para o Haiku (não recusada): a tela já
 * mostra só ele, e quem chega por integração ou por uma versão antiga recebe o
 * agente funcionando no modelo da regra, em vez de um erro sem saída.
 *
 * `publishAgentVersion` é o ponto único por onde passam a rota REST, salvar e
 * publicar da tela, reverter, a primeira publicação e o MCP — é ali que a regra
 * fecha a porta para qualquer caminho de gravação que ainda não a aplique.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => undefined) }));
const chaves = vi.hoisted(() => ({ temAnthropic: true }));
vi.mock("@/lib/ai/runtime/agent", () => ({
  chaveDePlataforma: (provider: string) =>
    provider === "anthropic" ? (chaves.temAnthropic ? "sk-ant-da-instalacao" : null) : "sk-outro",
}));

import { publishAgentVersion } from "@/lib/ai/agents/publish";
import { MODELO_DA_CHAVE_DA_PLATAFORMA_DOS_AGENTES } from "@/lib/ai/modelo-da-chave-da-plataforma";

const ORG = "33333333-3333-4333-8333-333333333333";
const AGENTE = "44444444-4444-4444-8444-444444444444";
const CRED = "55555555-5555-4555-8555-555555555555";

function adminDuble(versao: Record<string, unknown>) {
  const atualizacoes: Record<string, unknown>[] = [];
  const ordem: string[] = [];
  const admin = {
    from: () => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        update: (payload: Record<string, unknown>) => {
          atualizacoes.push(payload);
          ordem.push("update");
          return chain;
        },
        then: (resolve: (v: unknown) => void) => resolve({ data: null, error: null }),
        maybeSingle: async () => ({ data: { handoff_legal_enabled: true, ...versao }, error: null }),
      };
      return chain;
    },
    rpc: async () => {
      ordem.push("rpc");
      return {
        data: { agent_id: AGENTE, version_id: "v2", previous_version_id: "v1", published_at: "2026-12-27T00:00:00Z" },
        error: null,
      };
    },
  };
  return { admin, atualizacoes, ordem };
}

async function publicar(versao: Record<string, unknown>) {
  const d = adminDuble(versao);
  const r = await publishAgentVersion(d.admin as never, { orgId: ORG, agentId: AGENTE, versionId: "v2" });
  return { r, ...d };
}

beforeEach(() => {
  chaves.temAnthropic = true;
});

describe("publicar versão sem chave própria", () => {
  it("no claude-sonnet-5: a versão é ajustada para o Haiku ANTES de publicar", async () => {
    const { r, atualizacoes, ordem } = await publicar({
      provider: "anthropic",
      model: "claude-sonnet-5",
      credential_id: null,
      operator_model: null,
    });
    expect(r.ok).toBe(true);
    expect(atualizacoes).toEqual([
      { provider: "anthropic", model: MODELO_DA_CHAVE_DA_PLATAFORMA_DOS_AGENTES.model, operator_model: null },
    ]);
    expect(ordem).toEqual(["update", "rpc"]);
  });

  it("em outro provedor: vira Anthropic + Haiku, e o modelo do Operador volta a 'o mesmo que conversa'", async () => {
    const { atualizacoes } = await publicar({
      provider: "openai",
      model: "gpt-6",
      credential_id: null,
      operator_model: "gpt-6",
    });
    expect(atualizacoes).toEqual([
      { provider: "anthropic", model: MODELO_DA_CHAVE_DA_PLATAFORMA_DOS_AGENTES.model, operator_model: null },
    ]);
  });

  it("já no Haiku: publica sem regravar nada", async () => {
    const { atualizacoes, ordem } = await publicar({
      provider: "anthropic",
      model: "claude-haiku-5-5",
      credential_id: null,
      operator_model: null,
    });
    expect(atualizacoes).toEqual([]);
    expect(ordem).toEqual(["rpc"]);
  });

  it("instalação sem chave da Anthropic: nada é ajustado (o Haiku não teria como rodar)", async () => {
    chaves.temAnthropic = false;
    const { atualizacoes } = await publicar({
      provider: "openai",
      model: "gpt-6",
      credential_id: null,
      operator_model: null,
    });
    expect(atualizacoes).toEqual([]);
  });
});

describe("publicar versão com chave própria", () => {
  it("a escolha é livre: nada é ajustado", async () => {
    const { r, atualizacoes } = await publicar({
      provider: "anthropic",
      model: "claude-sonnet-5",
      credential_id: CRED,
      operator_model: "claude-sonnet-5",
    });
    expect(r.ok).toBe(true);
    expect(atualizacoes).toEqual([]);
  });
});
