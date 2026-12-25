-- manifest: **O teste grátis com data de início e de fim escolhidas pelo dono da instalação.** Até aqui o teste começava só ao atribuir o plano (`trial_ate = agora + plano.trial_dias`) e a empresa que estava isenta para a demonstração não tinha como "começar o teste no dia em que o agente entra no ar". Cria `public.cobranca_testes_agendados` (uma linha por organização, PK `organization_id`, FK para `cobranca_planos` com `on delete restrict`, `inicia_em`/`termina_em` com CHECK `termina_em > inicia_em`, `agendado_por` com `on delete set null`): enquanto a linha existe a empresa CONTINUA isenta (sem linha em `cobranca_assinaturas`, sem limite e sem régua). Cria `public.fn_cobranca_iniciar_testes_agendados(p_agora)`, chamada pelo cron horário `cobranca` antes da régua: para cada agendamento vencido insere a assinatura `trial` com `trial_ate = termina_em` (`on conflict (organization_id) do nothing` — quem já ganhou plano à mão não é sobrescrito) e apaga o agendamento, devolvendo o desfecho de cada um (`iniciado`, `ja_tinha_assinatura`, `plano_arquivado`). Idempotente (a linha some na mesma instrução que cria a assinatura); `security invoker`, revogada de `public`, `anon` e `authenticated`, só `service_role` executa. RLS: o admin da própria organização LÊ (como `cobranca_assinaturas`); escrita só pelo servidor. Espelho no apêndice do `baseline.sql`, antes da VARREDURA anon.

-- ═══ O TESTE GRÁTIS AGENDADO ═══
--
-- A empresa isenta (sem linha em cobranca_assinaturas) pode ter UM teste
-- agendado: plano, início e fim. Antes do início nada muda para ela — isenta é
-- isenta, sem limite nem régua. No início, o cron da cobrança materializa a
-- assinatura `trial` com o fim escolhido, e daí em diante vale a régua de
-- sempre (aviso de fim de teste, dívida do teste, suspensão).

create table if not exists public.cobranca_testes_agendados (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  plano_id uuid not null references public.cobranca_planos(id) on delete restrict,
  inicia_em timestamptz not null,
  termina_em timestamptz not null,
  agendado_por uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  alter table public.cobranca_testes_agendados
    drop constraint if exists cobranca_testes_agendados_fim_depois_do_inicio;
  alter table public.cobranca_testes_agendados
    add constraint cobranca_testes_agendados_fim_depois_do_inicio check (termina_em > inicia_em);
end $$;

comment on table public.cobranca_testes_agendados is
  'Teste grátis agendado pelo dono da instalação (migration 9853): uma linha por empresa ISENTA. Enquanto existe, a empresa segue isenta; no inicia_em o cron cobranca cria a assinatura trial com trial_ate = termina_em e apaga a linha (fn_cobranca_iniciar_testes_agendados). Leitura: admin da própria org; escrita: só service_role.';

create index if not exists cobranca_testes_agendados_inicia_em
  on public.cobranca_testes_agendados (inicia_em);

alter table public.cobranca_testes_agendados enable row level security;
drop policy if exists tenant_isolation_cobranca_testes_agendados_select on public.cobranca_testes_agendados;
create policy tenant_isolation_cobranca_testes_agendados_select on public.cobranca_testes_agendados
  for select to authenticated using (public.fn_role_at_least(organization_id, 'admin'));
revoke all on public.cobranca_testes_agendados from anon, authenticated;
grant select on public.cobranca_testes_agendados to authenticated;
grant select, insert, update, delete on public.cobranca_testes_agendados to service_role;

drop trigger if exists trg_cobranca_testes_agendados_touch on public.cobranca_testes_agendados;
create trigger trg_cobranca_testes_agendados_touch
  before update on public.cobranca_testes_agendados
  for each row execute function public.fn_touch_updated_at();

-- Materializa os testes cujo início chegou. Uma instrução por agendamento: o
-- `delete ... returning` trava a linha, então duas rodadas simultâneas não
-- criam a assinatura duas vezes (a segunda não acha a linha). Quem já tem
-- assinatura (o dono atribuiu um plano à mão nesse meio tempo) fica com a dele.
create or replace function public.fn_cobranca_iniciar_testes_agendados(p_agora timestamptz default now())
returns table (organization_id uuid, plano_id uuid, trial_ate timestamptz, desfecho text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
  v_inseridas integer;
begin
  for v in
    delete from public.cobranca_testes_agendados t
     where t.inicia_em <= coalesce(p_agora, now())
    returning t.organization_id, t.plano_id, t.termina_em
  loop
    organization_id := v.organization_id;
    plano_id := v.plano_id;
    trial_ate := v.termina_em;
    if exists (
      select 1 from public.cobranca_planos p where p.id = v.plano_id and p.arquivado_em is not null
    ) then
      desfecho := 'plano_arquivado';
    else
      insert into public.cobranca_assinaturas (organization_id, plano_id, estado, trial_ate)
      values (v.organization_id, v.plano_id, 'trial', v.termina_em)
      on conflict on constraint cobranca_assinaturas_pkey do nothing;
      get diagnostics v_inseridas = row_count;
      desfecho := case when v_inseridas > 0 then 'iniciado' else 'ja_tinha_assinatura' end;
    end if;
    return next;
  end loop;
end $$;

revoke execute on function public.fn_cobranca_iniciar_testes_agendados(timestamptz) from public, anon, authenticated;
grant execute on function public.fn_cobranca_iniciar_testes_agendados(timestamptz) to service_role;

comment on function public.fn_cobranca_iniciar_testes_agendados(timestamptz) is
  'Cron cobranca (migration 9853): cria a assinatura trial (trial_ate = termina_em) de cada teste agendado cujo inicia_em chegou e apaga o agendamento. Desfecho: iniciado | ja_tinha_assinatura | plano_arquivado. security invoker; só service_role.';
