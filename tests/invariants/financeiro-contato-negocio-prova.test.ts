import { beforeAll, describe, expect, it } from "vitest";

import { countAs, sql } from "./gov-helpers";

/**
 * O LANÇAMENTO COM CLIENTE, NEGÓCIO E PROVA — migration 9850.
 *
 * O que é do BANCO, e por isso mora aqui e não no unitário da rota:
 *
 *   1. As colunas novas passam pela RLS de `financial_entries` como as outras:
 *      quem é da A não lê o lançamento da B filtrando pelo contato/negócio dela.
 *   2. Contato ou negócio de OUTRA organização é recusado (23503) mesmo por quem
 *      escreve sem a rota — a FK só exige que exista.
 *   3. O índice único parcial `(organization_id, external_provider, external_ref)`
 *      barra a segunda baixa do mesmo pagamento; outra organização não colide.
 *   4. Depois de pago, provedor, referência e comprovante não mudam (trigger).
 *   5. A recorrência herda o negócio do molde e o contato do negócio.
 */

const ORG_A = "f9850000-0000-4000-8000-00000000000a";
const ORG_B = "f9850000-0000-4000-8000-00000000000b";
const USER_A = "f9850000-1111-4000-8000-00000000000a";
const USER_B = "f9850000-1111-4000-8000-00000000000b";
const CONTA_A = "f9850000-2222-4000-8000-00000000000a";
const CONTA_B = "f9850000-2222-4000-8000-00000000000b";
const FUNIL_A = "f9850000-3333-4000-8000-00000000000a";
const FUNIL_B = "f9850000-3333-4000-8000-00000000000b";
const ETAPA_A = "f9850000-4444-4000-8000-00000000000a";
const ETAPA_B = "f9850000-4444-4000-8000-00000000000b";
const CONTATO_A = "f9850000-5555-4000-8000-00000000000a";
const CONTATO_B = "f9850000-5555-4000-8000-00000000000b";
const LEAD_A = "f9850000-6666-4000-8000-00000000000a";
const LEAD_B = "f9850000-6666-4000-8000-00000000000b";
const MOLDE_A = "f9850000-7777-4000-8000-00000000000a";
const ENTRADA_A = "f9850000-8888-4000-8000-0000000000a1";
const ENTRADA_B = "f9850000-8888-4000-8000-0000000000b1";

function lancamento(
  id: string,
  org: string,
  conta: string,
  extra: Record<string, string | null> = {},
): string {
  const cols = ["id", "organization_id", "account_id", "direction", "amount_cents", "description", "entry_date"];
  const vals = [`'${id}'`, `'${org}'`, `'${conta}'`, "'in'", "10000", "'Parcela'", "'2026-12-01'"];
  for (const [k, v] of Object.entries(extra)) {
    cols.push(k);
    vals.push(v === null ? "null" : `'${v}'`);
  }
  return `insert into public.financial_entries (${cols.join(", ")}) values (${vals.join(", ")});`;
}

