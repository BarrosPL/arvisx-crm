/**
 * O LANÇAMENTO LIGADO A CLIENTE E NEGÓCIO, COM A PROVA DA BAIXA (migration 9850).
 *
 * O que a ROTA promete (o que é do banco está em
 * `tests/invariants/financeiro-contato-negocio-prova.test.ts`):
 *
 *   - POST aceita `contact_id` e `crm_lead_id` e recusa (422) os que não são da
 *     organização ativa, sem escrever nada;
 *   - GET filtra por `contact_id`, `crm_lead_id` e `status=overdue` — pendente
 *     com vencimento ANTES de hoje no fuso da ORGANIZAÇÃO; filtro inválido é 422;
 *   - PATCH de baixa grava provedor, referência e comprovante no mesmo update;
 *     a referência que já quitou outro lançamento é 409 (não 500); pago com
 *     prova diferente é 409; o duplo clique continua `ja_pago`.
 */
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bancoDeDuasEmpresas } from "@/tests/helpers/postgrest-de-duas-empresas";

vi.mock("@/lib/organizacao/capacidades", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/organizacao/capacidades")>()),
  moduloDaEmpresaLigado: vi.fn(async () => true),
}));
vi.mock("@/lib/auth/require-role", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/instalacao/modulos", () => ({ moduloLigado: vi.fn(async () => true) }));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => undefined) }));
vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: vi.fn(async () => null) }));

import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { aplicarFiltroDeLancamentos, darBaixaSchema } from "@/lib/financeiro/lancamentos";
import { createClient } from "@/lib/supabase/server";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER = "11111111-1111-4111-8111-111111111111";
const CONTA_A = "c0000000-0000-4000-8000-0000000000a1";
const CONTATO_A = "c1000000-0000-4000-8000-0000000000a1";
const CONTATO_B = "c1000000-0000-4000-8000-0000000000b1";
const LEAD_A = "c2000000-0000-4000-8000-0000000000a1";
const LEAD_B = "c2000000-0000-4000-8000-0000000000b1";
const ENTRADA = "e0000000-0000-4000-8000-0000000000a1";

let mundo = bancoDeDuasEmpresas();
/** Erro que o próximo UPDATE em financial_entries devolve (o banco recusando). */
let erroDoUpdate: { code: string; message: string } | null = null;

function clienteComErro() {
  const base = mundo.cliente;
  return {
    ...base,
    from(tabela: string) {
      const t = base.from(tabela);
      if (tabela !== "financial_entries" || !erroDoUpdate) return t;
      const erro = erroDoUpdate;
      return {
        ...t,
        update: () => {
          const fim = { data: null, error: erro };
          const c = {
            eq: () => c,
            then: (r?: (v: unknown) => unknown) => Promise.resolve(fim).then(r),
          };
          return c;
        },
      };
    },
  };
}

function pedido(metodo: "GET" | "POST" | "PATCH", url: string, corpo?: unknown): NextRequest {
  return new NextRequest(url, {
    method: metodo,
    ...(corpo === undefined
      ? {}
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }),
  });
}

function semearBase(fusoDaA = "America/Sao_Paulo"): void {
  mundo.semear("organizations", [
    { id: A, currency: "BRL", timezone: fusoDaA },
    { id: B, currency: "BRL", timezone: "America/Sao_Paulo" },
  ]);
  mundo.semear("financial_accounts", [{ id: CONTA_A, organization_id: A }]);
  mundo.semear("contacts", [
    { id: CONTATO_A, organization_id: A },
    { id: CONTATO_B, organization_id: B },
  ]);
  mundo.semear("crm_leads", [
    { id: LEAD_A, organization_id: A },
    { id: LEAD_B, organization_id: B },
  ]);
}

