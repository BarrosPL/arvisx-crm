import { beforeAll, describe, expect, it } from "vitest";

import { lastLine, sql, writeCountAs } from "./gov-helpers";

/**
 * "Devolver ao automático" por qualquer pessoa da equipe, no modo do SETOR
 * (migration 9837; decisão do dono do CRM, 11/12/2026).
 *
 * A rota `reactivate-bot` (e "devolver ao fechar") deixou de exigir `manager`
 * para devolver conversa de outro atendente. Em `visibility_mode =
 * 'own_and_sector'` o banco ainda recusava: o release do `fn_conversation_assign`
 * e a policy restritiva de UPDATE da 9016 medem por `fn_can_view_conversation`,
 * que não conhece setor. Este arquivo prova, como `authenticated` (o caminho do
 * PostgREST), os DOIS passos da devolução que `devolverAtendimentoAoAgente` faz
 * com a sessão da pessoa:
 *
 *   1. `fn_conversation_assign(..., p_to_user_id => null, 'release',
 *      p_expected_assignee => <dono lido>, p_enforce_expected => true)`;
 *   2. `update conversations set assignee_kind = 'ai' ... where
 *      assigned_to_user_id is null`.
 *
 * E os lados opostos, com controle positivo: outro setor, membro sem setor,
 * dono diferente do lido, transferir/assumir a conversa do colega, UPDATE direto
 * na conversa com dono de colega, contato pessoal e a OUTRA organização.
 *
 * SABOTAGEM: tirar a disjunção nova do `fn_conversation_assign` faz "a colega do
 * setor devolve" acusar (0 linhas); tirar a da policy faz o segundo passo acusar.
 */

const ORG_A = "98379837-aaaa-4000-8000-000000000001";
const ORG_B = "98379837-bbbb-4000-8000-000000000001";

const ANA = "98379837-1111-4000-8000-000000000001"; // agent, Atacado
const NATALIA = "98379837-1111-4000-8000-000000000002"; // agent, Atacado
const CAIO = "98379837-1111-4000-8000-000000000003"; // agent, Financeiro
const BIA = "98379837-1111-4000-8000-000000000004"; // agent, SEM setor
const AGENTE_B = "98379837-1112-4000-8000-000000000001"; // agent da OUTRA organização

const ATACADO = "98379837-5ec0-4000-8000-000000000001";
const FINANCEIRO = "98379837-5ec0-4000-8000-000000000002";
const COMPRAS_B = "98379837-5ec1-4000-8000-000000000001";

const CANAL_A = "98379837-c2a0-4000-8000-000000000001";
const CANAL_B = "98379837-c2b0-4000-8000-000000000001";

const DA_NATALIA_1 = "98379837-c0a0-4000-8000-000000000001"; // Atacado, com a Natália
const DA_NATALIA_2 = "98379837-c0a0-4000-8000-000000000002"; // Atacado, com a Natália
const DA_NATALIA_3 = "98379837-c0a0-4000-8000-000000000003"; // Atacado, com a Natália
const DO_CAIO = "98379837-c0a0-4000-8000-000000000004"; // Financeiro, com o Caio
const MINHA = "98379837-c0a0-4000-8000-000000000005"; // Atacado, com a Ana
const PESSOAL = "98379837-c0a0-4000-8000-000000000006"; // Atacado, Natália, contato PESSOAL
const DA_ORG_B = "98379837-c0b0-4000-8000-000000000001"; // organização B

function contato(n: number): string {
  return `98379837-c001-4000-8000-${String(n).padStart(12, "0")}`;
}

/** Linhas devolvidas pelo release com dono conferido, como a rota pede. */
function liberar(usuario: string, conversa: string, org: string, esperado: string): number {
  return Number(
    lastLine(
      sql(`
        set role authenticated;
        select set_config('request.jwt.claims', '{"sub":"${usuario}"}', false);
        select count(*) from public.fn_conversation_assign(
          '${org}', '${conversa}', null, 'release', '${esperado}', true);
      `),
    ),
  );
}

/** Linhas devolvidas por uma atribuição a OUTRA pessoa (transferir/assumir). */
function atribuir(usuario: string, conversa: string, para: string, motivo: string, esperado: string): number {
  return Number(
    lastLine(
      sql(`
        set role authenticated;
        select set_config('request.jwt.claims', '{"sub":"${usuario}"}', false);
        select count(*) from public.fn_conversation_assign(
          '${ORG_A}', '${conversa}', '${para}', '${motivo}', '${esperado}', true);
      `),
    ),
  );
}

