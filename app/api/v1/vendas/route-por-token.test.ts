// @vitest-environment node
/**
 * /api/v1/vendas com `Authorization: Bearer dsk_…` (decisão do dono, 29/12/2026).
 *
 * O que se prova aqui, pelo `resolveAuthDual` de verdade (só `validateBearerToken`
 * é trocado, como nas outras rotas por token):
 *  1. o token registra a venda com a organização da LINHA DO TOKEN (a do corpo é
 *     ignorada), `created_by` nulo, a moeda da organização lida no banco e o
 *     token como ator do audit (`actorApiTokenId`);
 *  2. sem token válido: 401; sem `mcp:write` ou com papel `viewer`: 403, nada gravado;
 *  3. negócio ou contato de OUTRA organização: 404, nada gravado;
 *  4. `Idempotency-Key`: o recibo é da organização do token e o reenvio não grava de novo;
 *  5. o teto de escrita do token é contado (429 sem gravar);
 *  6. GET lista só a organização do token, com `mcp:read`;
 *  7. a porta do proxy existe para o caminho.
 *
 * O ramo do token NUNCA toca na sessão: `createClient` e `requireRole` lançam.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { checkRateLimit } from "@/lib/ai/dispatcher/rate-limit";
import { comIdempotencia } from "@/lib/api/idempotency";
import { audit } from "@/lib/audit";
import { isPublicPath } from "@/lib/auth/public-paths";
import { requireRole } from "@/lib/auth/require-role";
import type { Role } from "@/lib/auth/types";
import { McpAuthError, validateBearerToken } from "@/lib/mcp/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { GET, POST } from "./route";

const { SESSAO_NO_TOKEN } = vi.hoisted(() => ({ SESSAO_NO_TOKEN: "sessão usada no ramo do token" }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => {
    throw new Error(SESSAO_NO_TOKEN);
  }),
}));
vi.mock("@/lib/auth/require-role", () => ({
  requireRole: vi.fn(() => {
    throw new Error(SESSAO_NO_TOKEN);
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/mcp/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/mcp/auth")>("@/lib/mcp/auth");
  return { ...actual, validateBearerToken: vi.fn() };
});
vi.mock("@/lib/ai/dispatcher/rate-limit", () => ({ checkRateLimit: vi.fn() }));
vi.mock("@/lib/cobranca/trava-do-plano", () => ({ recusaForaDoPlano: vi.fn(async () => null) }));
vi.mock("@/lib/impersonate/support", () => ({
  requireSupportWrite: vi.fn(async () => null),
  supportCallbackWriteAllowed: vi.fn(async () => true),
}));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => undefined) }));
vi.mock("@/lib/api/idempotency", async (original) => ({
  ...(await original<typeof import("@/lib/api/idempotency")>()),
  comIdempotencia: vi.fn(),
}));

const ORG = "11111111-1111-4111-8111-111111111111";
const OUTRA_ORG = "99999999-9999-4999-8999-999999999999";
const LEAD = "22222222-2222-4222-8222-222222222222";
const LEAD_DE_FORA = "66666666-6666-4666-8666-666666666666";
const LEAD_EM_REAL = "77777777-7777-4777-8777-777777777777";
const CONTATO = "33333333-3333-4333-8333-333333333333";
const CONTATO_DE_FORA = "44444444-4444-4444-8444-444444444444";
const TOKEN = "a0a0a0a0-0000-4000-8000-0000000000a1";
const CHAVE = "c0c0c0c0-0000-4000-8000-0000000000c1";

const BEARER = { authorization: ["Bearer", "dsk_teste"].join(" ") };

type Linha = Record<string, unknown>;

/** PostgREST em memória: aplica `eq`, guarda inserts e os filtros de cada leitura. */
function banco(tabelas: Record<string, Linha[]>) {
  const inserts: Array<{ tabela: string; linha: Linha }> = [];
  const leituras: Array<{ tabela: string; filtros: Array<[string, unknown]> }> = [];
  function from(tabela: string) {
    const filtros: Array<[string, unknown]> = [];
    const listas: Array<[string, unknown[]]> = [];
    leituras.push({ tabela, filtros });
    let inserida: Linha | null = null;
    const casa = () =>
      (tabelas[tabela] ?? []).filter(
        (l) =>
          filtros.every(([c, v]) => l[c] === v) && listas.every(([c, vs]) => vs.includes(l[c])),
      );
    const q: Record<string, unknown> = {
      select: () => q,
      eq(c: string, v: unknown) {
        filtros.push([c, v]);
        return q;
      },
      order: () => q,
      limit: () => q,
      // `.in` da régua do contato pessoal (`semLinhasPessoais`).
      in(c: string, vs: unknown[]) {
        listas.push([c, vs]);
        return q;
      },
      // A lista lê paginada (`lerPaginado`): devolve a página inteira e a contagem.
      range: async (de: number, ate: number) => {
        const todas = casa();
        return { data: todas.slice(de, ate + 1), error: null, count: todas.length };
      },
      insert(linha: Linha) {
        inserida = { id: "venda-nova", created_at: "2026-12-29T00:00:00Z", ...linha };
        inserts.push({ tabela, linha });
        return q;
      },
      maybeSingle: async () => ({ data: casa()[0] ?? null, error: null }),
      single: async () => ({ data: inserida, error: null }),
      then(ok: (v: unknown) => unknown) {
        return Promise.resolve({ data: casa(), error: null }).then(ok);
      },
    };
    return q;
  }
  return { cliente: { from: vi.fn(from) }, inserts, leituras };
}

