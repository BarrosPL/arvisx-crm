/**
 * POST/DELETE /api/v1/leads/{id}/contatos-relacionados — ligar e desligar um
 * contato EXISTENTE a um negócio EXISTENTE por TOKEN `dsk_` (28/12/2026).
 *
 * POR QUE ESTA SUÍTE EXISTE: a rota aceita token desde a Spec 33 (R1/R2), e a
 * ferramenta `crm_link_contact_to_lead` usa o mesmo módulo, mas nenhum teste
 * provava o caminho do token — e um agente de pós-venda tratava "ligar contato
 * ao negócio" como lacuna do CRM. O negócio guarda UM contato principal
 * (`crm_leads.contact_id`); titular e familiar entram como participantes
 * (`crm_lead_links`, `target_kind='contact'`), sem tabela nova.
 *
 * O que a suíte prova:
 *  - token com `mcp:write` e papel `agent`: 201, organização da LINHA DO TOKEN
 *    (nunca do corpo), ator do token na trilha (`actorApiTokenId`), teto de
 *    escrita do token contado;
 *  - token só com `mcp:read`: 403, nada gravado;
 *  - token de papel `viewer`: 403, nada gravado;
 *  - recusas nomeadas do módulo viram o status de sempre (404, 409);
 *  - corpo inválido: 422 sem chamar o módulo;
 *  - DELETE pelo `contact_id` na query: desliga com a organização do token;
 *  - a porta do proxy (`isPublicPath`) deixa o Bearer chegar a esta rota e à
 *    ficha do contato (`PATCH /api/v1/contacts/{id}`), só com id em forma de UUID.
 *
 * ─── SABOTAGEM (o que faz este arquivo ficar vermelho) ─────────────────────
 * - Ler a organização do corpo em vez de `authz.organizationId`: o caso
 *   "organização do token" cai.
 * - Trocar `scope: "mcp:write"` por `"mcp:read"` no POST: o caso "só leitura" cai.
 * - Tirar a linha de `operacao.ts` da porta: o caso do proxy cai.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: vi.fn(async () => null) }));
vi.mock("@/lib/auth/require-role", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ loadAuthUser: vi.fn(async () => null) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ sessao: true })) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({ admin: true })) }));
vi.mock("@/lib/ai/dispatcher/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true })),
}));
vi.mock("@/lib/cobranca/trava-do-plano", () => ({ recusaForaDoPlano: vi.fn(async () => null) }));
// A guarda por endereço (`lib/api/recurso-pessoal.ts`) tem os testes dela; aqui a linha não é pessoal.
vi.mock("@/lib/api/recurso-pessoal", () => ({ recusaDeRecursoPessoal: vi.fn(async () => null) }));
// O contato do DELETE não é pessoal (a regra do contato pessoal tem os testes dela em `lib/inbox/`).
vi.mock("@/lib/inbox/contato-e-pessoal", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/inbox/contato-e-pessoal")>()),
  pessoaisEntre: vi.fn(async () => new Set<string>()),
}));
vi.mock("@/lib/mcp/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/mcp/auth")>("@/lib/mcp/auth");
  return { ...actual, validateBearerToken: vi.fn() };
});
vi.mock("@/lib/leads/contatos-relacionados", async () => {
  const actual = await vi.importActual<typeof import("@/lib/leads/contatos-relacionados")>(
    "@/lib/leads/contatos-relacionados",
  );
  return {
    ...actual,
    ligarContatoAoNegocio: vi.fn(),
    desligarContatoDoNegocio: vi.fn(),
    lerContatosRelacionados: vi.fn(async () => []),
  };
});

const { validateBearerToken } = await import("@/lib/mcp/auth");
const { checkRateLimit } = await import("@/lib/ai/dispatcher/rate-limit");
const { ligarContatoAoNegocio, desligarContatoDoNegocio } = await import(
  "@/lib/leads/contatos-relacionados"
);
const { isPublicPath } = await import("@/lib/auth/public-paths");
const { POST, DELETE } = await import("./route");

const ORG_DO_TOKEN = "22222222-2222-4222-8222-222222222222";
const OUTRA_ORG = "33333333-3333-4333-8333-333333333333";
const TOKEN_ID = "44444444-4444-4444-8444-444444444444";
const NEGOCIO = "55555555-5555-4555-8555-555555555555";
const FAMILIAR = "66666666-6666-4666-8666-666666666666";
const URL_ROTA = `http://localhost/api/v1/leads/${NEGOCIO}/contatos-relacionados`;
const PARAMS = { params: Promise.resolve({ id: NEGOCIO }) };

function token(scopes: string[], role = "agent") {
  vi.mocked(validateBearerToken).mockResolvedValue({
    organizationId: ORG_DO_TOKEN,
    role: role as never,
    actor: { type: "api_token", id: TOKEN_ID, role: role as never },
    apiTokenId: TOKEN_ID,
    scopes,
  } as never);
}

function postar(corpo: unknown) {
  return POST(
    new NextRequest(URL_ROTA, {
      method: "POST",
      headers: { authorization: "Bearer dsk_teste", "content-type": "application/json" },
      body: JSON.stringify(corpo),
    }),
    PARAMS,
  );
}

function desligar(query: string) {
  return DELETE(
    new NextRequest(`${URL_ROTA}${query}`, {
      method: "DELETE",
      headers: { authorization: "Bearer dsk_teste" },
    }),
    PARAMS,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(ligarContatoAoNegocio).mockResolvedValue({
    ok: true,
    contact_id: FAMILIAR,
    papel: "familiar",
    removido: false,
  });
  vi.mocked(desligarContatoDoNegocio).mockResolvedValue({
    ok: true,
    contact_id: FAMILIAR,
    papel: null,
    removido: true,
  });
});

describe("POST contatos-relacionados por token", () => {
  it("liga o contato ao negócio com a organização do token e o token na trilha", async () => {
    token(["mcp:read", "mcp:write"]);
    const res = await postar({ contact_id: FAMILIAR, papel: "familiar", organization_id: OUTRA_ORG });

    expect(res.status).toBe(201);
    const corpo = (await res.json()) as { data: { contact_id: string; papel: string | null } };
    expect(corpo.data).toEqual({ contact_id: FAMILIAR, papel: "familiar" });

    expect(ligarContatoAoNegocio).toHaveBeenCalledTimes(1);
    const contexto = vi.mocked(ligarContatoAoNegocio).mock.calls[0]![1];
    expect(contexto.organizationId).toBe(ORG_DO_TOKEN);
    expect(contexto.leadId).toBe(NEGOCIO);
    expect(contexto.contactId).toBe(FAMILIAR);
    expect(contexto.papel).toBe("familiar");
    expect(contexto.actorUserId).toBeNull();
    expect(contexto.actorApiTokenId).toBe(TOKEN_ID);

    // O teto de escrita do token é contado (por token e por organização).
    const chaves = vi.mocked(checkRateLimit).mock.calls.map((c) => c[0]);
    expect(chaves).toContain(`leads_contatos_relacionados:tok:${TOKEN_ID}`);
  });

  it("sem papel, liga com papel nulo", async () => {
    token(["mcp:write"]);
    const res = await postar({ contact_id: FAMILIAR });
    expect(res.status).toBe(201);
    expect(vi.mocked(ligarContatoAoNegocio).mock.calls[0]![1].papel).toBeNull();
  });

  it("token só de leitura é recusado sem gravar", async () => {
    token(["mcp:read"]);
    const res = await postar({ contact_id: FAMILIAR });
    expect(res.status).toBe(403);
    expect(ligarContatoAoNegocio).not.toHaveBeenCalled();
  });

  it("token de papel viewer é recusado sem gravar", async () => {
    token(["mcp:write"], "viewer");
    const res = await postar({ contact_id: FAMILIAR });
    expect(res.status).toBe(403);
    expect(ligarContatoAoNegocio).not.toHaveBeenCalled();
  });

  it("corpo sem contact_id em forma de UUID é 422, sem chamar o módulo", async () => {
    token(["mcp:write"]);
    const res = await postar({ contact_id: "123" });
    expect(res.status).toBe(422);
    expect(ligarContatoAoNegocio).not.toHaveBeenCalled();
  });

  it("teto do token estourado devolve 429 sem gravar", async () => {
    token(["mcp:write"]);
    vi.mocked(checkRateLimit).mockResolvedValueOnce({ allowed: false } as never);
    const res = await postar({ contact_id: FAMILIAR });
    expect(res.status).toBe(429);
    expect(ligarContatoAoNegocio).not.toHaveBeenCalled();
  });

  it.each([
    ["negocio_nao_encontrado", 404, "not_found"],
    ["contato_nao_encontrado", 404, "not_found"],
    ["contato_e_o_principal", 409, "contact_is_principal"],
  ] as const)("recusa %s vira %i %s", async (codigo, status, code) => {
    token(["mcp:write"]);
    vi.mocked(ligarContatoAoNegocio).mockResolvedValueOnce({ ok: false, codigo, mensagem: "x" });
    const res = await postar({ contact_id: FAMILIAR });
    expect(res.status).toBe(status);
    const corpo = (await res.json()) as { error: { code: string } };
    expect(corpo.error.code).toBe(code);
  });
});

describe("DELETE contatos-relacionados por token", () => {
  it("desliga pelo contact_id da query, com a organização do token", async () => {
    token(["mcp:write"]);
    const res = await desligar(`?contact_id=${FAMILIAR}`);

    expect(res.status).toBe(200);
    const corpo = (await res.json()) as { data: { contact_id: string; removido: boolean } };
    expect(corpo.data).toEqual({ contact_id: FAMILIAR, removido: true });

    const contexto = vi.mocked(desligarContatoDoNegocio).mock.calls[0]![1];
    expect(contexto.organizationId).toBe(ORG_DO_TOKEN);
    expect(contexto.leadId).toBe(NEGOCIO);
    expect(contexto.contactId).toBe(FAMILIAR);
    expect(contexto.actorApiTokenId).toBe(TOKEN_ID);
  });

  it("sem contact_id na query é 422, sem chamar o módulo", async () => {
    token(["mcp:write"]);
    const res = await desligar("");
    expect(res.status).toBe(422);
    expect(desligarContatoDoNegocio).not.toHaveBeenCalled();
  });

  it("token só de leitura é recusado sem desligar", async () => {
    token(["mcp:read"]);
    const res = await desligar(`?contact_id=${FAMILIAR}`);
    expect(res.status).toBe(403);
    expect(desligarContatoDoNegocio).not.toHaveBeenCalled();
  });
});

describe("a porta do proxy deixa o Bearer chegar", () => {
  it("às rotas de ligar contato ao negócio e de trocar o telefone principal", () => {
    expect(isPublicPath(`/api/v1/leads/${NEGOCIO}/contatos-relacionados`)).toBe(true);
    expect(isPublicPath(`/api/v1/contacts/${FAMILIAR}`)).toBe(true);
  });

  it("só com id em forma de UUID", () => {
    expect(isPublicPath("/api/v1/leads/abc/contatos-relacionados")).toBe(false);
    expect(isPublicPath(`/api/v1/leads/${NEGOCIO}/contatos-relacionados/x`)).toBe(false);
  });
});
