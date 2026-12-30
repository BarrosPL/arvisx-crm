import { beforeAll, describe, expect, it } from "vitest";

import { ABANDONO_HORAS_DEFAULT, lerAbandonoHoras } from "@/lib/metrics/atrito";

import { sql } from "./gov-helpers";

/**
 * Migration 9905 — a 1ª resposta medida POR ATENDIMENTO, contra o banco REAL do
 * baseline.
 *
 * O defeito: `fn_attendant_metrics` e `fn_channel_metrics` tomavam a 1ª mensagem
 * do contato na VIDA INTEIRA da conversa. O cliente antigo que volta meses
 * depois entrava com a mensagem de meses atrás, e a resposta de hoje virava
 * "respondeu em 4 meses".
 *
 * A regra (decisão do Lucas, 30/12/2026): um atendimento novo começa quando o
 * cliente escreve depois de a conversa ter sido encerrada/resolvida (a revisão
 * `messages.service_revision` subiu) ou depois do intervalo de inatividade (a
 * régua do abandono da organização, 72 h por padrão). A 1ª resposta é medida
 * dentro dele.
 *
 * Casos, um por conversa (um contato por conversa — o índice único
 * `uniq_conversations_1to1_per_contact_session` recusa dois na mesma sessão):
 *
 *   CV_REABERTA  — março: cliente escreve, SÓ a IA responde; a conversa é
 *                  encerrada; julho: cliente volta (revisão 2), humano responde
 *                  em 120 s. Régua antiga: ~4 meses. Régua nova: 120 s.
 *   CV_PARADA    — mesma revisão (a conversa nunca foi encerrada), mas parada
 *                  desde março; julho: cliente volta, humano responde em 180 s.
 *                  Régua nova: 180 s, pelo intervalo de inatividade.
 *   CV_SEGUIDA   — julho: duas mensagens do cliente com 30 min entre elas e a
 *                  resposta 10 min depois da segunda: UM atendimento, 2400 s.
 *   CV_SEM_RESP  — junho: cliente escreve e ninguém responde; a conversa é
 *                  encerrada; julho: volta e o humano responde em 300 s. O
 *                  atendimento de junho NÃO herda a resposta de julho: a
 *                  amostra é só 300 s.
 *
 * As revisões são gravadas na própria linha (`service_revision` preenchido faz
 * `fn_service_inbound` sair cedo), para o caso não depender do caminho de
 * reabertura — que tem teste próprio.
 *
 * Namespace c9905… (exclusivo deste arquivo). Sem PII: @invariant.test.
 * Timestamps LITERAIS para agregações determinísticas.
 */

const ORG = "c9905000-0000-4000-8000-000000000001";
const ORG_LONGA = "c9905000-0000-4000-8000-000000000002";
const AGENT = "c9905111-0000-4000-8000-000000000001";
const MANAGER = "c9905111-0000-4000-8000-000000000002";
const SESSION = "c9905222-0000-4000-8000-000000000001";
const SESSION_LONGA = "c9905222-0000-4000-8000-000000000002";

const CT_REABERTA = "c9905444-0000-4000-8000-000000000001";
const CT_PARADA = "c9905444-0000-4000-8000-000000000002";
const CT_SEGUIDA = "c9905444-0000-4000-8000-000000000003";
const CT_SEM_RESP = "c9905444-0000-4000-8000-000000000004";
const CT_LONGA = "c9905444-0000-4000-8000-000000000005";

const CV_REABERTA = "c9905555-0000-4000-8000-000000000001";
const CV_PARADA = "c9905555-0000-4000-8000-000000000002";
const CV_SEGUIDA = "c9905555-0000-4000-8000-000000000003";
const CV_SEM_RESP = "c9905555-0000-4000-8000-000000000004";
const CV_LONGA = "c9905555-0000-4000-8000-000000000005";

const DE = "2026-07-01T00:00:00+00";
const ATE = "2026-08-01T00:00:00+00";

/** A amostra do AGENT na régua nova, em segundos. */
const AMOSTRA = [120, 180, 2400, 300];

