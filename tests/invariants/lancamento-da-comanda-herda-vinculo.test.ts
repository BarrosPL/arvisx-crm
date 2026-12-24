import { beforeAll, describe, expect, it } from "vitest";

import { lastLine, sql } from "./gov-helpers";

/**
 * O LANÇAMENTO DA COMANDA HERDA O CLIENTE E O NEGÓCIO — migration 9852.
 *
 * Achado no teste da conta modelo (24/12/2026): o ganho abriu a comanda #0001
 * da Carla, a comanda foi finalizada, e a ficha dela dizia "Nenhum lançamento
 * ligado". `fn_finalizar_comanda` grava o lançamento com `sale_id` e nada mais;
 * a herança mora no trigger da 9850 (`fn_lancamento_vinculo_da_organizacao`),
 * que é o lugar por onde passam a finalização, o faturar-lote e o estorno.
 *
 * O que se mede:
 *   1. pela função de verdade: a comanda do ganho, finalizada, gera o
 *      lançamento com o contato da comanda e o negócio do vínculo;
 *   2. comanda sem negócio (aberta à mão): só o contato;
 *   3. quem grava diz outro contato: o dele vale (a herança só preenche nulo);
 *   4. o vínculo de comanda de OUTRA organização não é herdado.
 *
 * SABOTAGEM: tirar o bloco `9852` do trigger derruba 1 e 2; trocar `is null`
 * por sobrescrever derruba 3; tirar o filtro de organização da leitura do
 * vínculo derruba 4.
 */

const ORG_A = "f9852000-0000-4000-8000-00000000000a";
const ORG_B = "f9852000-0000-4000-8000-00000000000b";
const USER = "f9852000-1111-4000-8000-00000000000a";
const CONTA_A = "f9852000-2222-4000-8000-00000000000a";
const CONTA_B = "f9852000-2222-4000-8000-00000000000b";
const FORMA_A = "f9852000-3333-4000-8000-00000000000a";
const CONTATO_A = "f9852000-4444-4000-8000-00000000000a";
const OUTRO_CONTATO_A = "f9852000-4444-4000-8000-0000000000a2";
const CONTATO_B = "f9852000-4444-4000-8000-00000000000b";
const FUNIL_A = "f9852000-5555-4000-8000-00000000000a";
const FUNIL_B = "f9852000-5555-4000-8000-00000000000b";
const ETAPA_A = "f9852000-6666-4000-8000-00000000000a";
const ETAPA_B = "f9852000-6666-4000-8000-00000000000b";
const LEAD_A = "f9852000-7777-4000-8000-00000000000a";
const LEAD_B = "f9852000-7777-4000-8000-00000000000b";
/** A comanda aberta pelo ganho do LEAD_A. */
const VENDA_DO_GANHO = "f9852000-8888-4000-8000-0000000000a1";
/** A comanda aberta à mão, sem negócio. */
const VENDA_AVULSA = "f9852000-8888-4000-8000-0000000000a2";
/** A comanda da B, com o vínculo do LEAD_B. */
const VENDA_B = "f9852000-8888-4000-8000-0000000000b1";
const ITEM_DO_GANHO = "f9852000-9999-4000-8000-0000000000a1";

const vinculoDe = (filtro: string) =>
  lastLine(
    sql(`
      select coalesce(contact_id::text, '-') || ',' || coalesce(crm_lead_id::text, '-')
        from public.financial_entries where ${filtro}
       order by created_at desc limit 1;
    `),
  );

const entrada = (id: string, org: string, conta: string, venda: string, extra = "") => `
  insert into public.financial_entries
    (id, organization_id, account_id, sale_id, direction, amount_cents, description, entry_date, status, paid_at, origin${extra ? ", contact_id" : ""})
  values ('${id}', '${org}', '${conta}', '${venda}', 'in', 5000, 'Comanda', '2026-12-24', 'paid', now(), 'sale'${extra ? `, '${extra}'` : ""});
`;

