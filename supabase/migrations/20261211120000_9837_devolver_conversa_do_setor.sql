-- manifest: **Qualquer pessoa da equipe devolve ao automático a conversa do próprio SETOR.** Em `visibility_mode = 'own_and_sector'` o atendente via a conversa do colega do setor mas o banco recusava a devolução (o `fn_conversation_assign` e a policy restritiva de UPDATE da 9016 medem por `fn_can_view_conversation`, que não conhece setor), e até a devolução da PRÓPRIA conversa falhava no segundo passo (a linha sem dono deixava de ser escrevível). Duas mudanças aditivas: (1) `fn_conversation_assign` aceita o release com dono conferido (`p_enforce_expected`) de conversa do setor do chamador; (2) a policy `conversation_participant_read_is_not_control_update` aceita a conversa SEM dono do setor do chamador. Transferir/assumir conversa de colega, conversa com dono de colega (UPDATE direto), outros setores, contato pessoal e outras organizações seguem recusados; os outros três modos não mudam.
--
-- 9837 — "Devolver ao automático" por qualquer pessoa da equipe (decisão do dono
-- do CRM, 11/12/2026). A rota deixou de exigir `manager` para devolver conversa
-- de outro atendente; o papel mínimo é `agent`. Nos modos 'all' e
-- 'own_and_unassigned' o banco já permitia o que a pessoa enxerga
-- (`fn_can_view_conversation`). No modo 'own_and_sector' (9214) não:
--
--   · release da conversa do COLEGA do setor: o WHERE de visibilidade do
--     `fn_conversation_assign` chama `fn_can_view_conversation`, que cai no
--     `else false` → zero linhas → a tela dizia "Alguém assumiu esta conversa";
--   · segundo passo da devolução (`assignee_kind = 'ai'` na linha já SEM dono):
--     a policy restritiva de UPDATE da 9016 mede a linha com
--     `fn_can_view_conversation(org, null)` → falso em own_and_sector, inclusive
--     para a conversa que era da PRÓPRIA pessoa.
--
-- O que NÃO muda: `fn_can_view_conversation` (régua das tabelas filhas: notas
-- internas continuam fora do alcance), conversa com dono de colega continua só
-- leitura no UPDATE direto, transferir/assumir conversa de colega segue recusado,
-- e o isolamento entre organizações segue pela comparação no PAR
-- (organização, setor) de `fn_conversation_sector_scope` (só setores das
-- organizações de que o chamador é membro, só para agent/ai_operator).
--
-- Corpo de `fn_conversation_assign` = o da 9103, com UMA disjunção a mais.

create or replace function public.fn_conversation_assign(
  p_organization_id uuid,
  p_conversation_id uuid,
  p_to_user_id uuid,
  p_reason text,
  p_expected_assignee uuid default null,
  p_enforce_expected boolean default false,
  p_source_job_id uuid default null
)
 RETURNS SETOF conversations
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_from uuid;
  v_conv public.conversations%rowtype;
  v_numero uuid;
  v_trocou_de_numero boolean := false;
  v_continua uuid;
