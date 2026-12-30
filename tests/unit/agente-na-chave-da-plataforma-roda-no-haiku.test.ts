/**
 * O AGENTE PAGO PELA CHAVE DA PLATAFORMA RODA SÓ NO HAIKU — a camada da EXECUÇÃO.
 *
 * Decisão do dono do produto em 27/12/2026. A tela e a API ajustam a versão; é
 * esta camada que leva os agentes JÁ publicados (hoje no `claude-sonnet-5` pela
 * chave da plataforma) ao Haiku no deploy, sem ninguém abrir a tela. O custo
 * gravado em `llm_calls` tem de ser o do modelo que de fato rodou.
 *
 * Chave própria da empresa: nada muda.
 */
import { describe, expect, it, vi } from "vitest";
import { APICallError } from "ai";

vi.mock("@/lib/crypto/aes_gcm", () => ({
  byteaToBuffer: () => Buffer.from(""),
  decryptKey: () => "chave-da-empresa",
}));

import { runModelCall } from "@/lib/agent-engine/edge/llm/run-model-call";
import { costCents } from "@/lib/agent-engine/edge/llm/pricing";
import {
  MODELO_DA_CHAVE_DA_PLATAFORMA_DOS_AGENTES,
  ehOModeloDaChaveDaPlataforma,
  versaoNoModeloDaChaveDaPlataforma,
} from "@/lib/ai/modelo-da-chave-da-plataforma";

const ORG = "11111111-1111-4111-8111-111111111111";
const CREDENCIAL_DA_EMPRESA = "22222222-2222-4222-8222-222222222222";
const HAIKU = MODELO_DA_CHAVE_DA_PLATAFORMA_DOS_AGENTES.model;

const USO = { entrada: 1000, saida: 200 };

function poolFalso(opts: { empresaTemChave: boolean | string[]; enabledModels?: string[] }) {
  const insercoes: unknown[][] = [];
  const query = vi.fn(async (sql: string, params: unknown[] = []) => {
    if (sql.includes("settings->'llm'")) {
      return {
        rows: [
          {
            llm: {
              provider: "anthropic",
              default_model: "claude-sonnet-5",
              params: {},
              enabled_models: opts.enabledModels ?? [],
            },
          },
        ],
      };
    }
    if (sql.includes("from ai_provider_credentials")) {
      // `true` = a empresa tem chave em todo provedor; lista = só nestes (a
      // busca por provedor recebe o provedor no 2º parâmetro; a por id, o id).
      const tem = Array.isArray(opts.empresaTemChave)
        ? opts.empresaTemChave.includes(String(params[1])) || params[1] === CREDENCIAL_DA_EMPRESA
        : opts.empresaTemChave;
      return tem
        ? { rows: [{ id: CREDENCIAL_DA_EMPRESA, api_key_encrypted: "x", api_key_iv: "y", api_key_tag: "z" }] }
        : { rows: [] };
    }
    if (sql.includes("insert into llm_calls")) {
      insercoes.push(params);
      return { rows: [{ id: "call-1" }] };
    }
    return { rows: [] };
  });
  return { pool: { query } as never, insercoes };
}

/** O 429 que derruba o principal: não retentável, para o seam receber o erro cru. */
function erroDeCota(): APICallError {
  return new APICallError({
    message: "Rate limit exceeded",
    url: "https://principal.exemplo/v1/messages",
    requestBodyValues: {},
    statusCode: 429,
    isRetryable: false,
  });
}

function registry(falhaNoModelo?: string) {
  const chamadas: Array<{ provider: string; modelId: string; chave: string }> = [];
  const fabrica = (provider: string) => (chave: string, modelId: string) => {
    chamadas.push({ provider, modelId, chave });
    return {
      specificationVersion: "v3",
      provider,
      modelId,
      doGenerate: async () => {
        if (modelId === falhaNoModelo) throw erroDeCota();
        return {
        content: [{ type: "text", text: "olá" }],
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: { total: USO.entrada, noCache: USO.entrada, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: USO.saida, text: USO.saida, reasoning: 0 },
        },
        warnings: [],
        };
      },
    } as never;
  };
  return {
    chamadas,
    registry: { anthropic: fabrica("anthropic"), openai: fabrica("openai") },
  };
}

const CFG_COMPLETA = {
  anthropicApiKey: "chave-anthropic-da-instalacao",
  openaiApiKey: "chave-openai-da-instalacao",
  cacheTtl: "1h" as const,
};

