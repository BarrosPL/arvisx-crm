-- manifest: **Reconciliação ArvisX × Deskcomm 1.146–1.160.** Quatro funções que migrations do ArvisX tinham ajustado foram redefinidas pelo upstream; esta migration junta as duas versões e roda DEPOIS delas: `fn_gasto_de_ia_do_mes(uuid, timestamptz)` e `fn_update_budget_consumption()` (mês no fuso da organização, 9711, + o assistente da plataforma fora do gasto, 9825), `fn_publish_ai_agent_version` (vínculos da versão anterior, 9735, + agente de comentários sem número, 9844) e `fn_inbox_contagens` (pessoal decidido no banco, 9765, + "Minhas" com a conversa sem atendente do meu negócio, 9846). A `fn_can_view_lead` fica com a régua do setor da 9750 (o upstream fez o mesmo que a nossa 9836). Idempotente: `create or replace` nas mesmas assinaturas; grants e comentários do upstream ficam.
--
-- Mapa e regra das próximas sincronizações: docs/arvisx/ci/MAPA-MIGRATIONS-UPSTREAM.md.

create or replace function public.fn_gasto_de_ia_do_mes(
  p_org uuid,
  p_agora timestamptz default now()
)
returns numeric
  language sql
  stable
  security invoker
  set search_path to 'public', 'pg_temp'
as $fn$
  select coalesce(sum(cost_cents), 0)::numeric
    from public.llm_calls
   where organization_id = p_org
     and created_at >= (select f.inicio from public.fn_mes_de_custo(p_org, p_agora) f)
     -- 9825 (ArvisX): o assistente da plataforma (na assinatura ou na chave dela) não é gasto da empresa.
     and origem_da_chave not in ('assinatura_plataforma', 'assistente_chave_plataforma');
$fn$;

revoke execute on function public.fn_gasto_de_ia_do_mes(uuid, timestamptz)
  from public, anon, authenticated;
grant  execute on function public.fn_gasto_de_ia_do_mes(uuid, timestamptz)
  to service_role;

create or replace function public.fn_update_budget_consumption()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $fn$
declare
  v_mes record;
begin
  -- 9825 (ArvisX): o assistente da plataforma (na assinatura ou na chave dela) não soma no orçamento da empresa.
  if (to_jsonb(NEW) ->> 'origem_da_chave') in ('assinatura_plataforma', 'assistente_chave_plataforma') then
    return NEW;
  end if;

  select * into v_mes from public.fn_mes_de_custo(NEW.organization_id);

  -- Linha de MÊS PASSADO (o backfill da 0130, uma chamada que chegou atrasada)
  -- não é gasto DESTE mês: somá-la aqui era o que fazia o contador carregar o
  -- histórico inteiro para dentro de um teto mensal.
  if NEW.created_at is null or NEW.created_at < v_mes.inicio then
    return NEW;
  end if;

  insert into public.ai_budgets (organization_id, current_month_consumed_cents, current_period_start)
  values (NEW.organization_id, coalesce(NEW.cost_cents, 0), v_mes.dia)
  on conflict (organization_id) do update
  set current_month_consumed_cents =
        case
          -- Primeira chamada de um mês novo: o valor do mês anterior NÃO é base.
          when public.ai_budgets.current_period_start is distinct from excluded.current_period_start
            then coalesce(NEW.cost_cents, 0)
          else public.ai_budgets.current_month_consumed_cents + coalesce(NEW.cost_cents, 0)
        end,
      current_period_start = excluded.current_period_start,
      updated_at = now();
  return NEW;
end;
$fn$;

-- O recomputo do contador, no formato da 9711 (mês no fuso da organização +
-- current_period_start) e com o filtro de origem da 9825. A 9711 roda DEPOIS da
-- 9825 e atribui o contador sem filtro de origem: sem esta última palavra, o
-- deploy devolvia ao orçamento da EMPRESA tudo o que o assistente da plataforma
-- gastou no mês (tests/invariants/ia-por-plano.test.ts). Idempotente.
insert into public.ai_budgets (organization_id, current_month_consumed_cents, current_period_start)
select o.id,
       coalesce((select sum(c.cost_cents) from public.llm_calls c
                  where c.organization_id = o.id
                    and c.created_at >= f.inicio
                    and c.origem_da_chave not in ('assinatura_plataforma', 'assistente_chave_plataforma')), 0)
     + coalesce((select sum(i.cost_cents) from public.ai_invocations i
                  where i.organization_id = o.id
                    and i.created_at >= f.inicio
                    and not exists (
                      select 1 from public.llm_calls c2 where c2.legacy_invocation_id = i.id
                    )), 0),
       f.dia
