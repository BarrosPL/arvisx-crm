import { beforeAll, describe, expect, it } from "vitest";

import { countAs, lastLine, sql } from "./gov-helpers";

/**
 * MOEDA POR LANÇAMENTO, PARCELA "N DE M" E REFERÊNCIA DE ORIGEM — migration 9854.
 *
 * O que é do BANCO (o que é da rota e da regra está em
 * `tests/unit/financeiro-moeda-parcela-e-pendente.test.ts`):
 *
 *   1. `currency` de lançamento e de conta é código ISO de 3 letras MAIÚSCULAS —
 *      `eur` e `EUR` seriam dois baldes no relatório.
 *   2. Parcela vai com os dois números ou nenhum, e 1 ≤ n ≤ m ≤ 600.
 *   3. `source_ref` é único por organização (a mesma importação não entra duas
 *      vezes); outra organização não colide. As colunas passam pela RLS.
 *   4. Depois de pago, a MOEDA não muda (trigger), como valor e conta.
 *   5. O relatório separa o lançamento em EUR do em BRL na mesma organização.
 */

const ORG_A = "f9854000-0000-4000-8000-00000000000a";
const ORG_B = "f9854000-0000-4000-8000-00000000000b";
const USER_A = "f9854000-1111-4000-8000-00000000000a";
const USER_B = "f9854000-1111-4000-8000-00000000000b";
const CONTA_BRL_A = "f9854000-2222-4000-8000-00000000000a";
const CONTA_EUR_A = "f9854000-2222-4000-8000-0000000000ea";
const CONTA_B = "f9854000-2222-4000-8000-00000000000b";

let seq = 0;
function id(): string {
  seq += 1;
  return `f9854000-8888-4000-8000-${String(seq).padStart(12, "0")}`;
}

function lancamento(
  linha: string,
  org: string,
  conta: string,
  extra: Record<string, string | number | null> = {},
): string {
  const cols = ["id", "organization_id", "account_id", "direction", "amount_cents", "description", "entry_date"];
  const vals = [`'${linha}'`, `'${org}'`, `'${conta}'`, "'in'", "10000", "'Parcela'", "'2026-12-01'"];
  for (const [k, v] of Object.entries(extra)) {
    const valor = v === null ? "null" : typeof v === "number" ? String(v) : `'${v}'`;
    // Coluna que já tem padrão (entry_date, amount_cents...) é SUBSTITUÍDA, não repetida.
    const i = cols.indexOf(k);
    if (i >= 0) vals[i] = valor;
    else {
      cols.push(k);
      vals.push(valor);
    }
  }
  return `insert into public.financial_entries (${cols.join(", ")}) values (${vals.join(", ")});`;
}

beforeAll(() => {
  sql(`
    insert into auth.users (id, email) values
      ('${USER_A}', 'fin-9854-a@invariant.test'),
      ('${USER_B}', 'fin-9854-b@invariant.test')
      on conflict (id) do nothing;

    insert into public.organizations (id, slug, legal_name, display_name) values
      ('${ORG_A}', 'fin-9854-a', 'Financeiro 9854 A', 'Fin A'),
      ('${ORG_B}', 'fin-9854-b', 'Financeiro 9854 B', 'Fin B')
      on conflict (id) do nothing;

    insert into public.user_organizations (user_id, organization_id, role, accepted_at) values
      ('${USER_A}', '${ORG_A}', 'manager', now()),
      ('${USER_B}', '${ORG_B}', 'manager', now())
      on conflict do nothing;

    insert into public.financial_accounts (id, organization_id, name, currency) values
      ('${CONTA_BRL_A}', '${ORG_A}', 'Caixa 9854 A', 'BRL'),
      ('${CONTA_EUR_A}', '${ORG_A}', 'Banco 9854 A em euro', 'EUR'),
      ('${CONTA_B}', '${ORG_B}', 'Caixa 9854 B', 'BRL')
      on conflict (id) do nothing;
  `);
});

describe("a moeda tem forma de código ISO (9854)", () => {
  it("lançamento e conta recusam moeda minúscula ou que não é código", () => {
    expect(() => sql(lancamento(id(), ORG_A, CONTA_EUR_A, { currency: "eur" }))).toThrow(
      /financial_entries_currency_iso/,
    );
    expect(() => sql(lancamento(id(), ORG_A, CONTA_EUR_A, { currency: "R$ " }))).toThrow(
      /financial_entries_currency_iso/,
    );
    expect(() =>
      sql(`insert into public.financial_accounts (organization_id, name, currency) values ('${ORG_A}', 'X 9854', 'eu1');`),
    ).toThrow(/financial_accounts_currency_iso/);
  });
});