beforeAll(() => {
  // `sales` é tabela de módulo (ADR-0002): nasce na provisionadora.
  sql("select public.fn_financeiro_provisionar();");

  sql(`
    insert into auth.users (id, email) values ('${USER}', 'fin-9852@invariant.test')
      on conflict (id) do nothing;

    insert into public.organizations (id, slug, legal_name, display_name) values
      ('${ORG_A}', 'fin-9852-a', 'Financeiro 9852 A', 'Fin A'),
      ('${ORG_B}', 'fin-9852-b', 'Financeiro 9852 B', 'Fin B')
      on conflict (id) do nothing;

    insert into public.user_organizations (user_id, organization_id, role, accepted_at) values
      ('${USER}', '${ORG_A}', 'manager', now())
      on conflict do nothing;

    insert into public.financial_accounts (id, organization_id, name) values
      ('${CONTA_A}', '${ORG_A}', 'Caixa 9852 A'),
      ('${CONTA_B}', '${ORG_B}', 'Caixa 9852 B')
      on conflict (id) do nothing;

    insert into public.payment_methods (id, organization_id, name, account_id, is_active) values
      ('${FORMA_A}', '${ORG_A}', 'Pix 9852', '${CONTA_A}', true)
      on conflict (id) do nothing;

    insert into public.contacts (id, organization_id, name) values
      ('${CONTATO_A}', '${ORG_A}', 'Carla 9852'),
      ('${OUTRO_CONTATO_A}', '${ORG_A}', 'Outra 9852'),
      ('${CONTATO_B}', '${ORG_B}', 'Cliente 9852 B')
      on conflict (id) do nothing;

    insert into public.crm_pipelines (id, organization_id, name, slug) values
      ('${FUNIL_A}', '${ORG_A}', 'Comercial 9852 A', 'fin-9852-a'),
      ('${FUNIL_B}', '${ORG_B}', 'Comercial 9852 B', 'fin-9852-b')
      on conflict (id) do nothing;

    insert into public.crm_stages (id, organization_id, pipeline_id, name, slug, position, is_won) values
      ('${ETAPA_A}', '${ORG_A}', '${FUNIL_A}', 'Ganho A', 'ganho-9852-a', 1000, true),
      ('${ETAPA_B}', '${ORG_B}', '${FUNIL_B}', 'Ganho B', 'ganho-9852-b', 1000, true)
      on conflict (id) do nothing;

    insert into public.crm_leads (id, organization_id, pipeline_id, stage_id, title, status, contact_id) values
      ('${LEAD_A}', '${ORG_A}', '${FUNIL_A}', '${ETAPA_A}', 'Limpeza 9852', 'won', '${CONTATO_A}'),
      ('${LEAD_B}', '${ORG_B}', '${FUNIL_B}', '${ETAPA_B}', 'Negocio 9852 B', 'won', '${CONTATO_B}')
      on conflict (id) do nothing;

    insert into public.sales (id, organization_id, number, contact_id, status, total_cents, currency) values
      ('${VENDA_DO_GANHO}', '${ORG_A}', 9852, '${CONTATO_A}', 'open', 0, 'BRL'),
      ('${VENDA_AVULSA}', '${ORG_A}', 9853, '${CONTATO_A}', 'open', 0, 'BRL'),
      ('${VENDA_B}', '${ORG_B}', 9852, '${CONTATO_B}', 'open', 0, 'BRL')
      on conflict (id) do nothing;

    insert into public.sale_items
      (id, organization_id, sale_id, description, quantity, unit_price_cents, total_cents, commission_percent)
    values ('${ITEM_DO_GANHO}', '${ORG_A}', '${VENDA_DO_GANHO}', 'Limpeza', 1, 36000, 36000, 0)
      on conflict (id) do nothing;

    -- O vínculo que \`comandaDoGanho\` grava (lib/financeiro/comanda-do-ganho.ts).
    insert into public.crm_lead_links (organization_id, lead_id, target_kind, target_id, link_kind) values
      ('${ORG_A}', '${LEAD_A}', 'order', '${VENDA_DO_GANHO}', 'comanda_no_ganho'),
      ('${ORG_B}', '${LEAD_B}', 'order', '${VENDA_B}', 'comanda_no_ganho')
      on conflict do nothing;
  `);
});

describe("o lançamento da comanda herda cliente e negócio (9852)", () => {
  it("a comanda do ganho, finalizada pela função, gera o lançamento ligado ao contato e ao negócio", () => {
    sql(`
      select set_config('request.jwt.claims', json_build_object('sub', '${USER}')::text, false);
      select public.fn_finalizar_comanda('${ORG_A}'::uuid, '${VENDA_DO_GANHO}'::uuid, '${FORMA_A}'::uuid, 0);
    `);
    expect(vinculoDe(`sale_id = '${VENDA_DO_GANHO}' and origin = 'sale'`)).toBe(`${CONTATO_A},${LEAD_A}`);
  });

  it("comanda sem negócio: só o contato da comanda", () => {
    sql(entrada("f9852000-aaaa-4000-8000-0000000000a2", ORG_A, CONTA_A, VENDA_AVULSA));
    expect(vinculoDe(`id = 'f9852000-aaaa-4000-8000-0000000000a2'`)).toBe(`${CONTATO_A},-`);
  });

  it("o contato que quem grava informa vale; a herança só preenche o que veio vazio", () => {
    sql(entrada("f9852000-aaaa-4000-8000-0000000000a3", ORG_A, CONTA_A, VENDA_DO_GANHO, OUTRO_CONTATO_A));
    expect(vinculoDe(`id = 'f9852000-aaaa-4000-8000-0000000000a3'`)).toBe(`${OUTRO_CONTATO_A},${LEAD_A}`);
  });

  it("o vínculo de outra organização não é herdado", () => {
    // Uma linha da A apontando a comanda da B (só o service role escreve assim):
    // nem o contato nem o negócio da B entram.
    sql(entrada("f9852000-aaaa-4000-8000-0000000000a4", ORG_A, CONTA_A, VENDA_B));
    expect(vinculoDe(`id = 'f9852000-aaaa-4000-8000-0000000000a4'`)).toBe("-,-");
  });
});
