-- manifest: **O agente de comentários começa a sugerir respostas (PR 3 da spec do agente de comentários).** A fila durável ganha o kind `comment_turn`, SEM contato (comentário não tem contato; fica fora de `job_queue_turn_needs_contact`), com chave única por comentário (`job_queue_comment_turn_unico_idx`: comentário reentregue ou gatilho repetido não vira segundo turno). O gatilho `trg_social_comments_enfileira_turno` (função `fn_enfileirar_turno_de_comentario`) enfileira o turno quando um comentário NOVO chega numa conexão que tem regra de um agente de comentários no ar (publicado, não pausado, não arquivado); não faz HTTP, só a linha da fila. Comentário que chegou antes do agente ser publicado não é processado (P7). O worker faz o resto: roteamento, pré-filtro, teto por hora, orçamento, contexto, decisão do modelo e guardrails, e grava a decisão `aguardando` — nada é publicado. Nenhuma linha muda ao aplicar; o efeito é no próximo comentário recebido. Gates: `tests/invariants/comment-turn-fila.test.ts` e os unitários de `lib/comentarios/agentes/motor/`.
--
-- 9843 — `job_comment_turn` (PR 3 da spec `docs/arvisx/specs/agente-de-comentarios.md`).
--
-- Faixa 98xx, a do fork (ArvisX CRM). A 9842 é a maior da `main` em 14/12/2026;
-- os buracos 9821–9823, 9826–9829 e 9833–9835 estão reservados por PRs
-- anteriores e não são reaproveitados.
--
-- ═══ Por quê ═══
--
-- 1. VOCABULÁRIO DA FILA. `comment_turn` entra em `job_queue_kind_check`. No
--    `baseline.sql` ele entra no BLOCO CONSOLIDADO da constraint (o único — #159,
--    `tests/unit/baseline-constraint-reconstruida.test.ts`), nunca num bloco novo
--    no fim; aqui, a migration reconstrói a constraint com a lista inteira, como
--    a 9350 fez com `history_analysis`. `job_queue_turn_needs_contact` NÃO muda:
--    a lista dele é a dos kinds COM contato, e `comment_turn` fica fora — o CHECK
--    passa a exigir `contact_id is null` para ele, que é o que o gatilho grava.
--
-- 2. UM TURNO POR COMENTÁRIO. A chave de deduplicação da spec
--    (`comment_turn:<social_comment_id>`) é o índice único parcial abaixo, sobre
--    o id do comentário no payload. O `source_event_id` da fila é uuid de
--    `event_log` e não serve; o índice é o mesmo desenho da 9350.
--
-- 3. ENFILEIRAR NA MESMA TRANSAÇÃO DO COMENTÁRIO. Quem grava o comentário é o
--    webhook, pelo PostgREST (`registrarComentario`): não há transação de várias
--    instruções do lado do app. O gatilho AFTER INSERT põe o job na MESMA
--    transação do INSERT — ou os dois existem, ou nenhum. Trigger nunca faz
--    HTTP: ele escreve uma linha, e o worker faz o resto.
--
--    O gatilho só confere o que o banco sabe barato: há regra NESTA conexão cujo
--    agente de comentários está no ar. Quem decide QUAL agente atende (filtros,
--    prioridade, "responder respostas", "também em anúncios") é o roteamento no
--    worker (`lib/comentarios/agentes/roteamento.ts`) — uma régua, não duas. Um
--    job que o roteamento descarta termina sem custo e deixa o motivo no traço.
--
-- Idempotente: constraint com drop/add, índice com `if not exists`, função com
-- `create or replace`, gatilho recriado. Espelho no `supabase/baseline.sql`: o
-- kind no bloco consolidado; índice, função e gatilho no apêndice da 9843.

-- ── 1. o kind na fila ──────────────────────────────────────────────────────
alter table public.job_queue drop constraint if exists job_queue_kind_check;
alter table public.job_queue add constraint job_queue_kind_check
  check (kind in (
    'inbound_turn','followup_turn','watchdog','flywheel','case_reply_turn',
    'operator_turn','transactional_delivery','approved_reply','history_analysis',
    'comment_turn'
  ));

-- ── 2. um turno por comentário ─────────────────────────────────────────────
create unique index if not exists job_queue_comment_turn_unico_idx
  on public.job_queue (organization_id, ((payload ->> 'social_comment_id')))
  where kind = 'comment_turn';

-- ── 3. o gatilho que enfileira ─────────────────────────────────────────────
create or replace function public.fn_enfileirar_turno_de_comentario()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Só comentário que chega `novo`: a linha gravada já tratada (importação,
  -- conserto manual) não chama o agente.
  if new.estado is distinct from 'novo' then
    return new;
  end if;

  if not exists (
    select 1
      from public.agentes_de_comentarios_canais r
      join public.ai_agents a
        on a.id = r.agent_id and a.organization_id = r.organization_id
     where r.organization_id = new.organization_id
       and r.channel_session_id = new.channel_session_id
       and a.channel = 'comments'
       and a.archived_at is null
       and a.paused_at is null
       and a.published_version_id is not null
  ) then
    return new;
  end if;

  insert into public.job_queue (organization_id, contact_id, kind, payload)
  values (
    new.organization_id,
    null,
    'comment_turn',
    jsonb_build_object('social_comment_id', new.id)
  )
  on conflict do nothing;

  return new;
end;
$$;

comment on function public.fn_enfileirar_turno_de_comentario() is
  'Gatilho AFTER INSERT de social_comments (migration 9843): comentário novo numa conexão com regra de agente de comentários no ar (channel=comments, publicado, não pausado, não arquivado) vira UM job comment_turn (contact_id nulo, payload {social_comment_id}), único por comentário (job_queue_comment_turn_unico_idx). Não faz HTTP. Quem escolhe o agente é o roteamento no worker.';

revoke execute on function public.fn_enfileirar_turno_de_comentario() from public, anon, authenticated;

drop trigger if exists trg_social_comments_enfileira_turno on public.social_comments;
create trigger trg_social_comments_enfileira_turno
  after insert on public.social_comments
  for each row execute function public.fn_enfileirar_turno_de_comentario();
