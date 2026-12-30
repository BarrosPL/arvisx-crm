/**
 * O AGENTE PAGO PELA CHAVE DA PLATAFORMA RODA SÓ NO HAIKU — a criação.
 *
 * Decisão do dono do produto em 27/12/2026 (`lib/ai/modelo-da-chave-da-plataforma.ts`).
 * `mcpAgentDraftRecords` é a receita de toda criação canônica (REST
 * `POST /api/v1/ai/agents`, MCP, comentários, duplicação do legado): sem
 * `credential_id`, a versão nasce no Haiku; com chave própria, a escolha fica.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mcpAgentDraftRecords } from "@/lib/ai/agents/create-draft";

const CRED = "55555555-5555-4555-8555-555555555555";

function corpo(versao: Record<string, unknown>) {
  return {
    name: "Agente de teste",
    version: {
      system_prompt: "Você atende os clientes.",
      provider: "anthropic",
      model: "claude-sonnet-5",
      credential_id: null,
      channel_session_id: "66666666-6666-4666-8666-666666666666",
      ...versao,
    },
  };
}

const ctx = { orgId: "33333333-3333-4333-8333-333333333333", userId: "u" };
let chaveAntes: string | undefined;

beforeEach(() => {
  chaveAntes = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = "sk-ant-da-instalacao";
});
afterEach(() => {
  if (chaveAntes === undefined) delete process.env.ANTHROPIC_API_KEY;
  else process.env.ANTHROPIC_API_KEY = chaveAntes;
});

describe("criar agente pela receita canônica", () => {
  it("sem chave própria, no claude-sonnet-5: nasce no Haiku (versão e agente)", () => {
    const r = mcpAgentDraftRecords(ctx, corpo({ operator_model: "claude-sonnet-5" }));
    expect(r.version.provider).toBe("anthropic");
    expect(r.version.model).toBe("claude-haiku-5-5");
    expect(r.version.operator_model).toBeNull();
    expect(r.agent.model).toBe("anthropic/claude-haiku-5-5");
  });

  it("com chave própria: a escolha é livre", () => {
    const r = mcpAgentDraftRecords(ctx, corpo({ credential_id: CRED }));
    expect(r.version.model).toBe("claude-sonnet-5");
    expect(r.version.credential_id).toBe(CRED);
  });

  it("instalação sem a chave da Anthropic: nada muda (o Haiku não teria como rodar)", () => {
    delete process.env.ANTHROPIC_API_KEY;
    const r = mcpAgentDraftRecords(ctx, corpo({}));
    expect(r.version.model).toBe("claude-sonnet-5");
  });
});
