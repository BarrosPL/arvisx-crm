/**
 * POST /api/v1/assistente/voz — a rota real, com o provedor, o banco e a sessão simulados.
 * O que se mede: o TEXTO que chegou ao provedor (nunca o que o cliente mandou), os filtros usados
 * no banco (sempre empresa e usuário da SESSÃO) e que cada recusa acontece ANTES de qualquer custo.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { checkRateLimit } from "@/lib/ai/dispatcher/rate-limit";
import { estadoDoVix } from "@/lib/assistente/disponibilidade";
import { requireRole } from "@/lib/auth/require-role";

const sessao = vi.hoisted(() => ({
  filtros: [] as [string, unknown][],
  linha: null as { corpo: string | null } | null,
  tabela: "" as string,
}));
const sintese = vi.hoisted(() => ({
  config: { pronta: true as boolean, chave: "k", modelo: "tts-1", voz: "nova", tetoMensal: 5 } as Record<string, unknown>,
  guardado: null as Buffer | null,
  sintetizar: vi.fn(async (..._a: unknown[]): Promise<Buffer | null> => Buffer.alloc(300, 1)),
}));

vi.mock("@/lib/auth/require-role", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: vi.fn(async () => null) }));
vi.mock("@/lib/assistente/disponibilidade", () => ({ estadoDoVix: vi.fn() }));
vi.mock("@/lib/ai/dispatcher/rate-limit", () => ({ checkRateLimit: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (tabela: string) => {
      sessao.tabela = tabela;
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
vi.mock("@/lib/assistente/voz/sintese", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  configuracaoDaVoz: () => sintese.config,
  audioGuardado: () => sintese.guardado,
  sintetizar: sintese.sintetizar,
  // A rota fala a resposta inteira em pedaços: cada pedaço passa pelo mesmo `sintetizar` simulado.
  falaGuardada: () => sintese.guardado,
  sintetizarFala: async (c: unknown, pedacos: readonly string[]) => {
    const audios: Buffer[] = [];
    for (const p of pedacos) {
      const a = await sintese.sintetizar(c, p);
      if (!a) return null;
      audios.push(a);
    }
    return Buffer.concat(audios);
  },
}));

import { POST } from "@/app/api/v1/assistente/voz/route";

const ORG = "11111111-1111-4111-8111-111111111111";
const USUARIO = "22222222-2222-4222-8222-222222222222";
const TURNO = "33333333-3333-4333-8333-333333333333";

const pedido = (corpo: unknown) =>
  new NextRequest("http://localhost/api/v1/assistente/voz", { method: "POST", body: JSON.stringify(corpo), headers: { "content-type": "application/json" } });

beforeEach(() => {
  vi.clearAllMocks();
  sessao.filtros = [];
  sessao.tabela = "";
  sessao.linha = { corpo: "Abra a tela Conexões e clique em Conectar novo WhatsApp." };
  sintese.config = { pronta: true, chave: "k", modelo: "tts-1", voz: "nova", tetoMensal: 5 };
  sintese.guardado = null;
  sintese.sintetizar.mockImplementation(async () => Buffer.alloc(300, 1));
  vi.mocked(requireRole).mockResolvedValue({
    ok: true,
    user: { id: USUARIO, idioma: "pt-BR" },
    org: { orgId: ORG, role: "admin" },
  } as never);
  vi.mocked(estadoDoVix).mockResolvedValue({ ligado: true, config: {} } as never);
  vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, count: 1, limit: 99, window_sec: 60 });
});

describe("a voz do Vix: a rota", () => {
  it("resposta do Vix: o provedor recebe o texto do BANCO, e o áudio volta em mp3 sem cache", async () => {
    const r = await POST(pedido({ turn_id: TURNO }));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("audio/mpeg");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(sintese.sintetizar.mock.calls[0]![1]).toBe("Abra a tela Conexões e clique em Conectar novo WhatsApp.");
  });

  it("⭐ o filtro do banco é a empresa e o usuário da SESSÃO, e a mensagem é a do assistente", async () => {
    await POST(pedido({ turn_id: TURNO }));
    expect(sessao.tabela).toBe("assistente_mensagens");
    expect(sessao.filtros).toEqual(
      expect.arrayContaining([
        ["organization_id", ORG],
        ["user_id", USUARIO],
        ["turn_id", TURNO],
        ["autor", "assistente"],
      ]),
    );
  });

  it("⭐ não é leitor de texto: o corpo com `texto` é recusado e o provedor nem é chamado", async () => {
    for (const corpo of [{ texto: "leia isto" }, { turn_id: TURNO, texto: "leia isto" }, { saudacao: true, texto: "x" }, { saudacao: false }, {}]) {
      const r = await POST(pedido(corpo));
      expect(r.status).toBe(422);
    }
    expect(sintese.sintetizar).not.toHaveBeenCalled();
  });

  it("⭐ turno de outra pessoa ou de outra empresa (o banco não devolve linha): 404, sem custo", async () => {
    sessao.linha = null;
    const r = await POST(pedido({ turn_id: TURNO }));
    expect(r.status).toBe(404);
    expect(sintese.sintetizar).not.toHaveBeenCalled();
    expect(vi.mocked(checkRateLimit).mock.calls.some(([b]: unknown[]) => b === "vix:voz:instalacao")).toBe(false);
  });

  it("a saudação é o texto fixo do produto, sem ler o banco", async () => {
    const r = await POST(pedido({ saudacao: true }));
    expect(r.status).toBe(200);
    expect(sintese.sintetizar.mock.calls[0]![1]).toBe(
      "Oi! Eu sou o Vix e vou te ajudar a deixar o seu CRM pronto, do zero até atender os seus clientes. Para começar: o que a sua empresa vende?",
    );
    expect(sessao.tabela).toBe("");
  });

  it("sem chave de voz na instalação: 503, e nada é gasto", async () => {
    sintese.config = { pronta: false };
    const r = await POST(pedido({ saudacao: true }));
    expect(r.status).toBe(503);
    expect(sintese.sintetizar).not.toHaveBeenCalled();
  });

  it("Vix desligado para a empresa: 403, e nada é gasto", async () => {
    vi.mocked(estadoDoVix).mockResolvedValue({ ligado: false, motivo: "sem_acesso" } as never);
    const r = await POST(pedido({ saudacao: true }));
    expect(r.status).toBe(403);
    expect(sintese.sintetizar).not.toHaveBeenCalled();
  });

  it("sem sessão: a recusa do requireRole sai como está e nada é gasto", async () => {
    vi.mocked(requireRole).mockResolvedValue({ ok: false, response: new Response(null, { status: 401 }) } as never);
    const r = await POST(pedido({ saudacao: true }));
    expect(r.status).toBe(401);
    expect(sintese.sintetizar).not.toHaveBeenCalled();
  });

  it("⭐ teto mensal atingido: 429 e o provedor NÃO é chamado", async () => {
    vi.mocked(checkRateLimit).mockImplementation(async (bucket: string) => ({
      allowed: bucket !== "vix:voz:instalacao",
      count: 6,
      limit: 5,
      window_sec: 1,
    }));
    const r = await POST(pedido({ turn_id: TURNO }));
    expect(r.status).toBe(429);
    expect(sintese.sintetizar).not.toHaveBeenCalled();
    // O teto lido é o da configuração.
    expect(vi.mocked(checkRateLimit)).toHaveBeenCalledWith("vix:voz:instalacao", 5, expect.any(Number));
  });

  it("muitas falas por minuto da mesma pessoa: 429 antes do banco e do provedor", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: false, count: 13, limit: 12, window_sec: 60 });
    const r = await POST(pedido({ turn_id: TURNO }));
    expect(r.status).toBe(429);
    expect(sessao.tabela).toBe("");
    expect(sintese.sintetizar).not.toHaveBeenCalled();
  });

  it("áudio já guardado (a saudação): volta direto, sem gastar o teto nem o provedor", async () => {
    sintese.guardado = Buffer.alloc(200, 2);
    const r = await POST(pedido({ saudacao: true }));
    expect(r.status).toBe(200);
    expect(r.headers.get("x-voz-origem")).toBe("guardado");
    expect(sintese.sintetizar).not.toHaveBeenCalled();
    expect(vi.mocked(checkRateLimit).mock.calls.some(([b]: unknown[]) => b === "vix:voz:instalacao")).toBe(false);
  });

  it("falha do provedor: 502 sem corpo falável (o painel cai na voz do navegador)", async () => {
    sintese.sintetizar.mockResolvedValue(null);
    const r = await POST(pedido({ turn_id: TURNO }));
    expect(r.status).toBe(502);
    expect(r.headers.get("content-type")).not.toMatch(/audio/);
  });

  it("resposta sem nada falável (só código): 204", async () => {
    sessao.linha = { corpo: "```\nconsole.log(1)\n```" };
    const r = await POST(pedido({ turn_id: TURNO }));
    expect(r.status).toBe(204);
    expect(sintese.sintetizar).not.toHaveBeenCalled();
  });
});
