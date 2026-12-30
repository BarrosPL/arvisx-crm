-- manifest: **A 1ª resposta passa a ser medida POR ATENDIMENTO, não pela vida inteira da conversa.** Cria `public.fn_abandono_horas(jsonb)` (espelho SQL de `lerAbandonoHoras()`, `lib/metrics/atrito.ts`: 1 a 2160 h, padrão 72) e `public.fn_atendimentos_da_conversa(uuid, interval)` (uma linha por atendimento: 1ª recebida e 1ª resposta humana dentro dele), as duas `security invoker`, revogadas de `public` e `anon`, executáveis por `authenticated` e `service_role`. Redefine `fn_attendant_metrics` (corpo da 9671) e `fn_channel_metrics` (corpo da 0590/#2514) para tirar a média e a mediana da 1ª resposta dessa função, com a régua do abandono da organização como intervalo de inatividade. Contagens, vazamento (`sem_resposta`), ganhos e ligações não mudam. Sem tabela nova e sem backfill: as métricas são calculadas na hora a partir de `messages`, então todo período já passado passa a sair pela régua nova na próxima consulta. Idempotente; espelho igual no `baseline.sql`, antes da VARREDURA anon.
--
-- ─── O defeito ───────────────────────────────────────────────────────────────
--
-- `fn_attendant_metrics` (9671) e `fn_channel_metrics` (0590) mediam a 1ª
-- resposta como `min(recebida)` → `min(resposta humana)` na conversa INTEIRA.
-- Uma conversa de WhatsApp é uma por contato e por número, e dura anos: o
-- cliente antigo que volta meses depois entra com a 1ª mensagem de meses atrás,
-- e a resposta de hoje vira "respondeu em 4 meses". Bastava a conversa antiga não
-- ter tido resposta HUMANA (só a IA, ou o histórico de antes do CRM) para o
-- número explodir — e um só desses puxa a média do atendente inteiro.
--
-- ─── A regra (decisão do Lucas, 30/12/2026) ──────────────────────────────────
--
-- Conta POR ATENDIMENTO. Um atendimento novo começa quando o cliente escreve:
--   * depois de a conversa ter sido encerrada/resolvida, ou de a demanda anterior
--     ter fechado — é a revisão do atendimento que o CRM já carimba em
--     `messages.service_revision` desde a 0222 ("Fronteira do atendimento");
--   * depois de um intervalo de inatividade — a régua do abandono que o produto
--     já tem (`organizations.settings.atrito.abandono_horas`, 72 h por padrão,
--     a do painel de Atrito: "72h de silêncio no WhatsApp já é fim").
-- A 1ª resposta é medida dentro do atendimento, e só conta resposta enviada
-- antes do atendimento seguinte começar.
--
-- O custo conhecido e aceito: o cliente que fica 72 h (ou a régua da
-- organização) sem resposta e escreve de novo abre atendimento novo, e o
-- primeiro sai da amostra da média (fica sem resposta, como a conversa sem
-- resposta sempre ficou). A régua é da organização, então quem quiser segurar
-- mais tempo aumenta o abandono.
--
-- ─── O recorte de custo da #2514 continua exato ──────────────────────────────
--
-- A amostra só nasce de atendimento cuja 1ª resposta humana cai na janela, e
-- essa resposta é uma mensagem humana de saída na janela: a conversa dela está
-- em `ttfr_candidatas` / `candidatas`. O lateral roda só para as candidatas,
-- como antes.

-- ─── A régua do abandono, lida no banco ──────────────────────────────────────
--
-- Espelho de `lerAbandonoHoras()` (`lib/metrics/atrito.ts`): número ou texto
-- inteiro entre 1 e 2160 (90 dias); qualquer outra coisa — ausente, booleano,
-- fração, fora da faixa — cai no padrão de 72 h. O `typeof` do par TS vem antes
-- do `Number()` para `true` não virar 1; aqui o `jsonb_typeof` faz o mesmo.
-- O par é comparado lado a lado em `tests/invariants/ttfr-por-atendimento.test.ts`.
create or replace function public.fn_abandono_horas(p_settings jsonb)
returns integer
language sql
immutable
set search_path = public
as $$
  select case
    when bruto is null then 72
    when bruto <> trunc(bruto) then 72
    when bruto < 1 or bruto > 2160 then 72
    else bruto::integer
  end
  from (
    select case
      when jsonb_typeof(v) = 'number' then v::text::numeric
      when jsonb_typeof(v) = 'string'
        and (v #>> '{}') ~ '^\s*[+-]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][+-]?[0-9]+)?\s*$'
        then btrim(v #>> '{}')::numeric
      else null
    end as bruto
    from (select p_settings -> 'atrito' -> 'abandono_horas' as v) x
  ) y;
$$;
revoke all on function public.fn_abandono_horas(jsonb) from public, anon;
grant execute on function public.fn_abandono_horas(jsonb) to authenticated, service_role;

-- ─── Os atendimentos de uma conversa ─────────────────────────────────────────
--
-- Uma linha por ATENDIMENTO: a 1ª mensagem do contato nele (`first_in`) e a 1ª
-- resposta humana nele (`first_human_out`, nula quando ninguém respondeu).
--
-- Um atendimento novo começa numa mensagem RECEBIDA quando:
--   1. é a primeira recebida da conversa;
--   2. a revisão do atendimento subiu (`messages.service_revision`, carimbada por
--      `fn_service_inbound`, migration 0222): a conversa tinha sido encerrada ou
--      resolvida e reabriu, ou a demanda anterior fechou e abriu outra. É a
--      fronteira que o próprio CRM já usa para "atendimento";
--   3. a conversa ficou parada por `p_inatividade` ou mais desde a mensagem
--      anterior (qualquer direção). Cobre a conversa que nunca foi encerrada e o
--      histórico sem carimbo (revisão nula, de antes da 0222 ou importado).
--
-- A recebida sem revisão conta como revisão 0 e a comparação é com o MAIOR valor
-- já visto: a mensagem atrasada (que `fn_service_inbound` não carimba) nunca abre
-- atendimento por "subir" de revisão.
--
-- A resposta de um atendimento é procurada só DENTRO dele: a enviada depois do
-- início do atendimento seguinte pertence ao seguinte. Atendimento sem resposta
-- humana sai com `first_human_out` nulo — não herda a resposta de meses depois.
--
-- SECURITY INVOKER: a RLS de `messages` vale como no lateral que esta função
-- substitui.
create or replace function public.fn_atendimentos_da_conversa(
  p_conversation uuid,
  p_inatividade interval
)
returns table (first_in timestamptz, first_human_out timestamptz)
language sql
stable
set search_path = public
as $$
  with linhas as (
    select
      m.id,
      m.sent_at,
      m.direction,
      m.sent_by_user_id,
      case when m.direction = 'inbound' then coalesce(m.service_revision, 0) end as revisao,
      lag(m.sent_at) over w as anterior,
      max(case when m.direction = 'inbound' then coalesce(m.service_revision, 0) end)
        over (w rows between unbounded preceding and 1 preceding) as revisao_antes
    from public.messages m
    where m.conversation_id = p_conversation
    window w as (order by m.sent_at, m.id)
  ),
  numeradas as (
    select
      l.*,
      sum(
        case when l.direction = 'inbound' and (
               l.revisao_antes is null
            or l.revisao > l.revisao_antes
            or (l.anterior is not null and l.sent_at - l.anterior >= p_inatividade)
          ) then 1 else 0 end
      ) over (order by l.sent_at, l.id rows between unbounded preceding and current row) as atendimento
    from linhas l
  )
  select
    min(n.sent_at) filter (where n.direction = 'inbound') as first_in,
    min(n.sent_at) filter (
      where n.direction = 'outbound' and n.sent_by_user_id is not null
    ) as first_human_out
  from numeradas n
  where n.atendimento > 0
  group by n.atendimento;
$$;
revoke all on function public.fn_atendimentos_da_conversa(uuid, interval) from public, anon;
grant execute on function public.fn_atendimentos_da_conversa(uuid, interval) to authenticated, service_role;

-- ─── fn_attendant_metrics: o corpo da 9671, com a 1ª resposta por atendimento ───

create or replace function public.fn_attendant_metrics(
  p_org uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_owner uuid default null,
  -- (0754) A etiqueta do contato que SAI da conta das conversas. `null` = sem recorte.
  p_excluir_etiqueta text default null
) returns jsonb
language sql stable
set search_path = public
as $$
  with
  -- ─── #3212: o recorte por ETIQUETA DO CONTATO ───────────────────────────
  --
  -- «Quanto tempo o fornecedor segura o atendimento» não tinha resposta: não havia como
  -- tirar da régua as conversas de um contato que carrega uma etiqueta. As etiquetas
  -- existem em `contacts.tags` (0033/0034, com índice GIN) e NENHUMA métrica as lia.
  --
  -- O recorte é do CONTATO e vale para as três contas de CONVERSA — a contagem
  -- (`conversations_handled`), a média e a mediana. `won`/`lost` são NEGÓCIOS e
  -- `calls_answered` é LIGAÇÃO: nenhum dos dois é conversa de contato, e nenhum é tocado.
  --
  -- A comparação normaliza os DOIS lados com `lower(btrim(...))`: etiqueta é texto que o
  -- operador digita (`Fornecedor ` e `fornecedor` são a mesma), e é a MESMA normalização de
  -- `contatoCarregaEtiqueta()` em `lib/metrics/mediana-e-recorte-por-etiqueta.ts` — o par
  -- TS×SQL é comparado lado a lado em `tests/invariants/mediana-e-recorte-por-etiqueta.test.ts`.
  contatos_excluidos as (
    select ct.id
    from public.contacts ct
    where p_excluir_etiqueta is not null
      and ct.organization_id = p_org
      and exists (
        select 1
        from unnest(coalesce(ct.tags, '{}'::text[])) as t
        where lower(btrim(t)) = lower(btrim(p_excluir_etiqueta))
      )
  ),
  -- ETIQUETA NÃO INFORMADA NÃO RECORTA: `p_excluir_etiqueta` nulo esvazia o conjunto acima e
  -- este total sai 0 — a resposta DECLARA o que foi tirado, e «nada» é resposta legítima.
  conversas_excluidas as (
    select count(*) as total
    from public.conversations c
    where c.organization_id = p_org
      and c.assigned_to_user_id is not null
      and c.assigned_at >= p_from and c.assigned_at < p_to
      and (p_owner is null or c.assigned_to_user_id = p_owner)
      and exists (select 1 from contatos_excluidos e where e.id = c.contact_id)
  ),
  lead_agg as (
    select
      l.owner_user_id as user_id,
      count(*) filter (where l.status = 'won')  as won,
      count(*) filter (
        where l.status = 'lost'
          -- A transferência entre funis não é perda comercial (migration 0266).
          and coalesce(l.lost_reason, '') <> 'moved_to_another_pipeline'
      ) as lost,
      -- (4918) Dos ganhos DESTE atendente, quantos tiveram turno CONCLUÍDO do
      -- agente de IA no contato antes do fechamento. É SUBSET de `won`: a parte
      -- "com agente" e a "só humana" somam o MESMO `won` de antes, então a
      -- métrica antiga não se move. Sem turno registrado o número é 0 —
      -- `agent_turn_traces` é escrita de melhor-esforço e sofre expurgo por
      -- retenção: ausência de dado NÃO vira carimbo de agente.
      count(*) filter (
        where l.status = 'won'
          and exists (
            select 1
            from public.agent_turn_traces t
            where t.organization_id = l.organization_id
              and t.contact_id = l.contact_id
              and t.status = 'completed'
              -- A PRÉVIA («Sugerir resposta», `runAgentPreview`) grava turno
              -- `completed` sobre o contato real sem falar com ele: não é
              -- participação do agente no ganho.
              and t.is_dry_run = false
              and t.created_at < l.closed_at
          )
      ) as won_with_agent
    from public.crm_leads l
    where l.organization_id = p_org
      and l.status in ('won', 'lost')
      and l.closed_at >= p_from and l.closed_at < p_to
      and l.owner_user_id is not null
      and (p_owner is null or l.owner_user_id = p_owner)
    group by l.owner_user_id
  ),
  -- ─── (4918) quem fechou: o agente, ou ninguém ──────────────────────────────
  --
  -- `lead_agg` só enxerga dono HUMANO. O negócio do qual o AGENTE é dono
  -- (`owner_kind = 'ai'`, com `owner_user_id` nulo pelo CHECK de coerência) e o
  -- negócio sem dono nenhum não entravam em conta nenhuma: o ganho que o agente
  -- fechou desaparecia justamente da tela feita para medi-lo.
  --
  -- Aqui os dois ganham balde DECLARADO, sem rateio: não há dado que ligue o
  -- negócio a um atendente humano (`crm_leads` não guarda conversa; o vínculo é
  -- o `contact_id`, e um contato pode ter sido atendido por mais de uma pessoa),
  -- e atribuir por semelhança seria inventar número. Com `p_owner` — "deste
  -- atendente" — os dois saem ZERADOS, porque não são de nenhum humano em
  -- particular.
  agent_lead_agg as (
    select
      owner_agent_id as agent_id,
      count(*) filter (where status = 'won') as won,
      count(*) filter (
        where status = 'lost'
          and coalesce(lost_reason, '') <> 'moved_to_another_pipeline'
      ) as lost
    from public.crm_leads
    where organization_id = p_org
      and status in ('won', 'lost')
      and closed_at >= p_from and closed_at < p_to
      and owner_agent_id is not null
      and p_owner is null
    group by owner_agent_id
  ),
  -- (4918) fechado sem dono NENHUM (nem humano, nem agente): existe, e a tela
  -- precisa poder dizer que existe.
  sem_dono as (
    select
      count(*) filter (where status = 'won') as won,
      count(*) filter (
        where status = 'lost'
          and coalesce(lost_reason, '') <> 'moved_to_another_pipeline'
      ) as lost
    from public.crm_leads
    where organization_id = p_org
      and status in ('won', 'lost')
      and closed_at >= p_from and closed_at < p_to
      and owner_user_id is null
      and owner_agent_id is null
      and p_owner is null
  ),
  conv_agg as (
    select
      assigned_to_user_id as user_id,
      count(*) as conversations_handled
    from public.conversations
    where organization_id = p_org
      and assigned_to_user_id is not null
      and assigned_at >= p_from and assigned_at < p_to
      and (p_owner is null or assigned_to_user_id = p_owner)
      -- (0754) conversa cujo CONTATO carrega a etiqueta pedida sai da conta.
      and not exists (select 1 from contatos_excluidos e where e.id = contact_id)
    group by assigned_to_user_id
  ),
  -- (0235) Chamada de voz ATENDIDA conta como trabalho.
  --
  -- Quem passa o dia ao telefone tinha produtividade zero nesta função: ela
  -- lia negócios fechados, conversas atribuídas e primeira resposta por
  -- MENSAGEM, e nenhuma das três enxerga uma ligação.
  --
  -- `owner_user_id` é quem esteve NA LINHA (a rota de atender grava; a ponte de
  -- eventos confirma pelo `owner` do upstream) — e não `created_by`, que só
  -- existe na chamada iniciada pelo CRM e diria zero para toda ligação
  -- recebida. `answered_at is not null` é o que separa trabalho de telefone
  -- tocando.
  voice_agg as (
    select
      owner_user_id as user_id,
      count(*) as calls_answered,
      coalesce(sum(duration_ms), 0)::bigint as call_ms
    from public.voice_calls
    where organization_id = p_org
      and owner_user_id is not null
      and answered_at is not null
      and answered_at >= p_from and answered_at < p_to
      and (p_owner is null or owner_user_id = p_owner)
    group by owner_user_id
  ),
  -- ─── #2514: o recorte ANTES do lateral, não depois dele ────────────────────
  --
  -- O `ttfr` media a 1ª resposta humana de TODA conversa atribuída da
  -- organização: o `cross join lateral` rodava uma vez por conversa e a janela
  -- só entrava no filtro do agregado. 1 dia e 90 dias faziam o mesmo trabalho
  -- (medido: 13,9 s contra 15,8 s), e o dashboard chama isso com janela curta a
  -- cada visita.
  --
  -- O candidato é EXATO, não uma margem: a média só pode nascer de conversa cuja
  -- 1ª resposta humana cai na janela (`fr.first_human_out >= p_from and <
  -- p_to`, predicado que já existia), e toda conversa assim tem UMA mensagem
  -- humana de saída na janela — é justamente ela a 1ª. O que
  -- `ttfr_candidatas` deixa de fora não passava daquele filtro de qualquer
  -- forma: não era contagem, não era vazamento, só pagava o lateral.
  --
  -- O custo do candidato acompanha a JANELA: `idx_messages_org_direction_sent`
  -- (0133) cobre o predicado inteiro, `(organization_id, direction, sent_at)`.
  -- (9905) O intervalo de inatividade que separa um atendimento do seguinte: a
  -- régua do abandono da organização (`settings.atrito.abandono_horas`, a mesma
  -- do painel de Atrito; 72 h quando ausente ou inválida). Lida aqui uma vez.
  inatividade as (
    select make_interval(hours => coalesce(
      (select public.fn_abandono_horas(o.settings)
         from public.organizations o
        where o.id = p_org),
      72
    )) as intervalo
  ),
  ttfr_candidatas as (
    select distinct m.conversation_id
    from public.messages m
    where m.organization_id = p_org
      and m.direction = 'outbound'
      and m.sent_by_user_id is not null
      and m.sent_at >= p_from
      and m.sent_at < p_to
  ),
  ttfr as (
    select
      c.assigned_to_user_id as user_id,
      avg(extract(epoch from (fr.first_human_out - fr.first_in))) as avg_first_response_seconds,
      -- (0754) MEDIANA da 1ª resposta: o valor do MEIO da amostra ordenada (com
      -- tamanho par, `percentile_cont(0.5)` interpola os dois do meio — o mesmo de
      -- `mediana()` em `lib/metrics/mediana-e-recorte-por-etiqueta.ts`). Grupo sem
      -- par válido não existe no agregado e o campo sai `null` (não medida), NUNCA 0.
      percentile_cont(0.5) within group (
        order by extract(epoch from (fr.first_human_out - fr.first_in))
      ) as median_first_response_seconds
    from public.conversations c
    -- A linha de fora do candidato nunca entrou na média; ela só existia para
    -- ser varrida. O lateral e o filtro de baixo estão INTACTOS.
    join ttfr_candidatas k on k.conversation_id = c.id
    -- (9905) UMA linha por ATENDIMENTO, não uma por conversa: a 1ª mensagem do
    -- contato e a 1ª resposta humana são as DESTE atendimento. Antes o lateral
    -- tomava o `min()` da vida inteira da conversa, e o cliente antigo que volta
    -- meses depois entrava com a 1ª mensagem de meses atrás.
    cross join inatividade i
    cross join lateral public.fn_atendimentos_da_conversa(c.id, i.intervalo) fr
    where c.organization_id = p_org
      and c.assigned_to_user_id is not null
      and (p_owner is null or c.assigned_to_user_id = p_owner)
      -- (0754) o MESMO recorte do `conv_agg`: média e mediana nascem do mesmo conjunto,
      -- para uma nunca divergir da outra.
      and not exists (select 1 from contatos_excluidos e where e.id = c.contact_id)
      and fr.first_in is not null
      and fr.first_human_out is not null
      and fr.first_human_out > fr.first_in
      and fr.first_human_out >= p_from and fr.first_human_out < p_to
    group by c.assigned_to_user_id
  ),
  attendant_ids as (
    select user_id from lead_agg
    union select user_id from conv_agg
    union select user_id from ttfr
    union select user_id from voice_agg
  )
  select jsonb_build_object(
    -- (0754) a etiqueta QUE FOI USADA e o total de conversas que ela tirou da conta
    -- vêm declarados na resposta: recorte sem número declarado vira número torto.
    'excluded_tag', p_excluir_etiqueta,
    'excluded_conversations', (select total from conversas_excluidas),
    'funnel', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'stage_id', s.id,
          'stage_name', s.name,
          'position', s.position,
          'count', coalesce(l.cnt, 0)
        ) order by s.position, s.name
      )
      from public.crm_stages s
      left join (
        select stage_id, count(*) as cnt
        from public.crm_leads
        where organization_id = p_org
          and status = 'open'
          and (p_owner is null or owner_user_id = p_owner)
        group by stage_id
      ) l on l.stage_id = s.id
      where s.organization_id = p_org
        and s.is_archived = false
    ), '[]'::jsonb),
    'attendants', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'user_id', a.user_id,
          'won', coalesce(la.won, 0),
          'lost', coalesce(la.lost, 0),
          -- (4918) dos ganhos acima, quantos tiveram o agente de IA na conversa do
          -- contato antes do fechamento. Nunca maior que `won` (é subset dele).
          'won_with_agent', coalesce(la.won_with_agent, 0),
          'conversations_handled', coalesce(ca.conversations_handled, 0),
          'avg_first_response_seconds', tf.avg_first_response_seconds,
          'median_first_response_seconds', tf.median_first_response_seconds,
          'calls_answered', coalesce(va.calls_answered, 0),
          'call_seconds', (coalesce(va.call_ms, 0) / 1000)::bigint
        ) order by coalesce(la.won, 0) desc, a.user_id
      )
      from attendant_ids a
      left join lead_agg la on la.user_id = a.user_id
      left join conv_agg ca on ca.user_id = a.user_id
      left join ttfr tf on tf.user_id = a.user_id
      left join voice_agg va on va.user_id = a.user_id
    ), '[]'::jsonb),
    -- (4918) o ganho do AGENTE de IA, por agente. Antes ficava de fora inteiro
    -- (o `lead_agg` exige dono humano); agora tem nome, número e lugar.
    'ai_agents', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'agent_id', ag.agent_id,
          'won', ag.won,
          'lost', ag.lost
        ) order by ag.won desc, ag.agent_id
      )
      from agent_lead_agg ag
    ), '[]'::jsonb),
    -- (4918) fechado sem dono NENHUM: declarado, nunca silêncio. O balde existe
    -- para que a soma das partes feche com o total de ganhos da organização.
    'no_owner', jsonb_build_object(
      'won', (select won from sem_dono),
      'lost', (select lost from sem_dono)
    )
  );
