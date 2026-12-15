import { beforeAll, describe, expect, it } from "vitest";

import { lastLine, sql } from "./gov-helpers";

/**
 * O RESPONSÁVEL DO NEGÓCIO NA CONVERSA, SEM ATRIBUIR (migration 9846).
 *
 * A conversa de pós-venda fica SEM atendente de propósito (atribuir cala a IA),
 * mas o cliente tem dono: o responsável do negócio aberto. Três provas, no
 * banco de verdade, como `authenticated`:
 *
 *  1. VISIBILIDADE — em `own_and_sector`, a atendente dona do negócio aberto lê a
 *     conversa SEM atendente do contato dela, mesmo sem setor na conversa; não lê
 *     a conversa do cliente dela que está com um COLEGA, nem a de negócio
 *     perdido, nem a do negócio de outra pessoa, nem a de outra organização.
 *  2. CAMPO CALCULADO — `responsaveis_do_negocio(c)` devolve os donos dos
 *     negócios abertos (todos, mais recente primeiro) e respeita a RLS de
 *     `crm_leads`: a atendente em modo restrito não descobre o dono do negócio
 *     de quem ela não pode ver.
 *  3. MINHAS — `fn_inbox_contagens` conta a conversa sem atendente do negócio
 *     dela, e não conta a do colega nem a fechada.
 *
 * E o que NÃO pode mudar: nada disso grava dono, `assignee_kind` ou silêncio.
 */

const ORG = "98469846-aaaa-4000-8000-000000000001";
const ORG_B = "98469846-bbbb-4000-8000-000000000001";

const JAQUE = "98469846-1111-4000-8000-000000000001"; // agent, setor Portuguesa
const EMER = "98469846-1111-4000-8000-000000000002"; // agent, setor Espanhola
const GERENTE = "98469846-1111-4000-8000-000000000003"; // manager
const AGENTE_B = "98469846-1112-4000-8000-000000000001"; // agent da outra org

const SETOR_PT = "98469846-5ec0-4000-8000-000000000001";
const SETOR_ES = "98469846-5ec0-4000-8000-000000000002";

const CANAL = "98469846-c2a0-4000-8000-000000000001";
const CANAL_B = "98469846-c2b0-4000-8000-000000000001";

const K_DA_JAQUE = "98469846-c001-4000-8000-000000000001"; // negócio aberto da Jaque
const K_COM_COLEGA = "98469846-c001-4000-8000-000000000002"; // negócio da Jaque, conversa com o Emer
const K_PERDIDO = "98469846-c001-4000-8000-000000000003"; // negócio da Jaque, perdido
const K_DO_EMER = "98469846-c001-4000-8000-000000000004"; // negócio aberto do Emer
const K_DOIS_DONOS = "98469846-c001-4000-8000-000000000005"; // Jaque (antigo) + Emer (recente)
const K_FECHADA = "98469846-c001-4000-8000-000000000006"; // negócio da Jaque, conversa fechada
const K_ORG_B = "98469846-c001-4000-8000-000000000011";

const C_DA_JAQUE = "98469846-c0a0-4000-8000-000000000001";
const C_COM_COLEGA = "98469846-c0a0-4000-8000-000000000002";
const C_PERDIDO = "98469846-c0a0-4000-8000-000000000003";
const C_DO_EMER = "98469846-c0a0-4000-8000-000000000004";
const C_DOIS_DONOS = "98469846-c0a0-4000-8000-000000000005";
const C_FECHADA = "98469846-c0a0-4000-8000-000000000006";
const C_ORG_B = "98469846-c0b0-4000-8000-000000000001";

const FUNIL = "98469846-f000-4000-8000-000000000001";
const ETAPA = "98469846-e000-4000-8000-000000000001";
const FUNIL_B = "98469846-f000-4000-8000-000000000002";
const ETAPA_B = "98469846-e000-4000-8000-000000000002";

function como(usuario: string, consulta: string): string {
  return lastLine(
    sql(`
      set role authenticated;
      select set_config('request.jwt.claims', '{"sub":"${usuario}"}', false);
      ${consulta}
    `),
  );
}

function visiveis(usuario: string, organizacao: string = ORG): string[] {
  const linha = como(
    usuario,
    `select coalesce(string_agg(id::text, ',' order by id), 'vazio')
       from public.conversations where organization_id = '${organizacao}';`,
  );
  return linha === "vazio" ? [] : linha.split(",");
}

function responsaveis(usuario: string, conversa: string): string {
  return como(
    usuario,
    `select coalesce(nullif(array_to_string(public.responsaveis_do_negocio(c), ','), ''), 'vazio')
       from public.conversations c where c.id = '${conversa}';`,
  );
}

