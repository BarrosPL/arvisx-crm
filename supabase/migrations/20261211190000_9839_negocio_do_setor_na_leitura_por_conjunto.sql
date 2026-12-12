-- manifest: **O negócio do setor volta a aparecer depois da atualização para o Deskcomm 1.141.** A 9836 (ArvisX) estendeu `own_and_sector` aos negócios mexendo só em `fn_can_view_lead`; a 9313 do upstream trocou a policy de LEITURA de `crm_leads` (e das quatro filhas) por `fn_lead_scope()`, que não conhece setor — o atendente deixava de ver o negócio do colega de setor e, sem ver, também não editava. Esta migration cria `fn_lead_sector_owners()` (a mesma régua da 9836, por conjunto) e acrescenta uma disjunção às cinco policies de leitura, sobre a expressão que estiver valendo. As policies de escrita (que já usam `fn_can_view_lead`) e os outros três modos não mudam.
--
-- 9839 — reconciliação da 9836 (ArvisX, 07/12/2026) com a 9313/9466/9517 (Deskcomm 1.141).
-- Limite conhecido: `fn_cadencias_provisionar()` recria as policies das cadências sem
-- o setor quando o módulo é provisionado DEPOIS desta migration; rodar
-- `select public.fn_negocio_do_setor_nas_policies();` depois de provisionar.

-- Donos de negócio que dividem setor com quem chama, nas organizações em
-- visibility_mode = 'own_and_sector'. Mesma régua de `fn_dono_e_do_meu_setor`
-- (9836), em conjunto: resolvida uma vez por consulta, como `fn_lead_scope()`.
-- plpgsql pelo mesmo motivo da 9214/9836 (no baseline, `attendant_sector_members`
-- nasce mais abaixo).
create or replace function public.fn_lead_sector_owners()
returns table (organization_id uuid, owner_user_id uuid)
language plpgsql stable security definer
set search_path = public
as $$
begin
  return query
  select ele.organization_id, ele.user_id
    from public.attendant_sector_members eu
    join public.attendant_sector_members ele
      on ele.organization_id = eu.organization_id
     and ele.sector_id = eu.sector_id
   where eu.user_id = auth.uid()
     and eu.organization_id in (select public.fn_user_org_ids())
     and coalesce((select z.settings->>'visibility_mode' from public.organizations z
                   where z.id = eu.organization_id), 'own_and_unassigned') = 'own_and_sector';
end;
$$;

revoke all on function public.fn_lead_sector_owners() from public, anon;
grant execute on function public.fn_lead_sector_owners() to authenticated, service_role;

-- Acrescenta a disjunção do setor às policies de LEITURA do negócio e das filhas,
-- sobre a expressão que estiver valendo (lida de pg_policies). Idempotente: policy
-- que já cita `fn_lead_sector_owners` fica como está; policy inexistente (módulo
-- de cadências não provisionado) é pulada.
create or replace function public.fn_negocio_do_setor_nas_policies()
returns void
language plpgsql
set search_path = public
as $$
declare
  r record;
  v_qual text;
  v_setor constant text :=
    '(select x.organization_id, x.owner_user_id from public.fn_lead_sector_owners() x)';
begin
  for r in
    select * from (values
      ('crm_leads', 'crm_leads_select',
       format('(organization_id, owner_user_id) in %s', v_setor)),
      ('crm_lead_activities', 'crm_lead_activities_select',
       format('exists (select 1 from public.crm_leads l where l.id = crm_lead_activities.lead_id and (l.organization_id, l.owner_user_id) in %s)', v_setor)),
      ('crm_lead_links', 'crm_lead_links_select',
       format('exists (select 1 from public.crm_leads l where l.id = crm_lead_links.lead_id and (l.organization_id, l.owner_user_id) in %s)', v_setor)),
      ('email_cadence_enrollments', 'email_cadence_enrollments_select',
       format('exists (select 1 from public.crm_leads l where l.id = email_cadence_enrollments.lead_id and l.organization_id = email_cadence_enrollments.organization_id and (l.organization_id, l.owner_user_id) in %s)', v_setor)),
      ('email_cadence_events', 'email_cadence_events_select',
       format('exists (select 1 from public.crm_leads l where l.id = email_cadence_events.lead_id and l.organization_id = email_cadence_events.organization_id and (l.organization_id, l.owner_user_id) in %s)', v_setor))
    ) as v(tabela, politica, predicado)
  loop
    select p.qual into v_qual
      from pg_policies p
     where p.schemaname = 'public' and p.tablename = r.tabela and p.policyname = r.politica;
    if v_qual is null or position('fn_lead_sector_owners' in v_qual) > 0 then
      continue;
    end if;
    execute format('alter policy %I on public.%I using ((%s) or (%s))',
                   r.politica, r.tabela, v_qual, r.predicado);
  end loop;
end;
$$;

revoke all on function public.fn_negocio_do_setor_nas_policies() from public, anon, authenticated;

select public.fn_negocio_do_setor_nas_policies();

notify pgrst, 'reload schema';