beforeEach(() => {
  vi.clearAllMocks();
  mundo = bancoDeDuasEmpresas();
  erroDoUpdate = null;
  vi.mocked(requireRole).mockImplementation(
    async () =>
      ({
        ok: true,
        user: { id: USER, idioma: "pt-BR" },
        org: { orgId: A, name: "Empresa", role: "manager" },
      }) as never,
  );
  vi.mocked(createClient).mockImplementation(async () => clienteComErro() as never);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST — contato e negócio no lançamento", () => {
  const CORPO = {
    account_id: CONTA_A,
    direction: "in",
    amount_cents: 50000,
    description: "Parcela 1",
    entry_date: "2026-12-10",
  };

  async function lancar(corpo: Record<string, unknown>) {
    const { POST } = await import("@/app/api/v1/financeiro/lancamentos/route");
    return POST(pedido("POST", "http://localhost/api/v1/financeiro/lancamentos", corpo));
  }

  it("grava contact_id e crm_lead_id da organização, e audita os dois", async () => {
    semearBase();
    const res = await lancar({ ...CORPO, contact_id: CONTATO_A, crm_lead_id: LEAD_A });

    expect(res.status).toBe(200);
    const linha = mundo.linhas("financial_entries").at(-1)!;
    expect(linha.contact_id).toBe(CONTATO_A);
    expect(linha.crm_lead_id).toBe(LEAD_A);
    expect(linha.organization_id).toBe(A);
    expect(linha.origin).toBe("manual");
    expect(vi.mocked(audit)).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "financeiro.lancamento_criado",
        metadata: expect.objectContaining({ contact_id: CONTATO_A, crm_lead_id: LEAD_A }),
      }),
    );
  });

  it("contato da OUTRA organização: 422 e nada escrito", async () => {
    semearBase();
    const res = await lancar({ ...CORPO, contact_id: CONTATO_B });

    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toBe("Contato não encontrado nesta organização.");
    expect(mundo.escritas()).toEqual([]);
  });

  it("negócio da OUTRA organização: 422 e nada escrito", async () => {
    semearBase();
    const res = await lancar({ ...CORPO, crm_lead_id: LEAD_B });

    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toBe("Negócio não encontrado nesta organização.");
    expect(mundo.escritas()).toEqual([]);
  });

  it("contact_id que não é uuid: 422 do Zod", async () => {
    semearBase();
    const res = await lancar({ ...CORPO, contact_id: "fulano" });
    expect(res.status).toBe(422);
    expect(mundo.escritas()).toEqual([]);
  });
});

describe("GET — filtros por contato, negócio e vencidos", () => {
  function semearLancamentos(): void {
    mundo.semear("financial_entries", [
      { id: "ontem-pendente", organization_id: A, contact_id: CONTATO_A, crm_lead_id: LEAD_A, entry_date: "2026-12-08", status: "pending" },
      { id: "hoje-pendente", organization_id: A, contact_id: CONTATO_A, crm_lead_id: null, entry_date: "2026-12-09", status: "pending" },
      { id: "ontem-pago", organization_id: A, contact_id: null, crm_lead_id: LEAD_A, entry_date: "2026-12-08", status: "paid" },
      { id: "da-b-vencido", organization_id: B, contact_id: CONTATO_B, crm_lead_id: LEAD_B, entry_date: "2026-12-01", status: "pending" },
    ]);
  }

  async function listar(query: string): Promise<{ status: number; ids: string[] }> {
    const { GET } = await import("@/app/api/v1/financeiro/lancamentos/route");
    const res = await GET(pedido("GET", `http://localhost/api/v1/financeiro/lancamentos${query}`));
    const corpo = await res.json();
    return {
      status: res.status,
      ids: res.status === 200 ? (corpo.data as Array<{ id: string }>).map((l) => l.id).sort() : [],
    };
  }

  it("contact_id e crm_lead_id filtram, sempre dentro da organização ativa", async () => {
    semearBase();
    semearLancamentos();

    expect(await listar(`?contact_id=${CONTATO_A}`)).toEqual({
      status: 200,
      ids: ["hoje-pendente", "ontem-pendente"],
    });
    expect(await listar(`?crm_lead_id=${LEAD_A}`)).toEqual({
      status: 200,
      ids: ["ontem-pago", "ontem-pendente"],
    });
    expect(await listar(`?contact_id=${CONTATO_B}`)).toEqual({ status: 200, ids: [] });
  });

  it("overdue usa o dia da ORGANIZAÇÃO: 22h30 de 09/12 em São Paulo já é 10/12 em UTC, e o de hoje NÃO venceu", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T01:30:00Z"));
    semearBase("America/Sao_Paulo");
    semearLancamentos();

    expect(await listar("?status=overdue")).toEqual({ status: 200, ids: ["ontem-pendente"] });
  });

  it("no mesmo instante, uma organização em Tóquio (já 10/12) vê o de 09/12 como vencido", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T01:30:00Z"));
    semearBase("Asia/Tokyo");
    semearLancamentos();

    expect(await listar("?status=overdue")).toEqual({
      status: 200,
      ids: ["hoje-pendente", "ontem-pendente"],
    });
  });

  it("fuso ilegível cai no padrão do produto em vez de quebrar", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T01:30:00Z"));
    semearBase("Terra/Média");
    semearLancamentos();

    expect(await listar("?status=overdue")).toEqual({ status: 200, ids: ["ontem-pendente"] });
  });

  it("status desconhecido ou contato malformado: 422; query vazia (?de=) continua aceita", async () => {
    semearBase();
    semearLancamentos();

    expect((await listar("?status=atrasado")).status).toBe(422);
    expect((await listar("?contact_id=xyz")).status).toBe(422);
    expect((await listar("?de=&ate=")).status).toBe(200);
  });

  it("aplicarFiltroDeLancamentos recusa overdue sem `hoje` (quem chama tem de resolver o fuso)", () => {
    const q = { eq: () => q, gte: () => q, lte: () => q, lt: () => q };
    expect(() => aplicarFiltroDeLancamentos(q, { status: "overdue" }, null)).toThrow(/hoje/);
  });
});