/** O segundo passo da devolução, igual a `devolverAtendimentoAoAgente`. */
function devolverOComando(usuario: string, conversa: string): number {
  return writeCountAs(
    usuario,
    `update public.conversations
        set bot_silenced_until = null, assignee_kind = 'ai', status = 'ai_handling', status_changed_at = now()
      where id = '${conversa}' and assigned_to_user_id is null`,
  );
}

function donoDe(conversa: string): string {
  return lastLine(
    sql(`select coalesce(assigned_to_user_id::text, 'ninguem') from public.conversations where id = '${conversa}';`),
  );
}

function comandoDe(conversa: string): string {
  return lastLine(sql(`select coalesce(assignee_kind, '-') from public.conversations where id = '${conversa}';`));
}

beforeAll(() => {
  sql(`
    insert into auth.users (id, email) values
      ('${ANA}',      'ana@9837.test'),
      ('${NATALIA}',  'natalia@9837.test'),
      ('${CAIO}',     'caio@9837.test'),
      ('${BIA}',      'bia@9837.test'),
      ('${AGENTE_B}', 'agente-b@9837.test')
    on conflict (id) do nothing;

    insert into public.organizations (id, slug, legal_name, display_name, settings) values
      ('${ORG_A}', 'devolver-a-9837', 'Devolver A', 'Devolver A', '{"visibility_mode":"own_and_sector"}'::jsonb),
      ('${ORG_B}', 'devolver-b-9837', 'Devolver B', 'Devolver B', '{"visibility_mode":"own_and_sector"}'::jsonb)
    on conflict (id) do nothing;

    insert into public.user_organizations (user_id, organization_id, role, accepted_at) values
      ('${ANA}',      '${ORG_A}', 'agent', now()),
      ('${NATALIA}',  '${ORG_A}', 'agent', now()),
      ('${CAIO}',     '${ORG_A}', 'agent', now()),
      ('${BIA}',      '${ORG_A}', 'agent', now()),
      ('${AGENTE_B}', '${ORG_B}', 'agent', now())
    on conflict do nothing;

    do $canal$ begin
      insert into public.channel_sessions (id, organization_id, waha_session_name, webhook_secret_encrypted)
        values ('${CANAL_A}', '${ORG_A}', 'devolver-a-9837', '\\\\x00'::bytea);
      insert into public.channel_sessions (id, organization_id, waha_session_name, webhook_secret_encrypted)
        values ('${CANAL_B}', '${ORG_B}', 'devolver-b-9837', '\\\\x00'::bytea);
    exception when unique_violation then null; end $canal$;

    insert into public.contacts (id, organization_id, display_name, is_personal) values
      ('${contato(1)}', '${ORG_A}', 'Contato 1', false),
      ('${contato(2)}', '${ORG_A}', 'Contato 2', false),
      ('${contato(3)}', '${ORG_A}', 'Contato 3', false),
      ('${contato(4)}', '${ORG_A}', 'Contato 4', false),
      ('${contato(5)}', '${ORG_A}', 'Contato 5', false),
      ('${contato(6)}', '${ORG_A}', 'Contato pessoal', true),
      ('${contato(11)}', '${ORG_B}', 'Contato B', false)
    on conflict (id) do nothing;

    insert into public.attendant_sectors (id, organization_id, name) values
      ('${ATACADO}',    '${ORG_A}', 'Atacado'),
      ('${FINANCEIRO}', '${ORG_A}', 'Financeiro'),
      ('${COMPRAS_B}',  '${ORG_B}', 'Compras')
    on conflict (id) do nothing;

    insert into public.attendant_sector_members (organization_id, user_id, sector_id) values
      ('${ORG_A}', '${ANA}',      '${ATACADO}'),
      ('${ORG_A}', '${NATALIA}',  '${ATACADO}'),
      ('${ORG_A}', '${CAIO}',     '${FINANCEIRO}'),
      ('${ORG_B}', '${AGENTE_B}', '${COMPRAS_B}')
    on conflict do nothing;

    insert into public.conversations
      (id, organization_id, contact_id, channel_session_id, status, assigned_to_user_id, assigned_at, sector_id)
    values
      ('${DA_NATALIA_1}', '${ORG_A}', '${contato(1)}', '${CANAL_A}', 'claimed', '${NATALIA}', now(), '${ATACADO}'),
      ('${DA_NATALIA_2}', '${ORG_A}', '${contato(2)}', '${CANAL_A}', 'claimed', '${NATALIA}', now(), '${ATACADO}'),
      ('${DA_NATALIA_3}', '${ORG_A}', '${contato(3)}', '${CANAL_A}', 'claimed', '${NATALIA}', now(), '${ATACADO}'),
      ('${DO_CAIO}',      '${ORG_A}', '${contato(4)}', '${CANAL_A}', 'claimed', '${CAIO}',    now(), '${FINANCEIRO}'),
      ('${MINHA}',        '${ORG_A}', '${contato(5)}', '${CANAL_A}', 'claimed', '${ANA}',     now(), '${ATACADO}'),
      ('${PESSOAL}',      '${ORG_A}', '${contato(6)}', '${CANAL_A}', 'claimed', '${NATALIA}', now(), '${ATACADO}'),
      ('${DA_ORG_B}',     '${ORG_B}', '${contato(11)}', '${CANAL_B}', 'claimed', '${AGENTE_B}', now(), '${COMPRAS_B}')
    on conflict (id) do nothing;
  `);
});

