-- manifest: **Relatório mensal ao cliente, por e-mail e WhatsApp.** Cria `public.relatorios_mensais` (uma linha por organização e mês, único em `(organization_id, mes)` — é a idempotência do cron `relatorio-mensal`; `conteudo jsonb` guarda SÓ números agregados do mês e do mês anterior, nunca nome, telefone ou texto de cliente; `email_enviado_em`/`email_destinatarios`/`whatsapp_enviado_em`/`envio_erro` registram a entrega), com RLS `tenant_isolation_relatorios_mensais_all` (sessão de manager ou acima só lê; quem escreve é o servidor). Cria `public.config_relatorio_mensal` (uma linha por organização: `ligado`, `emails_extras text[]` com no máximo 10 endereços — gente de fora do CRM, como o contador, por isso não é FK —, `whatsapp_ligado`, `atualizado_por`); SEM linha = ligado, só e-mail aos administradores. A sessão lê com papel manager ou acima; quem grava é a rota de Configurações (admin). Cria `public.fn_relatorio_mensal_numeros(p_org, p_from, p_to, p_fuso, p_janelas)`, `security invoker`, que devolve num jsonb os números do período com as MESMAS réguas dos painéis: contatos novos (`contacts`, sem mesclados), contatos e conversas atendidos pela IA (`messages.sent_via = 'ai'`, a régua do `fn_atrito_metrics`), mensagens da IA, conversas que a IA atendeu fora do horário da equipe (`p_janelas` = janelas `{dow,start,end}` do horário da fila; nulo = sem horário definido, e o número volta nulo — sem dado, nunca zero inventado), mediana da 1ª resposta (primeira mensagem do cliente no período até a primeira resposta da IA ou de uma pessoa) geral e só da IA, e agendamentos criados (`calendar_appointments`, sem os trazidos pela sincronização do Google; total, pela IA, cancelados). Revogada de `public`, `anon` e `authenticated`; só `service_role`. Idempotente; espelho no apêndice do `baseline.sql`, antes da VARREDURA anon.

-- ═══ O RELATÓRIO MENSAL ═══
--
-- Uma linha por organização e mês (o 1º dia do mês, na parede da organização).
-- O cron insere com `on conflict do nothing`: repetir, atrasar ou rodar em duas
-- réplicas nunca duplica nem manda o e-mail duas vezes (só quem inseriu envia).
-- `conteudo` é o formato `RelatorioDoMes` (lib/relatorio-mensal/tipos.ts): só
-- NÚMEROS agregados. A anonimização da LGPD não alcança um jsonb guardado,
-- então ele não pode ter o que ela precisaria apagar.

create table if not exists public.relatorios_mensais (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  mes date not null,
  fuso text not null,
  gerado_em timestamptz not null default now(),
  gerado_por text not null,
  conteudo jsonb not null,
  email_enviado_em timestamptz,
  email_destinatarios integer not null default 0,
  whatsapp_enviado_em timestamptz,
  envio_erro text
);

do $$
begin
  alter table public.relatorios_mensais drop constraint if exists relatorios_mensais_gerado_por_check;
  alter table public.relatorios_mensais add constraint relatorios_mensais_gerado_por_check check (gerado_por in ('cron', 'usuario'));
  alter table public.relatorios_mensais drop constraint if exists relatorios_mensais_mes_no_dia_1;
  alter table public.relatorios_mensais add constraint relatorios_mensais_mes_no_dia_1 check (extract(day from mes) = 1);
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'relatorios_mensais_org_mes_key'
       and conrelid = 'public.relatorios_mensais'::regclass
  ) then
    delete from public.relatorios_mensais a
     using public.relatorios_mensais b
     where a.organization_id = b.organization_id and a.mes = b.mes and a.gerado_em < b.gerado_em;
    alter table public.relatorios_mensais add constraint relatorios_mensais_org_mes_key unique (organization_id, mes);
  end if;
end $$;