/** O negócio e o contato da venda são pessoais? (régua do contato pessoal) */
const estado = { leadPessoal: false };

const VENDAS = [
  { id: "v-org", organization_id: ORG, lead_id: LEAD, valor_cents: 100 },
  { id: "v-outra", organization_id: OUTRA_ORG, lead_id: LEAD, valor_cents: 999 },
];

function montar() {
  const admin = banco({
    organizations: [
      { id: ORG, currency: "eur" },
      { id: OUTRA_ORG, currency: "brl" },
    ],
    crm_leads: [
      {
        id: LEAD,
        organization_id: ORG,
        contact_id: CONTATO,
        currency: null,
        contato_pessoal: estado.leadPessoal,
      },
      { id: LEAD_DE_FORA, organization_id: OUTRA_ORG, contact_id: CONTATO_DE_FORA, currency: null },
      { id: LEAD_EM_REAL, organization_id: ORG, contact_id: CONTATO, currency: "BRL", contato_pessoal: false },
    ],
    contacts: [
      { id: CONTATO, organization_id: ORG, is_personal: estado.leadPessoal },
      { id: CONTATO_DE_FORA, organization_id: OUTRA_ORG },
    ],
    vendas_registradas: VENDAS,
  });
  vi.mocked(createAdminClient).mockReturnValue(admin.cliente as never);
  return admin;
}

function tokenDe(opcoes: { role?: Role; scopes?: string[] } = {}): void {
  const role = opcoes.role ?? "agent";
  vi.mocked(validateBearerToken).mockResolvedValue({
    organizationId: ORG,
    role,
    actor: { type: "api_token", id: TOKEN, role },
    apiTokenId: TOKEN,
    scopes: opcoes.scopes ?? ["mcp:read", "mcp:write"],
  } as never);
}

function postar(corpo: unknown, headers: Record<string, string> = BEARER) {
  return POST(
    new NextRequest("http://localhost/api/v1/vendas", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(corpo),
    }),
  );
}

beforeEach(() => {
  estado.leadPessoal = false;
  vi.clearAllMocks();
  vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, count: 1, limit: 30, window_sec: 60 } as never);
});