$$;
-- SECURITY INVOKER não é coberta pela VARREDURA anon da 0116 (que só olha definer), e a
-- função é nova: sem isto ela nasceria com o EXECUTE default de PUBLIC (e de anon, que o
-- ALTER DEFAULT PRIVILEGES do dump grava no catálogo).
revoke all on function public.fn_attendant_metrics(uuid, timestamptz, timestamptz, uuid, text)
  from public, anon;
grant execute on function public.fn_attendant_metrics(uuid, timestamptz, timestamptz, uuid, text)
  to authenticated, service_role;

-- ─── fn_channel_metrics: o corpo da 0590/#2514, com a média por atendimento ───

create or replace function public.fn_channel_metrics(
  p_org uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_owner uuid default null
) returns jsonb
language sql stable
set search_path = public
as $$
  with
  -- ─── #2514: o recorte ANTES do lateral, não depois dele ────────────────────
  --
  -- A irmã lia TODA conversa da organização com `channel_session_id` e pagava o
  -- lateral (`messages`, com a RLS de `messages` por linha) para cada uma; a
  -- janela só cortava dentro do agregado, então 1 dia e 90 dias custavam igual
  -- (medido: 13,971 s contra 14,068 s).
  --
  -- As duas condições são as que a SAÍDA exige, e nada mais:
  --
  --   (a) `assigned_at` na janela — é o predicado de `conversations_handled` e
  --       de `sem_resposta`, que já existia no `count(*) filter`;
  --   (b) mensagem humana de saída na janela — é o caso necessário de
  --       `first_human_out >= p_from and < p_to`: toda conversa cuja 1ª
  --       resposta humana cai na janela TEM uma mensagem humana de saída na
  --       janela, porque a 1ª é uma delas.
  --
  -- Linha que fica de fora não movia nenhum número: contagem 0, vazamento 0,
  -- média nula. Ela só pagava o lateral. O `UNION` deduplica as que são as duas
  -- coisas ao mesmo tempo.
  --
  -- Custos cobertos por índice que já existe, um para cada ramo:
  -- `idx_conversations_org_assignee_assigned` (0037) em (a) e
  -- `idx_messages_org_direction_sent` (0133) em (b).
  candidatas as (
    -- (a) recorte da contagem e do vazamento: janela semiaberta em
    -- `assigned_at`, com o resto dos predicados do `conv_agg` da irmã — são os
    -- mesmos que o `where` de `conversas` já exige, e juntos casam com o índice.
    select c.id
    from public.conversations c
    where c.organization_id = p_org
      and c.assigned_to_user_id is not null
      and c.channel_session_id is not null
      and c.assigned_at >= p_from and c.assigned_at < p_to
      and (p_owner is null or c.assigned_to_user_id = p_owner)
    union
    -- (b) recorte da média: 1ª resposta humana na janela.
    select c.id
    from public.messages m
    join public.conversations c on c.id = m.conversation_id
    where m.organization_id = p_org
      and m.direction = 'outbound'
      and m.sent_by_user_id is not null
      and m.sent_at >= p_from
      and m.sent_at < p_to
  ),
  -- Uma linha por conversa na régua de ATRIBUIÇÃO da irmã (0037 §6.5).
  -- O lateral e o seu `where` estão intactos: o que mudou é que ele roda para as
  -- candidatas, e não para a organização inteira.
  conversas as (
    select
      c.channel_session_id as channel_session_id,
      c.channel as channel,
      c.assigned_at as assigned_at,
      fr.first_in,
      fr.first_human_out
    from public.conversations c
    join candidatas k on k.id = c.id
    cross join lateral (
      select
        min(m.sent_at) filter (where m.direction = 'inbound') as first_in,
        min(m.sent_at) filter (
          where m.direction = 'outbound' and m.sent_by_user_id is not null
        ) as first_human_out
      from public.messages m
      where m.conversation_id = c.id
    ) fr
    where c.organization_id = p_org
      and c.channel_session_id is not null
      and c.assigned_to_user_id is not null
      and (p_owner is null or c.assigned_to_user_id = p_owner)
  ),
  -- (9905) A MESMA régua de `fn_attendant_metrics`: a 1ª resposta é medida POR
  -- ATENDIMENTO (`fn_atendimentos_da_conversa`), e o intervalo de inatividade é a
  -- régua do abandono da organização. A contagem e o vazamento acima continuam
  -- por CONVERSA — só a média muda de unidade.
  inatividade as (
    select make_interval(hours => coalesce(
      (select public.fn_abandono_horas(o.settings)
         from public.organizations o
        where o.id = p_org),
      72
    )) as intervalo
  ),
  respostas_por_canal as (
    select
      c.channel_session_id,
      avg(extract(epoch from (fr.first_human_out - fr.first_in))) as avg_first_response_seconds
    from public.conversations c
    join candidatas k on k.id = c.id
    cross join inatividade i
    cross join lateral public.fn_atendimentos_da_conversa(c.id, i.intervalo) fr
    where c.organization_id = p_org
      and c.channel_session_id is not null
      and c.assigned_to_user_id is not null
      and (p_owner is null or c.assigned_to_user_id = p_owner)
      and fr.first_in is not null
      and fr.first_human_out is not null
      and fr.first_human_out > fr.first_in
      and fr.first_human_out >= p_from and fr.first_human_out < p_to
    group by c.channel_session_id
  ),
  -- Uma linha por canal: volume, 1ª resposta humana e vazamento no MESMO
  -- `group by`, para a soma nunca divergir da média.
  canais as (
    select
      c.channel_session_id,
      -- O tipo é constante por sessão (0027/0368): `max()` agrupa uma coluna
      -- funcionalmente dependente, não inventa valor.
      max(c.channel) as channel,
      -- Critério 1: volume por canal, janela semiaberta em `assigned_at`.
      count(*) filter (
        where c.assigned_at >= p_from and c.assigned_at < p_to
      ) as conversations_handled,
      -- Critério 3: o vazamento — conversa da janela que NUNCA teve 1ª resposta
      -- humana. Conta aqui e só aqui; nunca mexe na média.
      count(*) filter (
        where c.assigned_at >= p_from and c.assigned_at < p_to
          and c.first_human_out is null
      ) as sem_resposta,
      -- Critérios 2 e 4: a MESMA fórmula da irmã — bot fora e `t1 <= t0`
      -- descartado. Sem par válido a média fica `null` (não medida), nunca 0.
      -- (9905) Por atendimento: vem de `respostas_por_canal`. Todo atendimento
      -- ali é de uma conversa de `conversas` (mesmas candidatas, mesmo filtro),
      -- então nenhum canal com média fica sem linha aqui.
      (select r.avg_first_response_seconds
         from respostas_por_canal r
        where r.channel_session_id = c.channel_session_id) as avg_first_response_seconds
    from conversas c
    group by c.channel_session_id
  )
  select jsonb_build_object(
    'channels', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'channel_session_id', k.channel_session_id,
          'channel_name', coalesce(cs.phone_number, cs.display_name, cs.waha_session_name),
          'channel', k.channel,
          'is_archived', (cs.archived_at is not null),
          'conversations_handled', k.conversations_handled,
          'avg_first_response_seconds', k.avg_first_response_seconds,
          'sem_resposta', k.sem_resposta
        ) order by k.conversations_handled desc, k.channel_session_id
      )
      from canais k
      left join public.channel_sessions cs on cs.id = k.channel_session_id
      -- Critério 5: canal sem atividade na janela não é linha, é ruído — a
      -- resposta sem dado é `[]` e a tela diz "Sem atividade no período".
      where k.conversations_handled > 0
         or k.sem_resposta > 0
         or k.avg_first_response_seconds is not null
    ), '[]'::jsonb)
  );
$$;
revoke all on function public.fn_channel_metrics(uuid, timestamptz, timestamptz, uuid) from public, anon;
grant execute on function public.fn_channel_metrics(uuid, timestamptz, timestamptz, uuid) to authenticated, service_role;
