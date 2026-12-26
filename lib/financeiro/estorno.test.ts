/**
 * O estorno avulso (contra-lançamento) — a regra, fora da porta.
 *
 * Banco falso que aplica `eq` e grava: mede a linha que nasce, que a original
 * não muda, a organização vinda do chamador e cada recusa com o seu motivo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { estornarLancamento } from "./estorno";

const ORG = "11111111-1111-4111-8111-111111111111";
const OUTRA = "99999999-9999-4999-8999-999999999999";
const PAGO = "cccccccc-0000-4000-8000-000000000001";

type Linha = Record<string, unknown>;
let tabelas: Record<string, Linha[]>;
/**
 * A corrida: o que OUTRA requisição grava entre a leitura de "já estornado" e o
 * insert desta. Nulo = ninguém concorre.
 */
let concorrente: Linha | null;
/** Força o erro do insert (para medir que outro 23505 não vira "já estornado"). */
let erroDoInsert: { code: string; message: string } | null;

function banco() {
  return {
    from(tabela: string) {
      const filtros: Array<(l: Linha) => boolean> = [];
      let novo: Linha | null = null;
      const linhas = () => tabelas[tabela] ?? [];
      const ler = () => linhas().filter((l) => filtros.every((f) => f(l)));
      const c: Record<string, unknown> = {
        select: () => c,
        limit: () => c,
        eq: (col: string, v: unknown) => {
          filtros.push((l) => l[col] === v);
          return c;
        },
        insert: (l: Linha) => {
          novo = l;
          if (concorrente) {
            linhas().push(concorrente);
            concorrente = null;
          }
          return c;
        },
        maybeSingle: async () => ({ data: ler()[0] ?? null, error: null }),
        single: async () => {
          if (erroDoInsert) return { data: null, error: erroDoInsert };
          // O índice único da migration 9853, como o Postgres o aplica.
          const alvo = novo?.reverses_entry_id;
          if (alvo && linhas().some((l) => l.reverses_entry_id === alvo)) {
            return {
              data: null,
              error: {
                code: "23505",
                message:
                  'duplicate key value violates unique constraint "financial_entries_um_estorno_por_lancamento_uidx"',
                details: `Key (reverses_entry_id)=(${String(alvo)}) already exists.`,
              },
            };
          }
          const linha = { id: `eeeeeeee-0000-4000-8000-00000000000${linhas().length}`, ...novo };
          linhas().push(linha);
          return { data: linha, error: null };
        },
      };
      return c;
    },
  };
}

function linha(over: Linha): Linha {
  return {
    id: PAGO,
    organization_id: ORG,
    account_id: "conta-1",
    account_plan_id: "plano-1",
    contact_id: "contato-1",
    crm_lead_id: "negocio-1",
    direction: "in",
    amount_cents: 25000,
    currency: "EUR",
    description: "Consulta",
    status: "paid",
    origin: "manual",
    reverses_entry_id: null,
    external_provider: "asaas",
    external_ref: "pay_1",
    ...over,
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // 01h UTC do dia 25 ainda é dia 24 em São Paulo: o estorno cai no dia da empresa.
  vi.setSystemTime(new Date("2026-12-25T01:00:00Z"));
  tabelas = {
    organizations: [{ id: ORG, timezone: "America/Sao_Paulo" }],
    financial_entries: [linha({})],
  };
  concorrente = null;
  erroDoInsert = null;
});
afterEach(() => vi.useRealTimers());

describe("estornarLancamento", () => {
  it("cria o contra-lançamento pago, direção oposta, mesma conta, moeda, cliente e negócio", async () => {
    const original = { ...tabelas.financial_entries![0] };
    const r = await estornarLancamento(banco() as never, { orgId: ORG, userId: null, id: PAGO, motivo: "devolução" });
    expect(r.ok).toBe(true);
    const estorno = tabelas.financial_entries![1]!;
    expect(estorno).toMatchObject({
      organization_id: ORG,
      account_id: "conta-1",
      account_plan_id: "plano-1",
      contact_id: "contato-1",
      crm_lead_id: "negocio-1",
      direction: "out",
      amount_cents: 25000,
      currency: "EUR",
      status: "paid",
      origin: "reversal",
      reverses_entry_id: PAGO,
      entry_date: "2026-12-24",
      description: "Estorno: Consulta — devolução",
    });
    // A prova é do pagamento, não do estorno (e repeti-la bateria no índice único).
    expect(estorno).not.toHaveProperty("external_ref");
    expect(tabelas.financial_entries![0]).toEqual(original);
  });

  it("saída estornada vira entrada", async () => {
    tabelas.financial_entries = [linha({ direction: "out" })];
    await estornarLancamento(banco() as never, { orgId: ORG, userId: null, id: PAGO, motivo: "x" });
    expect(tabelas.financial_entries[1]!.direction).toBe("in");
  });

  it.each([
    [{ status: "pending" }, "pendente"],
    [{ origin: "reversal" }, "ja_e_estorno"],
    [{ origin: "sale" }, "de_comanda"],
  ])("%j recusa 409 com motivo %s, sem gravar", async (over, motivo) => {
    tabelas.financial_entries = [linha(over)];
    const r = await estornarLancamento(banco() as never, { orgId: ORG, userId: null, id: PAGO, motivo: "x" });
    expect(r).toMatchObject({ ok: false, status: 409, motivo });
    expect(tabelas.financial_entries).toHaveLength(1);
  });

  it("já estornado recusa e devolve o id do estorno", async () => {
    await estornarLancamento(banco() as never, { orgId: ORG, userId: null, id: PAGO, motivo: "x" });
    const id = tabelas.financial_entries![1]!.id;
    const r = await estornarLancamento(banco() as never, { orgId: ORG, userId: null, id: PAGO, motivo: "x" });
    expect(r).toMatchObject({ ok: false, status: 409, motivo: "ja_estornado", estorno_id: id });
    expect(tabelas.financial_entries).toHaveLength(2);
  });

  it("corrida: o outro estorno entra entre a leitura e o insert — o índice recusa e vira 'já estornado' com o id de quem ganhou", async () => {
    const GANHOU = "eeeeeeee-0000-4000-8000-0000000000aa";
    concorrente = linha({ id: GANHOU, origin: "reversal", direction: "out", reverses_entry_id: PAGO });
    const r = await estornarLancamento(banco() as never, { orgId: ORG, userId: null, id: PAGO, motivo: "x" });
    expect(r).toMatchObject({
      ok: false,
      status: 409,
      code: "conflict",
      motivo: "ja_estornado",
      estorno_id: GANHOU,
      message: "Este lançamento já foi estornado.",
    });
    // Só o estorno de quem ganhou: nenhum segundo contra-lançamento.
    expect(tabelas.financial_entries!.filter((l) => l.reverses_entry_id === PAGO)).toHaveLength(1);
  });

  it("outro 23505 (não o do índice de estorno) segue como erro interno", async () => {
    erroDoInsert = {
      code: "23505",
      message: 'duplicate key value violates unique constraint "financial_entries_ref_externa_uidx"',
    };
    const r = await estornarLancamento(banco() as never, { orgId: ORG, userId: null, id: PAGO, motivo: "x" });
    expect(r).toMatchObject({ ok: false, status: 500, code: "internal_error" });
  });

  it("lançamento de outra organização é 404, como o inexistente", async () => {
    const r = await estornarLancamento(banco() as never, { orgId: OUTRA, userId: null, id: PAGO, motivo: "x" });
    expect(r).toMatchObject({ ok: false, status: 404, motivo: "nao_encontrado" });
    expect(tabelas.financial_entries).toHaveLength(1);
  });
});