describe("POST /api/v1/vendas — token de integração", () => {
  it("registra com a organização do TOKEN, moeda da organização, created_by nulo e o token no audit", async () => {
    tokenDe();
    const admin = montar();

    const res = await postar({
      lead_id: LEAD,
      valor_cents: 18_000,
      data: "2026-12-20",
      tags: ["Pós-venda"],
      organization_id: OUTRA_ORG,
    });

    expect(res.status, await res.clone().text()).toBe(201);
    expect(admin.inserts).toHaveLength(1);
    expect(admin.inserts[0]!.linha).toMatchObject({
      organization_id: ORG,
      lead_id: LEAD,
      contact_id: CONTATO,
      valor_cents: 18_000,
      currency: "EUR",
      created_by: null,
    });
    expect(vi.mocked(audit)).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "venda.registrada",
        organizationId: ORG,
        actorUserId: null,
        actorApiTokenId: TOKEN,
      }),
    );
    // O negócio foi conferido com a organização do token, à mão (admin client).
    const leituraDoNegocio = admin.leituras.find((l) => l.tabela === "crm_leads");
    expect(leituraDoNegocio?.filtros).toContainEqual(["organization_id", ORG]);
    expect(createClient).not.toHaveBeenCalled();
    expect(requireRole).not.toHaveBeenCalled();
  });

  it("a moeda do pedido vence a do negócio: contrato em euro num card em real", async () => {
    tokenDe();
    const admin = montar();

    const res = await postar({ lead_id: LEAD_EM_REAL, valor_cents: 70_000, data: "2026-12-25", currency: "eur" });

    expect(res.status, await res.clone().text()).toBe(201);
    expect(admin.inserts[0]!.linha).toMatchObject({ lead_id: LEAD_EM_REAL, valor_cents: 70_000, currency: "EUR" });
  });

  it("sem moeda no pedido, a do negócio continua valendo", async () => {
    tokenDe();
    const admin = montar();

    const res = await postar({ lead_id: LEAD_EM_REAL, valor_cents: 70_000, data: "2026-12-25" });

    expect(res.status, await res.clone().text()).toBe(201);
    expect(admin.inserts[0]!.linha).toMatchObject({ currency: "BRL" });
  });

  it("moeda que o produto não serve: 422 e nada gravado", async () => {
    tokenDe();
    const admin = montar();

    const res = await postar({ lead_id: LEAD, valor_cents: 100, data: "2026-12-20", currency: "XYZ" });

    expect(res.status).toBe(422);
    expect(admin.inserts).toHaveLength(0);
  });

  it("token inválido: 401 e nada gravado", async () => {
    vi.mocked(validateBearerToken).mockRejectedValue(new McpAuthError(-32001, 401, "Invalid token."));
    const admin = montar();

    const res = await postar({ lead_id: LEAD, valor_cents: 100, data: "2026-12-20" });

    expect(res.status).toBe(401);
    expect(admin.inserts).toHaveLength(0);
  });

  it("token só de leitura (sem mcp:write): 403 e nada gravado", async () => {
    tokenDe({ scopes: ["mcp:read"] });
    const admin = montar();

    const res = await postar({ lead_id: LEAD, valor_cents: 100, data: "2026-12-20" });

    expect(res.status).toBe(403);
    expect(admin.inserts).toHaveLength(0);
  });

  it("token com papel viewer: 403 e nada gravado", async () => {
    tokenDe({ role: "viewer" });
    const admin = montar();

    const res = await postar({ lead_id: LEAD, valor_cents: 100, data: "2026-12-20" });

    expect(res.status).toBe(403);
    expect(admin.inserts).toHaveLength(0);
  });

  it("negócio de OUTRA organização: 404 e nada gravado", async () => {
    tokenDe();
    const admin = montar();

    const res = await postar({ lead_id: LEAD_DE_FORA, valor_cents: 100, data: "2026-12-20" });

    expect(res.status).toBe(404);
    expect(admin.inserts).toHaveLength(0);
  });

  it("contato de OUTRA organização: 404 e nada gravado", async () => {
    tokenDe();
    const admin = montar();

    const res = await postar({ contact_id: CONTATO_DE_FORA, valor_cents: 100, data: "2026-12-20" });

    expect(res.status).toBe(404);
    expect(admin.inserts).toHaveLength(0);
  });

  it("Idempotency-Key: o recibo é da organização do token, no admin client", async () => {
    tokenDe();
    const admin = montar();
    vi.mocked(comIdempotencia).mockImplementation(async (entrada) => {
      const { resposta, status } = await entrada.executar();
      return { tipo: "executou", resposta, status } as never;
    });

    const res = await postar(
      { lead_id: LEAD, valor_cents: 100, data: "2026-12-20" },
      { ...BEARER, "Idempotency-Key": CHAVE },
    );

    expect(res.status).toBe(201);
    expect(admin.inserts).toHaveLength(1);
    expect(vi.mocked(comIdempotencia)).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: ORG, chave: CHAVE, endpoint: "POST /api/v1/vendas" }),
    );
    // Desde a 1.179 o recibo é sempre do admin client, dentro de `comIdempotencia`: a rota não o passa.
    expect(vi.mocked(comIdempotencia).mock.calls[0]![0]).not.toHaveProperty("db");
  });

  it("reenvio da mesma chave devolve a venda já gravada, sem novo INSERT", async () => {
    tokenDe();
    const admin = montar();
    vi.mocked(comIdempotencia).mockResolvedValue({
      tipo: "replay",
      resposta: { id: "venda-ja-gravada" },
      status: 201,
    } as never);

    const res = await postar(
      { lead_id: LEAD, valor_cents: 100, data: "2026-12-20" },
      { ...BEARER, "Idempotency-Key": CHAVE },
    );

    expect(res.status).toBe(201);
    expect(((await res.json()) as { data: { id: string } }).data.id).toBe("venda-ja-gravada");
    expect(admin.inserts).toHaveLength(0);
    expect(vi.mocked(audit)).not.toHaveBeenCalled();
  });

  it("mesma chave com outro conteúdo: 409", async () => {
    tokenDe();
    montar();
    vi.mocked(comIdempotencia).mockResolvedValue({ tipo: "conflito" } as never);

    const res = await postar(
      { lead_id: LEAD, valor_cents: 100, data: "2026-12-20" },
      { ...BEARER, "Idempotency-Key": CHAVE },
    );

    expect(res.status).toBe(409);
  });

  it("teto de escrita do token estourado: 429 e nada gravado", async () => {
    tokenDe();
    const admin = montar();
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: false, count: 31, limit: 30, window_sec: 60 } as never);

    const res = await postar({ lead_id: LEAD, valor_cents: 100, data: "2026-12-20" });

    expect(res.status).toBe(429);
    expect(admin.inserts).toHaveLength(0);
  });
});

