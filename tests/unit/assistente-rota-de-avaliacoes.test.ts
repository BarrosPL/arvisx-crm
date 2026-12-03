/**
 * POST /api/v1/assistente/avaliacoes — a rota real, com banco e sessão simulados.
 * O que se mede: o filtro do banco é a SESSÃO, o que vai para a auditoria é só nota e motivo
 * de lista fixa, e turno alheio não grava nada.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { estadoDoVix } from "@/lib/assistente/disponibilidade";
import { auditarVix } from "@/lib/assistente/servidor";
import { requireRole } from "@/lib/auth/require-role";

const sessao = vi.hoisted(() => ({
  filtros: [] as [string, unknown][],
  linha: null as { conversa_id: string } | null,
}));

vi.mock("@/lib/auth/require-role", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: vi.fn(async () => null) }));
vi.mock("@/lib/assistente/disponibilidade", () => ({ estadoDoVix: vi.fn() }));
vi.mock("@/lib/assistente/servidor", () => ({ auditarVix: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      const cadeia: Record<string, unknown> = {
        select: () => cadeia,
        eq: (coluna: string, valor: unknown) => {
          sessao.filtros.push([coluna, valor]);
          return cadeia;
        },
        maybeSingle: async () => ({ data: sessao.linha, error: null }),
      };
      return cadeia;
    },
  }),
}));

import { POST } from "@/app/api/v1/assistente/avaliacoes/route";

const ORG = "11111111-1111-4111-8111-111111111111";
const USUARIO = "22222222-2222-4222-8222-222222222222";
const TURNO = "33333333-3333-4333-8333-333333333333";
const CONVERSA = "44444444-4444-4444-8444-444444444444";

const pedido = (corpo: unknown) =>
  new NextRequest("http://localhost/api/v1/assistente/avaliacoes", {
    method: "POST",
    body: JSON.stringify(corpo),
    headers: { "content-type": "application/json" },
  });

beforeEach(() => {
  vi.clearAllMocks();
  sessao.filtros = [];
  sessao.linha = { conversa_id: CONVERSA };
  vi.mocked(requireRole).mockResolvedValue({
    ok: true,
    user: { id: USUARIO, idioma: "pt-BR" },
    org: { orgId: ORG, role: "agent" },
  } as never);
  vi.mocked(estadoDoVix).mockResolvedValue({ ligado: true, config: {} } as never);
});

describe("avaliar uma resposta do Vix", () => {
  it("polegar para cima: 201 e a auditoria leva só turno e nota", async () => {
    const r = await POST(pedido({ turn_id: TURNO, nota: "boa" }));
    expect(r.status).toBe(201);
    expect(auditarVix).toHaveBeenCalledTimes(1);
    const [acao, ctx, extra] = vi.mocked(auditarVix).mock.calls[0]!;
    expect(acao).toBe("assistente.avaliacao");
    expect(ctx).toMatchObject({ orgId: ORG, userId: USUARIO });
    expect(extra?.metadata).toEqual({ turn_id: TURNO, nota: "boa" });
  });

  it("polegar para baixo com motivo da lista: o motivo vai junto", async () => {
    const r = await POST(pedido({ turn_id: TURNO, nota: "ruim", motivo: "confuso" }));
    expect(r.status).toBe(201);
    expect(vi.mocked(auditarVix).mock.calls[0]![2]?.metadata).toEqual({ turn_id: TURNO, nota: "ruim", motivo: "confuso" });
  });

  it("⭐ o filtro do banco é a empresa e o usuário da SESSÃO", async () => {
    await POST(pedido({ turn_id: TURNO, nota: "boa" }));
    expect(sessao.filtros).toEqual(
      expect.arrayContaining([
        ["organization_id", ORG],
        ["user_id", USUARIO],
        ["turn_id", TURNO],
        ["autor", "assistente"],
      ]),
    );
  });

  it("⭐ turno de outra pessoa ou empresa (o banco não devolve linha): 404 e nada é auditado", async () => {
    sessao.linha = null;
    const r = await POST(pedido({ turn_id: TURNO, nota: "boa" }));
    expect(r.status).toBe(404);
    expect(auditarVix).not.toHaveBeenCalled();
  });

  it("⭐ texto livre, motivo fora da lista e campos a mais são recusados", async () => {
    for (const corpo of [
      { turn_id: TURNO, nota: "ruim", motivo: "o atendente João disse que..." },
      { turn_id: TURNO, nota: "ruim", comentario: "texto livre" },
      { turn_id: "nao-e-uuid", nota: "boa" },
      { turn_id: TURNO, nota: "otima" },
      {},
    ]) {
      expect((await POST(pedido(corpo))).status).toBe(422);
    }
    expect(auditarVix).not.toHaveBeenCalled();
  });

  it("motivo só é registrado junto de nota ruim", async () => {
    await POST(pedido({ turn_id: TURNO, nota: "boa", motivo: "errou" }));
    expect(vi.mocked(auditarVix).mock.calls[0]![2]?.metadata).toEqual({ turn_id: TURNO, nota: "boa" });
  });

  it("Vix desligado para a empresa: 403, sem gravar", async () => {
    vi.mocked(estadoDoVix).mockResolvedValue({ ligado: false, motivo: "desligado" } as never);
    expect((await POST(pedido({ turn_id: TURNO, nota: "boa" }))).status).toBe(403);
    expect(auditarVix).not.toHaveBeenCalled();
  });
});
