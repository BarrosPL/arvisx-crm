/**
 * AS ROTAS DA FILA DE APROVAÇÃO (`/api/v1/social-comments/sugestoes/...`) — a
 * borda. A regra é de `lib/comentarios/agentes/aprovacao.ts` (medida em
 * `aprovacao.test.ts`). Aqui: gerente para cima (atendente recebe o 403 da
 * autenticação), só PESSOA aprova (token tratado como gerente recebe 403), o
 * proxy não deixa bearer chegar, a organização e o autor saem da sessão, e a
 * recusa da regra chega com o status e o código dela.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  auth: vi.fn(),
  teto: vi.fn(),
  suporte: vi.fn(),
  admin: { marca: "cliente-de-servico" },
  aprovacao: {
    listarSugestoes: vi.fn(),
    contarSugestoes: vi.fn(),
    aprovarSugestao: vi.fn(),
    descartarSugestao: vi.fn(),
  },
}));

vi.mock("@/lib/api/auth-dual", () => ({ resolveAuthDual: h.auth, tetoDeEscritaDoToken: h.teto }));
vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: h.suporte }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));
vi.mock("@/lib/comentarios/agentes/aprovacao", () => h.aprovacao);

import { ApiError } from "@/lib/api/types";
import { fail } from "@/lib/api/wrappers";
import { isPublicPath } from "@/lib/auth/public-paths";

import { POST as aprovar } from "./[id]/aprovar/route";
import { POST as descartar } from "./[id]/descartar/route";
import { GET as contar } from "./contagem/route";
import { GET as listar } from "./route";

const ORG = "11111111-1111-4111-8111-111111111111";
const ID = "dddddddd-0000-4000-8000-000000000001";
const PESSOA = "bbbbbbbb-0000-4000-8000-000000000001";
const BASE = "https://crm.exemplo.test/api/v1/social-comments/sugestoes";

function pedido(caminho: string, corpo?: unknown) {
  return new NextRequest(`${BASE}${caminho}`, {
    method: corpo === undefined ? "GET" : "POST",
    ...(corpo !== undefined ? { body: JSON.stringify(corpo) } : {}),
  });
}
const ctx = (id = ID) => ({ params: Promise.resolve({ id }) });
type Envelope = { data?: unknown; meta?: unknown; error?: { code: string; details?: unknown } };
const json = async (r: Response) => (await r.json()) as Envelope;

const sessaoDeGerente = {
  ok: true,
  organizationId: ORG,
  actor: { type: "user", id: PESSOA, role: "manager" },
  apiTokenId: null,
  via: "session",
  idioma: "pt-BR",
  supabase: { marca: "cliente-da-sessao" },
};

beforeEach(() => {
  h.auth.mockReset().mockResolvedValue(sessaoDeGerente);
  h.teto.mockReset().mockResolvedValue(null);
  h.suporte.mockReset().mockResolvedValue(null);
  h.aprovacao.listarSugestoes.mockReset().mockResolvedValue({ sugestoes: [{ id: ID }], tem_mais: false });
  h.aprovacao.contarSugestoes.mockReset().mockResolvedValue(3);
  h.aprovacao.aprovarSugestao.mockReset().mockResolvedValue({ id: ID, estado: "executada", resultados: [] });
  h.aprovacao.descartarSugestao.mockReset().mockResolvedValue({ id: ID, estado: "descartada", revision: 2 });
});

describe("fila de aprovação — as rotas", () => {
  it("⭐ pedem gerente na autenticação (atendente fica no 403 dela) e a regra não roda", async () => {
    await listar(pedido("?fila=aprovar"));
    await contar(pedido("/contagem"));
    await aprovar(pedido(`/${ID}/aprovar`, { revision: 1 }), ctx());
    await descartar(pedido(`/${ID}/descartar`, { revision: 1 }), ctx());
    for (const chamada of h.auth.mock.calls) expect(chamada[1]).toMatchObject({ role: "manager", resource: "social_comments" });

    h.auth.mockResolvedValue({ ok: false, response: fail("forbidden_role", "Role 'agent' insufficient", 403) });
    const respostas = [
      await listar(pedido("")),
      await contar(pedido("/contagem")),
      await aprovar(pedido(`/${ID}/aprovar`, { revision: 1 }), ctx()),
      await descartar(pedido(`/${ID}/descartar`, { revision: 1 }), ctx()),
    ];
    for (const r of respostas) expect(r.status).toBe(403);
    // Cada regra rodou só na primeira rodada (a do gerente); na recusada, nenhuma.
    for (const f of Object.values(h.aprovacao)) expect(f).toHaveBeenCalledTimes(1);
  });

  it("⭐ token tratado como gerente não aprova: só pessoa (403) — e o proxy nem deixa bearer chegar", async () => {
    h.auth.mockResolvedValue({ ...sessaoDeGerente, actor: { type: "api_token", id: "tok-1", role: "manager" }, apiTokenId: "tok-1" });
    for (const r of [
      await listar(pedido("")),
      await aprovar(pedido(`/${ID}/aprovar`, { revision: 1 }), ctx()),
      await descartar(pedido(`/${ID}/descartar`, { revision: 1 }), ctx()),
    ]) {
      expect(r.status).toBe(403);
    }
    expect(h.aprovacao.aprovarSugestao).not.toHaveBeenCalled();
    for (const c of ["/api/v1/social-comments/sugestoes", `/api/v1/social-comments/sugestoes/${ID}/aprovar`]) {
      expect(isPublicPath(c)).toBe(false);
    }
  });

  it("a organização e a pessoa saem da sessão; o corpo é estrito", async () => {
    const r = await aprovar(pedido(`/${ID}/aprovar`, { revision: 4, edicao: { texto_publico: "Oi" } }), ctx());
    expect(r.status).toBe(200);
    const [db, org, id, entrada, quem] = h.aprovacao.aprovarSugestao.mock.calls[0]!;
    expect(db).toBe(h.admin);
    expect(org).toBe(ORG);
    expect(id).toBe(ID);
    expect(entrada).toEqual({ revision: 4, edicao: { texto_publico: "Oi" } });
    expect(quem).toMatchObject({ actor: { type: "user", id: PESSOA } });

    const ruim = await aprovar(pedido(`/${ID}/aprovar`, { revision: 1, organization_id: "outra" }), ctx());
    expect(ruim.status).toBe(422);
    const semUuid = await descartar(pedido(`/nao-e-uuid/descartar`, { revision: 1 }), ctx("nao-e-uuid"));
    expect(semUuid.status).toBe(404);
  });

  it("toda escrita passa pela guarda do suporte só leitura", async () => {
    h.suporte.mockResolvedValue(fail("forbidden_scope", "só leitura", 403));
    expect((await aprovar(pedido(`/${ID}/aprovar`, { revision: 1 }), ctx())).status).toBe(403);
    expect((await descartar(pedido(`/${ID}/descartar`, { revision: 1 }), ctx())).status).toBe(403);
    expect(h.aprovacao.aprovarSugestao).not.toHaveBeenCalled();
    expect(h.aprovacao.descartarSugestao).not.toHaveBeenCalled();
  });

  it("a recusa da regra chega com status e código (dois aprovadores: 409)", async () => {
    h.aprovacao.aprovarSugestao.mockRejectedValue(
      new ApiError(409, "sugestao_alterada", { revision: 2 }, "req", "Outra pessoa mexeu nesta sugestão. Recarregue para ver como ficou."),
    );
    const r = await aprovar(pedido(`/${ID}/aprovar`, { revision: 1 }), ctx());
    expect(r.status).toBe(409);
    expect((await json(r)).error?.code).toBe("sugestao_alterada");
  });

  it("lista e contagem devolvem o envelope de sempre", async () => {
    const l = await json(await listar(pedido("?fila=equipe")));
    expect(l.data).toEqual([{ id: ID }]);
    expect(h.aprovacao.listarSugestoes.mock.calls[0]![2]).toMatchObject({ fila: "equipe" });
    expect((await json(await contar(pedido("/contagem")))).data).toEqual({ aguardando: 3 });
    expect((await listar(pedido("?fila=outra"))).status).toBe(422);
  });
});
