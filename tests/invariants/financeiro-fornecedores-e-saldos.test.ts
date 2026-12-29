import { beforeAll, describe, expect, it } from "vitest";

import { countAs, sql, writeCountAs } from "./gov-helpers";

/**
 * FORNECEDORES, SALDO POR CONTA E TOTAIS DA SELEÇÃO — migration 9903.
 *
 * O que é do BANCO, e por isso mora aqui e não no unitário da rota:
 *
 *   1. `financial_suppliers` é isolada por empresa (leitura) e só `manager+`
 *      escreve; a anon não lê nada.
 *   2. A categoria padrão do fornecedor é de SAÍDA e da mesma empresa (23503).
 *   3. `financial_entries.supplier_id`: só em saída (CHECK), fornecedor da mesma
 *      empresa (23503), e apagar o fornecedor com lançamento é recusado.
 *   4. `fn_financeiro_saldo_das_contas`: saldo inicial + entradas pagas − saídas
 *      pagas, conta a conta; pendente não entra; a sessão da A não vê a B.
 *   5. `fn_financeiro_totais_da_selecao`: aberto (vencidos inclusos), vencido e
 *      pago por moeda, com o filtro por fornecedor.
 */

const ORG_A = "f9903000-0000-4000-8000-00000000000a";
const ORG_B = "f9903000-0000-4000-8000-00000000000b";
const USER_A = "f9903000-1111-4000-8000-00000000000a";
const USER_B = "f9903000-1111-4000-8000-00000000000b";
const AGENTE_A = "f9903000-1111-4000-8000-0000000000a2";
const CONTA_A = "f9903000-2222-4000-8000-00000000000a";
const CONTA_EUR_A = "f9903000-2222-4000-8000-0000000000a2";
const CONTA_B = "f9903000-2222-4000-8000-00000000000b";
const SAIDA_A = "f9903000-3333-4000-8000-00000000000a";
const ENTRADA_A = "f9903000-3333-4000-8000-0000000000a2";
const SAIDA_B = "f9903000-3333-4000-8000-00000000000b";
const FORN_A = "f9903000-4444-4000-8000-00000000000a";
const FORN_B = "f9903000-4444-4000-8000-00000000000b";

function lancamento(id: string, org: string, conta: string, extra: Record<string, string | number | null>): string {
  const base: Record<string, string | number | null> = {
    id,
    organization_id: org,
    account_id: conta,
    direction: "in",
    amount_cents: 1000,
    description: "Título 9903",
    entry_date: "2026-12-01",
    ...extra,
  };
  const cols = Object.keys(base);
  const vals = Object.values(base).map((v) => (v === null ? "null" : typeof v === "number" ? String(v) : `'${v}'`));
  return `insert into public.financial_entries (${cols.join(", ")}) values (${vals.join(", ")});`;
}

beforeAll(() => {
  sql(`
    insert into auth.users (id, email) values
      ('${USER_A}', 'fin-9903-a@invariant.test'),
      ('${AGENTE_A}', 'fin-9903-a2@invariant.test'),
      ('${USER_B}', 'fin-9903-b@invariant.test')
      on conflict (id) do nothing;

    insert into public.organizations (id, slug, legal_name, display_name) values
      ('${ORG_A}', 'fin-9903-a', 'Financeiro 9903 A', 'Fin A'),
      ('${ORG_B}', 'fin-9903-b', 'Financeiro 9903 B', 'Fin B')
      on conflict (id) do nothing;

    insert into public.user_organizations (user_id, organization_id, role, accepted_at) values
      ('${USER_A}', '${ORG_A}', 'manager', now()),
      ('${AGENTE_A}', '${ORG_A}', 'agent', now()),
      ('${USER_B}', '${ORG_B}', 'manager', now())
      on conflict do nothing;

    insert into public.financial_accounts (id, organization_id, name, currency, opening_balance_cents) values
      ('${CONTA_A}', '${ORG_A}', 'Banco 9903 A', 'BRL', 50000),
      ('${CONTA_EUR_A}', '${ORG_A}', 'Banco EUR 9903 A', 'EUR', 0),
      ('${CONTA_B}', '${ORG_B}', 'Banco 9903 B', 'BRL', 70000)
      on conflict (id) do nothing;

    insert into public.account_plans (id, organization_id, name, direction) values
      ('f9903000-5555-4000-8000-00000000000a', '${ORG_A}', 'Aluguel 9903', 'out'),
      ('f9903000-5555-4000-8000-0000000000a2', '${ORG_A}', 'Venda 9903', 'in'),
      ('f9903000-5555-4000-8000-00000000000b', '${ORG_B}', 'Aluguel 9903 B', 'out')
      on conflict (id) do nothing;

    insert into public.financial_suppliers (id, organization_id, name, default_account_plan_id) values
      ('${FORN_A}', '${ORG_A}', 'Imobiliária 9903', 'f9903000-5555-4000-8000-00000000000a'),
      ('${FORN_B}', '${ORG_B}', 'Imobiliária 9903 B', null)
      on conflict (id) do nothing;
  `);
  sql(`
    ${lancamento(SAIDA_A, ORG_A, CONTA_A, { direction: "out", amount_cents: 20000, supplier_id: FORN_A, entry_date: "2000-01-01" })}
    ${lancamento(ENTRADA_A, ORG_A, CONTA_A, { amount_cents: 30000 })}
    ${lancamento(SAIDA_B, ORG_B, CONTA_B, { direction: "out", amount_cents: 1000, supplier_id: FORN_B })}
    ${lancamento("f9903000-3333-4000-8000-0000000000a3", ORG_A, CONTA_EUR_A, { amount_cents: 777, currency: "EUR", entry_date: "2000-01-01" })}
  `);
  // A entrada de 300,00 é paga; a saída de 200,00 fica pendente e vencida.
  sql(`update public.financial_entries set status = 'paid', paid_at = now() where id = '${ENTRADA_A}';`);
});