beforeAll(() => {
  sql(`
    insert into auth.users (id, email) values
      ('${AGENT}',   'a9905-agent@invariant.test'),
      ('${MANAGER}', 'a9905-manager@invariant.test')
    on conflict do nothing;

    insert into public.organizations (id, slug, legal_name, display_name, settings) values
      ('${ORG}',       'a9905-atendimento', 'A9905 Org',        'A9905', '{}'::jsonb),
      -- Régua do abandono de 90 dias (o teto): a parada de março a julho NÃO
      -- separa atendimento aqui, e a régua da organização tem de ser a usada.
      ('${ORG_LONGA}', 'a9905-longa',       'A9905 Org Longa',  'A9905 Longa',
        '{"atrito": {"abandono_horas": 2160}}'::jsonb)
    on conflict do nothing;

    insert into public.user_organizations (user_id, organization_id, role, accepted_at) values
      ('${AGENT}',   '${ORG}',       'agent',   now()),
      ('${MANAGER}', '${ORG}',       'manager', now()),
      ('${MANAGER}', '${ORG_LONGA}', 'manager', now())
    on conflict do nothing;

    insert into public.channel_sessions (id, organization_id, waha_session_name, webhook_secret_encrypted, display_name) values
      ('${SESSION}',       '${ORG}',       'a9905-s1', '\\x00'::bytea, 'Numero 9905'),
      ('${SESSION_LONGA}', '${ORG_LONGA}', 'a9905-s2', '\\x00'::bytea, 'Numero 9905 longa');

    insert into public.contacts (id, organization_id, display_name) values
      ('${CT_REABERTA}', '${ORG}',       'A9905 Reaberta'),
      ('${CT_PARADA}',   '${ORG}',       'A9905 Parada'),
      ('${CT_SEGUIDA}',  '${ORG}',       'A9905 Seguida'),
      ('${CT_SEM_RESP}', '${ORG}',       'A9905 Sem resposta'),
      ('${CT_LONGA}',    '${ORG_LONGA}', 'A9905 Longa');

    insert into public.conversations
      (id, organization_id, contact_id, channel_session_id, status, assigned_to_user_id, assigned_at, assignee_kind)
    values
      ('${CV_REABERTA}', '${ORG}',       '${CT_REABERTA}', '${SESSION}',       'claimed', '${AGENT}',   '2026-07-15T10:00:00+00', 'user'),
      ('${CV_PARADA}',   '${ORG}',       '${CT_PARADA}',   '${SESSION}',       'claimed', '${AGENT}',   '2026-07-16T10:00:00+00', 'user'),
      ('${CV_SEGUIDA}',  '${ORG}',       '${CT_SEGUIDA}',  '${SESSION}',       'claimed', '${AGENT}',   '2026-07-17T10:00:00+00', 'user'),
      ('${CV_SEM_RESP}', '${ORG}',       '${CT_SEM_RESP}', '${SESSION}',       'claimed', '${AGENT}',   '2026-07-18T10:00:00+00', 'user'),
      ('${CV_LONGA}',    '${ORG_LONGA}', '${CT_LONGA}',    '${SESSION_LONGA}', 'claimed', '${MANAGER}', '2026-07-16T10:00:00+00', 'user');

    insert into public.messages
      (organization_id, conversation_id, channel_session_id, contact_id, type, direction, sent_via, sent_by_user_id, sent_at, service_revision)
    values
      -- REABERTA: março só com a IA (revisão 1); julho reabre (revisão 2).
      ('${ORG}', '${CV_REABERTA}', '${SESSION}', '${CT_REABERTA}', 'text', 'inbound',  'crm',  null,       '2026-03-02T10:00:00+00', 1),
      ('${ORG}', '${CV_REABERTA}', '${SESSION}', '${CT_REABERTA}', 'text', 'outbound', 'ai',   null,       '2026-03-02T10:00:20+00', null),
      ('${ORG}', '${CV_REABERTA}', '${SESSION}', '${CT_REABERTA}', 'text', 'inbound',  'crm',  null,       '2026-07-15T10:00:00+00', 2),
      ('${ORG}', '${CV_REABERTA}', '${SESSION}', '${CT_REABERTA}', 'text', 'outbound', 'user', '${AGENT}', '2026-07-15T10:02:00+00', null),
      -- PARADA: tudo na revisão 1, mas parada de março a julho.
      ('${ORG}', '${CV_PARADA}', '${SESSION}', '${CT_PARADA}', 'text', 'inbound',  'crm',  null,       '2026-03-03T10:00:00+00', 1),
      ('${ORG}', '${CV_PARADA}', '${SESSION}', '${CT_PARADA}', 'text', 'outbound', 'ai',   null,       '2026-03-03T10:00:20+00', null),
      ('${ORG}', '${CV_PARADA}', '${SESSION}', '${CT_PARADA}', 'text', 'inbound',  'crm',  null,       '2026-07-16T10:00:00+00', 1),
      ('${ORG}', '${CV_PARADA}', '${SESSION}', '${CT_PARADA}', 'text', 'outbound', 'user', '${AGENT}', '2026-07-16T10:03:00+00', null),
      -- SEGUIDA: duas recebidas com 30 min entre elas — um atendimento só.
      ('${ORG}', '${CV_SEGUIDA}', '${SESSION}', '${CT_SEGUIDA}', 'text', 'inbound',  'crm',  null,       '2026-07-17T10:00:00+00', 1),
      ('${ORG}', '${CV_SEGUIDA}', '${SESSION}', '${CT_SEGUIDA}', 'text', 'inbound',  'crm',  null,       '2026-07-17T10:30:00+00', 1),
      ('${ORG}', '${CV_SEGUIDA}', '${SESSION}', '${CT_SEGUIDA}', 'text', 'outbound', 'user', '${AGENT}', '2026-07-17T10:40:00+00', null),
      -- SEM_RESP: junho sem resposta nenhuma (revisão 1); julho reabre (revisão 2).
      ('${ORG}', '${CV_SEM_RESP}', '${SESSION}', '${CT_SEM_RESP}', 'text', 'inbound',  'crm',  null,       '2026-06-01T10:00:00+00', 1),
      ('${ORG}', '${CV_SEM_RESP}', '${SESSION}', '${CT_SEM_RESP}', 'text', 'inbound',  'crm',  null,       '2026-07-18T10:00:00+00', 2),
      ('${ORG}', '${CV_SEM_RESP}', '${SESSION}', '${CT_SEM_RESP}', 'text', 'outbound', 'user', '${AGENT}', '2026-07-18T10:05:00+00', null),
      -- LONGA: a mesma PARADA, na organização com régua de 90 dias (só ~45 dias parada).
      ('${ORG_LONGA}', '${CV_LONGA}', '${SESSION_LONGA}', '${CT_LONGA}', 'text', 'inbound',  'crm',  null,         '2026-06-01T10:00:00+00', 1),
      ('${ORG_LONGA}', '${CV_LONGA}', '${SESSION_LONGA}', '${CT_LONGA}', 'text', 'outbound', 'ai',   null,         '2026-06-01T10:00:20+00', null),
      ('${ORG_LONGA}', '${CV_LONGA}', '${SESSION_LONGA}', '${CT_LONGA}', 'text', 'inbound',  'crm',  null,         '2026-07-16T10:00:00+00', 1),
      ('${ORG_LONGA}', '${CV_LONGA}', '${SESSION_LONGA}', '${CT_LONGA}', 'text', 'outbound', 'user', '${MANAGER}', '2026-07-16T10:03:00+00', null);
  `);
});

