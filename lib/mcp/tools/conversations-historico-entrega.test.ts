/**
 * ArvisX — O HISTÓRICO PELO MCP DIZ SE A MENSAGEM CHEGOU.
 *
 * ═══ O que este arquivo prende ═══
 *
 *   1. Cada mensagem de `crm_get_conversation_history` traz `status`,
 *      `delivered_at`, `read_at` e `error_code` — as colunas que o handler já
 *      lia (`MSG_COLS`) e a projeção jogava fora. É o que o agente externo
 *      precisa para conferir a entrega de um template sem a chave de serviço.
 *   2. Mensagem ainda sem confirmação do canal sai com os três campos NULOS,
 *      nunca ausentes (o leitor não precisa distinguir "campo novo" de "vazio").
 *   3. Compatível: os campos de antes continuam com o mesmo nome e valor.
 *   4. A descrição da ferramenta anuncia os campos (sem ela o modelo não sabe
 *      que pode conferir a entrega pelo histórico).
 *
 * O dublê é o MESMO de `conversations-historico-autor.test.ts`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const createSignedUrl = vi.fn();
const membrosDaOrg = vi.fn();
const getUserById = vi.fn();

/**
 * Dublê do admin client. Os contadores são o critério de "sem N+1".
 *
 * `rpc("fn_nomes_dos_membros")` reproduz a REGRA DA FUNÇÃO (migration 9314), que
 * é por onde `nomesDosAtendentesCom` lê desde o #4336: só id com vínculo com a
 * organização pedida ganha linha, com o `full_name` de quem tem. É a consulta de
 * vínculo e a de nome numa só — por isso conta em `consultas.vinculo`.
 *
 * O GoTrue Admin API continua no dublê de propósito: é o caminho ANTIGO (uma
 * requisição por autor), e `consultas.nomes` tem de ficar em zero.
 */
const consultas = { vinculo: 0, nomes: 0, storage: 0 };
let membros: Record<string, string[]> = {};
const NOMES: Record<string, string> = {};

function adminFalso() {
  return {
    from: (tabela: string) => {
      if (tabela !== "user_organizations") throw new Error(`tabela inesperada: ${tabela}`);
      return {
        select: () => ({
          eq: (_coluna: string, orgId: string) => ({
            in: async (_c: string, ids: string[]) => {
              consultas.vinculo += 1;
              membrosDaOrg(orgId, ids);
              return {
                data: ids
                  .filter((id) => (membros[orgId] ?? []).includes(id))
                  .map((user_id) => ({ user_id })),
                error: null,
              };
            },
          }),
        }),
      };
    },
    rpc: async (funcao: string, args: { p_org: string; p_ids: string[] }) => {
      if (funcao !== "fn_nomes_dos_membros") throw new Error(`função inesperada: ${funcao}`);
      consultas.vinculo += 1;
      membrosDaOrg(args.p_org, args.p_ids);
      return {
        data: args.p_ids
          .filter((id) => (membros[args.p_org] ?? []).includes(id))
          .map((user_id) => ({ user_id, full_name: NOMES[user_id] ?? null })),
        error: null,
      };
    },
    auth: {
      admin: {
        getUserById: async (id: string) => {
          consultas.nomes += 1;
          getUserById(id);
          if (!NOMES[id]) return { data: { user: null }, error: { message: "sem nome" } };
          return { data: { user: { user_metadata: { full_name: NOMES[id] } } }, error: null };
        },
      },
    },
    storage: {
      from: () => ({
        createSignedUrl: async () => {
          consultas.storage += 1;
          return { data: { signedUrl: "https://s/assinado" }, error: null };
        },
      }),
    },
  };
}

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => adminFalso() }));
vi.mock("@/app/api/v1/messages/_handler", () => ({ listMessagesHandler: vi.fn() }));
vi.mock("@/app/api/v1/conversations/_handler", () => ({
  getConversationHandler: vi.fn(),
  listConversationsHandler: vi.fn(),
}));
vi.mock("@/lib/audit", async () => {
  const real = await vi.importActual<Record<string, unknown>>("@/lib/audit");
  return { ...real, isServiceRoleConfigured: () => true };
});

import { listMessagesHandler } from "@/app/api/v1/messages/_handler";
import type { McpContext } from "@/lib/mcp/types";

import { crmGetConversationHistory } from "./conversations";

