import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { argumentos, bancoFalso, filtros, operacao, type BancoFalso, type Cadeia, type Resposta } from "@/tests/helpers/banco-falso-da-cobranca";

const h = vi.hoisted(() => ({
  ator: "aaaaaaaa-0000-4000-8000-000000000001",
  escrita: vi.fn(),
  audit: vi.fn(),
  ligada: true,
  banco: undefined as unknown as BancoFalso,
}));
vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: async () => null }));
vi.mock("@/lib/auth/server", () => ({ mfaEmDivida: async () => false, loadAuthUser: async () => null }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/auth/requirePlatformAdmin", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/requirePlatformAdmin")>()),
  requirePlatformAdminEscrita: h.escrita,
}));
vi.mock("@/lib/instalacao/modulos", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/instalacao/modulos")>()),
  moduloLigado: async (_db: unknown, modulo: string) => modulo === "cobranca" && h.ligada,
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.banco.cliente }));
vi.mock("@/lib/audit", () => ({ audit: h.audit }));

import { DELETE, PATCH, POST } from "./route";

const TENANT = "bbbbbbbb-0000-4000-8000-000000000001";
const PLANO = "cccccccc-0000-4000-8000-000000000001";
const DIA = 86_400_000;
const em = (dias: number) => new Date(Date.now() + dias * DIA).toISOString();

let m: {
  assinatura: Record<string, unknown> | null;
  plano: Record<string, unknown> | null;
  atualizou: boolean;
  agendamento: Record<string, unknown> | null;
};
function responder(c: Cadeia): Resposta {
  if (c.tabela === "organizations") return { data: { id: TENANT, status: "active", suspended_kind: null } };
  if (c.tabela === "cobranca_planos") return { data: m.plano };
  if (c.tabela === "cobranca_assinaturas") {
    if (operacao(c) === "insert") return { data: { organization_id: TENANT } };
    if (operacao(c) === "update") return { data: m.atualizou ? { organization_id: TENANT } : null };
    return { data: m.assinatura };
  }
  if (c.tabela === "cobranca_testes_agendados" && operacao(c) === "delete") return { data: m.agendamento };
  return {};
}
const ctx = () => ({ params: Promise.resolve({ id: TENANT }) });
const pedido = (method: string, body?: unknown) =>
  new NextRequest(`http://localhost/api/v1/admin/tenants/${TENANT}/assinatura/teste`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    headers: { "content-type": "application/json" },
  });
const escritas = (tabela: string) => h.banco.cadeias.filter((c) => c.tabela === tabela && operacao(c) !== "select");

beforeEach(() => {
  vi.clearAllMocks();
  h.ligada = true;
  h.escrita.mockResolvedValue({ user: { id: h.ator }, platformAdmin: { user_id: h.ator, scope: "full", mfa_required: false } });
  m = {
    assinatura: null,
    plano: { id: PLANO, intervalo: "mensal", trial_dias: 7, max_assentos: null, max_canais: null, arquivado_em: null },
    atualizou: true,
    agendamento: null,
  };
  h.banco = bancoFalso(responder);
});