async function chamar(args: {
  purpose?: string;
  model?: string;
  llmOverride?: {
    provider?: string;
    credentialId?: string | null;
    reservaDeModelo?: { provider: string; model: string };
  };
  empresaTemChave?: boolean | string[];
  falhaNoModelo?: string;
  enabledModels?: string[];
  cfg?: Record<string, unknown>;
}) {
  const { pool, insercoes } = poolFalso({
    empresaTemChave: args.empresaTemChave ?? false,
    ...(args.enabledModels ? { enabledModels: args.enabledModels } : {}),
  });
  const { registry: reg, chamadas } = registry(args.falhaNoModelo);
  const r = await runModelCall(
    pool,
    (args.cfg ?? CFG_COMPLETA) as never,
    {
      tenantId: ORG,
      purpose: args.purpose ?? "agent_turn",
      messages: [{ role: "user", content: "oi" }],
      ...(args.model !== undefined ? { model: args.model } : {}),
      ...(args.llmOverride !== undefined ? { llmOverride: args.llmOverride } : {}),
    },
    { registry: reg as never },
  );
  return { r, chamadas, insercoes };
}

/** As colunas de `llm_calls` que esta regra precisa provar. */
function linhaGravada(insercoes: unknown[][]) {
  const p = insercoes[0]!;
  // `origem_da_chave` é o $25 (índice 24): a 1.160.1 do upstream pôs
  // `motivo_da_queda` ($24) antes dela, e o `preview_run_id` segue o último.
  return { provider: p[5], model: p[6], cost_cents: p[11], origem_da_chave: p[24] };
}

describe("a regra pura (a constante única)", () => {
  it("o modelo da chave da plataforma é o Claude Haiku 5.5", () => {
    expect(MODELO_DA_CHAVE_DA_PLATAFORMA_DOS_AGENTES).toEqual({ provider: "anthropic", model: "claude-haiku-5-5" });
    expect(ehOModeloDaChaveDaPlataforma("anthropic", "claude-haiku-5-5")).toBe(true);
    expect(ehOModeloDaChaveDaPlataforma("anthropic", "claude-sonnet-5")).toBe(false);
  });

  it("versão sem chave própria vira Haiku, e o Operador volta a 'o mesmo que conversa'", () => {
    const { versao, ajustada } = versaoNoModeloDaChaveDaPlataforma(
      { provider: "openai", model: "gpt-6", credential_id: null, operator_model: "gpt-6" },
      true,
    );
    expect(ajustada).toBe(true);
    expect(versao).toEqual({ provider: "anthropic", model: HAIKU, credential_id: null, operator_model: null });
  });

  it("versão com chave própria fica como está", () => {
    const original = { provider: "anthropic", model: "claude-sonnet-5", credential_id: CREDENCIAL_DA_EMPRESA };
    const { versao, ajustada } = versaoNoModeloDaChaveDaPlataforma(original, true);
    expect(ajustada).toBe(false);
    expect(versao).toBe(original);
  });

  it("instalação sem a chave do provedor do Haiku: nada muda (não haveria como rodar)", () => {
    const original = { provider: "openai", model: "gpt-6", credential_id: null };
    expect(versaoNoModeloDaChaveDaPlataforma(original, false)).toEqual({ versao: original, ajustada: false });
  });
});

describe("na execução, o agente pago pela plataforma roda no Haiku", () => {
  it("o agente publicado no claude-sonnet-5 sem chave própria chama o Haiku, e o custo gravado é o do Haiku", async () => {
    const { r, chamadas, insercoes } = await chamar({
      model: "claude-sonnet-5",
      llmOverride: { provider: "anthropic", credentialId: null },
    });
    expect(chamadas).toEqual([{ provider: "anthropic", modelId: HAIKU, chave: "chave-anthropic-da-instalacao" }]);
    expect(r.model).toBe(HAIKU);
    const linha = linhaGravada(insercoes);
    expect(linha.model).toBe(HAIKU);
    expect(linha.origem_da_chave).toBe("plataforma");
    const doHaiku = costCents(HAIKU, {
      inputTokens: USO.entrada,
      outputTokens: USO.saida,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    });
    expect(doHaiku).not.toBeNull();
    expect(linha.cost_cents).toBe(doHaiku);
  });

  it("agente em outro provedor pela chave da plataforma passa ao Haiku na chave da Anthropic da instalação", async () => {
    const { chamadas, insercoes } = await chamar({
      model: "gpt-6",
      llmOverride: { provider: "openai", credentialId: null },
    });
    expect(chamadas).toEqual([{ provider: "anthropic", modelId: HAIKU, chave: "chave-anthropic-da-instalacao" }]);
    expect(linhaGravada(insercoes)).toMatchObject({ provider: "anthropic", model: HAIKU, origem_da_chave: "plataforma" });
  });

  it("a chamada auxiliar que herda o modelo do agente também roda no Haiku", async () => {
    const { chamadas } = await chamar({
      purpose: "compaction",
      model: "claude-sonnet-5",
      llmOverride: { provider: "anthropic", credentialId: null },
    });
    expect(chamadas.map((c) => c.modelId)).toEqual([HAIKU]);
  });

  it("versão sem modelo (padrão da organização) também roda no Haiku", async () => {
    const { chamadas } = await chamar({ llmOverride: { provider: "anthropic", credentialId: null } });
    expect(chamadas.map((c) => c.modelId)).toEqual([HAIKU]);
  });

  it("a lista de modelos liberados da empresa não derruba o agente da plataforma", async () => {
    const { chamadas } = await chamar({
      model: "claude-sonnet-5",
      llmOverride: { provider: "anthropic", credentialId: null },
      enabledModels: ["claude-sonnet-5"],
    });
    expect(chamadas.map((c) => c.modelId)).toEqual([HAIKU]);
  });
});

