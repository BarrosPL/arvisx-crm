-- manifest: **O atendente vê os NEGÓCIOS do próprio setor.** Estende `visibility_mode = 'own_and_sector'` (9214, que só cobria conversas) para `crm_leads`: o papel restrito (agent/ai_operator) passa a ver o negócio cujo DONO está em um setor em que ele também está, além dos seus. Mudança só em `fn_can_view_lead` (+ helper `fn_dono_e_do_meu_setor`); as quatro policies de crm_leads, as filhas (atividades, links) e os outros três modos não mudam.
--
-- ─── O defeito ──────────────────────────────────────────────────────────────
--
-- A 9214 deu o quarto modo às CONVERSAS e deixou o negócio de fora de propósito
-- ("o valor novo cai no `else false` daquela escada"). Quem escolhe "Os seus e os
-- do seu setor" em Configurações → Atendimento passa a ver as conversas do setor,
-- mas o kanban continua "só os seus" — e nem a fila sem dono aparece. Para uma
-- equipe separada por setor, o Inbox e o funil mostram coisas diferentes.
--
-- ─── A régua ────────────────────────────────────────────────────────────────
--
--   negócio visível = é meu  OU  o dono do negócio está em algum setor em que eu estou.
--
-- Não existe `sector_id` em crm_leads; o setor do negócio é o do DONO dele. Como
-- `attendant_sector_members` tem PK (organização, usuário), cada atendente está em
-- no máximo UM setor — "mesmo setor do dono" é uma comparação simples.
--
-- · Negócio SEM dono continua invisível para o agente neste modo (não é "o seu" e
--   não tem dono para ser do setor). Gerente/admin/viewer o veem; é por isso que
--   o dono precisa ser atribuído na entrada.
-- · ESCRITA: as policies de insert/update/delete de crm_leads usam a MESMA função,
--   então quem vê o negócio do colega de setor também o edita (mover de etapa,
--   cobrir férias — o propósito do modo). Isto é igual ao que 'all' já faz hoje,
--   só que restrito ao setor. Excluir segue a mesma régua.
-- · Só quem tem papel restrito é afetado: viewer/manager/admin retornam antes, e
--   organização que não escolheu 'own_and_sector' tem o comportamento de antes.
--
-- ─── Por que o helper é plpgsql ─────────────────────────────────────────────
--
-- Mesmo motivo da 9214: no `baseline.sql` a função entra ANTES da varredura anon
-- (que proíbe `create function` depois dela) e `attendant_sector_members` só nasce
-- no apêndice da 0801/9062, mais abaixo. Corpo `sql` seria resolvido na criação e
-- reprovaria toda instalação nova; plpgsql resolve na primeira execução.

create or replace function public.fn_dono_e_do_meu_setor(p_org uuid, p_owner uuid)
returns boolean
language plpgsql stable security definer
set search_path = public
as $$
begin
  return p_owner is not null and exists (
    select 1
      from public.attendant_sector_members eu
      join public.attendant_sector_members ele
        on ele.organization_id = eu.organization_id
       and ele.sector_id = eu.sector_id
     where eu.organization_id = p_org
       and eu.user_id = auth.uid()
       and ele.user_id = p_owner
  );
end;
$$;

create or replace function public.fn_can_view_lead(
  p_org uuid,
  p_owner_user_id uuid
) returns boolean
language sql stable security definer
set search_path = public
as $$
  select case
    when public.fn_is_platform_admin() then true
    else (
      with actor as materialized (
        select public.fn_user_role_in_org(p_org) as role
      )
      select case
        when actor.role is null then false
        when actor.role in ('viewer','manager','admin') then true
        when p_owner_user_id = auth.uid() then true
        else case coalesce(
               (select settings->>'visibility_mode' from public.organizations where id = p_org),
               'own_and_unassigned')
             when 'all' then true
             when 'own_and_unassigned' then p_owner_user_id is null
             when 'own_and_sector' then public.fn_dono_e_do_meu_setor(p_org, p_owner_user_id)
             else false
           end
      end
      from actor
    )
  end;
$$;

revoke all on function public.fn_dono_e_do_meu_setor(uuid, uuid) from public, anon;
grant execute on function public.fn_dono_e_do_meu_setor(uuid, uuid) to authenticated, service_role;
revoke execute on function public.fn_can_view_lead(uuid, uuid) from public, anon;
grant execute on function public.fn_can_view_lead(uuid, uuid) to authenticated, service_role;