function como(actor: string): string {
  return `set role authenticated;
    do $c$ begin perform set_config('request.jwt.claims', '{"sub":"${actor}"}', false); end $c$;`;
}

/** A última linha não vazia da saída do psql (as anteriores são command tags). */
function ultima(out: string): string {
  return (
    out
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .pop() ?? ""
  );
}

function linhaDoAtendente(actor: string, org: string, user: string): Record<string, unknown> | null {
  const out = sql(`
    ${como(actor)}
    with r as (select public.fn_attendant_metrics('${org}', '${DE}', '${ATE}', null, null::text) as j)
    select coalesce(
      (select x::text from r, jsonb_array_elements(r.j -> 'attendants') x where x ->> 'user_id' = '${user}'),
      'NULO');
  `);
  const linha = ultima(out);
  return linha === "NULO" ? null : (JSON.parse(linha) as Record<string, unknown>);
}

function mediaDoCanal(actor: string, org: string, session: string): unknown {
  const out = sql(`
    ${como(actor)}
    with r as (select public.fn_channel_metrics('${org}', '${DE}', '${ATE}', null) as j)
    select coalesce(
      (select x::text from r, jsonb_array_elements(r.j -> 'channels') x
        where x ->> 'channel_session_id' = '${session}'),
      'NULO');
  `);
  const linha = ultima(out);
  return linha === "NULO" ? "SEM_LINHA" : (JSON.parse(linha) as Record<string, unknown>).avg_first_response_seconds;
}

function atendimentos(conversa: string, horas: number): string[] {
  const out = sql(`
    select string_agg(
      to_char(first_in at time zone 'UTC', 'MM-DD HH24:MI') || '>' ||
        coalesce(to_char(first_human_out at time zone 'UTC', 'MM-DD HH24:MI'), 'sem'),
      ',' order by first_in)
    from public.fn_atendimentos_da_conversa('${conversa}', make_interval(hours => ${horas}));
  `);
  return ultima(out).split(",");
}