const mockedList = vi.mocked(listMessagesHandler);
const CONVERSATION_ID = "55555555-5555-4555-8555-555555555555";
const ORG = "org-do-chamador";

const ctx = {
  organizationId: ORG,
  role: "agent",
  actor: { type: "api_token", id: "tok" },
  apiTokenId: "tok",
  tokenScopes: ["mcp:read"],
  requestId: "req",
  supabase: adminFalso(),
} as unknown as McpContext;

const msg = (o: Record<string, unknown>) => ({
  id: "m",
  direction: "inbound",
  type: "text",
  body: null,
  media_url: null,
  media_mime: null,
  media_size_bytes: null,
  media_storage_path: null,
  media_derived_text: null,
  media_derived_status: null,
  sent_via: "user",
  sent_by_user_id: null,
  sent_at: "2026-11-05T12:00:00Z",
  status: "delivered",
  ...o,
});

async function historico(context: McpContext, mensagens: Record<string, unknown>[], q = {}) {
  mockedList.mockResolvedValue({
    messages: mensagens,
    cursor: null,
    has_more: false,
  } as never);
  return (await crmGetConversationHistory.handler(
    { conversation_id: CONVERSATION_ID, limit: 20, ...q } as never,
    context,
  )) as { messages: Array<Record<string, unknown>>; cursor: unknown; has_more: boolean };
}

beforeEach(() => {
  consultas.vinculo = 0;
  consultas.nomes = 0;
  consultas.storage = 0;
  membrosDaOrg.mockClear();
  getUserById.mockClear();
  createSignedUrl.mockClear();
  mockedList.mockReset();
  membros = { [ORG]: ["u-andreia", "u-thamyres"] };
  for (const k of Object.keys(NOMES)) delete NOMES[k];
  NOMES["u-andreia"] = "Andreia Cristina de Souza";
  NOMES["u-thamyres"] = "Thamyres";
});

describe("ArvisX — entrega da mensagem no histórico MCP", () => {
  it("template entregue e lido: status, delivered_at e read_at saem; error_code nulo", async () => {
    const out = await historico(ctx, [
      msg({
        id: "tpl",
        direction: "outbound",
        sent_via: "ai",
        type: "template",
        status: "read",
        delivered_at: "2026-12-14T12:00:05Z",
        read_at: "2026-12-14T12:03:00Z",
        error_code: null,
      }),
    ]);

    expect(out.messages[0]).toMatchObject({
      id: "tpl",
      status: "read",
      delivered_at: "2026-12-14T12:00:05Z",
      read_at: "2026-12-14T12:03:00Z",
      error_code: null,
    });
  });

  it("template que falhou: status `failed` e o error_code do canal", async () => {
    const out = await historico(ctx, [
      msg({
        id: "falhou",
        direction: "outbound",
        sent_via: "ai",
        status: "failed",
        error_code: "131026",
        error_message: "Message undeliverable",
      }),
    ]);

    expect(out.messages[0]).toMatchObject({
      status: "failed",
      delivered_at: null,
      read_at: null,
      error_code: "131026",
    });
  });

  it("sem confirmação do canal: os três campos vêm NULOS, nunca ausentes", async () => {
    // A linha sem as colunas (dublê antigo, ou leitor que não as pediu) não
    // pode sumir com a chave: o contrato da resposta é fixo.
    const out = await historico(ctx, [msg({ id: "enviada", direction: "outbound", status: "sent" })]);

    for (const campo of ["delivered_at", "read_at", "error_code"]) {
      expect(out.messages[0]).toHaveProperty(campo, null);
    }
    expect(out.messages[0]).toMatchObject({ status: "sent" });
  });

  it("compatível: os campos de antes seguem com o mesmo nome e valor", async () => {
    const out = await historico(ctx, [
      msg({ id: "m1", direction: "inbound", body: "oi", status: "delivered", sent_at: "2026-11-05T12:00:00Z" }),
    ]);

    expect(out.messages[0]).toMatchObject({
      id: "m1",
      direction: "inbound",
      type: "text",
      body: "oi",
      sent_via: "user",
      sent_at: "2026-11-05T12:00:00Z",
      status: "delivered",
      media_status: "none",
    });
  });

  it("a descrição da ferramenta anuncia os campos de entrega", () => {
    for (const campo of ["delivered_at", "read_at", "error_code"]) {
      expect(crmGetConversationHistory.description).toContain(campo);
    }
  });
});