beforeAll(() => {
  sql(`
    insert into auth.users (id, email) values
      ('${USER_A}', 'fin-9850-a@invariant.test'),
      ('${USER_B}', 'fin-9850-b@invariant.test')
      on conflict (id) do nothing;

    insert into public.organizations (id, slug, legal_name, display_name) values
      ('${ORG_A}', 'fin-9850-a', 'Financeiro 9850 A', 'Fin A'),
      ('${ORG_B}', 'fin-9850-b', 'Financeiro 9850 B', 'Fin B')
      on conflict (id) do nothing;

    insert into public.user_organizations (user_id, organization_id, role, accepted_at) values
      ('${USER_A}', '${ORG_A}', 'manager', now()),
      ('${USER_B}', '${ORG_B}', 'manager', now())
      on conflict do nothing;

    insert into public.financial_accounts (id, organization_id, name) values
      ('${CONTA_A}', '${ORG_A}', 'Caixa 9850 A'),
      ('${CONTA_B}', '${ORG_B}', 'Caixa 9850 B')
      on conflict (id) do nothing;

    insert into public.contacts (id, organization_id, display_name, phone_number) values
      ('${CONTATO_A}', '${ORG_A}', 'Cliente 9850 A', '+5531900098501'),
      ('${CONTATO_B}', '${ORG_B}', 'Cliente 9850 B', '+5531900098502')
      on conflict do nothing;

    insert into public.crm_pipelines (id, organization_id, name, slug) values
      ('${FUNIL_A}', '${ORG_A}', 'Vendas 9850 A', 'fin-9850-a'),
      ('${FUNIL_B}', '${ORG_B}', 'Vendas 9850 B', 'fin-9850-b')
      on conflict (id) do nothing;

    insert into public.crm_stages (id, organization_id, pipeline_id, name, slug, position, is_won) values
      ('${ETAPA_A}', '${ORG_A}', '${FUNIL_A}', 'Ganho A', 'ganho-9850-a', 1000, true),
      ('${ETAPA_B}', '${ORG_B}', '${FUNIL_B}', 'Ganho B', 'ganho-9850-b', 1000, true)
      on conflict (id) do nothing;

    insert into public.crm_leads (id, organization_id, pipeline_id, stage_id, title, status, contact_id) values
      ('${LEAD_A}', '${ORG_A}', '${FUNIL_A}', '${ETAPA_A}', 'Negocio 9850 A', 'won', '${CONTATO_A}'),
      ('${LEAD_B}', '${ORG_B}', '${FUNIL_B}', '${ETAPA_B}', 'Negocio 9850 B', 'won', '${CONTATO_B}')
      on conflict (id) do nothing;

    insert into public.recurring_entries
      (id, organization_id, crm_lead_id, name, account_id, direction, amount_cents, currency, day_of_month)
    values
      ('${MOLDE_A}', '${ORG_A}', '${LEAD_A}', 'Mensalidade 9850', '${CONTA_A}', 'in', 10000, 'BRL', 1)
      on conflict (id) do nothing;
  `);
  sql(`
    ${lancamento(ENTRADA_A, ORG_A, CONTA_A, { contact_id: CONTATO_A, crm_lead_id: LEAD_A })}
    ${lancamento(ENTRADA_B, ORG_B, CONTA_B, { contact_id: CONTATO_B, crm_lead_id: LEAD_B })}
  `);
});

describe("as colunas novas (9850)", () => {
  it("contact_id e crm_lead_id são FKs on delete set null", () => {
    expect(
      sql(`
        select string_agg(a.attname::text || ':' || c.confdeltype::text, ',' order by a.attname)
          from pg_constraint c
          join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
         where c.conrelid = 'public.financial_entries'::regclass
           and c.contype = 'f'
           and a.attname in ('contact_id', 'crm_lead_id');
      `),
    ).toBe("contact_id:n,crm_lead_id:n");
  });

  it("o índice da referência externa é UNIQUE e PARCIAL", () => {
    const def = sql(`
      select indexdef from pg_indexes
       where schemaname = 'public' and indexname = 'financial_entries_ref_externa_uidx';
    `);
    expect(def).toContain("UNIQUE INDEX");
    expect(def).toContain("external_ref IS NOT NULL");
  });

  it("provedor fora do vocabulário é recusado; referência sem provedor também", () => {
    expect(() =>
      sql(lancamento("f9850000-8888-4000-8000-0000000000c1", ORG_A, CONTA_A, { external_provider: "boleto" })),
    ).toThrow(/financial_entries_external_provider_check/);
    expect(() =>
      sql(lancamento("f9850000-8888-4000-8000-0000000000c2", ORG_A, CONTA_A, { external_ref: "pay_1" })),
    ).toThrow(/financial_entries_external_ref_exige_provedor/);
  });
});