const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe("9905 — a 1ª resposta por atendimento", () => {
  it("os atendimentos de cada conversa saem separados, cada um com a SUA resposta", () => {
    expect(atendimentos(CV_REABERTA, 72)).toEqual(["03-02 10:00>sem", "07-15 10:00>07-15 10:02"]);
    expect(atendimentos(CV_PARADA, 72)).toEqual(["03-03 10:00>sem", "07-16 10:00>07-16 10:03"]);
    expect(atendimentos(CV_SEGUIDA, 72)).toEqual(["07-17 10:00>07-17 10:40"]);
    // O atendimento de junho NÃO herda a resposta de julho.
    expect(atendimentos(CV_SEM_RESP, 72)).toEqual(["06-01 10:00>sem", "07-18 10:00>07-18 10:05"]);
  });

  it("sem revisão nova, só a inatividade separa: com régua maior que a parada, é um atendimento só", () => {
    // ~135 dias parada; com 200 dias de intervalo não separa — a resposta de
    // julho seria do atendimento de março. Com a revisão subindo, separa sempre.
    expect(atendimentos(CV_PARADA, 24 * 200)).toEqual(["03-03 10:00>07-16 10:03"]);
    expect(atendimentos(CV_REABERTA, 24 * 200)).toEqual(["03-02 10:00>sem", "07-15 10:00>07-15 10:02"]);
  });

  it("o cliente antigo que volta NÃO aparece como 'respondido em meses': média e mediana do atendente", () => {
    const linha = linhaDoAtendente(MANAGER, ORG, AGENT);
    expect(linha).not.toBeNull();
    expect(linha?.avg_first_response_seconds).toBe(media(AMOSTRA));
    expect(linha?.median_first_response_seconds).toBe(240);
    // Régua antiga, para registro: REABERTA e PARADA entravam com ~4 meses.
    expect(Number(linha?.avg_first_response_seconds)).toBeLessThan(3600);
    // A contagem de conversas continua por conversa: 4.
    expect(linha?.conversations_handled).toBe(4);
  });

  it("o agente vê o próprio número, igual ao do gestor (a RLS não muda a régua)", () => {
    const linha = linhaDoAtendente(AGENT, ORG, AGENT);
    expect(linha?.avg_first_response_seconds).toBe(media(AMOSTRA));
  });

  it("a média por canal usa a MESMA régua", () => {
    expect(mediaDoCanal(MANAGER, ORG, SESSION)).toBe(media(AMOSTRA));
  });

  it("a régua do abandono da organização é a usada: 90 dias não separa ~45 dias parada", () => {
    // Na ORG_LONGA a resposta de julho é do atendimento de junho: 45 dias + 3 min.
    const esperado = 45 * 86400 + 180;
    const linha = linhaDoAtendente(MANAGER, ORG_LONGA, MANAGER);
    expect(linha?.avg_first_response_seconds).toBe(esperado);
    expect(mediaDoCanal(MANAGER, ORG_LONGA, SESSION_LONGA)).toBe(esperado);
  });

  it("fn_abandono_horas é o espelho de lerAbandonoHoras()", () => {
    const casos: unknown[] = [
      undefined,
      null,
      72,
      24,
      1,
      2160,
      2161,
      0,
      -5,
      1.5,
      72.0,
      "48",
      " 48 ",
      "1e2",
      "abc",
      "",
      true,
      false,
      [5],
      { x: 1 },
    ];
    for (const valor of casos) {
      const settings = valor === undefined ? {} : { atrito: { abandono_horas: valor } };
      const literal = JSON.stringify(settings).replace(/'/g, "''");
      const banco = Number(ultima(sql(`select public.fn_abandono_horas('${literal}'::jsonb);`)));
      expect(banco, `abandono_horas = ${JSON.stringify(valor)}`).toBe(lerAbandonoHoras(settings));
    }
    expect(Number(ultima(sql(`select public.fn_abandono_horas(null);`)))).toBe(ABANDONO_HORAS_DEFAULT);
  });

  it("anon NÃO executa as funções novas; authenticated executa", () => {
    const out = sql(`
      select has_function_privilege('anon', 'public.fn_atendimentos_da_conversa(uuid, interval)', 'execute')
        || '|' || has_function_privilege('authenticated', 'public.fn_atendimentos_da_conversa(uuid, interval)', 'execute')
        || '|' || has_function_privilege('anon', 'public.fn_abandono_horas(jsonb)', 'execute')
        || '|' || has_function_privilege('authenticated', 'public.fn_abandono_horas(jsonb)', 'execute');
    `);
    expect(ultima(out)).toBe("false|true|false|true");
  });
});
