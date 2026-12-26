import { beforeAll, describe, expect, it } from "vitest";

import { countAs, sql, writeCountAs } from "./gov-helpers";

/**
 * Prova das migrations 9855 (teste grátis agendado) e 9856 (relatório mensal):
 * isolamento por JWT das três tabelas novas, a sessão sem escrita, e as duas
 * funções rodando de verdade no banco (a materialização do teste agendado e os
 * números do mês). Identificadores exclusivos desta fixture.
 */
const ORG_A = "c9856000-0000-4000-8000-000000000001";
const ORG_B = "c9856000-0000-4000-8000-000000000002";
const ADMIN_A = "c9856000-1111-4000-8000-000000000001";
const ADMIN_B = "c9856000-1111-4000-8000-000000000002";
const MANAGER_A = "c9856000-1111-4000-8000-000000000003";
const AGENT_A = "c9856000-1111-4000-8000-000000000004";
const PLANO = "c9856000-2222-4000-8000-000000000001";
const SESSION = "c9856000-3333-4000-8000-000000000001";
const CONTACT = "c9856000-4444-4000-8000-000000000001";
const CONV = "c9856000-5555-4000-8000-000000000001";

const ultima = (out: string) => out.split("\n").at(-1) ?? "";

beforeAll(() => {
  sql(`
    insert into auth.users(id,email) values
      ('${ADMIN_A}','rm-admin-a@invariant.test'),
      ('${ADMIN_B}','rm-admin-b@invariant.test'),
      ('${MANAGER_A}','rm-gestor-a@invariant.test'),
      ('${AGENT_A}','rm-atendente-a@invariant.test');
    insert into organizations(id,slug,legal_name,display_name) values
      ('${ORG_A}','rm-9856-a','RM A','RM A'),
      ('${ORG_B}','rm-9856-b','RM B','RM B');
    insert into user_organizations(user_id,organization_id,role,accepted_at) values
      ('${ADMIN_A}','${ORG_A}','admin',now()),
      ('${ADMIN_B}','${ORG_B}','admin',now()),
      ('${MANAGER_A}','${ORG_A}','manager',now()),
      ('${AGENT_A}','${ORG_A}','agent',now());
    insert into cobranca_planos(id,nome,preco_cents,intervalo,trial_dias) values ('${PLANO}','Plano 9856',9900,'mes',7);
    insert into cobranca_testes_agendados(organization_id,plano_id,inicia_em,termina_em) values
      ('${ORG_A}','${PLANO}', now() + interval '3 days', now() + interval '10 days'),
      ('${ORG_B}','${PLANO}', now() + interval '3 days', now() + interval '10 days');
    insert into relatorios_mensais(organization_id,mes,fuso,gerado_por,conteudo) values
      ('${ORG_A}','2026-11-01','UTC','cron','{"mes":"2026-11"}'),
      ('${ORG_B}','2026-11-01','UTC','cron','{"mes":"2026-11"}');
    insert into config_relatorio_mensal(organization_id,ligado) values ('${ORG_A}',true),('${ORG_B}',false);
  `);
});

