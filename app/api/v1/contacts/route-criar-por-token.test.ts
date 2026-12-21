/**
 * POST /api/v1/contacts — criar contato pela SESSÃO (como sempre) e por TOKEN
 * com `contacts:write` (21/12/2026).
 *
 * O que a suíte prova:
 *  - sessão: o mesmo gate (`requireRole("agent")`), client de cookie, papel no ator;
 *  - token com `contacts:write`: 201, organização da LINHA DO TOKEN (nunca do corpo),
 *    client admin, ator do token (é ele que assina o audit), teto de escrita contado;
 *  - token sem o escopo: 403 `forbidden_role`, nada criado;
 *  - telefone/documento repetido: 409 `contact_exists` com o id do existente;
 *  - `Idempotency-Key`: UUID obrigatório, recibo reaproveitado sem criar de novo.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/types";

vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: vi.fn(async () => null) }));
vi.mock("@/lib/auth/require-role", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ sessao: true })) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({ admin: true })) }));
vi.mock("@/lib/ai/dispatcher/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true })),
}));
vi.mock("@/lib/cobranca/trava-do-plano", () => ({ recusaForaDoPlano: vi.fn(async () => null) }));
vi.mock("@/lib/legal/perfil-do-pais", async () => {
  const actual = await vi.importActual<typeof import("@/lib/legal/perfil-do-pais")>(
    "@/lib/legal/perfil-do-pais",
  );
  return { ...actual, perfilDaOrganizacao: vi.fn(async () => actual.perfilDoPais("BR")) };
});
vi.mock("@/lib/api/idempotency", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/idempotency")>("@/lib/api/idempotency");
  return { ...actual, comIdempotencia: vi.fn() };
});
vi.mock("./_handler", () => ({
  listContactsHandler: vi.fn(),
  createContactHandler: vi.fn(async () => ({
    contact: { id: "contato-novo" },
    action: "created",
    conversa: { aberta: false, motivo: "sem_sessao" },
  })),
}));
vi.mock("@/lib/mcp/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/mcp/auth")>("@/lib/mcp/auth");
  return { ...actual, validateBearerToken: vi.fn() };
});

const { validateBearerToken } = await import("@/lib/mcp/auth");
const { requireRole } = await import("@/lib/auth/require-role");
const { checkRateLimit } = await import("@/lib/ai/dispatcher/rate-limit");
const { comIdempotencia } = await import("@/lib/api/idempotency");
const { createContactHandler } = await import("./_handler");

const ORG_DO_TOKEN = "22222222-2222-4222-8222-222222222222";
const OUTRA_ORG = "33333333-3333-4333-8333-333333333333";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const TOKEN_ID = "44444444-4444-4444-8444-444444444444";
const CHAVE = "55555555-5555-4555-8555-555555555555";

function tokenOk(scopes: string[], role = "agent") {
  vi.mocked(validateBearerToken).mockResolvedValue({
    organizationId: ORG_DO_TOKEN,
    role: role as never,
    actor: { type: "api_token", id: TOKEN_ID, role: role as never },
    apiTokenId: TOKEN_ID,
    scopes,
  } as never);
}

function sessaoDeAgente() {
  vi.mocked(requireRole).mockResolvedValue({
    ok: true,
    user: {
      id: USER_ID,
      email: "agente@example.test",
      full_name: null,
      avatar_url: null,
      is_platform_admin: false,
      idioma: "pt-BR" as const,
      organizations: [{ organization_id: ORG_DO_TOKEN, organization_name: "Org", role: "agent" }],
    },
    org: { orgId: ORG_DO_TOKEN, name: "Org", role: "agent" },
  });
}

async function postar(corpo: Record<string, unknown>, headers: Record<string, string> = {}) {
  const { POST } = await import("./route");
  const res = await POST(
    new NextRequest("http://localhost/api/v1/contacts", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(corpo),
    }),
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const BEARER = { authorization: "Bearer dsk_abc_def" };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/v1/contacts — sessão (inalterada)", () => {
  it("agente logado cria: 201, client de cookie, ator user com o papel", async () => {
    sessaoDeAgente();
    const { status } = await postar({ name: "Ana", phone_number: "+5511999998888" });

    expect(status).toBe(201);
    expect(requireRole).toHaveBeenCalledWith("agent", expect.objectContaining({ resource: "contacts" }));
    expect(validateBearerToken).not.toHaveBeenCalled();
    const [cliente, ctx] = vi.mocked(createContactHandler).mock.calls[0]!;
    expect(cliente).toEqual({ sessao: true });
    expect(ctx).toMatchObject({
      organization_id: ORG_DO_TOKEN,
      actor: { type: "user", id: USER_ID, role: "agent" },
    });
    // Sessão não conta no teto de escrita do token.
    expect(checkRateLimit).not.toHaveBeenCalled();
  });
});

describe("POST /api/v1/contacts — token", () => {
  it("com contacts:write → 201; org do TOKEN (não do corpo), client admin, ator do token", async () => {
    tokenOk(["mcp:read", "contacts:write"]);
    const { status, body } = await postar({
      name: "TESTE",
      phone_number: "+5511999998888",
      organization_id: OUTRA_ORG,
    }, BEARER);

    expect(status).toBe(201);
    expect((body.data as { contact: { id: string } }).contact.id).toBe("contato-novo");
    expect(requireRole).not.toHaveBeenCalled();
    const [cliente, ctx, input] = vi.mocked(createContactHandler).mock.calls[0]!;
    expect(cliente).toEqual({ admin: true });
    expect(ctx).toMatchObject({
      organization_id: ORG_DO_TOKEN,
      actor: { type: "api_token", id: TOKEN_ID },
      via: "token",
    });
    expect(input).not.toHaveProperty("organization_id");
    expect(checkRateLimit).toHaveBeenCalledWith(`contacts:tok:${TOKEN_ID}`, expect.any(Number), expect.any(Number));
  });

  it("SEM contacts:write (só mcp:write) → 403 forbidden_role, nada criado", async () => {
    tokenOk(["mcp:read", "mcp:write"]);
    const { status, body } = await postar({ name: "TESTE" }, BEARER);

    expect(status).toBe(403);
    expect((body.error as { code: string }).code).toBe("forbidden_role");
    expect((body.error as { message: string }).message).toContain("contacts:write");
    expect(createContactHandler).not.toHaveBeenCalled();
  });

  it("papel viewer, mesmo com o escopo → 403, nada criado", async () => {
    tokenOk(["contacts:write"], "viewer");
    const { status } = await postar({ name: "TESTE" }, BEARER);

    expect(status).toBe(403);
    expect(createContactHandler).not.toHaveBeenCalled();
  });

  it("telefone já de outro contato → 409 contact_exists com o id do existente", async () => {
    tokenOk(["contacts:write"]);
    vi.mocked(createContactHandler).mockRejectedValueOnce(
      new ApiError(409, "contact_exists", { contact_id: "contato-antigo" }, "req", "Já existe um contato com este telefone."),
    );
    const { status, body } = await postar({ name: "TESTE", phone_number: "+5511999998888" }, BEARER);

    expect(status).toBe(409);
    expect(body.error).toMatchObject({
      code: "contact_exists",
      details: { contact_id: "contato-antigo" },
    });
  });

  it("documento inválido pela régua do país → 422, nada criado", async () => {
    tokenOk(["contacts:write"]);
    const { status } = await postar({ name: "TESTE", cpf: "123.456.789-00" }, BEARER);

    expect(status).toBe(422);
    expect(createContactHandler).not.toHaveBeenCalled();
  });

  it("Idempotency-Key que não é UUID → 400, nada criado", async () => {
    tokenOk(["contacts:write"]);
    const { status } = await postar({ name: "TESTE" }, { ...BEARER, "Idempotency-Key": "abc" });

    expect(status).toBe(400);
    expect(createContactHandler).not.toHaveBeenCalled();
  });

  it("Idempotency-Key repetida → devolve o recibo (201) sem criar de novo", async () => {
    tokenOk(["contacts:write"]);
    vi.mocked(comIdempotencia).mockResolvedValueOnce({
      tipo: "replay",
      resposta: { contact: { id: "contato-novo" }, action: "created", conversa: { aberta: false } },
      status: 201,
    } as never);
    const { status, body } = await postar({ name: "TESTE" }, { ...BEARER, "Idempotency-Key": CHAVE });

    expect(status).toBe(201);
    expect((body.data as { contact: { id: string } }).contact.id).toBe("contato-novo");
    expect(createContactHandler).not.toHaveBeenCalled();
    expect(vi.mocked(comIdempotencia).mock.calls[0]?.[0]).toMatchObject({
      organizationId: ORG_DO_TOKEN,
      endpoint: "/api/v1/contacts",
      chave: CHAVE,
    });
  });
});