from public.organizations o
cross join lateral public.fn_mes_de_custo(o.id) f
on conflict (organization_id) do update
set current_month_consumed_cents = excluded.current_month_consumed_cents,
    current_period_start = excluded.current_period_start,
    updated_at = now();

create or replace function public.fn_publish_ai_agent_version(
  p_org_id uuid,
  p_agent_id uuid,
  p_version_id uuid,
  p_platform_credential_verified boolean,
  p_expected_provenance text
)
returns table (
  agent_id uuid,
  version_id uuid,
  previous_version_id uuid,
  published_at timestamptz
)
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_agent record;
  v_version record;
  v_credential record;
  v_session record;
  v_model_count integer;
  v_previous_version_id uuid;
  v_published_at timestamptz := now();
begin
  select a.id, a.organization_id, a.published_version_id, a.archived_at, a.channel
    into v_agent
  from public.ai_agents a
  where a.id = p_agent_id
  for update;

  if not found then
    raise exception 'agent_not_found' using errcode = 'P0001';
  end if;
  if v_agent.organization_id <> p_org_id then
    raise exception 'agent_not_found' using errcode = 'P0001';
  end if;
  if v_agent.archived_at is not null then
    raise exception 'agent_archived' using errcode = 'P0001';
  end if;

  select v.id, v.organization_id, v.agent_id, v.status, v.provider, v.model,
         v.credential_id, v.channel_session_id, v.provisioning_origin
    into v_version
  from public.ai_agent_versions v
  where v.id = p_version_id
  for update;

  if not found then
    raise exception 'version_not_found' using errcode = 'P0001';
  end if;
  if v_version.agent_id <> p_agent_id or v_version.organization_id <> p_org_id then
    raise exception 'version_not_found' using errcode = 'P0001';
  end if;
  if p_expected_provenance is not null and (
    p_expected_provenance not in('onboarding','legacy_reconciliation') or
    v_version.provisioning_origin is distinct from p_expected_provenance or
    (select count(*) from public.ai_agent_versions own_version where own_version.organization_id=p_org_id and own_version.agent_id=p_agent_id)<>1
  ) then raise exception 'existing_version_requires_review' using errcode='P0001';end if;
  if v_version.status not in ('draft', 'superseded') then
    raise exception 'version_invalid_state' using errcode = 'P0001';
  end if;

  if v_version.credential_id is null and p_platform_credential_verified is not true then
    raise exception 'credential_missing' using errcode = 'P0001';
  end if;

  if v_version.credential_id is not null then
  select c.id, c.organization_id, c.provider, c.is_active, c.validated_at,
         c.models_available
    into v_credential
  from public.ai_provider_credentials c
  where c.id = v_version.credential_id;

  if not found or v_credential.organization_id <> p_org_id then
    raise exception 'credential_not_found' using errcode = 'P0001';
  end if;
  if not v_credential.is_active then
    raise exception 'credential_inactive' using errcode = 'P0001';
  end if;
  if v_credential.validated_at is null then
    raise exception 'credential_not_validated' using errcode = 'P0001';
  end if;
  if v_credential.provider <> v_version.provider then
    raise exception 'credential_provider_mismatch' using errcode = 'P0001';
  end if;

  end if;

  -- Agente de comentários (9844, ArvisX): não atende por número. As conexões
  -- que ele atende são operação, em `agentes_de_comentarios_canais`, e mudam
  -- sem republicar; a versão dele nasce sem `channel_session_id`, e a
  -- conferência do canal abaixo o recusaria sempre com `channel_session_not_found`.
  if v_agent.channel is distinct from 'comments' then
    -- Especialistas de roteador não têm channel_session_id na própria versão:
    -- o roteador é dono do canal, e o runtime os carrega SOMENTE por agent_id.
    -- Não requerer roteador ATIVO: os membros precisam ser publicados ANTES de
    -- ativá-lo, sem competir com o agente publicado diretamente no canal.
    if v_version.channel_session_id is null then
      select s.id, s.organization_id, s.status
        into v_session
      from public.ai_router_members rm
      join public.ai_routers r
        on r.id = rm.router_id and r.organization_id = p_org_id
      join public.channel_sessions s
        on s.id = r.channel_session_id and s.organization_id = p_org_id
      where rm.agent_id = p_agent_id and rm.organization_id = p_org_id
      order by (s.status = 'WORKING') desc, r.created_at asc, r.id asc
      limit 1;
    else
      select s.id, s.organization_id, s.status
        into v_session
      from public.channel_sessions s
      where s.id = v_version.channel_session_id;
    end if;

    if not found or v_session.organization_id <> p_org_id then
      raise exception 'channel_session_not_found' using errcode = 'P0001';
    end if;
    if v_session.status <> 'WORKING' then
      raise exception 'channel_session_offline' using errcode = 'P0001';
    end if;
  end if;

  -- `custom` e o login por assinatura consultam um catálogo autenticado ou
  -- específico da empresa; quem confirma que o modelo existe é a lista
  -- gravada na credencial já conferida acima. Não usar `ai_models`, que é
  -- global entre organizações.
  if v_version.provider in ('custom', 'openai-assinatura') then
    if v_version.credential_id is null then
      raise exception 'model_not_found' using errcode = 'P0001';
    end if;
    if not (v_version.model = any(coalesce(v_credential.models_available, '{}'::text[]))) then
      raise exception 'model_not_found' using errcode = 'P0001';
    end if;
  else
    select count(*)
      into v_model_count
    from public.ai_models m
    where m.provider = v_version.provider
      and m.model_id = v_version.model
      and m.deprecated_at is null;

    if v_model_count = 0 then
      raise exception 'model_not_found' using errcode = 'P0001';
    end if;
  end if;

  v_previous_version_id := v_agent.published_version_id;

  -- #4013: a publicação leva os vínculos versão↔número da versão anterior
  -- quando a versão nova não declara os seus. Sem isto a conexão que a versão
  -- anterior atendia por vínculo (herança da conexão nova) fica órfã depois da
  -- republicação — a versão nova não atende o número e o vínculo antigo aponta
  -- para uma versão substituída. Os vínculos da versão anterior ficam onde
  -- estão, como declaração histórica dela.
  if v_previous_version_id is not null and v_previous_version_id <> p_version_id then
    insert into public.ai_agent_version_channels
      (organization_id, agent_version_id, channel_session_id)
    select ch.organization_id, p_version_id, ch.channel_session_id
      from public.ai_agent_version_channels ch
     where ch.organization_id = p_org_id
       and ch.agent_version_id = v_previous_version_id
       and not exists (
         select 1
           from public.ai_agent_version_channels nova
          where nova.organization_id = p_org_id
            and nova.agent_version_id = p_version_id
       )
    on conflict (agent_version_id, channel_session_id) do nothing;
  end if;

  if v_previous_version_id is not null and v_previous_version_id <> p_version_id then
    update public.ai_agent_versions
       set status = 'superseded', superseded_at = v_published_at
     where id = v_previous_version_id;
  end if;

  update public.ai_agent_versions
     set status = 'published',
         published_at = v_published_at,
         superseded_at = null
   where id = p_version_id;

  update public.ai_agents
     set published_version_id = p_version_id,
         updated_at = v_published_at
   where id = p_agent_id;

  return query
    select p_agent_id, p_version_id, v_previous_version_id, v_published_at;