describe("GET /api/v1/vendas — token de integração", () => {
  it("lista só a organização do token", async () => {
    tokenDe({ scopes: ["mcp:read"] });
    const admin = montar();

    const res = await GET(
      new NextRequest(`http://localhost/api/v1/vendas?lead_id=${LEAD}`, { headers: BEARER }),
    );

    expect(res.status).toBe(200);
    const corpo = (await res.json()) as { data: Array<{ id: string }> };
    expect(corpo.data.map((v) => v.id)).toEqual(["v-org"]);
    const leitura = admin.leituras.find((l) => l.tabela === "vendas_registradas");
    expect(leitura?.filtros).toContainEqual(["organization_id", ORG]);
  });

  it("venda de contato pessoal não sai para o token (token não é pessoa)", async () => {
    tokenDe({ scopes: ["mcp:read"] });
    estado.leadPessoal = true;
    montar();

    const res = await GET(
      new NextRequest(`http://localhost/api/v1/vendas?lead_id=${LEAD}`, { headers: BEARER }),
    );

    expect(res.status).toBe(200);
    expect(((await res.json()) as { data: unknown[] }).data).toEqual([]);
  });

  it("token sem mcp:read: 403", async () => {
    tokenDe({ scopes: [] });
    montar();

    const res = await GET(
      new NextRequest(`http://localhost/api/v1/vendas?lead_id=${LEAD}`, { headers: BEARER }),
    );

    expect(res.status).toBe(403);
  });
});

describe("porta do proxy", () => {
  it("/api/v1/vendas e /api/v1/vendas/<uuid> deixam o Bearer chegar à rota", () => {
    expect(isPublicPath("/api/v1/vendas")).toBe(true);
    expect(isPublicPath(`/api/v1/vendas/${LEAD}`)).toBe(true);
  });

  it("sub-caminho que não é id não ganha carona", () => {
    expect(isPublicPath("/api/v1/vendas/resumo")).toBe(false);
    expect(isPublicPath(`/api/v1/vendas/${LEAD}/outra`)).toBe(false);
  });
});
