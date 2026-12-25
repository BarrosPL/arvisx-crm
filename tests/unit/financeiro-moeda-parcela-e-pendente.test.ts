/**
 * MOEDA POR LANÇAMENTO, PARCELA "N DE M", REFERÊNCIA DE ORIGEM, BAIXA COM DATA
 * PASSADA, EDIÇÃO E CANCELAMENTO DO PENDENTE (migration 9853).
 *
 * O que a ROTA e a REGRA (`lib/financeiro/lancamentos.ts`) prometem — o que é do
 * banco (CHECKs, índice único da origem, moeda travada no pago) está em
 * `tests/invariants/financeiro-moeda-por-lancamento.test.ts`:
 *
 *   - o lançamento nasce na moeda da CONTA, e a lista filtra por moeda;
 *   - parcela vai com os dois números ou nenhum, e n ≤ m;
 *   - `paid_on` passado vira meio-dia UTC daquele dia; futuro é 422;
 *   - o PATCH sem `pay` edita vencimento/descrição do PENDENTE (pago é 409, de
 *     outra empresa é 404), e audita `financeiro.lancamento_editado`;
 *   - o DELETE continua cancelando só pendente manual desta empresa.
 *
 * O dublê aplica os filtros de verdade (`bancoDeDuasEmpresas`): a conferência de
 * empresa só passa porque o filtro existe.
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
import { aplicarFiltroDeLancamentos, filtroDeLancamentosSchema } from "@/lib/financeiro/lancamentos";
import { moedaAceitaNoFinanceiro } from "@/lib/financeiro/moeda-do-lancamento";
import { createClient } from "@/lib/supabase/server";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER = "11111111-1111-4111-8111-111111111111";
const CAIXA_BRL = "c0000000-0000-4000-8000-0000000000a1";
const BANCO_EUR = "c0000000-0000-4000-8000-0000000000a2";
const PENDENTE = "e0000000-0000-4000-8000-0000000000a1";
const PAGO = "e0000000-0000-4000-8000-0000000000a2";
const DA_COMANDA = "e0000000-0000-4000-8000-0000000000a3";
const DA_B = "e0000000-0000-4000-8000-0000000000b1";

let mundo = bancoDeDuasEmpresas();

function pedido(metodo: "GET" | "POST" | "PATCH" | "DELETE", url: string, corpo?: unknown): NextRequest {
  return new NextRequest(url, {
    method: metodo,
    ...(corpo === undefined
      ? {}
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }),
  });
}

function semear(): void {
  mundo.semear("organizations", [
    { id: A, currency: "BRL", timezone: "America/Sao_Paulo" },
    { id: B, currency: "BRL", timezone: "America/Sao_Paulo" },
  ]);
  mundo.semear("financial_accounts", [
    { id: CAIXA_BRL, organization_id: A, currency: "BRL" },
    { id: BANCO_EUR, organization_id: A, currency: "EUR" },
  ]);
  mundo.semear("financial_entries", [
    { id: PENDENTE, organization_id: A, account_id: BANCO_EUR, status: "pending", origin: "manual", direction: "in", amount_cents: 73438, currency: "EUR", entry_date: "2026-12-10", description: "Cliente D" },
    { id: PAGO, organization_id: A, account_id: CAIXA_BRL, status: "paid", origin: "manual", direction: "in", amount_cents: 1000, currency: "BRL", entry_date: "2026-12-01", description: "Pago" },
    { id: DA_COMANDA, organization_id: A, account_id: CAIXA_BRL, status: "pending", origin: "sale", direction: "in", amount_cents: 500, currency: "BRL", entry_date: "2026-12-02", description: "Comanda" },
    { id: DA_B, organization_id: B, account_id: null, status: "pending", origin: "manual", direction: "in", amount_cents: 2000, currency: "BRL", entry_date: "2026-12-03", description: "Da B" },
  ]);
}

beforeEach(() => {
  vi.clearAllMocks();
  mundo = bancoDeDuasEmpresas();
  vi.mocked(requireRole).mockImplementation(
    async () =>
      ({
        ok: true,
        user: { id: USER, idioma: "pt-BR" },
        org: { orgId: A, name: "Empresa", role: "manager" },
      }) as never,
  );
  vi.mocked(createClient).mockImplementation(async () => mundo.cliente as never);
});

afterEach(() => {
  vi.useRealTimers();
});

async function lancar(corpo: Record<string, unknown>) {
  const { POST } = await import("@/app/api/v1/financeiro/lancamentos/route");
  return POST(pedido("POST", "http://localhost/api/v1/financeiro/lancamentos", corpo));
}

async function patch(id: string, corpo: unknown) {
  const { PATCH } = await import("@/app/api/v1/financeiro/lancamentos/[id]/route");
  return PATCH(pedido("PATCH", `http://localhost/api/v1/financeiro/lancamentos/${id}`, corpo), {
    params: Promise.resolve({ id }),
  });
}

async function apagar(id: string) {
  const { DELETE } = await import("@/app/api/v1/financeiro/lancamentos/[id]/route");
  return DELETE(pedido("DELETE", `http://localhost/api/v1/financeiro/lancamentos/${id}`), {
    params: Promise.resolve({ id }),
  });
}

const CORPO = {
  account_id: BANCO_EUR,
  direction: "in",
  amount_cents: 2083,
  description: "Porte",
  entry_date: "2026-12-20",
};

describe("POST — a moeda é a da conta", () => {
  it("conta em EUR numa empresa em BRL: nasce em EUR", async () => {
    semear();
    const res = await lancar(CORPO);
    expect(res.status).toBe(200);
    expect(mundo.linhas("financial_entries").at(-1)!.currency).toBe("EUR");
  });

  it("pedir BRL numa conta em EUR é 422 e nada é gravado", async () => {
    semear();
    const antes = mundo.linhas("financial_entries").length;
    const res = await lancar({ ...CORPO, currency: "BRL" });
    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toContain("EUR");
    expect(mundo.linhas("financial_entries").length).toBe(antes);
  });
});

describe("POST — parcela, origem e pagamento de dia passado", () => {
  it("grava parcela n de m e a referência de origem, e audita", async () => {
    semear();
    const res = await lancar({ ...CORPO, installment_number: 20, installment_count: 24, source_ref: " xfin:339 " });
    expect(res.status).toBe(200);
    const linha = mundo.linhas("financial_entries").at(-1)!;
    expect(linha).toMatchObject({ installment_number: 20, installment_count: 24, source_ref: "xfin:339" });
    expect(vi.mocked(audit).mock.calls[0]![0]).toMatchObject({
      action: "financeiro.lancamento_criado",
      metadata: { currency: "EUR", installment_number: 20, installment_count: 24, source_ref: "xfin:339" },
    });
  });

  it.each([
    [{ installment_number: 2 }, "juntos"],
    [{ installment_count: 3 }, "juntos"],
    [{ installment_number: 5, installment_count: 3 }, "passar do total"],
    [{ paid_on: "2026-12-01" }, "já pago"],
    [{ status: "paid", paid_on: "2026-02-30" }, "Data de pagamento"],
  ])("corpo inválido %j: 422", async (extra, trecho) => {
    semear();
    const antes = mundo.linhas("financial_entries").length;
    const res = await lancar({ ...CORPO, ...extra });
    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toContain(trecho);
    expect(mundo.linhas("financial_entries").length).toBe(antes);
  });

  it("já pago com paid_on passado: paid_at no meio-dia UTC daquele dia, com a prova", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-25T15:00:00Z"));
    semear();
    const res = await lancar({
      ...CORPO,
      status: "paid",
      paid_on: "2026-12-18",
      external_provider: "reduniq",
      external_ref: "link-77",
    });
    expect(res.status).toBe(200);
    expect(mundo.linhas("financial_entries").at(-1)).toMatchObject({
      status: "paid",
      paid_at: "2026-12-18T12:00:00.000Z",
      external_provider: "reduniq",
      external_ref: "link-77",
    });
  });

  it("paid_on no futuro (no fuso da organização) é 422", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-25T15:00:00Z"));
    semear();
    const res = await lancar({ ...CORPO, status: "paid", paid_on: "2026-12-26" });
    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toContain("depois de hoje");
  });
});

describe("PATCH de baixa com data passada", () => {
  it("paid_on passado grava aquele dia", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-25T15:00:00Z"));
    semear();
    const res = await patch(PENDENTE, { pay: true, paid_on: "2026-12-22" });
    expect(res.status).toBe(200);
    expect(mundo.porId("financial_entries", PENDENTE)).toMatchObject({
      status: "paid",
      paid_at: "2026-12-22T12:00:00.000Z",
    });
  });

  it("paid_on futuro é 422 e nada muda", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-25T15:00:00Z"));
    semear();
    const res = await patch(PENDENTE, { pay: true, paid_on: "2027-01-02" });
    expect(res.status).toBe(422);
    expect(mundo.porId("financial_entries", PENDENTE)).toMatchObject({ status: "pending" });
  });
});

describe("PATCH sem pay — editar o pendente", () => {
  it("muda o vencimento e a descrição, e audita o vencimento anterior", async () => {
    semear();
    const res = await patch(PENDENTE, { entry_date: "2027-01-10", description: "Cliente D (corrigido)" });
    expect(res.status).toBe(200);
    expect(mundo.porId("financial_entries", PENDENTE)).toMatchObject({
      entry_date: "2027-01-10",
      description: "Cliente D (corrigido)",
      amount_cents: 73438,
      currency: "EUR",
    });
    expect(vi.mocked(audit).mock.calls[0]![0]).toMatchObject({
      action: "financeiro.lancamento_editado",
      resourceId: PENDENTE,
      metadata: { entry_date_anterior: "2026-12-10", entry_date: "2027-01-10" },
    });
  });

  it("pago é 409 e nada muda", async () => {
    semear();
    const res = await patch(PAGO, { entry_date: "2027-01-10" });
    expect(res.status).toBe(409);
    expect(mundo.porId("financial_entries", PAGO)).toMatchObject({ entry_date: "2026-12-01" });
  });

  it("de comanda é 409", async () => {
    semear();
    expect((await patch(DA_COMANDA, { entry_date: "2027-01-10" })).status).toBe(409);
  });

  it("de outra empresa é 404 e nada muda", async () => {
    semear();
    const res = await patch(DA_B, { entry_date: "2027-01-10" });
    expect(res.status).toBe(404);
    expect(mundo.porId("financial_entries", DA_B)).toMatchObject({ entry_date: "2026-12-03" });
  });

  it.each([[{}], [{ amount_cents: 1 }], [{ entry_date: "2027-02-30" }]])("corpo %j: 422", async (corpo) => {
    semear();
    expect((await patch(PENDENTE, corpo)).status).toBe(422);
  });
});

describe("DELETE — cancelar o pendente", () => {
  it("pendente manual sai e a auditoria guarda valor e moeda", async () => {
    semear();
    const res = await apagar(PENDENTE);
    expect(res.status).toBe(200);
    expect(mundo.porId("financial_entries", PENDENTE)).toBeFalsy();
    expect(vi.mocked(audit).mock.calls[0]![0]).toMatchObject({
      action: "financeiro.lancamento_removido",
      metadata: { amount_cents: 73438, currency: "EUR" },
    });
  });

  it.each([
    [PAGO, 409],
    [DA_COMANDA, 409],
    [DA_B, 404],
  ])("%s: %i e nada sai", async (id, status) => {
    semear();
    expect((await apagar(id)).status).toBe(status);
    expect(mundo.porId("financial_entries", id)).toBeTruthy();
  });
});

describe("filtro por moeda", () => {
  it("?currency=eur filtra só as linhas em EUR", async () => {
    semear();
    const lido = filtroDeLancamentosSchema.parse({ currency: "eur" });
    expect(lido.currency).toBe("EUR");
    const { data } = (await aplicarFiltroDeLancamentos(
      mundo.cliente.from("financial_entries").select("*").eq("organization_id", A),
      lido,
      null,
    )) as { data: unknown };
    expect((data as Array<{ currency: string }>).map((l) => l.currency)).toEqual(["EUR"]);
  });

  it("moeda inválida no filtro é recusada pelo schema", () => {
    expect(filtroDeLancamentosSchema.safeParse({ currency: "EURO" }).success).toBe(false);
  });

  it("aceita as moedas com centavos e recusa as sem (JPY) e as inventadas", () => {
    for (const m of ["BRL", "EUR", "USD", "AOA", "MXN", "GBP"]) expect(moedaAceitaNoFinanceiro(m), m).toBe(true);
    for (const m of ["JPY", "KWD", "XYZ", "eur", "R$"]) expect(moedaAceitaNoFinanceiro(m), m).toBe(false);
  });
});