describe("isolamento das tabelas novas", () => {
  it("cobranca_testes_agendados: admin lê só a da própria organização; agent e gestor não leem", () => {
    expect(countAs(ADMIN_A, `select count(*) from cobranca_testes_agendados`)).toBe(1);
    expect(countAs(ADMIN_A, `select count(*) from cobranca_testes_agendados where organization_id='${ORG_B}'`)).toBe(0);
    expect(countAs(ADMIN_B, `select count(*) from cobranca_testes_agendados where organization_id='${ORG_B}'`)).toBe(1);
    expect(countAs(MANAGER_A, `select count(*) from cobranca_testes_agendados`)).toBe(0);
    expect(countAs(AGENT_A, `select count(*) from cobranca_testes_agendados`)).toBe(0);
  });

  it.each(["relatorios_mensais", "config_relatorio_mensal"])("%s: manager e admin leem só a própria organização; agent lê zero", (tabela) => {
    expect(countAs(MANAGER_A, `select count(*) from ${tabela}`)).toBe(1);
    expect(countAs(ADMIN_A, `select count(*) from ${tabela} where organization_id='${ORG_B}'`)).toBe(0);
    expect(countAs(ADMIN_B, `select count(*) from ${tabela}`)).toBe(1);
    expect(countAs(AGENT_A, `select count(*) from ${tabela}`)).toBe(0);
  });

  it.each(["cobranca_testes_agendados", "relatorios_mensais", "config_relatorio_mensal"])("%s: a sessão não escreve e anon não lê", (tabela) => {
    const out = sql(`
      select has_table_privilege('authenticated','public.${tabela}','INSERT')::text
        || ',' || has_table_privilege('authenticated','public.${tabela}','UPDATE')::text
        || ',' || has_table_privilege('authenticated','public.${tabela}','DELETE')::text
        || ',' || has_table_privilege('anon','public.${tabela}','SELECT')::text;
    `);
    expect(ultima(out)).toBe("false,false,false,false");
    let recusado = false;
    try {
      writeCountAs(ADMIN_B, `delete from ${tabela} where organization_id='${ORG_A}'`);
    } catch (err) {
      recusado = /permission denied/.test(String((err as { stderr?: string }).stderr ?? err));
    }
    expect(recusado).toBe(true);
  });

  it("as funções novas não são executáveis pela sessão nem por anon", () => {
    const out = sql(`
      select has_function_privilege('authenticated','public.fn_cobranca_iniciar_testes_agendados(timestamptz)','EXECUTE')::text
        || ',' || has_function_privilege('anon','public.fn_cobranca_iniciar_testes_agendados(timestamptz)','EXECUTE')::text
        || ',' || has_function_privilege('authenticated','public.fn_relatorio_mensal_numeros(uuid,timestamptz,timestamptz,text,jsonb)','EXECUTE')::text
        || ',' || has_function_privilege('anon','public.fn_relatorio_mensal_numeros(uuid,timestamptz,timestamptz,text,jsonb)','EXECUTE')::text
        || ',' || has_function_privilege('service_role','public.fn_relatorio_mensal_numeros(uuid,timestamptz,timestamptz,text,jsonb)','EXECUTE')::text;
    `);
    expect(ultima(out)).toBe("false,false,false,false,true");
  });

  it("um relatório por organização e mês, e o mês é sempre o dia 1", () => {
    const out = sql(`
      insert into relatorios_mensais(organization_id,mes,fuso,gerado_por,conteudo)
      values ('${ORG_A}','2026-11-01','UTC','cron','{"mes":"de novo"}')
      on conflict (organization_id, mes) do nothing;
      select count(*) || ':' || max(conteudo->>'mes') from relatorios_mensais where organization_id='${ORG_A}';
    `);
    expect(ultima(out)).toBe("1:2026-11");
    expect(() => sql(`insert into relatorios_mensais(organization_id,mes,fuso,gerado_por,conteudo) values ('${ORG_A}','2026-10-15','UTC','cron','{}')`)).toThrow();
  });
});

describe("fn_cobranca_iniciar_testes_agendados", () => {
  it("⭐ antes do início nada muda; no início cria a assinatura trial com o fim escolhido e apaga o agendamento", () => {
    expect(ultima(sql(`select count(*) from fn_cobranca_iniciar_testes_agendados(now())`))).toBe("0");
    expect(ultima(sql(`select count(*) from cobranca_assinaturas where organization_id='${ORG_A}'`))).toBe("0");
    // B já ganhou plano à mão no meio tempo: fica com o dele.
    sql(`insert into cobranca_assinaturas(organization_id,plano_id,estado,trial_ate) values ('${ORG_B}','${PLANO}','ativa',null)`);
    const out = sql(`
      select string_agg(desfecho, ',' order by desfecho)
        from fn_cobranca_iniciar_testes_agendados(now() + interval '4 days')
       where organization_id in ('${ORG_A}','${ORG_B}');
    `);
    expect(ultima(out)).toBe("iniciado,ja_tinha_assinatura");
    expect(ultima(sql(`select estado || ':' || (trial_ate > now() + interval '9 days')::text from cobranca_assinaturas where organization_id='${ORG_A}'`))).toBe("trial:true");
    expect(ultima(sql(`select estado from cobranca_assinaturas where organization_id='${ORG_B}'`))).toBe("ativa");
    expect(ultima(sql(`select count(*) from cobranca_testes_agendados where organization_id in ('${ORG_A}','${ORG_B}')`))).toBe("0");
    // Idempotente: rodar de novo não faz nada.
    expect(ultima(sql(`select count(*) from fn_cobranca_iniciar_testes_agendados(now() + interval '4 days') where organization_id in ('${ORG_A}','${ORG_B}')`))).toBe("0");
  });
});