describe("9837 — qualquer pessoa da equipe devolve ao automático a conversa do setor", () => {
  it("a colega do setor devolve a conversa da Natália: os dois passos passam", () => {
    expect(liberar(ANA, DA_NATALIA_1, ORG_A, NATALIA)).toBe(1);
    expect(devolverOComando(ANA, DA_NATALIA_1)).toBe(1);
    expect(donoDe(DA_NATALIA_1)).toBe("ninguem");
    expect(comandoDe(DA_NATALIA_1)).toBe("ai");
  });

  it("a PRÓPRIA conversa também volta inteira (o segundo passo falhava antes)", () => {
    expect(liberar(ANA, MINHA, ORG_A, ANA)).toBe(1);
    expect(devolverOComando(ANA, MINHA)).toBe(1);
    expect(donoDe(MINHA)).toBe("ninguem");
    expect(comandoDe(MINHA)).toBe("ai");
  });

  it("dono diferente do lido (alguém assumiu no meio) não solta nada", () => {
    expect(liberar(ANA, DA_NATALIA_2, ORG_A, CAIO)).toBe(0);
    expect(donoDe(DA_NATALIA_2)).toBe(`${NATALIA}`);
  });

  it("conversa de OUTRO setor continua fora do alcance", () => {
    expect(liberar(ANA, DO_CAIO, ORG_A, CAIO)).toBe(0);
    expect(donoDe(DO_CAIO)).toBe(`${CAIO}`);
  });

  it("membro SEM setor não devolve a conversa do setor", () => {
    expect(liberar(BIA, DA_NATALIA_2, ORG_A, NATALIA)).toBe(0);
  });

  it("contato PESSOAL do colega continua fora do alcance", () => {
    expect(liberar(ANA, PESSOAL, ORG_A, NATALIA)).toBe(0);
    expect(donoDe(PESSOAL)).toBe(`${NATALIA}`);
  });

  it("transferir ou assumir a conversa do colega segue recusado", () => {
    expect(atribuir(ANA, DA_NATALIA_3, ANA, "claim", NATALIA)).toBe(0);
    expect(atribuir(ANA, DA_NATALIA_3, BIA, "transfer", NATALIA)).toBe(0);
    expect(donoDe(DA_NATALIA_3)).toBe(`${NATALIA}`);
  });

  it("conversa COM dono de colega segue só leitura no UPDATE direto", () => {
    expect(
      writeCountAs(ANA, `update public.conversations set unread_count_for_assignee = 3 where id = '${DA_NATALIA_3}'`),
    ).toBe(0);
    // Controle positivo: a dona escreve.
    expect(
      writeCountAs(NATALIA, `update public.conversations set unread_count_for_assignee = 3 where id = '${DA_NATALIA_3}'`),
    ).toBe(1);
  });

  it("a OUTRA organização continua isolada nas duas direções", () => {
    // Membro de B pedindo release em A: recusa de papel na organização.
    expect(() => liberar(AGENTE_B, DA_NATALIA_3, ORG_A, NATALIA)).toThrow(/caller_not_authorized_for_org/);
    // Membro de A pedindo pela org de B: idem; e a conversa de B não aparece pela org A.
    expect(() => liberar(ANA, DA_ORG_B, ORG_B, AGENTE_B)).toThrow(/caller_not_authorized_for_org/);
    expect(liberar(ANA, DA_ORG_B, ORG_A, AGENTE_B)).toBe(0);
    expect(devolverOComando(ANA, DA_ORG_B)).toBe(0);
    expect(donoDe(DA_ORG_B)).toBe(`${AGENTE_B}`);
  });
});
