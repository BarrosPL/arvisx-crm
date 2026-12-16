-- manifest: **O dono do negócio é avisado na Central quando o cliente escreve numa conversa sem atendente.** Kind novo `mensagem_sem_atendente` no bloco ÚNICO do `agent_inbox_items_kind_check` (antes de `other`, espelhado no baseline) e índice único parcial `uniq_aviso_mensagem_sem_atendente_aberto (organization_id, ref_id, para_user_id) where kind='mensagem_sem_atendente' and status='open'`: um aviso aberto por conversa e dono, e é o banco que fecha a corrida de dois `message.received` simultâneos. Quem grava é o consumidor `aviso-ao-dono-do-negocio` (`message.received`), com `para_user_id` = dono e `ref_kind='conversation'`. Só dentro do CRM: `somDoAviso` não conhece o kind, então não há push nem som. O limite de 1 hora entre avisos da mesma conversa para o mesmo dono mora no handler. Aditiva e idempotente. Gate: `tests/invariants/aviso-ao-dono-do-negocio.test.ts`.
-- 9847: o cliente escreveu e ninguém assumiu — o dono do negócio fica sabendo.
--
-- Vocabulário COMPLETO (igual ao bloco único do baseline, cerca
-- `kind-check-migration-x-baseline`): o kind novo entra antes de 'other'. Em
-- bloco DO para o drop e o add andarem juntos.
do $$
begin
  alter table public.agent_inbox_items
    drop constraint if exists agent_inbox_items_kind_check;
  alter table public.agent_inbox_items
    add constraint agent_inbox_items_kind_check check (kind in (
    'appointment_outcome_required',
    'appointment_recovery_review',
    'qr_rescan',
    'routing_unassigned',
    'job_dead',
    'event_dead',
    'budget_exceeded',
    'handoff',
    'promotion_review',
    'judge_unaligned',
    'followup_dead',
    'snooze_expired',
    'next_action_ambiguous',
    'risk_backlog_seeded',
    'reactivation_expired',
    'capabilities_missing',
    'message_send_stuck',
    'midia_nao_lida',
    'channel_template_review',
    'channel_number_alert',
    'promise_unfulfilled',
    'contact_proposal_expired',
    'budget_warning',
    'conhecimento_nao_indexado',
    'voice_call_missed',
    'case_stale',
    'aviso_de_caso_nao_entregue',
    'followup_sem_agente',
    'canal_mudo_sem_numero',
    'proposal_expired_notice',
    'proposal_acceptance_rate_drop',
    'proposal_promised_not_created',
    'proposta_travada',
    'proposta_pronta_para_revisao',
    'org_reativada',
    'jev_pedido_de_humano',
    'jev_parar_de_receber',
    'canal_pausado',
    'cobranca',
    'email_de_login_trocado',
    'task_due',
    'task_overdue',
    'recuperacao_da_queda',
    'cliente_sem_resposta_na_queda',
    'assinatura_desconectada',
    'channel_template_review_direct',
    'routing_ia_wait_expired',
    'followup_descartado',
    'mensagem_sem_atendente',
    'other'
  ));
end;
$$;

-- Um aviso ABERTO por (organização, conversa, dono). O handler confere antes;
-- o índice fecha a corrida (quem chega segundo recebe 23505 = "já avisado").
create unique index if not exists uniq_aviso_mensagem_sem_atendente_aberto
  on public.agent_inbox_items (organization_id, ref_id, para_user_id)
  where kind = 'mensagem_sem_atendente' and status = 'open';

notify pgrst, 'reload schema';