describe("PATCH — a baixa com a prova do pagamento", () => {
  async function baixar(corpo: unknown) {
    const { PATCH } = await import("@/app/api/v1/financeiro/lancamentos/[id]/route");
    return PATCH(pedido("PATCH", `http://localhost/api/v1/financeiro/lancamentos/${ENTRADA}`, corpo), {
      params: Promise.resolve({ id: ENTRADA }),
    });
  }

  function semearEntrada(extra: Record<string, unknown> = {}): void {
    mundo.semear("financial_entries", [
      {
        id: ENTRADA,
        organization_id: A,
        status: "pending",
        origin: "manual",
        amount_cents: 50000,
        direction: "in",
        external_provider: null,
        external_ref: null,
        proof_url: null,
        ...extra,
      },
    ]);
  }

  it("grava provedor, referência e comprovante junto com o pago, e audita", async () => {
    semearEntrada();
    const res = await baixar({
      pay: true,
      external_provider: "asaas",
      external_ref: "pay_123",
      proof_url: "https://exemplo.test/c.pdf",
    });

    expect(res.status).toBe(200);
    const linha = mundo.porId("financial_entries", ENTRADA)!;
    expect(linha).toMatchObject({
      status: "paid",
      external_provider: "asaas",
      external_ref: "pay_123",
      proof_url: "https://exemplo.test/c.pdf",
    });
    expect(linha.paid_at).toBeTruthy();
    // UM update: a prova não é gravada num segundo passo.
    expect(mundo.escritas().filter((c) => c.operacao === "update")).toHaveLength(1);
    expect(vi.mocked(audit)).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "financeiro.lancamento_pago",
        metadata: expect.objectContaining({ external_provider: "asaas", external_ref: "pay_123" }),
      }),
    );
  });

  it("a mesma referência já quitou outro lançamento (23505): 409 com mensagem, não 500", async () => {
    semearEntrada();
    erroDoUpdate = { code: "23505", message: "duplicate key value violates unique constraint" };

    const res = await baixar({ pay: true, external_provider: "asaas", external_ref: "pay_123" });

    expect(res.status).toBe(409);
    const corpo = await res.json();
    expect(corpo.error.code).toBe("conflict");
    expect(corpo.error.message).toContain("já deu baixa em outro lançamento");
    expect(vi.mocked(audit)).not.toHaveBeenCalled();
  });

  it("já pago com OUTRA referência: 409, sem escrever", async () => {
    semearEntrada({ status: "paid", external_provider: "pix", external_ref: "e2e-1" });

    const res = await baixar({ pay: true, external_provider: "pix", external_ref: "e2e-2" });

    expect(res.status).toBe(409);
    expect(mundo.escritas()).toEqual([]);
  });

  it("já pago e o mesmo pedido de novo: ja_pago (duplo clique), sem escrever nem auditar", async () => {
    semearEntrada({ status: "paid", external_provider: "pix", external_ref: "e2e-1" });

    const res = await baixar({ pay: true, external_provider: "pix", external_ref: "e2e-1" });

    expect(res.status).toBe(200);
    expect((await res.json()).data).toEqual({ id: ENTRADA, status: "paid", ja_pago: true });
    expect(mundo.escritas()).toEqual([]);
    expect(vi.mocked(audit)).not.toHaveBeenCalled();
  });

  it("baixa sem prova continua funcionando (corpo antigo da tela)", async () => {
    semearEntrada();
    const res = await baixar({ pay: true });
    expect(res.status).toBe(200);
    expect(mundo.porId("financial_entries", ENTRADA)).toMatchObject({
      status: "paid",
      external_ref: null,
    });
  });

  it.each([
    [{ pay: true, external_ref: "pay_1" }, "provedor"],
    [{ pay: true, external_provider: "boleto" }, null],
    [{ pay: true, proof_url: "javascript:alert(1)" }, "http"],
    [{ pay: false }, "Só é possível marcar como pago."],
  ])("corpo inválido %j: 422 e nada escrito", async (corpo, trecho) => {
    semearEntrada();
    const res = await baixar(corpo);
    expect(res.status).toBe(422);
    if (trecho) expect((await res.json()).error.message).toContain(trecho);
    expect(mundo.escritas()).toEqual([]);
  });

  it("lançamento de OUTRA organização: 404", async () => {
    mundo.semear("financial_entries", [
      { id: ENTRADA, organization_id: B, status: "pending", amount_cents: 1, direction: "in" },
    ]);
    const res = await baixar({ pay: true, external_provider: "pix", external_ref: "x" });
    expect(res.status).toBe(404);
    expect(mundo.escritas()).toEqual([]);
  });

  it("o schema exporta a regra da referência que exige provedor (para o MCP)", () => {
    expect(darBaixaSchema.safeParse({ pay: true, external_ref: "r" }).success).toBe(false);
    expect(
      darBaixaSchema.safeParse({ pay: true, external_ref: "r", external_provider: "outro" }).success,
    ).toBe(true);
  });
});
