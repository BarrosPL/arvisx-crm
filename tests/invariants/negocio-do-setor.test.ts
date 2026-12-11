import { beforeAll, describe, expect, it } from "vitest";

import { countAs, sql, writeCountAs } from "./gov-helpers";

/**
 * O atendente vê os NEGÓCIOS do próprio SETOR (migration 9836).
 *
 * A 9214 deu o modo `visibility_mode = 'own_and_sector'` às CONVERSAS e deixou
 * `crm_leads` no `else false`: quem escolhia o modo via o Inbox por setor e o
 * kanban "só os seus". A 9836 estende só `fn_can_view_lead`: o papel restrito vê
 * o negócio cujo DONO está num setor em que ele também está. Não há `sector_id`
 * em `crm_leads`; o setor do negócio é o do dono.
 *
 * O que esta cerca prende:
 *   · vê o seu e o do colega de setor; NÃO vê o de outro setor nem o sem dono;
 *   · gestor/admin veem tudo (ramo anterior da função, intocado);
 *   · as filhas (atividades) herdam a régua;
 *   · escrita usa a mesma função: edita/cria no setor, não fora dele;
 *   · os outros modos (`own`, `own_and_unassigned`, `all`, ausente) não mudam;
 *   · outra organização continua isolada.
 */

const ORG_A = "98369836-0a00-4000-8000-000000000001";
const ORG_B = "98369836-0b00-4000-8000-000000000001";

const ANA = "98369836-aa00-4000-8000-000000000001"; // agent, setor Portuguesa
const NATALIA = "98369836-aa00-4000-8000-000000000002"; // agent, setor Portuguesa
const CAIO = "98369836-aa00-4000-8000-000000000003"; // agent, setor Espanhola
const SEM_SETOR = "98369836-aa00-4000-8000-000000000004"; // agent, sem setor
const GERENTE = "98369836-aa00-4000-8000-000000000005"; // manager
const ADMIN = "98369836-aa00-4000-8000-000000000006"; // admin
const AGENTE_B = "98369836-aa00-4000-8000-000000000007"; // agent da org B

const PORTUGUESA = "98369836-5e00-4000-8000-000000000001";
const ESPANHOLA = "98369836-5e00-4000-8000-000000000002";

const FUNIL = "98369836-f100-4000-8000-000000000001";
const ETAPA = "98369836-e100-4000-8000-000000000001";
const FUNIL_B = "98369836-f100-4000-8000-0000000000b1";
const ETAPA_B = "98369836-e100-4000-8000-0000000000b1";

const DA_ANA = "98369836-1e00-4000-8000-000000000001";
const DA_NATALIA = "98369836-1e00-4000-8000-000000000002";
const DO_CAIO = "98369836-1e00-4000-8000-000000000003";
const SEM_DONO = "98369836-1e00-4000-8000-000000000004";
const DO_SEM_SETOR = "98369836-1e00-4000-8000-000000000005";
const DA_ORG_B = "98369836-1e00-4000-8000-0000000000b1";

const TODOS_DA_ORG_A = 5;

const naOrgA = (modo: string) =>
  sql(`update public.organizations set settings = jsonb_build_object('visibility_mode','${modo}') where id = '${ORG_A}'`);

const negocios = (usuario: string) =>
  countAs(usuario, `select count(*) from public.crm_leads where organization_id = '${ORG_A}';`);

const negocio = (usuario: string, id: string) =>
  countAs(usuario, `select count(*) from public.crm_leads where id = '${id}';`);