describe("fn_relatorio_mensal_numeros", () => {
  beforeAll(() => {
    sql(`
      insert into channel_sessions (id, organization_id, waha_session_name, status, webhook_secret_encrypted)
        values ('${SESSION}','${ORG_A}','rm-9856-session','WORKING','\\x00'::bytea);
      insert into contacts (id, organization_id, name, phone_number, created_at)
        values ('${CONTACT}','${ORG_A}','Cliente 9856','+5511900009856','2026-11-03T12:00:00Z');
      insert into conversations (id, organization_id, contact_id, channel_session_id, status, is_group)
        values ('${CONV}','${ORG_A}','${CONTACT}','${SESSION}','ai_handling',false);
      -- Terça 03/11/2026 23:00 em São Paulo (fora do horário 09-18), a IA responde em 30 s.
      insert into messages (organization_id, conversation_id, channel_session_id, contact_id, type, direction, status, body, sent_via, sent_at, created_at) values
        ('${ORG_A}','${CONV}','${SESSION}','${CONTACT}','text','inbound','delivered','oi','external_device','2026-11-04T02:00:00Z','2026-11-04T02:00:00Z'),
        ('${ORG_A}','${CONV}','${SESSION}','${CONTACT}','text','outbound','sent','olá','ai','2026-11-04T02:00:30Z','2026-11-04T02:00:30Z');
    `);
  });

  it("⭐ conta a conversa da IA, a 1ª resposta e o fora do horário; sem horário, fora do horário é nulo (sem dado)", () => {
    const janelas = JSON.stringify([2, 3].map((dow) => ({ dow, start: "09:00", end: "18:00" })));
    const com = JSON.parse(
      ultima(
        sql(`select fn_relatorio_mensal_numeros('${ORG_A}','2026-11-01T03:00:00Z','2026-12-01T03:00:00Z','America/Sao_Paulo','${janelas}'::jsonb)::text`),
      ),
    ) as Record<string, number | null>;
    expect(com).toMatchObject({
      contatos_novos: 1,
      conversas_atendidas_pela_ia: 1,
      contatos_atendidos_pela_ia: 1,
      mensagens_da_ia: 1,
      conversas_da_ia_fora_do_horario: 1,
      primeira_resposta_mediana_segundos: 30,
      primeira_resposta_ia_mediana_segundos: 30,
      agendamentos: 0,
    });
    const sem = JSON.parse(
      ultima(sql(`select fn_relatorio_mensal_numeros('${ORG_A}','2026-11-01T03:00:00Z','2026-12-01T03:00:00Z','America/Sao_Paulo',null)::text`)),
    ) as Record<string, number | null>;
    expect(sem.conversas_da_ia_fora_do_horario).toBeNull();
    // A outra organização não vê nada da A.
    const b = JSON.parse(
      ultima(sql(`select fn_relatorio_mensal_numeros('${ORG_B}','2026-11-01T03:00:00Z','2026-12-01T03:00:00Z','UTC',null)::text`)),
    ) as Record<string, number | null>;
    expect(b.conversas_atendidas_pela_ia).toBe(0);
    expect(b.primeira_resposta_mediana_segundos).toBeNull();
  });
});