begin
  if not public.fn_support_write_allowed(p_organization_id) then raise exception 'support_readonly' using errcode='42501'; end if;
  -- #3926 — `p_source_job_id` é do RUNTIME (o turno que está executando),
  -- nunca de uma sessão de pessoa: recusar em vez de ignorar, porque ignorar
  -- em silêncio deixaria a atribuição de uma pessoa passando com o turno
  -- revogado sem ninguém saber por quê.
  if p_source_job_id is not null and auth.uid() is not null then
    raise exception 'source_job_requires_runtime_caller'
      using hint = 'p_source_job_id is set by the agent runtime, never by a user session';
  end if;
  if auth.uid() is not null
     and not public.fn_role_at_least(p_organization_id, 'agent') then
    raise exception 'caller_not_authorized_for_org'
      using hint = 'caller must be an active agent+ member of the organization';
  end if;

  if p_to_user_id is not null then
    if coalesce(public.fn_member_role_in_org(p_to_user_id, p_organization_id), 'none')
         not in ('agent','manager','admin') then
      raise exception 'assignee_not_eligible_member'
        using hint = 'target must be an active agent+ member of the organization';
    end if;
  end if;

  -- Conversa fora da visibilidade de quem chama responde como conversa
  -- inexistente (zero linhas). A regra fica no WHERE, com o dono da própria
  -- linha (reavaliado na versão nova se houver espera), nunca um valor do
  -- corpo. Service role (sem auth.uid) segue.
  --
  -- A EXCEÇÃO DA #3479: conversa SEM dono pode ser assumida por quem assume
  -- para si. Sem ela o modo "Só os seus" se morde: a conversa que nasceu do
  -- cadastro do contato tem dono nulo, o predicado do modo responde "não vejo"
  -- para dono nulo, e o claim — a operação que daria dono a ela — era recusado,
  -- com a tela dizendo "está com outro atendente" sobre uma conversa de
  -- ninguém. O termo se limita sozinho: exige dono nulo E dono novo =
  -- chamador, então conversa de colega (o caso que a 0685 protege), a
  -- transferência para terceiro e o release continuam respondendo zero linhas
  -- exatamente como antes.
  select * into v_conv
    from public.conversations
   where id = p_conversation_id
     and organization_id = p_organization_id
     and (
       auth.uid() is null
       or public.fn_can_view_conversation(organization_id, assigned_to_user_id)
       or (assigned_to_user_id is null and p_to_user_id = auth.uid()
           and p_reason = 'claim' and p_enforce_expected)
       -- 9837: DEVOLVER AO AUTOMÁTICO a conversa que a pessoa enxerga pelo
       -- SETOR (visibility_mode = own_and_sector), inclusive a de um colega.
       -- Só o release com o dono conferido (p_enforce_expected): transferir e
       -- assumir a conversa do colega continuam recusados. O par
       -- (organização, setor) vem de fn_conversation_sector_scope, que só
       -- devolve setor das organizações de que o chamador é membro.
       or (p_to_user_id is null and p_reason = 'release' and p_enforce_expected
           and sector_id is not null
           and (organization_id, sector_id) in (
                 select s.organization_id, s.sector_id
                   from public.fn_conversation_sector_scope() s)
           and not exists (
                 select 1 from public.contacts pc
                  where pc.id = conversations.contact_id
                    and pc.organization_id = conversations.organization_id
                    and pc.is_personal))
     )
   for no key update;

  if not found then
    return;
  end if;

  v_from := v_conv.assigned_to_user_id;

  if p_enforce_expected and v_from is distinct from p_expected_assignee then
    return;
  end if;

  -- ─── #3642: o número segue o vendedor ──────────────────────────────────────
  -- Numa empresa com um número por vendedor (`channel_routing_policies` +
  -- `channel_routing_responsibles`), a troca de dono mudava só o dono: a
  -- conversa continuava no `channel_session_id` do vendedor ANTERIOR e o envio
  -- (que sai pela sessão da conversa) fazia o vendedor novo responder pelo
  -- WhatsApp do colega. Aqui a conversa passa para o número conectado do dono
  -- novo, na MESMA transação — e como esta é a porta única da atribuição, a
  -- regra vale para Transferir (um e em lote), Assumir, MCP, automação e a
  -- passagem de carteira sem nenhum deles precisar conhecê-la.
  --
  -- QUAL número é a `fn_numero_da_transferencia` — a mesma que o diálogo de
  -- Transferir consulta para avisar antes de confirmar, então o aviso e o efeito
  -- não divergem. Nulo = o número fica (número compartilhado, número sem dono,
  -- dono novo sem número conectado do mesmo canal, grupo, ou o contato já tem
  -- conversa no número novo). A transferência nunca falha por causa do número.
  v_numero := public.fn_numero_da_transferencia(p_organization_id, p_conversation_id, p_to_user_id);
  v_trocou_de_numero := v_numero is not null;

  -- ─── #3732: e quando o número NÃO pode seguir ──────────────────────────────
  -- O caso que a 9039 deixou em pé: o contato já tem conversa no número do dono
  -- novo, então o número fica, e a conversa ficava presa com o dono novo num
  -- número que não é dele (envio em 409, "transfira para você" — já feito).
  --
  -- A conversa que está NESSE número passa para o dono novo quando estava sem
  -- dono ou com o dono ANTERIOR: é a metade que faltava para ele ter onde
  -- responder. Conversa que já é de uma TERCEIRA pessoa não é tomada — quem a
  -- assumiu no meio continua com ela, e o aviso do envio diz o nome dele. A
  -- adoção passa por esta mesma função, então o evento da linha do tempo e o
  -- resto vão junto.
  if not v_trocou_de_numero and p_to_user_id is not null then
    select o.id into v_continua
      from public.conversations o
     where o.id = public.fn_conversa_que_continua(
             p_organization_id, p_conversation_id, p_to_user_id)
       and (o.assigned_to_user_id is null
            or o.assigned_to_user_id is not distinct from v_from)
       and o.assigned_to_user_id is distinct from p_to_user_id
       -- Doc 237, escolha 3-B: a conversa que a IA está atendendo fica com a
       -- IA. Sem esta condição, conversa sem dono e com a IA ativa era adotada
       -- e calada sem prazo (`bot_silenced_until = 'infinity'`), inclusive por
       -- tabela numa troca de carteira, que pula essa conversa de propósito.
       and public.comando_da_conversa(o) <> 'automatico';
  end if;

  update public.conversations
     set assigned_to_user_id = p_to_user_id,
         -- Desnormalizado JUNTO com o dono, na mesma transação: nunca existe
         -- uma janela em que id e nome discordam. NULL junto com o id quando
         -- a atribuição é removida (release) — nunca sobra um nome órfão de
         -- dono nenhum. Lido de auth.users porque quem chama esta função
         -- (RPC) não necessariamente tem acesso ao Admin API — a definer
         -- resolve por dentro.
         assigned_to_user_name = case
           when p_to_user_id is null then null
           else (select raw_user_meta_data ->> 'full_name' from auth.users where id = p_to_user_id)
         end,
         assigned_at = case when p_to_user_id is null then null else now() end,
         assignee_kind = case when p_to_user_id is null then null else 'user' end,
         status = case when p_to_user_id is null then 'open' else 'claimed' end,
         status_changed_at = now(),
         unread_count_for_assignee = 0,
         bot_silenced_until = case
           when p_reason = 'routing'  then bot_silenced_until
           when p_to_user_id is null  then (case when last_handoff_at is null
                                                 then null
                                                 else bot_silenced_until end)
           else 'infinity'::timestamptz
         end,
         -- #3642: o número acompanha o dono, e a thread do provider ANTERIOR não
         -- viaja — ela pertence ao número antigo.
         channel_session_id = case when v_trocou_de_numero then v_numero
                                   else channel_session_id end,
         provider_conversation_id = case when v_trocou_de_numero then null
                                         else provider_conversation_id end,
         updated_at = now()
   where id = p_conversation_id
   returning * into v_conv;

  insert into public.conversation_assignment_events
    (organization_id, conversation_id, from_user_id, to_user_id, changed_by, reason, source_job_id)
  values
    (p_organization_id, p_conversation_id, v_from, p_to_user_id, auth.uid(), p_reason, p_source_job_id);

  -- #3732: a conversa que continua no número do dono novo vai junto (depois do
  -- evento da conversa transferida, para a linha do tempo contar na ordem).
  if v_continua is not null then
    perform public.fn_conversation_assign(
      p_organization_id, v_continua, p_to_user_id, 'transfer', null, false, p_source_job_id);
  end if;

  return next v_conv;