beforeAll(() => {
  sql(`
    insert into auth.users (id, email) values
      ('${ANA}',       'ana@9836.test'),
      ('${NATALIA}',   'natalia@9836.test'),
      ('${CAIO}',      'caio@9836.test'),
      ('${SEM_SETOR}', 'semsetor@9836.test'),
      ('${GERENTE}',   'gerente@9836.test'),
      ('${ADMIN}',     'admin@9836.test'),
      ('${AGENTE_B}',  'agente-b@9836.test')
    on conflict (id) do nothing;

    insert into public.organizations (id, slug, legal_name, display_name, settings) values
      ('${ORG_A}', 'negocio-setor-a', 'Negocio Setor A', 'Negocio Setor A', '{"visibility_mode":"own_and_sector"}'::jsonb),
      ('${ORG_B}', 'negocio-setor-b', 'Negocio Setor B', 'Negocio Setor B', '{"visibility_mode":"own_and_sector"}'::jsonb)
    on conflict (id) do nothing;

    insert into public.user_organizations (user_id, organization_id, role, accepted_at) values
      ('${ANA}',       '${ORG_A}', 'agent',   now()),
      ('${NATALIA}',   '${ORG_A}', 'agent',   now()),
      ('${CAIO}',      '${ORG_A}', 'agent',   now()),
      ('${SEM_SETOR}', '${ORG_A}', 'agent',   now()),
      ('${GERENTE}',   '${ORG_A}', 'manager', now()),
      ('${ADMIN}',     '${ORG_A}', 'admin',   now()),
      ('${AGENTE_B}',  '${ORG_B}', 'agent',   now())
    on conflict do nothing;

    insert into public.attendant_sectors (id, organization_id, name) values
      ('${PORTUGUESA}', '${ORG_A}', 'Portuguesa'),
      ('${ESPANHOLA}',  '${ORG_A}', 'Espanhola')
    on conflict (id) do nothing;

    insert into public.attendant_sector_members (organization_id, sector_id, user_id) values
      ('${ORG_A}', '${PORTUGUESA}', '${ANA}'),
      ('${ORG_A}', '${PORTUGUESA}', '${NATALIA}'),
      ('${ORG_A}', '${ESPANHOLA}',  '${CAIO}')
    on conflict do nothing;

    insert into public.crm_pipelines (id, organization_id, name, slug) values
      ('${FUNIL}',   '${ORG_A}', 'Funil', 'funil-9836'),
      ('${FUNIL_B}', '${ORG_B}', 'Funil', 'funil-9836-b')
    on conflict (id) do nothing;

    insert into public.crm_stages (id, organization_id, pipeline_id, name, slug, position) values
      ('${ETAPA}',   '${ORG_A}', '${FUNIL}',   'Etapa', 'etapa-9836',   1000),
      ('${ETAPA_B}', '${ORG_B}', '${FUNIL_B}', 'Etapa', 'etapa-9836-b', 1000)
    on conflict (id) do nothing;

    insert into public.crm_leads (id, organization_id, pipeline_id, stage_id, title, owner_user_id) values
      ('${DA_ANA}',       '${ORG_A}', '${FUNIL}',   '${ETAPA}',   'da Ana',               '${ANA}'),
      ('${DA_NATALIA}',   '${ORG_A}', '${FUNIL}',   '${ETAPA}',   'da Natalia (setor)',   '${NATALIA}'),
      ('${DO_CAIO}',      '${ORG_A}', '${FUNIL}',   '${ETAPA}',   'do Caio (outro setor)', '${CAIO}'),
      ('${SEM_DONO}',     '${ORG_A}', '${FUNIL}',   '${ETAPA}',   'sem dono',             null),
      ('${DO_SEM_SETOR}', '${ORG_A}', '${FUNIL}',   '${ETAPA}',   'de quem nao tem setor', '${SEM_SETOR}'),
      ('${DA_ORG_B}',     '${ORG_B}', '${FUNIL_B}', '${ETAPA_B}', 'da outra org',         '${AGENTE_B}')
    on conflict (id) do nothing;

    insert into public.crm_lead_activities (organization_id, lead_id, source_module, type, payload) values
      ('${ORG_A}', '${DA_NATALIA}', 'teste', 'note', '{}'::jsonb),
      ('${ORG_A}', '${DO_CAIO}',    'teste', 'note', '{}'::jsonb);
  `);
});

