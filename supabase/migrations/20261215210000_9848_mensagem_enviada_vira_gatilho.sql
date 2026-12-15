-- manifest: **`message.sent` e `message.outbound` viram gatilho de automação de verdade.** Os dois tipos estavam na lista de REGISTRO da `fn_event_log_e_registro` (0239, última definição na 9659): a linha nascia `done`, o dreno nunca a lia e a regra salva com o gatilho "mensagem enviada" nunca rodava (no banco de produção, ~15 mil linhas `done` com `consumed_by` vazio e uma regra ativa que nunca disparou). Com os dois em `ENTIDADE_ESPERADA_POR_GATILHO`, o handler de automação os assina; esta migration é o outro lado, o mesmo da 0417 (`message.failed`) e da 9383 (`lead.updated`): redefinição ADITIVA sem os dois tipos, baseline espelhado. `message.sending` continua registro. Sem backfill.
--
-- ---- message.sent e message.outbound viram gatilho (migration 9848) ----
--
-- O DEFEITO
--
-- O agente externo que acompanha a conversa (o operador escreve, o agente
-- precisa saber o que foi dito) monta a regra "quando uma mensagem for enviada
-- → chamar webhook". Os dois eventos já existiam:
--
--   * `message.outbound` — `fn_emit_message_event`, no INSERT da linha de saída
--     com status que não é `sending`/`sent`/`failed`. O envio pela tela grava
--     `queued`, então é ESTE o evento de quem escreve no CRM. Payload completo
--     (contato, conversa, número, prévia);
--   * `message.sent` — o mesmo gatilho quando a linha nasce `sent` (a mensagem
--     escrita no celular e ingerida depois) e o `sendMessageHandler` depois que
--     o canal aceitou (payload curto: `status` e `conversation_id`).
--
-- Mas a 0239 pôs os dois na lista de REGISTRO, e o trigger BEFORE INSERT
-- daquela migration troca `pending` por `done` para todo tipo da lista.
--
-- O CONSERTO
--
--   `create or replace` com a lista da 9659 menos os dois tipos. A 0239, a
--   0417, a 9212, a 9383 e a 9659 ficam como estão (migration aplicada não se
--   reescreve).
--
-- BACKFILL? NENHUM, de propósito (mesma decisão da 0417 e da 9383): as linhas
-- antigas nasceram `done` e continuam assim. Voltá-las a `pending` faria o motor
-- disparar, de uma vez, as regras de hoje sobre mensagens de semanas atrás.
--
-- LAÇO: a ação que ENVIA mensagem é vetada nestes dois gatilhos
-- (`ACOES_QUE_ENVIAM_MENSAGEM`, `lib/schemas/webhooks.ts`): a linha que ela
-- grava emitiria o próprio gatilho, e o evento do banco nasce sem a marca de
-- anti-laço do motor.
--
-- CUSTO: toda mensagem que sai passa a acordar o motor (uma consulta de regras
-- por evento, a mesma de `message.received`).
--
-- Idempotente. Apêndice com o mesmo texto no `baseline.sql` (edição no lugar do
-- bloco único, mesmo desenho da 0417, 0534 e 9659).
create or replace function public.fn_event_log_e_registro(p_event_type text)
returns boolean
language sql
immutable
set search_path to 'public', 'pg_temp'
as $$
  select p_event_type = any (array[
    -- IA e agente
    'ai.responded',
    'ai_agent.created',
    'ai_agent.published',
    'ai_agent.run_completed',
    'ai_agent.run_failed',
    'ai_agent.run_started',
    -- agente (harness) — o motor registra quando não há negócio para pendurar
    'agent.activity_unrouted',
    -- canal e conversa
    'channel_session.status_changed',
    'conversation.archived',
    'conversation.claimed',
    'conversation.closed',
    'conversation.transferred',
    'whatsapp.chat_id_not_recognized',
    'whatsapp.conversation_mark_failed',
    -- contato, lead, organização e plataforma
    -- ('lead.reopened' saiu na 0534 e 'lead.updated' na 9383: ganharam consumidor)
    'contact.anonymized',
    'contact.created',
    'contact.deleted',
    'contact.updated',
    'crm.activity_write_failed',
    'incident.resolved',
    'lead.bulk_assigned',
    'lead.bulk_deleted',
    'lead.bulk_tagged',
    'lead.risk_backlog_seeded',
    'org.updated',
    'tenant.onboarded',
    'tenant.reactivated',
    'tenant.suspended',
    'user.profile_updated',
    -- mensagem ('message.failed' saiu aqui na 0417; 'message.sent' e
    -- 'message.outbound' na 9848: ganharam consumidor)
    'message.sending',
    -- LGPD
    'lgpd.export_delivered',
    'lgpd.export_generated',
    'lgpd.redact_applied',
    'lgpd.redact_failed'
  ]::text[]);
$$;

-- Mesma ACL da 0239 (create or replace preserva os grants; repetir deixa o
-- arquivo autocontido para quem lê só esta migration).
revoke all on function public.fn_event_log_e_registro(text) from public, anon;
grant execute on function public.fn_event_log_e_registro(text) to authenticated, service_role;