describe("POST /assinatura/teste — agendar o teste grátis", () => {
  it("⭐ início no futuro: grava o agendamento, NÃO cria assinatura (a empresa segue isenta), audita", async () => {
    const inicio = em(5);
    const res = await POST(pedido("POST", { plano_id: PLANO, inicio }), ctx());
    expect(res.status).toBe(201);
    const corpo = (await res.json()).data;
    expect(corpo.agendado).toBe(true);
    expect(Date.parse(corpo.fim) - Date.parse(corpo.inicio)).toBe(7 * DIA);
    expect(escritas("cobranca_assinaturas")).toEqual([]);
    const [upsert] = escritas("cobranca_testes_agendados");
    expect(argumentos(upsert!, "upsert")?.[0]).toMatchObject({ organization_id: TENANT, plano_id: PLANO, agendado_por: h.ator });
    expect(h.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "cobranca.teste_agendado", organizationId: TENANT }));
  });

  it("início hoje: o teste começa na hora com o fim escolhido", async () => {
    const fim = em(10);
    const res = await POST(pedido("POST", { plano_id: PLANO, inicio: new Date(Date.now() - 60_000).toISOString(), fim }), ctx());
    expect(res.status).toBe(201);
    expect((await res.json()).data.agendado).toBe(false);
    const [insert] = escritas("cobranca_assinaturas");
    expect(argumentos(insert!, "insert")?.[0]).toEqual({ organization_id: TENANT, plano_id: PLANO, estado: "trial", trial_ate: fim });
  });

  it("empresa que já tem assinatura: 409 e nada gravado", async () => {
    m.assinatura = { organization_id: TENANT };
    expect((await POST(pedido("POST", { plano_id: PLANO, inicio: em(3) }), ctx())).status).toBe(409);
    expect(escritas("cobranca_testes_agendados")).toEqual([]);
  });

  it("validação: início no passado, teste de mais de 90 dias, fim antes do início → 422; corpo errado → 400", async () => {
    expect((await POST(pedido("POST", { plano_id: PLANO, inicio: em(-3) }), ctx())).status).toBe(422);
    expect((await POST(pedido("POST", { plano_id: PLANO, inicio: em(1), fim: em(100) }), ctx())).status).toBe(422);
    expect((await POST(pedido("POST", { plano_id: PLANO, inicio: em(5), fim: em(4) }), ctx())).status).toBe(422);
    expect((await POST(pedido("POST", { plano_id: PLANO, inicio: "amanhã" }), ctx())).status).toBe(400);
    expect((await POST(pedido("POST", { plano_id: PLANO, inicio: em(1), organization_id: TENANT }), ctx())).status).toBe(400);
    expect(h.audit).not.toHaveBeenCalled();
  });

  it("chave da cobrança desligada: 404", async () => {
    h.ligada = false;
    expect((await POST(pedido("POST", { plano_id: PLANO, inicio: em(1) }), ctx())).status).toBe(404);
  });
});

describe("PATCH /assinatura/teste — mudar o fim do teste", () => {
  it("em teste sem provedor: grava trial_ate com compare-and-set e zera o aviso de fim de teste", async () => {
    m.assinatura = { estado: "trial", provedor: null, trial_ate: em(2), created_at: em(-5) };
    const fim = em(20);
    const res = await PATCH(pedido("PATCH", { fim }), ctx());
    expect(res.status).toBe(200);
    const [update] = escritas("cobranca_assinaturas");
    expect(argumentos(update!, "update")?.[0]).toMatchObject({ trial_ate: fim, ultimo_aviso: null, ultimo_aviso_em: null });
    expect(filtros(update!)).toEqual([["eq", "organization_id", TENANT], ["eq", "estado", "trial"], ["is", "provedor", null]]);
    expect(h.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "cobranca.teste_ajustado" }));
  });

  it("com provedor, fora do teste, ou isenta: recusa sem gravar", async () => {
    m.assinatura = { estado: "trial", provedor: "stripe", trial_ate: em(2), created_at: em(-5) };
    expect((await PATCH(pedido("PATCH", { fim: em(10) }), ctx())).status).toBe(409);
    m.assinatura = { estado: "ativa", provedor: null, trial_ate: null, created_at: em(-5) };
    expect((await PATCH(pedido("PATCH", { fim: em(10) }), ctx())).status).toBe(409);
    m.assinatura = null;
    expect((await PATCH(pedido("PATCH", { fim: em(10) }), ctx())).status).toBe(404);
    expect(escritas("cobranca_assinaturas")).toEqual([]);
  });

  it("fim no passado ou além de 90 dias do início: 422", async () => {
    m.assinatura = { estado: "trial", provedor: null, trial_ate: em(2), created_at: em(-5) };
    expect((await PATCH(pedido("PATCH", { fim: em(-1) }), ctx())).status).toBe(422);
    expect((await PATCH(pedido("PATCH", { fim: em(86) }), ctx())).status).toBe(422);
  });
});

describe("DELETE /assinatura/teste — cancelar o agendamento", () => {
  it("apaga só o da org do PATH e audita; sem agendamento, changed false e sem audit", async () => {
    m.agendamento = { plano_id: PLANO, inicia_em: em(3), termina_em: em(10) };
    expect((await (await DELETE(pedido("DELETE"), ctx())).json()).data).toEqual({ changed: true });
    expect(filtros(escritas("cobranca_testes_agendados")[0]!)).toEqual([["eq", "organization_id", TENANT]]);
    expect(h.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "cobranca.teste_agendado_cancelado" }));
    h.audit.mockClear();
    m.agendamento = null;
    expect((await (await DELETE(pedido("DELETE"), ctx())).json()).data).toEqual({ changed: false });
    expect(h.audit).not.toHaveBeenCalled();
  });
});