describe("parcela n de m (9854)", () => {
  it("aceita n de m; recusa um sem o outro e n maior que m", () => {
    const ok = id();
    sql(lancamento(ok, ORG_A, CONTA_BRL_A, { installment_number: 20, installment_count: 24 }));
    expect(sql(`select installment_number || '/' || installment_count from public.financial_entries where id = '${ok}';`)).toBe(
      "20/24",
    );
    expect(() => sql(lancamento(id(), ORG_A, CONTA_BRL_A, { installment_number: 2 }))).toThrow(
      /financial_entries_parcela_n_de_m/,
    );
    expect(() => sql(lancamento(id(), ORG_A, CONTA_BRL_A, { installment_number: 5, installment_count: 3 }))).toThrow(
      /financial_entries_parcela_n_de_m/,
    );
    expect(() => sql(lancamento(id(), ORG_A, CONTA_BRL_A, { installment_number: 0, installment_count: 3 }))).toThrow(
      /financial_entries_parcela_n_de_m/,
    );
  });
});

describe("a referência de origem (9854)", () => {
  it("o índice é UNIQUE e PARCIAL por organização", () => {
    const def = sql(`
      select indexdef from pg_indexes
       where schemaname = 'public' and indexname = 'financial_entries_source_ref_uidx';
    `);
    expect(def).toContain("UNIQUE INDEX");
    expect(def).toContain("organization_id, source_ref");
    expect(def).toContain("source_ref IS NOT NULL");
  });

  it("a mesma origem na mesma organização é recusada; em outra, não colide", () => {
    sql(lancamento(id(), ORG_A, CONTA_BRL_A, { source_ref: "xfin:9854" }));
    expect(() => sql(lancamento(id(), ORG_A, CONTA_EUR_A, { source_ref: "xfin:9854" }))).toThrow(
      /financial_entries_source_ref_uidx/,
    );
    expect(() => sql(lancamento(id(), ORG_B, CONTA_B, { source_ref: "xfin:9854" }))).not.toThrow();
  });

  it("quem é da A não acha, pela origem, o lançamento da B", () => {
    sql(lancamento(id(), ORG_B, CONTA_B, { source_ref: "so-da-b-9854" }));
    expect(countAs(USER_A, `select count(*) from public.financial_entries where source_ref = 'so-da-b-9854';`)).toBe(0);
    expect(countAs(USER_B, `select count(*) from public.financial_entries where source_ref = 'so-da-b-9854';`)).toBe(1);
  });
});

describe("pago é imutável — agora também a moeda (9854)", () => {
  it("pendente troca de vencimento; pago não troca de moeda", () => {
    const pendente = id();
    sql(lancamento(pendente, ORG_A, CONTA_EUR_A, { currency: "EUR" }));
    sql(`update public.financial_entries set entry_date = '2027-01-10' where id = '${pendente}';`);
    expect(sql(`select entry_date::text from public.financial_entries where id = '${pendente}';`)).toBe("2027-01-10");

    const pago = id();
    sql(lancamento(pago, ORG_A, CONTA_EUR_A, { currency: "EUR", status: "paid", paid_at: "2026-12-02T12:00:00Z" }));
    expect(() => sql(`update public.financial_entries set currency = 'BRL' where id = '${pago}';`)).toThrow(
      /lancamento_pago_imutavel/,
    );
  });
});

describe("o relatório não soma moedas (9854 + 0444)", () => {
  it("EUR e BRL pagos na mesma organização saem em baldes separados", () => {
    sql(`
      ${lancamento(id(), ORG_A, CONTA_EUR_A, { currency: "EUR", status: "paid", paid_at: "2026-12-05T12:00:00Z", entry_date: "2026-12-05", amount_cents: 2083 })}
      ${lancamento(id(), ORG_A, CONTA_BRL_A, { currency: "BRL", status: "paid", paid_at: "2026-12-05T12:00:00Z", entry_date: "2026-12-05", amount_cents: 50000 })}
    `);
    const porMoeda = JSON.parse(
      lastLine(
        sql(`select (public.fn_relatorio_financeiro('${ORG_A}'::uuid, '2026-12-05'::date, '2026-12-05'::date) -> 'por_moeda')::text;`),
      ),
    ) as Record<string, { entradas_cents: number }>;
    expect(porMoeda.EUR?.entradas_cents).toBe(2083);
    expect(porMoeda.BRL?.entradas_cents).toBe(50000);
  });
});