comment on table public.relatorios_mensais is
  'Relatório mensal da organização (migration 9854): uma linha por mês, com SÓ números agregados em conteudo (mês e mês anterior). Gerado pelo cron relatorio-mensal no 1º dia útil e enviado por e-mail (e resumo por WhatsApp, se ligado). A sessão de manager ou acima só lê; quem escreve é o servidor.';

alter table public.relatorios_mensais enable row level security;
revoke all on public.relatorios_mensais from anon;
revoke all on public.relatorios_mensais from authenticated;
grant select on public.relatorios_mensais to authenticated;
grant select, insert, update, delete on public.relatorios_mensais to service_role;

drop policy if exists tenant_isolation_relatorios_mensais_all on public.relatorios_mensais;
create policy tenant_isolation_relatorios_mensais_all on public.relatorios_mensais
  for all to authenticated
  using (
    organization_id in (select public.fn_user_org_ids())
    and public.fn_role_at_least(organization_id, 'manager')
  )
  with check (
    organization_id in (select public.fn_user_org_ids())
    and public.fn_role_at_least(organization_id, 'manager')
  );

-- ═══ A CONFIGURAÇÃO (Configurações › Relatório mensal) ═══

create table if not exists public.config_relatorio_mensal (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  ligado boolean not null default true,
  emails_extras text[] not null default '{}',
  whatsapp_ligado boolean not null default false,
  atualizado_por uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  update public.config_relatorio_mensal set emails_extras = emails_extras[1:10] where cardinality(emails_extras) > 10;
  alter table public.config_relatorio_mensal drop constraint if exists config_relatorio_mensal_emails_teto;
  alter table public.config_relatorio_mensal add constraint config_relatorio_mensal_emails_teto check (cardinality(emails_extras) <= 10);
end $$;

comment on table public.config_relatorio_mensal is
  'Configuração do relatório mensal (migration 9854). Sem linha = ligado, só e-mail aos administradores. emails_extras: até 10 endereços de fora do CRM (ex.: contador). whatsapp_ligado: resumo curto no número do Aviso no WhatsApp (config_aviso_de_caso). A sessão de manager ou acima lê; quem grava é a rota de Configurações (admin).';

alter table public.config_relatorio_mensal enable row level security;
revoke all on public.config_relatorio_mensal from anon;
revoke all on public.config_relatorio_mensal from authenticated;
grant select on public.config_relatorio_mensal to authenticated;
grant select, insert, update, delete on public.config_relatorio_mensal to service_role;

drop policy if exists tenant_isolation_config_relatorio_mensal_all on public.config_relatorio_mensal;
create policy tenant_isolation_config_relatorio_mensal_all on public.config_relatorio_mensal
  for all to authenticated
  using (
    organization_id in (select public.fn_user_org_ids())
    and public.fn_role_at_least(organization_id, 'manager')
  )
  with check (
    organization_id in (select public.fn_user_org_ids())
    and public.fn_role_at_least(organization_id, 'admin')
  );

drop trigger if exists trg_config_relatorio_mensal_touch on public.config_relatorio_mensal;
create trigger trg_config_relatorio_mensal_touch
  before update on public.config_relatorio_mensal
  for each row execute function public.fn_touch_updated_at();

-- ═══ OS NÚMEROS DO PERÍODO ═══
--
-- Janela semiaberta [p_from, p_to). Grupo fica de fora. Cada número que não
-- pode ser medido volta NULL (sem dado), nunca 0.
create or replace function public.fn_relatorio_mensal_numeros(
  p_org uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_fuso text default 'UTC',
  p_janelas jsonb default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with conversas as (
    select c.id, c.contact_id
      from public.conversations c
     where c.organization_id = p_org
       and not c.is_group
  ),
  da_ia as (
    select m.conversation_id, m.sent_at
      from public.messages m
      join conversas c on c.id = m.conversation_id
     where m.organization_id = p_org
       and m.direction = 'outbound'
       and m.sent_via = 'ai'
       and m.sent_at >= p_from
       and m.sent_at < p_to
  ),
  janelas as (
    select j.dow, j.start::time as inicio, j."end"::time as fim
      from jsonb_to_recordset(
        case when jsonb_typeof(p_janelas) = 'array' then p_janelas else '[]'::jsonb end
      ) as j(dow integer, start text, "end" text)
  ),
  conversas_da_ia as (
    select d.conversation_id,
           bool_or(not exists (
             select 1 from janelas w
              where w.dow = extract(dow from (d.sent_at at time zone coalesce(p_fuso, 'UTC')))::integer
                and (d.sent_at at time zone coalesce(p_fuso, 'UTC'))::time >= w.inicio
                and (d.sent_at at time zone coalesce(p_fuso, 'UTC'))::time < w.fim
           )) as fora
      from da_ia d
     group by d.conversation_id
  ),
  entradas as (
    select m.conversation_id, min(m.sent_at) as t0
      from public.messages m
      join conversas c on c.id = m.conversation_id
     where m.organization_id = p_org
       and m.direction = 'inbound'
       and m.sent_at >= p_from
       and m.sent_at < p_to
     group by m.conversation_id
  ),
  respostas as (
    select e.conversation_id,
           extract(epoch from (r.sent_at - e.t0)) as segundos,
           r.sent_via
      from entradas e
      join lateral (
        select o.sent_at, o.sent_via
          from public.messages o
         where o.organization_id = p_org
           and o.conversation_id = e.conversation_id
           and o.direction = 'outbound'
           and o.sent_at >= e.t0
           and (o.sent_via = 'ai' or o.sent_by_user_id is not null)
         order by o.sent_at
         limit 1
      ) r on true
  ),
  agenda as (
    select a.created_by_kind, a.status
      from public.calendar_appointments a
     where a.organization_id = p_org
       and a.created_at >= p_from
       and a.created_at < p_to
       and a.source is distinct from 'google_sync'
  )
  select jsonb_build_object(
    'contatos_novos', (
      select count(*) from public.contacts k
       where k.organization_id = p_org and k.is_merged_into is null
         and k.created_at >= p_from and k.created_at < p_to
    ),
    'conversas_com_cliente', (select count(*) from entradas),
    'conversas_atendidas_pela_ia', (select count(*) from conversas_da_ia),
    'contatos_atendidos_pela_ia', (
      select count(distinct c.contact_id) from conversas_da_ia d join conversas c on c.id = d.conversation_id
    ),
    'mensagens_da_ia', (select count(*) from da_ia),
    'conversas_da_ia_fora_do_horario', (
      case when jsonb_typeof(p_janelas) = 'array' and jsonb_array_length(p_janelas) > 0
           then (select count(*) from conversas_da_ia where fora)
           else null end
    ),
    'primeira_resposta_mediana_segundos', (
      select percentile_cont(0.5) within group (order by segundos) from respostas
    ),
    'primeira_resposta_ia_mediana_segundos', (
      select percentile_cont(0.5) within group (order by segundos) from respostas where sent_via = 'ai'
    ),
    'conversas_respondidas', (select count(*) from respostas),
    'conversas_respondidas_primeiro_pela_ia', (select count(*) from respostas where sent_via = 'ai'),
    'agendamentos', (select count(*) from agenda),
    'agendamentos_pela_ia', (select count(*) from agenda where created_by_kind = 'ai'),
    'agendamentos_cancelados', (select count(*) from agenda where status = 'cancelled')
  );
$$;

revoke execute on function public.fn_relatorio_mensal_numeros(uuid, timestamptz, timestamptz, text, jsonb) from public, anon, authenticated;
grant execute on function public.fn_relatorio_mensal_numeros(uuid, timestamptz, timestamptz, text, jsonb) to service_role;

comment on function public.fn_relatorio_mensal_numeros(uuid, timestamptz, timestamptz, text, jsonb) is
  'Relatório mensal (migration 9854): números agregados do período [p_from, p_to) da organização — contatos novos, conversas e contatos atendidos pela IA, mensagens da IA, conversas da IA fora do horário (p_janelas {dow,start,end} no fuso p_fuso; nulo sem horário), mediana da 1ª resposta (geral e da IA) e agendamentos. Sem grupo. security invoker; só service_role.';
