import { beforeAll, describe, expect, it } from "vitest";

import { sql } from "./gov-helpers";

/**
 * UM LANÇAMENTO SÓ SE ESTORNA UMA VEZ — migration 9853.
 *
 * A leitura de "já estornado" em `lib/financeiro/estorno.ts` não fecha a
 * corrida de dois estornos simultâneos; o índice único parcial em
 * `reverses_entry_id` fecha. O que é do BANCO, e por isso mora aqui:
 *
 *   1. o índice existe, é UNIQUE e é PARCIAL (`reverses_entry_id IS NOT NULL`);
 *   2. o segundo contra-lançamento do mesmo lançamento é recusado com 23505,
 *      nomeando o índice (é por esse nome que a regra devolve "já estornado");
 *   3. estornos de lançamentos DIFERENTES não colidem, e lançamento comum
 *      (sem `reverses_entry_id`) não entra na conta.
 */

const ORG = "f9853000-0000-4000-8000-00000000000a";
const CONTA = "f9853000-2222-4000-8000-00000000000a";
const PAGO_1 = "f9853000-8888-4000-8000-0000000000a1";
const PAGO_2 = "f9853000-8888-4000-8000-0000000000a2";
const ESTORNO_1 = "f9853000-9999-4000-8000-0000000000b1";
const ESTORNO_1_DE_NOVO = "f9853000-9999-4000-8000-0000000000b2";
const ESTORNO_2 = "f9853000-9999-4000-8000-0000000000b3";

function estorno(id: string, original: string): string {
  return `insert into public.financial_entries
    (id, organization_id, account_id, direction, amount_cents, description, status, paid_at, origin, reverses_entry_id)
    values ('${id}', '${ORG}', '${CONTA}', 'out', 10000, 'Estorno', 'paid', now(), 'reversal', '${original}');`;
}

beforeAll(() => {
  sql(`
    insert into public.organizations (id, slug, legal_name, display_name) values
      ('${ORG}', 'fin-9853', 'Financeiro 9853', 'Fin 9853')
      on conflict (id) do nothing;

    insert into public.financial_accounts (id, organization_id, name) values
      ('${CONTA}', '${ORG}', 'Caixa 9853')
      on conflict (id) do nothing;

    insert into public.financial_entries
      (id, organization_id, account_id, direction, amount_cents, description, status, paid_at) values
      ('${PAGO_1}', '${ORG}', '${CONTA}', 'in', 10000, 'Consulta', 'paid', now()),
      ('${PAGO_2}', '${ORG}', '${CONTA}', 'in', 10000, 'Retorno', 'paid', now())
      on conflict (id) do nothing;
  `);
});

describe("um contra-lançamento por lançamento", () => {
  it("o índice é UNIQUE e PARCIAL em reverses_entry_id", () => {
    const def = sql(`
      select indexdef from pg_indexes
       where schemaname = 'public' and indexname = 'financial_entries_um_estorno_por_lancamento_uidx';
    `);
    expect(def).toContain("UNIQUE INDEX");
    expect(def).toContain("(reverses_entry_id)");
    expect(def).toContain("reverses_entry_id IS NOT NULL");
  });

  it("o segundo estorno do mesmo lançamento é recusado pelo índice", () => {
    sql(estorno(ESTORNO_1, PAGO_1));
    expect(() => sql(estorno(ESTORNO_1_DE_NOVO, PAGO_1))).toThrow(
      /financial_entries_um_estorno_por_lancamento_uidx/,
    );
    expect(
      sql(`select count(*) from public.financial_entries where reverses_entry_id = '${PAGO_1}';`),
    ).toBe("1");
  });

  it("estorno de outro lançamento não colide; lançamento comum não entra na conta", () => {
    expect(() => sql(estorno(ESTORNO_2, PAGO_2))).not.toThrow();
    expect(
      sql(`select count(*) from public.financial_entries
            where organization_id = '${ORG}' and reverses_entry_id is null;`),
    ).toBe("2");
  });
});