describe("migration 9836 — o atendente vê os negócios do próprio setor", () => {
  it("vê o seu e o do colega de setor, e só esses", () => {
    expect(negocio(ANA, DA_ANA)).toBe(1);
    expect(negocio(ANA, DA_NATALIA)).toBe(1);
    expect(negocios(ANA)).toBe(2);
    expect(negocios(NATALIA)).toBe(2);
  });

  it("o negócio de OUTRO setor continua invisível", () => {
    expect(negocio(ANA, DO_CAIO)).toBe(0);
    expect(negocios(CAIO)).toBe(1);
  });

  it("o negócio SEM DONO fica invisível para o agente (é por isso que o dono é atribuído na entrada)", () => {
    expect(negocio(ANA, SEM_DONO)).toBe(0);
    expect(negocio(CAIO, SEM_DONO)).toBe(0);
  });

  it("quem não tem setor vê só os seus, e ninguém vê o dele", () => {
    expect(negocios(SEM_SETOR)).toBe(1);
    expect(negocio(ANA, DO_SEM_SETOR)).toBe(0);
  });

  it("gestor e administrador veem toda a organização, e só ela", () => {
    expect(negocios(GERENTE)).toBe(TODOS_DA_ORG_A);
    expect(negocios(ADMIN)).toBe(TODOS_DA_ORG_A);
    expect(negocio(GERENTE, DA_ORG_B)).toBe(0);
  });

  it("outra organização continua isolada, nas duas direções", () => {
    expect(negocio(AGENTE_B, DA_ANA)).toBe(0);
    expect(negocio(ANA, DA_ORG_B)).toBe(0);
  });

  it("as atividades do negócio herdam a régua", () => {
    const atividades = (u: string) =>
      countAs(u, `select count(*) from public.crm_lead_activities where organization_id = '${ORG_A}';`);
    expect(atividades(ANA)).toBe(1); // a do negócio da Natália; a do Caio fica fora
    expect(atividades(CAIO)).toBe(1);
    expect(atividades(SEM_SETOR)).toBe(0);
  });

  it("escrita usa a mesma régua: edita no setor, não fora dele nem o sem dono", () => {
    const edita = (u: string, id: string) =>
      writeCountAs(u, `update public.crm_leads set title = title where id = '${id}'`);
    expect(edita(ANA, DA_NATALIA)).toBe(1);
    expect(edita(ANA, DO_CAIO)).toBe(0);
    expect(edita(ANA, SEM_DONO)).toBe(0);
  });

  it("cria negócio no nome de quem é do setor, e não no de outro setor", () => {
    const cria = (u: string, dono: string) =>
      writeCountAs(
        u,
        `insert into public.crm_leads (organization_id, pipeline_id, stage_id, title, owner_user_id)
         values ('${ORG_A}', '${FUNIL}', '${ETAPA}', 'novo 9836', '${dono}')`,
      );
    expect(cria(ANA, ANA)).toBe(1);
    expect(cria(ANA, NATALIA)).toBe(1);
    expect(cria(ANA, CAIO)).toBe(0);
    sql(`delete from public.crm_leads where title = 'novo 9836'`);
  });

  it("controle negativo: os outros modos seguem como eram", () => {
    try {
      naOrgA("own");
      expect(negocios(ANA)).toBe(1);
      naOrgA("own_and_unassigned");
      expect(negocios(ANA)).toBe(2); // o dela + o sem dono
      expect(negocio(ANA, DA_NATALIA)).toBe(0);
      naOrgA("all");
      expect(negocios(ANA)).toBe(TODOS_DA_ORG_A);
    } finally {
      naOrgA("own_and_sector");
    }
  });

  it("o helper e a função de visibilidade não são executáveis pelo anon", () => {
    const privilegio = (fn: string) =>
      sql(`select has_function_privilege('anon', '${fn}'::regprocedure::oid, 'EXECUTE')`);
    expect(privilegio("public.fn_dono_e_do_meu_setor(uuid, uuid)")).toBe("f");
    expect(privilegio("public.fn_can_view_lead(uuid, uuid)")).toBe("f");
  });
});
