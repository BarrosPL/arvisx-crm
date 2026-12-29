/**
 * PATCH /api/v1/contacts/{id} — trocar o TELEFONE PRINCIPAL por TOKEN `dsk_`
 * (28/12/2026).
 *
 * POR QUE ESTA SUÍTE EXISTE: a rota aceita token desde a Spec 33 (R1/R2), mas
 * nenhum teste provava o caminho do token para `phone_number` — e um agente de
 * pós-venda tratava "trocar o telefone principal" como lacuna do CRM (a
 * ferramenta MCP `crm_update_contact` só grava `secondary_phone`). Esta é a
 * porta REST para isso.
 *
 * O que a suíte prova:
 *  - token com `mcp:write` e papel `agent`: 200, o handler recebe o telefone e a
 *    organização da LINHA DO TOKEN (nunca do corpo), com o token como ator;
 *  - telefone fora da régua do país: 422 sem chamar o handler;
 *  - token só de leitura: 403 sem chamar o handler;
 *  - conflito do handler (o número já é de outro contato): o 409 chega intacto.
 *
 * ─── SABOTAGEM (o que faz este arquivo ficar vermelho) ─────────────────────
 * - Passar `organization_id` do corpo ao handler: o caso "organização do token" cai.
 * - Trocar `scope: "mcp:write"` por `"mcp:read"` no PATCH: o caso "só leitura" cai.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/types";

vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: vi.fn(async () => null) }));
vi.mock("@/lib/auth/require-role", () => ({ requireRole: vi.fn(), orgAtivaDaApi: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ loadAuthUser: vi.fn(async () => null) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ sessao: true })) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({ admin: true })) }));
vi.mock("@/lib/ai/dispatcher/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true })),
}));
vi.mock("@/lib/cobranca/trava-do-plano", () => ({ recusaForaDoPlano: vi.fn(async () => null) }));
// A guarda por endereço (`lib/api/recurso-pessoal.ts`) tem os testes dela; aqui a linha não é pessoal.
vi.mock("@/lib/api/recurso-pessoal", () => ({ recusaDeRecursoPessoal: vi.fn(async () => null) }));
vi.mock("@/lib/legal/perfil-do-pais", async () => {
  const actual = await vi.importActual<typeof import("@/lib/legal/perfil-do-pais")>(
    "@/lib/legal/perfil-do-pais",
  );
  return { ...actual, perfilDaOrganizacao: vi.fn(async () => actual.perfilDoPais("BR")) };
});
vi.mock("@/lib/mcp/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/mcp/auth")>("@/lib/mcp/auth");
  return { ...actual, validateBearerToken: vi.fn() };
});
vi.mock("../_handler", () => ({
  getContactHandler: vi.fn(),
  patchContactHandler: vi.fn(),
  deleteContactHandler: vi.fn(),
}));

const { validateBearerToken } = await import("@/lib/mcp/auth");
const { patchContactHandler } = await import("../_handler");
const { PATCH } = await import("./route");

const ORG_DO_TOKEN = "22222222-2222-4222-8222-222222222222";
const OUTRA_ORG = "33333333-3333-4333-8333-333333333333";
const TOKEN_ID = "44444444-4444-4444-8444-444444444444";
const CONTATO = "66666666-6666-4666-8666-666666666666";
const NOVO = "+5511912345678";

function token(scopes: string[], role = "agent") {
  vi.mocked(validateBearerToken).mockResolvedValue({
    organizationId: ORG_DO_TOKEN,
    role: role as never,
    actor: { type: "api_token", id: TOKEN_ID, role: role as never },
    apiTokenId: TOKEN_ID,
    scopes,
  } as never);
}

function patch(corpo: unknown) {
  return PATCH(
    new NextRequest(`http://localhost/api/v1/contacts/${CONTATO}`, {
      method: "PATCH",
      headers: { authorization: "Bearer dsk_teste", "content-type": "application/json" },
      body: JSON.stringify(corpo),
    }),
    { params: Promise.resolve({ id: CONTATO }) },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(patchContactHandler).mockResolvedValue({
    id: CONTATO,
    organization_id: ORG_DO_TOKEN,
    phone_number: NOVO,
  } as never);
});

describe("PATCH /api/v1/contacts/{id} por token — telefone principal", () => {
  it("troca o principal com a organização do token e o token como ator", async () => {
    token(["mcp:read", "mcp:write"]);
    const res = await patch({ phone_number: NOVO, organization_id: OUTRA_ORG });

    expect(res.status).toBe(200);
    const corpo = (await res.json()) as { data: { phone_number: string } };
    expect(corpo.data.phone_number).toBe(NOVO);

    expect(patchContactHandler).toHaveBeenCalledTimes(1);
    const [, ctx, id, input] = vi.mocked(patchContactHandler).mock.calls[0]!;
    expect(ctx.organization_id).toBe(ORG_DO_TOKEN);
    expect(ctx.actor).toMatchObject({ type: "api_token", id: TOKEN_ID });
    expect(id).toBe(CONTATO);
    expect((input as { phone_number?: string }).phone_number).toBe(NOVO);
    expect(input).not.toHaveProperty("organization_id");
  });

  it("telefone inválido é 422 sem chamar o handler", async () => {
    token(["mcp:write"]);
    const res = await patch({ phone_number: "abc" });
    expect(res.status).toBe(422);
    expect(patchContactHandler).not.toHaveBeenCalled();
  });

  it("token só de leitura é recusado sem gravar", async () => {
    token(["mcp:read"]);
    const res = await patch({ phone_number: NOVO });
    expect(res.status).toBe(403);
    expect(patchContactHandler).not.toHaveBeenCalled();
  });

  it("número que já é de outro contato chega como 409", async () => {
    token(["mcp:write"]);
    vi.mocked(patchContactHandler).mockRejectedValueOnce(
      new ApiError(409, "contact_exists", undefined, "req", "Telefone já é de outro contato."),
    );
    const res = await patch({ phone_number: NOVO });
    expect(res.status).toBe(409);
    const corpo = (await res.json()) as { error: { code: string } };
    expect(corpo.error.code).toBe("contact_exists");
  });
});