describe("isolamento por empresa nas colunas novas", () => {
  it("quem é da A não lê, pelo contato ou pelo negócio, o lançamento da B", () => {
    expect(
      countAs(USER_A, `select count(*) from public.financial_entries where contact_id = '${CONTATO_B}';`),
    ).toBe(0);
    expect(
      countAs(USER_A, `select count(*) from public.financial_entries where crm_lead_id = '${LEAD_B}';`),
    ).toBe(0);
    expect(
      countAs(USER_A, `select count(*) from public.financial_entries where crm_lead_id = '${LEAD_A}';`),
    ).toBe(1);
  });

  it("vincular contato ou negócio de outra organização é recusado (23503), até pela service role", () => {
    expect(() =>
      sql(lancamento("f9850000-8888-4000-8000-0000000000d1", ORG_A, CONTA_A, { contact_id: CONTATO_B })),
    ).toThrow(/contato_de_outra_organizacao/);
    expect(() =>
      sql(lancamento("f9850000-8888-4000-8000-0000000000d2", ORG_A, CONTA_A, { crm_lead_id: LEAD_B })),
    ).toThrow(/negocio_de_outra_organizacao/);
    expect(() =>
      sql(`update public.financial_entries set contact_id = '${CONTATO_B}' where id = '${ENTRADA_A}';`),
    ).toThrow(/contato_de_outra_organizacao/);
  });

  it("só o negócio informado: o contato vem do negócio", () => {
    sql(lancamento("f9850000-8888-4000-8000-0000000000e1", ORG_A, CONTA_A, { crm_lead_id: LEAD_A }));
    expect(
      sql(`select contact_id from public.financial_entries where id = 'f9850000-8888-4000-8000-0000000000e1';`),
    ).toBe(CONTATO_A);
  });
});

describe("a baixa dupla do mesmo pagamento", () => {
  it("a mesma referência do mesmo provedor na mesma organização é recusada pelo índice", () => {
    sql(
      lancamento("f9850000-8888-4000-8000-0000000000f1", ORG_A, CONTA_A, {
        status: "paid",
        paid_at: "2026-12-02T12:00:00Z",
        external_provider: "asaas",
        external_ref: "pay_9850",
      }),
    );
    expect(() =>
      sql(`
        ${lancamento("f9850000-8888-4000-8000-0000000000f2", ORG_A, CONTA_A)}
        update public.financial_entries
           set status = 'paid', paid_at = now(), external_provider = 'asaas', external_ref = 'pay_9850'
         where id = 'f9850000-8888-4000-8000-0000000000f2';
      `),
    ).toThrow(/financial_entries_ref_externa_uidx/);
  });

  it("a mesma referência em OUTRA organização, ou em outro provedor, não colide", () => {
    expect(() =>
      sql(`
        ${lancamento("f9850000-8888-4000-8000-0000000000f3", ORG_B, CONTA_B, {
          external_provider: "asaas",
          external_ref: "pay_9850",
        })}
        ${lancamento("f9850000-8888-4000-8000-0000000000f4", ORG_A, CONTA_A, {
          external_provider: "pix",
          external_ref: "pay_9850",
        })}
      `),
    ).not.toThrow();
  });
});

describe("pago é imutável — também a prova", () => {
  it("a prova gravada JUNTO com a baixa passa", () => {
    expect(() =>
      sql(`
        update public.financial_entries
           set status = 'paid', paid_at = now(), external_provider = 'pix',
               external_ref = 'e2e-9850-a', proof_url = 'https://exemplo.test/comprovante.pdf'
         where id = '${ENTRADA_A}';
      `),
    ).not.toThrow();
  });

  it.each([
    ["external_ref", "'outra-ref'"],
    ["external_provider", "'asaas'"],
    ["proof_url", "null"],
  ])("depois de pago, %s não muda", (coluna, valor) => {
    expect(() =>
      sql(`update public.financial_entries set ${coluna} = ${valor} where id = '${ENTRADA_A}';`),
    ).toThrow(/lancamento_pago_imutavel/);
  });

  it("o que já era imutável continua (valor)", () => {
    expect(() =>
      sql(`update public.financial_entries set amount_cents = 1 where id = '${ENTRADA_A}';`),
    ).toThrow(/lancamento_pago_imutavel/);
  });
});

describe("a recorrência herda negócio e contato", () => {
  it("o lançamento gerado do molde nasce com o negócio do molde e o contato do negócio", () => {
    sql(`
      insert into public.financial_entries
        (organization_id, account_id, direction, amount_cents, description, entry_date,
         status, origin, recurring_entry_id)
      values ('${ORG_A}', '${CONTA_A}', 'in', 10000, 'Mensalidade 9850', '2026-12-01',
              'pending', 'recurring', '${MOLDE_A}');
    `);
    expect(
      sql(`
        select crm_lead_id || ',' || contact_id from public.financial_entries
         where recurring_entry_id = '${MOLDE_A}';
      `),
    ).toBe(`${LEAD_A},${CONTATO_A}`);
  });
});