end;
$$;

-- A assinatura antiga (com p_pessoais) sai: a 9765 a derruba, mas o espelho da 9846 no
-- baseline a recria depois. Sem isto, instalação nova teria duas sobrecargas.
drop function if exists public.fn_inbox_contagens(
  uuid, uuid, uuid, uuid, boolean, uuid, uuid[], text[], boolean, text[], text[],
  uuid[], uuid[], uuid[], uuid[], integer
);

create or replace function public.fn_inbox_contagens(
  p_org uuid,
  p_canal uuid default null,
  p_setor uuid default null,
  p_atendente uuid default null,
  p_so_nao_lidas boolean default false,
  p_usuario uuid default null,
  p_participadas uuid[] default '{}',
  p_comandos text[] default '{}',
  p_prefiltro boolean default true,
  p_encerrados text[] default '{closed,archived,resolved}',
  p_terminais text[] default '{closed,archived}',
  p_desativados uuid[] default '{}',
  p_setores uuid[] default '{}',
  p_teto integer default 100
) returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
with base as materialized (
  select
    c.status,
    c.assigned_to_user_id,
    c.sector_id,
    coalesce(public.contato_dono_pessoal(c) = p_usuario, false) as pessoal_proprio,
    coalesce(public.contato_pessoal(c), false) as pessoal_excluida,
    (not p_prefiltro
      or (c.assigned_to_user_id is null and not (c.status = any(p_encerrados)))) as pref_ok,
    (p_atendente is null or c.assigned_to_user_id = p_atendente) as do_atendente,
    (p_setor is null or c.sector_id = p_setor) as do_setor,
    case
      when (not p_prefiltro
            or (c.assigned_to_user_id is null and not (c.status = any(p_encerrados))))
        then public.comando_da_conversa(c)
    end as comando,
    (p_usuario is not null and c.assigned_to_user_id = p_usuario)
      or c.id = any(p_participadas)
      -- 9846 (ArvisX): a conversa SEM atendente, ainda viva, do cliente cujo negócio
      -- aberto é meu. O CASE curto-circuita: o campo calculado só roda na linha
      -- sem dono e fora dos terminais (a mesma lista que a contagem de Minhas usa).
      or case
           when p_usuario is not null
                and c.assigned_to_user_id is null
                and not (c.status = any(p_terminais))
             then coalesce(p_usuario = any(public.responsaveis_do_negocio(c)), false)
           else false
         end as minha
  from public.conversations c
  where c.organization_id = p_org
    and (p_canal is null or c.channel_session_id = p_canal)
    and (not p_so_nao_lidas or c.unread_count_for_assignee > 0)
    and (coalesce(array_length(p_desativados, 1), 0) = 0
         or not (c.channel_session_id = any(p_desativados)))
), agregado as (
  select
    grouping(b.sector_id) = 1 as total,
    b.sector_id,
    count(*) filter (where not b.pessoal_excluida and b.do_setor and b.do_atendente and b.pref_ok
                       and b.comando = any(p_comandos)) as n_fila,
    count(*) filter (where not b.pessoal_excluida and b.do_atendente and b.pref_ok
                       and b.comando = any(p_comandos)) as n_fila_mapa,
    count(*) filter (where not b.pessoal_excluida and b.do_setor and b.do_atendente and b.pref_ok
                       and b.comando = 'automatico') as n_automatico,
    count(*) filter (where not b.pessoal_excluida and b.do_setor and b.minha
                       and not (b.status = any(p_terminais))) as n_mine,
    count(*) filter (where not b.pessoal_excluida and b.do_setor and b.do_atendente
                       and b.status <> 'archived') as n_all,
    count(*) filter (where not b.pessoal_excluida and b.do_setor and b.do_atendente
                       and b.status = 'closed') as n_closed,
    count(*) filter (where not b.pessoal_excluida and b.do_setor and b.do_atendente
                       and b.status = 'archived') as n_archived,
    count(*) filter (where b.pessoal_proprio and b.do_setor and b.do_atendente) as n_pessoal
  from base b
  group by grouping sets ((), (b.sector_id))
), totais as (
  select
    coalesce(max(n_fila) filter (where total), 0) as n_fila,
    coalesce(max(n_automatico) filter (where total), 0) as n_automatico,
    coalesce(max(n_mine) filter (where total), 0) as n_mine,
    coalesce(max(n_all) filter (where total), 0) as n_all,
    coalesce(max(n_closed) filter (where total), 0) as n_closed,
    coalesce(max(n_archived) filter (where total), 0) as n_archived,
    coalesce(max(n_pessoal) filter (where total), 0) as n_pessoal,
    coalesce(jsonb_object_agg(sector_id, n_fila_mapa)
               filter (where not total and sector_id is not null), '{}'::jsonb) as mapa
  from agregado
)
select jsonb_build_object(
  'fila', t.n_fila,
  'automatico', t.n_automatico,
  'mine', t.n_mine,
  'all', t.n_all,
  'closed', least(t.n_closed, greatest(p_teto - 1, 0)),
  'closed_truncada', t.n_closed >= p_teto,
  'archived', least(t.n_archived, greatest(p_teto - 1, 0)),
  'archived_truncada', t.n_archived >= p_teto,
  'pessoal', t.n_pessoal,
  'por_fila', coalesce(pf.por_fila, '{}'::jsonb)
)
from totais t
cross join lateral (
  select jsonb_object_agg(s, coalesce((t.mapa ->> s::text)::int, 0)) as por_fila
  from unnest(p_setores) as s
) pf;
$$;

-- A 9750 reescreve `crm_leads_select` (e as filhas) por `alter policy`, e com isso
-- some a disjunção do setor que a 9839 tinha posto. As duas réguas dizem o mesmo;
-- recolocar a nossa deixa produção igual ao baseline (onde a chamada da 9839 roda
-- depois do bloco da 9750). Idempotente: policy que já cita fn_lead_sector_owners não muda.
select public.fn_negocio_do_setor_nas_policies();