describe("o cadastro de fornecedores", () => {
  it("cada empresa lê só os seus fornecedores; a anon não lê nada", () => {
    expect(countAs(USER_A, `select count(*) from public.financial_suppliers where organization_id = '${ORG_B}';`)).toBe(0);
    expect(countAs(USER_A, `select count(*) from public.financial_suppliers where id = '${FORN_A}';`)).toBe(1);
    expect(
      sql(`select has_table_privilege('anon', 'public.financial_suppliers', 'select');`),
    ).toBe("f");
  });

  it("só manager+ cadastra; agent é recusado pela RLS", () => {
    expect(
      writeCountAs(AGENTE_A, `insert into public.financial_suppliers (organization_id, name) values ('${ORG_A}', 'Do agente 9903')`),
    ).toBe(0);
    expect(
      writeCountAs(USER_A, `insert into public.financial_suppliers (organization_id, name) values ('${ORG_A}', 'Contador 9903')`),
    ).toBe(1);
    expect(
      writeCountAs(USER_A, `insert into public.financial_suppliers (organization_id, name) values ('${ORG_B}', 'Intruso 9903')`),
    ).toBe(0);
  });

  it("o nome é único entre os ativos da empresa (sem diferença de maiúscula)", () => {
    expect(() =>
      sql(`insert into public.financial_suppliers (organization_id, name) values ('${ORG_A}', 'IMOBILIÁRIA 9903');`),
    ).toThrow(/financial_suppliers_org_nome_key/);
  });

  it("a categoria padrão precisa ser de saída e da mesma empresa", () => {
    expect(() =>
      sql(`update public.financial_suppliers set default_account_plan_id = 'f9903000-5555-4000-8000-0000000000a2' where id = '${FORN_A}';`),
    ).toThrow(/categoria_do_fornecedor_invalida/);
    expect(() =>
      sql(`update public.financial_suppliers set default_account_plan_id = 'f9903000-5555-4000-8000-00000000000b' where id = '${FORN_A}';`),
    ).toThrow(/categoria_do_fornecedor_invalida/);
  });
});

describe("o fornecedor no lançamento", () => {
  it("entrada com fornecedor é recusada pelo CHECK", () => {
    expect(() =>
      sql(lancamento("f9903000-3333-4000-8000-0000000000c1", ORG_A, CONTA_A, { supplier_id: FORN_A })),
    ).toThrow(/financial_entries_fornecedor_so_em_saida_check/);
  });

  it("fornecedor de outra empresa é recusado (23503)", () => {
    expect(() =>
      sql(lancamento("f9903000-3333-4000-8000-0000000000c2", ORG_A, CONTA_A, { direction: "out", supplier_id: FORN_B })),
    ).toThrow(/fornecedor_de_outra_organizacao/);
  });

  it("apagar o fornecedor com lançamento é recusado (restrict): desativa-se", () => {
    expect(() => sql(`delete from public.financial_suppliers where id = '${FORN_A}';`)).toThrow(/foreign key/);
  });
});

describe("as leituras somadas", () => {
  it("o saldo é inicial + entradas pagas − saídas pagas, conta a conta, na moeda da conta", () => {
    const linhas = sql(`
      select name || ':' || currency || ':' || saldo_cents
        from public.fn_financeiro_saldo_das_contas('${ORG_A}') order by name;
    `);
    // Banco A: 500,00 + 300,00 pagos; a saída de 200,00 está pendente e não entra.
    expect(linhas.split("\n")).toEqual(["Banco 9903 A:BRL:80000", "Banco EUR 9903 A:EUR:0"]);
  });

  it("com a sessão, a A não lê o saldo da B mesmo pedindo pela B", () => {
    expect(
      countAs(USER_A, `select count(*) from public.fn_financeiro_saldo_das_contas('${ORG_B}');`),
    ).toBe(0);
  });

  it("os totais vêm por moeda, nunca somados, e o vencido usa o dia informado", () => {
    const linhas = sql(`
      select currency || ':' || aberto_qtd || ':' || aberto_cents || ':' || vencido_cents || ':' || pago_cents
        from public.fn_financeiro_totais_da_selecao('${ORG_A}', '2026-12-30'::date) order by currency;
    `);
    expect(linhas.split("\n")).toEqual(["BRL:1:20000:20000:30000", "EUR:1:777:777:0"]);
  });

  it("filtra por direção e por fornecedor", () => {
    expect(
      sql(`
        select aberto_cents from public.fn_financeiro_totais_da_selecao(
          '${ORG_A}', '2026-12-30'::date, p_direction => 'out', p_supplier => '${FORN_A}');
      `),
    ).toBe("20000");
    expect(
      sql(`
        select count(*) from public.fn_financeiro_totais_da_selecao(
          '${ORG_A}', '2026-12-30'::date, p_direction => 'in', p_supplier => '${FORN_A}');
      `),
    ).toBe("0");
  });

  it("as funções novas não ficam expostas à anon", () => {
    expect(
      sql(`
        select bool_or(has_function_privilege('anon', p.oid, 'execute'))
          from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and p.proname in ('fn_financeiro_saldo_das_contas', 'fn_financeiro_totais_da_selecao',
                             'fn_lancamento_fornecedor_da_organizacao', 'fn_fornecedor_categoria_da_organizacao');
      `),
    ).toBe("f");
  });
});