function minhas(usuario: string): number {
  const json = como(
    usuario,
    `select public.fn_inbox_contagens(p_org => '${ORG}', p_usuario => '${usuario}')::text;`,
  );
  return Number(JSON.parse(json).mine);
}

beforeAll(() => {
  sql(`
    insert into auth.users (id, email) values
      ('${JAQUE}',    'jaque@9846.test'),
      ('${EMER}',     'emer@9846.test'),
      ('${GERENTE}',  'gerente@9846.test'),
      ('${AGENTE_B}', 'agente-b@9846.test')
    on conflict (id) do nothing;

    insert into public.organizations (id, slug, legal_name, display_name, settings) values
      ('${ORG}',   'resp-9846',   'Resp', 'Resp', '{"visibility_mode":"own_and_sector"}'::jsonb),
      ('${ORG_B}', 'resp-9846-b', 'Resp B', 'Resp B', '{"visibility_mode":"own_and_sector"}'::jsonb)
    on conflict (id) do nothing;

    insert into public.user_organizations (user_id, organization_id, role, accepted_at) values
      ('${JAQUE}',    '${ORG}',   'agent',   now()),
      ('${EMER}',     '${ORG}',   'agent',   now()),
      ('${GERENTE}',  '${ORG}',   'manager', now()),
      ('${AGENTE_B}', '${ORG_B}', 'agent',   now())
    on conflict do nothing;

    insert into public.attendant_sectors (id, organization_id, name) values
      ('${SETOR_PT}', '${ORG}', 'Portuguesa'),
      ('${SETOR_ES}', '${ORG}', 'Espanhola')
    on conflict (id) do nothing;

    insert into public.attendant_sector_members (organization_id, user_id, sector_id) values
      ('${ORG}', '${JAQUE}', '${SETOR_PT}'),
      ('${ORG}', '${EMER}',  '${SETOR_ES}')
    on conflict do nothing;

    do $canal$ begin
      insert into public.channel_sessions (id, organization_id, waha_session_name, webhook_secret_encrypted)
        values ('${CANAL}', '${ORG}', 'resp-9846', '\\x00'::bytea);
      insert into public.channel_sessions (id, organization_id, waha_session_name, webhook_secret_encrypted)
        values ('${CANAL_B}', '${ORG_B}', 'resp-9846-b', '\\x00'::bytea);
    exception when unique_violation then null; end $canal$;

    insert into public.contacts (id, organization_id, display_name) values
      ('${K_DA_JAQUE}',   '${ORG}',   'Cliente da Jaque'),
      ('${K_COM_COLEGA}', '${ORG}',   'Cliente da Jaque com o Emer'),
      ('${K_PERDIDO}',    '${ORG}',   'Cliente perdido'),
      ('${K_DO_EMER}',    '${ORG}',   'Cliente do Emer'),
      ('${K_DOIS_DONOS}', '${ORG}',   'Cliente de dois'),
      ('${K_FECHADA}',    '${ORG}',   'Cliente da conversa fechada'),
      ('${K_ORG_B}',      '${ORG_B}', 'Cliente da outra org')
    on conflict (id) do nothing;

    insert into public.crm_pipelines (id, organization_id, name, slug) values
      ('${FUNIL}',   '${ORG}',   'Funil', 'funil-9846'),
      ('${FUNIL_B}', '${ORG_B}', 'Funil', 'funil-9846-b')
    on conflict (id) do nothing;

    insert into public.crm_stages (id, organization_id, pipeline_id, name, slug, position) values
      ('${ETAPA}',   '${ORG}',   '${FUNIL}',   'Etapa', 'etapa-9846',   1000),
      ('${ETAPA_B}', '${ORG_B}', '${FUNIL_B}', 'Etapa', 'etapa-9846-b', 1000)
    on conflict (id) do nothing;

    insert into public.crm_leads (organization_id, pipeline_id, stage_id, title, owner_user_id, contact_id, updated_at) values
      ('${ORG}',   '${FUNIL}',   '${ETAPA}',   'da Jaque',          '${JAQUE}',    '${K_DA_JAQUE}',   now()),
      ('${ORG}',   '${FUNIL}',   '${ETAPA}',   'da Jaque, colega',  '${JAQUE}',    '${K_COM_COLEGA}', now()),
      ('${ORG}',   '${FUNIL}',   '${ETAPA}',   'do Emer',           '${EMER}',     '${K_DO_EMER}',    now()),
      ('${ORG}',   '${FUNIL}',   '${ETAPA}',   'dois: Jaque antigo','${JAQUE}',    '${K_DOIS_DONOS}', now() - interval '2 days'),
      ('${ORG}',   '${FUNIL}',   '${ETAPA}',   'dois: Emer recente','${EMER}',     '${K_DOIS_DONOS}', now()),
      ('${ORG}',   '${FUNIL}',   '${ETAPA}',   'da Jaque, fechada', '${JAQUE}',    '${K_FECHADA}',    now()),
      ('${ORG_B}', '${FUNIL_B}', '${ETAPA_B}', 'da outra org',      '${AGENTE_B}', '${K_ORG_B}',      now());

    insert into public.crm_leads (organization_id, pipeline_id, stage_id, title, owner_user_id, contact_id, status, closed_at, lost_reason) values
      ('${ORG}', '${FUNIL}', '${ETAPA}', 'da Jaque, perdido', '${JAQUE}', '${K_PERDIDO}', 'lost', now(), 'no_response');

    insert into public.conversations
      (id, organization_id, contact_id, channel_session_id, status, assigned_to_user_id, assigned_at, sector_id)
    values
      ('${C_DA_JAQUE}',   '${ORG}',   '${K_DA_JAQUE}',   '${CANAL}',   'open',    null,          null,  null),
      ('${C_COM_COLEGA}', '${ORG}',   '${K_COM_COLEGA}', '${CANAL}',   'claimed', '${EMER}',     now(), null),
      ('${C_PERDIDO}',    '${ORG}',   '${K_PERDIDO}',    '${CANAL}',   'open',    null,          null,  null),
      ('${C_DO_EMER}',    '${ORG}',   '${K_DO_EMER}',    '${CANAL}',   'open',    null,          null,  null),
      ('${C_DOIS_DONOS}', '${ORG}',   '${K_DOIS_DONOS}', '${CANAL}',   'open',    null,          null,  null),
      ('${C_FECHADA}',    '${ORG}',   '${K_FECHADA}',    '${CANAL}',   'closed',  null,          null,  null),
      ('${C_ORG_B}',      '${ORG_B}', '${K_ORG_B}',      '${CANAL_B}', 'open',    null,          null,  null)
    on conflict (id) do nothing;
  `);
});