describe("a reserva de modelo da versão (#4600) paga pela plataforma", () => {
  it("o principal na chave da empresa cai por cota e a reserva, que a plataforma paga, roda no Haiku", async () => {
    const { r, chamadas, insercoes } = await chamar({
      model: "claude-sonnet-5",
      llmOverride: {
        provider: "anthropic",
        credentialId: CREDENCIAL_DA_EMPRESA,
        reservaDeModelo: { provider: "openai", model: "gpt-6" },
      },
      empresaTemChave: ["anthropic"],
      falhaNoModelo: "claude-sonnet-5",
    });
    expect(chamadas.map((c) => `${c.provider}/${c.modelId}`)).toEqual([
      "anthropic/claude-sonnet-5",
      `anthropic/${HAIKU}`,
    ]);
    expect(chamadas[1]!.chave).toBe("chave-anthropic-da-instalacao");
    expect(r.model).toBe(HAIKU);
    expect(r.origem).toBe("reserva_do_modelo");
    // Duas linhas: a falha do principal (cliente) e a reserva (plataforma, Haiku).
    expect(linhaGravada(insercoes.slice(-1))).toMatchObject({ model: HAIKU, origem_da_chave: "plataforma" });
  });

  it("o principal já no Haiku da plataforma: a reserva da plataforma seria o mesmo modelo, e o erro original sobe", async () => {
    const { chamadas } = await chamar({
      model: "claude-sonnet-5",
      llmOverride: {
        provider: "anthropic",
        credentialId: null,
        reservaDeModelo: { provider: "openai", model: "gpt-6" },
      },
      falhaNoModelo: HAIKU,
    }).catch((e: unknown) => ({ chamadas: null, erro: e }));
    expect(chamadas).toBeNull();
  });

  it("a reserva na chave da empresa segue livre", async () => {
    const { chamadas } = await chamar({
      model: "claude-sonnet-5",
      llmOverride: {
        provider: "anthropic",
        credentialId: CREDENCIAL_DA_EMPRESA,
        reservaDeModelo: { provider: "openai", model: "gpt-6" },
      },
      empresaTemChave: ["anthropic", "openai"],
      falhaNoModelo: "claude-sonnet-5",
    });
    expect(chamadas.map((c) => `${c.provider}/${c.modelId}`)).toEqual([
      "anthropic/claude-sonnet-5",
      "openai/gpt-6",
    ]);
  });
});

describe("o que NÃO muda", () => {
  it("chave própria da empresa: o modelo escolhido roda, e a linha é 'cliente'", async () => {
    const { chamadas, insercoes } = await chamar({
      model: "claude-sonnet-5",
      llmOverride: { provider: "anthropic", credentialId: CREDENCIAL_DA_EMPRESA },
      empresaTemChave: true,
    });
    expect(chamadas).toEqual([{ provider: "anthropic", modelId: "claude-sonnet-5", chave: "chave-da-empresa" }]);
    expect(linhaGravada(insercoes)).toMatchObject({ model: "claude-sonnet-5", origem_da_chave: "cliente" });
  });

  it("sem credencial escolhida mas com chave da empresa no provedor: é a empresa que paga, escolha livre", async () => {
    const { chamadas } = await chamar({
      model: "claude-sonnet-5",
      llmOverride: { provider: "anthropic", credentialId: null },
      empresaTemChave: true,
    });
    expect(chamadas.map((c) => c.modelId)).toEqual(["claude-sonnet-5"]);
  });

  it("o roteador de intenção (provedor próprio, sem a credencial do agente) segue a escolha dele", async () => {
    const { chamadas } = await chamar({
      purpose: "intent_router",
      model: "claude-sonnet-5",
      llmOverride: { provider: "anthropic" },
    });
    expect(chamadas.map((c) => c.modelId)).toEqual(["claude-sonnet-5"]);
  });

  it("chamada sem agente (sem o override da versão) segue o padrão de sempre", async () => {
    const { chamadas } = await chamar({ purpose: "compaction", model: "claude-sonnet-5" });
    expect(chamadas.map((c) => c.modelId)).toEqual(["claude-sonnet-5"]);
  });

  it("instalação sem chave da Anthropic: o agente na chave da OpenAI da instalação segue como estava", async () => {
    const { chamadas } = await chamar({
      model: "gpt-6",
      llmOverride: { provider: "openai", credentialId: null },
      cfg: { openaiApiKey: "chave-openai-da-instalacao", cacheTtl: "1h" },
    });
    expect(chamadas).toEqual([{ provider: "openai", modelId: "gpt-6", chave: "chave-openai-da-instalacao" }]);
  });
});