end;
$function$;

revoke all     on function public.fn_conversation_assign(uuid, uuid, uuid, text, uuid, boolean, uuid) from public;
revoke execute on function public.fn_conversation_assign(uuid, uuid, uuid, text, uuid, boolean, uuid) from anon;
grant  execute on function public.fn_conversation_assign(uuid, uuid, uuid, text, uuid, boolean, uuid)
  to authenticated, service_role;

drop policy if exists conversation_participant_read_is_not_control_update on public.conversations;
create policy conversation_participant_read_is_not_control_update
  on public.conversations as restrictive for update to authenticated
  using (
    public.fn_can_view_conversation(organization_id, assigned_to_user_id)
    -- 9837: a FILA DO SETOR (conversa sem dono do setor do chamador, em
    -- own_and_sector) é escrevível como a fila sem dono já é em
    -- own_and_unassigned. Conversa com dono de colega continua só leitura.
    or (
      assigned_to_user_id is null
      and sector_id is not null
      and (organization_id, sector_id) in (
            select s.organization_id, s.sector_id
              from public.fn_conversation_sector_scope() s)
      and not exists (
            select 1 from public.contacts pc
             where pc.id = conversations.contact_id
               and pc.organization_id = conversations.organization_id
               and pc.is_personal)
    )
  )
  with check (true);

notify pgrst, 'reload schema';
