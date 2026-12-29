// @vitest-environment node
/**
 * DELETE /api/v1/vendas/[id] com `Authorization: Bearer dsk_…` (29/12/2026).
 *
 * O token nunca é "quem registrou" (não é pessoa): apaga só com papel `manager`
 * e `mcp:write`. A organização é a da linha do token; venda de outra organização
 * é 404. O audit leva o token em `actorApiTokenId`. O ramo do token não toca na
 * sessão (`requireRole` lança).
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { checkRateLimit } from "@/lib/ai/dispatcher/rate-limit";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import type { Role } from "@/lib/auth/types";
import { McpAuthError, validateBearerToken } from "@/lib/mcp/auth";
import { createAdminClient } from "@/lib/supabase/admin";

import { DELETE } from "./route";

vi.mock("@/lib/auth/require-role", () => ({
  requireRole: vi.fn(() => {
    throw new Error("sessão usada no ramo do token");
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

const ORG = "11111111-1111-4111-8111-111111111111";
const OUTRA_ORG = "99999999-9999-4999-8999-999999999999";
const VENDA = "77777777-7777-4777-8777-777777777777";
const TOKEN = "a0a0a0a0-0000-4000-8000-0000000000a1";
const BEARER = { authorization: ["Bearer", "dsk_teste"].join(" ") };

function montar(orgDaVenda = ORG) {
  const apagadas: Array<Array<[string, unknown]>> = [];
  const linhas = [{ id: VENDA, organization_id: orgDaVenda, created_by: null, valor_cents: 100 }];
  function from() {
    const filtros: Array<[string, unknown]> = [];
    let apagando = false;
    const q: Record<string, unknown> = {
      select: () => q,
      delete() {
        apagando = true;
        return q;
      },
      eq(c: string, v: unknown) {
        filtros.push([c, v]);
        return q;
      },
      maybeSingle: async () => ({
        data: linhas.find((l) => filtros.every(([c, v]) => (l as Record<string, unknown>)[c] === v)) ?? null,
        error: null,
      }),
      then(ok: (v: unknown) => unknown) {
        if (apagando) apagadas.push(filtros);
        return Promise.resolve({ data: null, error: null }).then(ok);
      },
    };
    return q;
  }
  vi.mocked(createAdminClient).mockReturnValue({ from: vi.fn(from) } as never);
  return { apagadas };
}

function tokenDe(role: Role, scopes: string[] = ["mcp:read", "mcp:write"]): void {
  vi.mocked(validateBearerToken).mockResolvedValue({
    organizationId: ORG,
    role,
    actor: { type: "api_token", id: TOKEN, role },
    apiTokenId: TOKEN,
    scopes,
  } as never);
}

const apagar = () =>
  DELETE(new NextRequest(`http://localhost/api/v1/vendas/${VENDA}`, { method: "DELETE", headers: BEARER }), {
    params: Promise.resolve({ id: VENDA }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, count: 1, limit: 30, window_sec: 60 } as never);
});

describe("DELETE /api/v1/vendas/[id] — token de integração", () => {
  it("token de gestor apaga, com a organização do token no filtro, e audita o token", async () => {
    tokenDe("manager");
    const { apagadas } = montar();

    const res = await apagar();

    expect(res.status, await res.clone().text()).toBe(200);
    expect(apagadas[0]).toContainEqual(["organization_id", ORG]);
    expect(vi.mocked(audit)).toHaveBeenCalledWith(
      expect.objectContaining({ action: "venda.apagada", actorUserId: null, actorApiTokenId: TOKEN }),
    );
    expect(requireRole).not.toHaveBeenCalled();
  });

  it("token com papel agent: 403, nada apagado", async () => {
    tokenDe("agent");
    const { apagadas } = montar();

    const res = await apagar();

    expect(res.status).toBe(403);
    expect(apagadas).toHaveLength(0);
  });

  it("token sem mcp:write: 403, nada apagado", async () => {
    tokenDe("manager", ["mcp:read"]);
    const { apagadas } = montar();

    const res = await apagar();

    expect(res.status).toBe(403);
    expect(apagadas).toHaveLength(0);
  });

  it("token inválido: 401", async () => {
    vi.mocked(validateBearerToken).mockRejectedValue(new McpAuthError(-32001, 401, "Invalid token."));
    const { apagadas } = montar();

    const res = await apagar();

    expect(res.status).toBe(401);
    expect(apagadas).toHaveLength(0);
  });

  it("venda de outra organização: 404, nada apagado", async () => {
    tokenDe("manager");
    const { apagadas } = montar(OUTRA_ORG);

    const res = await apagar();

    expect(res.status).toBe(404);
    expect(apagadas).toHaveLength(0);
  });
});