describe("a conversa sem atendente do cliente cujo negócio aberto é meu (9846)", () => {
  it("visibilidade: a dona do negócio lê a conversa SEM atendente do cliente dela, sem setor na conversa", () => {
    expect(visiveis(JAQUE).sort()).toEqual([C_DA_JAQUE, C_DOIS_DONOS, C_FECHADA].sort());
  });

  it("visibilidade: não lê a do colega, a do negócio perdido, a do negócio de outra pessoa nem a da outra org", () => {
    const daJaque = visiveis(JAQUE);
    expect(daJaque).not.toContain(C_COM_COLEGA);
    expect(daJaque).not.toContain(C_PERDIDO);
    expect(daJaque).not.toContain(C_DO_EMER);
    expect(visiveis(JAQUE, ORG_B)).toEqual([]);
  });

  it("visibilidade: o Emer lê a dele e a de dois donos, e a dele com cliente da Jaque continua por ser o atendente", () => {
    expect(visiveis(EMER).sort()).toEqual([C_COM_COLEGA, C_DO_EMER, C_DOIS_DONOS].sort());
  });

  it("controle: o gerente segue vendo a organização inteira", () => {
    expect(visiveis(GERENTE)).toHaveLength(6);
  });

  it("campo calculado: donos dos negócios abertos, o mexido por último primeiro", () => {
    expect(responsaveis(GERENTE, C_DOIS_DONOS)).toBe(`${EMER},${JAQUE}`);
    expect(responsaveis(GERENTE, C_DA_JAQUE)).toBe(JAQUE);
    // negócio perdido não é responsável de nada
    expect(responsaveis(GERENTE, C_PERDIDO)).toBe("vazio");
  });

  it("campo calculado: respeita a RLS de crm_leads (a Jaque não descobre o dono que não pode ver)", () => {
    // Jaque e Emer em setores diferentes, modo own_and_sector: ela não vê o negócio dele.
    expect(responsaveis(JAQUE, C_DOIS_DONOS)).toBe(JAQUE);
  });

  it("Minhas: conta a conversa sem atendente e viva do negócio dela; não a do colega nem a fechada", () => {
    // C_DA_JAQUE + C_DOIS_DONOS. C_FECHADA é terminal; C_COM_COLEGA é do Emer.
    expect(minhas(JAQUE)).toBe(2);
    // Emer: a dele com atendente (C_COM_COLEGA) + C_DO_EMER + C_DOIS_DONOS.
    expect(minhas(EMER)).toBe(3);
  });

  it("nada é gravado: dono, assignee_kind e silêncio seguem nulos", () => {
    const linha = lastLine(
      sql(`select count(*) from public.conversations
            where id in ('${C_DA_JAQUE}', '${C_DOIS_DONOS}')
              and assigned_to_user_id is null
              and assignee_kind is null
              and bot_silenced_until is null;`),
    );
    expect(Number(linha)).toBe(2);
  });
});
