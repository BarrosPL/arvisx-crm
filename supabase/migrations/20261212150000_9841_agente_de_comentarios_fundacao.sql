-- manifest: **Agentes de IA de comentários: a fundação de dados (PR 1 da spec `docs/arvisx/specs/agente-de-comentarios.md`).** `ai_agents.channel` aceita `'comments'`; quatro tabelas novas — `agentes_de_comentarios` (autonomia e interruptores de cada agente), `agentes_de_comentarios_canais` (as REGRAS de qual agente atende cada comentário de uma conexão: filtro por publicação, anúncio e palavra-chave, com prioridade, e um agente padrão por conexão), `decisoes_de_comentario` (a decisão do agente, uma por comentário) e `publicacoes_sociais` (legenda e link da publicação, em cache); `social_comments` ganha `rede` (`instagram`/`facebook`), os estados `sugerido` e `com_a_equipe` e a chave única por rede. Leitura de gerente para cima; escrita só do servidor. Nada é criado nem muda de comportamento: sem agente de comentários, nenhuma linha nova nasce.
--
-- 9841 — agentes de IA de comentários: a fundação de dados.
--
-- Faixa 98xx, a do fork (ArvisX CRM). A 9840 é a maior da `main` em 12/12/2026;
-- os buracos 9821–9823, 9826–9829 e 9833–9835 estão reservados por PRs
-- anteriores e não são reaproveitados.
--
-- ═══ Por quê ═══
--
-- A empresa vai criar, dentro do CRM, agentes de IA só para os comentários das
-- publicações do Instagram e da página do Facebook (decisão do dono em
-- 12/12/2026: TikTok fora desta entrega). Cada agente lê o comentário, decide
-- e — conforme a autonomia — sugere para a equipe aprovar ou age sozinho. Esta
-- migration só cria o lugar dos dados. O motor (PR 3), a tela do agente (PR 4)
-- e a fila de aprovação (PR 5) vêm depois.
--
-- ═══ O que entra ═══
--
-- 1. `ai_agents.channel` aceita `'comments'`. O agente de comentários usa o
--    cadastro, as versões, a publicação e a pausa de `ai_agents` (caminho
--    versionado, `kind = 'mcp_agent'`), mas é OUTRO tipo de agente: o roteador
--    de conversas e o motor de conversa não o enxergam.
--
-- 2. `agentes_de_comentarios` — UMA linha por agente de comentários: a
--    operação dele (autonomia e interruptores), que muda sem republicar e vale
--    na hora, como `operation_mode` e `paused_at`. Instruções e conhecimento
--    ficam na versão do agente.
--      * `autonomia`: `sugerir` (padrão: a equipe aprova) ou `sozinho`.
--      * Cinco interruptores de ação: `responder_publico` (ligado),
--        `chamar_no_privado`, `criar_lead`, `ocultar_ofensivo` (desligados) e
--        `passar_para_equipe` (ligado).
--      * Três escolhas do dono (12/12/2026): `responder_respostas` (P8,
--        desligado), `preco_em_publico` (P11, "Pode dizer preço em público",
--        desligado) e `tambem_em_anuncios` (P17, ligado). Links: qualquer um
--        (P9), então não há coluna de domínios.
--      * `pipeline_id`/`stage_id`: o funil e a etapa do "criar contato e
--        negócio". `criar_lead` ligado exige funil (CHECK). Se o funil for
--        apagado, o gatilho DESLIGA `criar_lead` em vez de travar a exclusão:
--        o agente para de criar negócio, e a tela mostra o interruptor
--        desligado.
--      * `teto_por_hora` (1 a 200, padrão 30) e `revision` (a tela manda a
--        revisão que viu).
--
-- 3. `agentes_de_comentarios_canais` — as REGRAS DE ROTEAMENTO. Decisão do
--    dono (P4): VÁRIOS agentes por conta conectada (por campanha, por post).
--    Uma linha liga um agente a uma conexão, de um destes dois jeitos:
--      * regra com FILTRO: `filtro_publicacoes` (ids de post/mídia),
--        `filtro_anuncios` (ids de anúncio) e `filtro_palavras` (palavras ou
--        expressões), com `prioridade` (menor atende primeiro);
--      * regra PADRÃO (`padrao = true`, sem filtro nenhum): atende o que
--        nenhuma regra com filtro pegou. No máximo UMA por conexão (índice
--        único parcial).
--    A regra que decide, pura e testada, está em
--    `lib/comentarios/agentes/roteamento.ts` (o banco guarda; o código decide):
--    publicação OU anúncio casam o "onde", palavra casa o "o quê", e uma
--    regra com os dois exige os dois. As listas são ids da REDE (texto), não
--    chaves do CRM: não há FK a perder; cada uma tem teto de 50 itens.
--
-- 4. `social_comments` passa a servir às duas redes da Meta:
--      * `rede text not null default 'instagram'` + CHECK
--        (`instagram`, `facebook`). Toda linha existente é do Instagram — a
--        tabela só recebia dele —, e o padrão a preenche;
--      * a chave única passa de `(organization_id, comment_id)` a
--        `(organization_id, rede, comment_id)`: ids de redes diferentes podem
--        coincidir. A chave antiga é MAIS estrita que a nova, então não há
--        duplicata a corrigir antes de criar a nova; a antiga sai depois. O
--        `23505` da reentrega continua vindo (agora da chave nova);
--      * o estado ganha `sugerido` (o agente sugeriu, a equipe aprova) e
--        `com_a_equipe` (passado para a equipe). Par TypeScript:
--        `ESTADOS_DO_COMENTARIO` em `lib/channels/meta-social/comentarios.ts`.
--
-- 5. `decisoes_de_comentario` — a decisão do agente, UMA por comentário
--    (`unique (organization_id, social_comment_id)`): classe, ações (já
--    filtradas pelos interruptores), textos público e privado, motivo,
--    estado da aprovação, quem decidiu, veto do guardrail, a chamada de IA e
--    a regra de roteamento que escolheu o agente. `agent_id`,
--    `agent_version_id`, `regra_id`, `aprovada_por_user_id` e `llm_call_id`
--    caem para nulo se a origem sumir: a decisão é histórico.
--
-- 6. `publicacoes_sociais` — o contexto da publicação (legenda, link, tipo),
--    lido uma vez da rede e guardado (`unique (organization_id, rede,
--    post_id)`), relido no máximo a cada 24 h.
--
-- 7. `fn_agente_de_comentarios_mesma_org()` — gatilho das quatro tabelas: toda
--    referência (agente, conexão, funil, etapa, comentário, regra) precisa ser
--    da MESMA organização da linha, o agente precisa ser `channel =
--    'comments'`, e a etapa precisa ser do funil escolhido. Quem grava é o
--    servidor, com a organização da sessão; o gatilho é a segunda trava.
--
-- ═══ RLS e privilégios ═══
--
-- As quatro tabelas seguem `social_comments` (9810/9819): RLS ligada, LEITURA
-- pela sessão de gerente para cima na própria organização (ou administrador da
-- plataforma), NENHUMA policy de escrita. `authenticated` recebe só `select`;
-- `anon`, nada. Quem grava é o servidor (rotas com papel conferido, worker),
-- com a chave de serviço e a organização tirada de fonte confiável. A função
-- do gatilho não é RPC: `revoke` de `public` e `anon` (as duas origens) e de
-- `authenticated`.
--
-- ═══ O que NÃO muda ═══
--
-- Nenhuma linha existente muda de valor (só ganha `rede = 'instagram'`).
-- Nenhum agente, regra ou decisão é criado. O webhook, a tela Comentários, o
-- MCP `crm_*_comment` e o gatilho `comment.received` continuam iguais. A
-- franquia de conversas (P15: o turno de comentário CONTA) e o job
-- `comment_turn` entram com o motor (PR 3).
--
-- ═══ Reversão ═══
--
--   drop table if exists public.decisoes_de_comentario, public.publicacoes_sociais,
--     public.agentes_de_comentarios_canais, public.agentes_de_comentarios;
--   drop function if exists public.fn_agente_de_comentarios_mesma_org();
--   (social_comments: recriar a chave antiga, o CHECK de 4 estados e tirar `rede`.)
--   (ai_agents: CHECK de volta a whatsapp/voice, depois de arquivar agentes 'comments'.)

-- ── 1. o tipo de agente ────────────────────────────────────────────────────
alter table public.ai_agents
  drop constraint if exists ai_agents_channel_check;
alter table public.ai_agents
  add constraint ai_agents_channel_check
  check (channel = any (array['whatsapp', 'voice', 'comments']));

-- ── 2. social_comments: rede, estados e a chave por rede ───────────────────
alter table public.social_comments
  add column if not exists rede text not null default 'instagram';

alter table public.social_comments
  drop constraint if exists social_comments_rede_check;
alter table public.social_comments
  add constraint social_comments_rede_check
  check (rede = any (array['instagram', 'facebook']));

comment on column public.social_comments.rede is
  'A rede do comentário: instagram ou facebook (página). Com organization_id e comment_id forma a chave única. Par TypeScript: REDES_DE_COMENTARIO em lib/comentarios/agentes/vocabulario.ts. Migration 9841.';

alter table public.social_comments
  drop constraint if exists social_comments_estado_check;
alter table public.social_comments
  add constraint social_comments_estado_check
  check (estado = any (array['novo', 'ignorado', 'respondido', 'sem_acao', 'sugerido', 'com_a_equipe']));

-- A chave nova antes de a antiga sair: em nenhum instante a tabela fica sem
-- a trava da reentrega. A antiga é mais estrita, então não há duplicata.
do $chave$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.social_comments'::regclass
       and conname = 'social_comments_org_rede_comment_unique'
  ) then
    alter table public.social_comments
      add constraint social_comments_org_rede_comment_unique unique (organization_id, rede, comment_id);
  end if;
end
$chave$;

alter table public.social_comments
  drop constraint if exists social_comments_org_comment_unique;

-- ── 3. agentes_de_comentarios ──────────────────────────────────────────────
create table if not exists public.agentes_de_comentarios (
  agent_id uuid primary key references public.ai_agents(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  autonomia text not null default 'sugerir',
  responder_publico boolean not null default true,
  chamar_no_privado boolean not null default false,
  criar_lead boolean not null default false,
  ocultar_ofensivo boolean not null default false,
  passar_para_equipe boolean not null default true,
  responder_respostas boolean not null default false,
  preco_em_publico boolean not null default false,
  tambem_em_anuncios boolean not null default true,
  pipeline_id uuid references public.crm_pipelines(id) on delete set null,
  stage_id uuid references public.crm_stages(id) on delete set null,
  teto_por_hora integer not null default 30,
  revision bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agentes_de_comentarios_autonomia_check
    check (autonomia = any (array['sugerir', 'sozinho'])),
  constraint agentes_de_comentarios_teto_check
    check (teto_por_hora between 1 and 200),
  constraint agentes_de_comentarios_lead_tem_funil
    check (not criar_lead or pipeline_id is not null),
  constraint agentes_de_comentarios_etapa_tem_funil
    check (stage_id is null or pipeline_id is not null)
);

comment on table public.agentes_de_comentarios is
  'A operação de cada agente de comentários (ai_agents.channel = comments): autonomia (sugerir|sozinho), os cinco interruptores de ação, responder respostas, preço em público, também em anúncios, funil e etapa do criar lead, teto por hora. Muda sem republicar. Leitura de gerente para cima; só o servidor escreve. Migration 9841.';

create index if not exists agentes_de_comentarios_org_idx
  on public.agentes_de_comentarios (organization_id);
create index if not exists agentes_de_comentarios_funil_idx
  on public.agentes_de_comentarios (pipeline_id) where pipeline_id is not null;
create index if not exists agentes_de_comentarios_etapa_idx
  on public.agentes_de_comentarios (stage_id) where stage_id is not null;

-- ── 4. agentes_de_comentarios_canais (as regras de roteamento) ─────────────
create table if not exists public.agentes_de_comentarios_canais (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid not null references public.agentes_de_comentarios(agent_id) on delete cascade,
  channel_session_id uuid not null references public.channel_sessions(id) on delete cascade,
  padrao boolean not null default false,
  prioridade integer not null default 100,
  filtro_publicacoes text[] not null default '{}'::text[],
  filtro_anuncios text[] not null default '{}'::text[],
  filtro_palavras text[] not null default '{}'::text[],
  revision bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agentes_de_comentarios_canais_agente_conexao_unique
    unique (organization_id, agent_id, channel_session_id),
  constraint agentes_de_comentarios_canais_prioridade_check
    check (prioridade between 1 and 1000),
  constraint agentes_de_comentarios_canais_tetos_check
    check (
      coalesce(cardinality(filtro_publicacoes), 0) <= 50
      and coalesce(cardinality(filtro_anuncios), 0) <= 50
      and coalesce(cardinality(filtro_palavras), 0) <= 50
    ),
  -- Padrão não tem filtro; regra que não é padrão tem ao menos um.
  constraint agentes_de_comentarios_canais_padrao_ou_filtro
    check (
      padrao = (
        coalesce(cardinality(filtro_publicacoes), 0)
        + coalesce(cardinality(filtro_anuncios), 0)
        + coalesce(cardinality(filtro_palavras), 0) = 0
      )
    )
);

comment on table public.agentes_de_comentarios_canais is
  'Regras de qual agente de comentários atende cada comentário de uma conexão (vários agentes por conexão). Regra com filtro (publicações, anúncios, palavras; prioridade menor primeiro) ou a regra padrão da conexão (sem filtro; no máximo uma). A regra é decidida em lib/comentarios/agentes/roteamento.ts. Leitura de gerente para cima; só o servidor escreve. Migration 9841.';

create unique index if not exists agentes_de_comentarios_canais_um_padrao_uidx
  on public.agentes_de_comentarios_canais (organization_id, channel_session_id)
  where padrao;
create index if not exists agentes_de_comentarios_canais_conexao_idx
  on public.agentes_de_comentarios_canais (channel_session_id, prioridade, created_at);
create index if not exists agentes_de_comentarios_canais_agente_idx
  on public.agentes_de_comentarios_canais (agent_id);

-- ── 5. publicacoes_sociais ─────────────────────────────────────────────────
create table if not exists public.publicacoes_sociais (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  channel_session_id uuid not null references public.channel_sessions(id) on delete cascade,
  rede text not null,
  post_id text not null,
  legenda text,
  permalink text,
  tipo text,
  lida_em timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint publicacoes_sociais_rede_check
    check (rede = any (array['instagram', 'facebook'])),
  constraint publicacoes_sociais_org_rede_post_unique
    unique (organization_id, rede, post_id)
);

comment on table public.publicacoes_sociais is
  'Cache do contexto da publicação comentada (legenda, link, tipo), lido uma vez da rede e relido no máximo a cada 24 h. Único por (organization_id, rede, post_id). Leitura de gerente para cima; só o servidor escreve. Migration 9841.';

create index if not exists publicacoes_sociais_conexao_idx
  on public.publicacoes_sociais (channel_session_id);

-- ── 6. decisoes_de_comentario ──────────────────────────────────────────────
create table if not exists public.decisoes_de_comentario (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  social_comment_id uuid not null references public.social_comments(id) on delete cascade,
  agent_id uuid references public.ai_agents(id) on delete set null,
  agent_version_id uuid references public.ai_agent_versions(id) on delete set null,
  regra_id uuid references public.agentes_de_comentarios_canais(id) on delete set null,
  classe text not null,
  acoes text[] not null default '{}'::text[],
  texto_publico text,
  texto_privado text,
  motivo text,
  estado text not null default 'aguardando',
  decidida_por text not null default 'agente',
  aprovada_por_user_id uuid references auth.users(id) on delete set null,
  veto text,
  llm_call_id uuid references public.llm_calls(id) on delete set null,
  revision bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint decisoes_de_comentario_comentario_unique
    unique (organization_id, social_comment_id),
  constraint decisoes_de_comentario_classe_check
    check (classe = any (array['duvida', 'interesse', 'elogio', 'reclamacao', 'delicado', 'ofensivo', 'spam', 'marcacao', 'outro'])),
  constraint decisoes_de_comentario_estado_check
    check (estado = any (array['aguardando', 'aprovada', 'editada', 'descartada', 'executada', 'falhou', 'vencida', 'invalidada'])),
  constraint decisoes_de_comentario_decidida_por_check
    check (decidida_por = any (array['agente', 'pessoa'])),
  constraint decisoes_de_comentario_acoes_check
    check (acoes <@ array['responder_publico', 'chamar_no_privado', 'criar_lead', 'ocultar', 'passar_para_equipe', 'sem_acao']::text[])
);

comment on table public.decisoes_de_comentario is
  'A decisão do agente de comentários, uma por comentário: classe, ações (já filtradas pelos interruptores), textos, motivo, estado da aprovação (aguardando|aprovada|editada|descartada|executada|falhou|vencida|invalidada), quem decidiu, veto, chamada de IA e regra de roteamento. Par TypeScript em lib/comentarios/agentes/vocabulario.ts. Leitura de gerente para cima; só o servidor escreve. Migration 9841.';

create index if not exists decisoes_de_comentario_fila_idx
  on public.decisoes_de_comentario (organization_id, estado, created_at);
create index if not exists decisoes_de_comentario_comentario_idx
  on public.decisoes_de_comentario (social_comment_id);
create index if not exists decisoes_de_comentario_agente_idx
  on public.decisoes_de_comentario (agent_id) where agent_id is not null;
create index if not exists decisoes_de_comentario_versao_idx
  on public.decisoes_de_comentario (agent_version_id) where agent_version_id is not null;
create index if not exists decisoes_de_comentario_regra_idx
  on public.decisoes_de_comentario (regra_id) where regra_id is not null;
create index if not exists decisoes_de_comentario_aprovador_idx
  on public.decisoes_de_comentario (aprovada_por_user_id) where aprovada_por_user_id is not null;
create index if not exists decisoes_de_comentario_llm_call_idx
  on public.decisoes_de_comentario (llm_call_id) where llm_call_id is not null;

-- ── 7. a mesma organização em toda referência ──────────────────────────────
create or replace function public.fn_agente_de_comentarios_mesma_org()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  novo_registro boolean := (tg_op = 'INSERT');
begin
  -- Cada referência só é conferida quando NASCE ou MUDA. É o que deixa as ações
  -- de chave estrangeira (on delete set null / cascade) passarem: no meio da
  -- exclusão de um funil, a etapa vira nula enquanto o funil já não é visível,
  -- e reconferir o funil inalterado travaria a exclusão.
  if tg_table_name = 'agentes_de_comentarios' then
    if (novo_registro or new.agent_id is distinct from old.agent_id
        or new.organization_id is distinct from old.organization_id)
       and not exists (
         select 1 from public.ai_agents a
          where a.id = new.agent_id
            and a.organization_id = new.organization_id
            and a.channel = 'comments'
       ) then
      raise exception 'agente_de_comentarios_invalido: o agente % não é um agente de comentários desta organização', new.agent_id
        using errcode = '23514';
    end if;
    -- O funil SUMIU (on delete set null, ou alguém tirou o funil do agente):
    -- o agente para de criar negócio, em vez de a exclusão do funil travar no
    -- CHECK. Ligar `criar_lead` sem funil continua recusado pelo CHECK.
    if new.pipeline_id is null and tg_op = 'UPDATE' and old.pipeline_id is not null then
      new.criar_lead := false;
      new.stage_id := null;
    elsif new.pipeline_id is null then
      null;
    elsif (novo_registro or new.pipeline_id is distinct from old.pipeline_id
           or new.organization_id is distinct from old.organization_id)
          and not exists (
            select 1 from public.crm_pipelines p
             where p.id = new.pipeline_id and p.organization_id = new.organization_id
          ) then
      raise exception 'agente_de_comentarios_invalido: o funil % não é desta organização', new.pipeline_id
        using errcode = '23514';
    end if;
    if new.stage_id is not null
       and (novo_registro or new.stage_id is distinct from old.stage_id
            or new.pipeline_id is distinct from old.pipeline_id
            or new.organization_id is distinct from old.organization_id)
       and not exists (
         select 1 from public.crm_stages s
          where s.id = new.stage_id
            and s.organization_id = new.organization_id
            and s.pipeline_id = new.pipeline_id
       ) then
      raise exception 'agente_de_comentarios_invalido: a etapa % não é do funil escolhido', new.stage_id
        using errcode = '23514';
    end if;

  elsif tg_table_name = 'agentes_de_comentarios_canais' then
    if (novo_registro or new.agent_id is distinct from old.agent_id
        or new.organization_id is distinct from old.organization_id)
       and not exists (
         select 1 from public.agentes_de_comentarios g
          where g.agent_id = new.agent_id and g.organization_id = new.organization_id
       ) then
      raise exception 'regra_de_comentarios_invalida: o agente % não é desta organização', new.agent_id
        using errcode = '23514';
    end if;
    if (novo_registro or new.channel_session_id is distinct from old.channel_session_id
        or new.organization_id is distinct from old.organization_id)
       and not exists (
         select 1 from public.channel_sessions c
          where c.id = new.channel_session_id and c.organization_id = new.organization_id
       ) then
      raise exception 'regra_de_comentarios_invalida: a conexão % não é desta organização', new.channel_session_id
        using errcode = '23514';
    end if;

  elsif tg_table_name = 'publicacoes_sociais' then
    if (novo_registro or new.channel_session_id is distinct from old.channel_session_id
        or new.organization_id is distinct from old.organization_id)
       and not exists (
         select 1 from public.channel_sessions c
          where c.id = new.channel_session_id and c.organization_id = new.organization_id
       ) then
      raise exception 'publicacao_social_invalida: a conexão % não é desta organização', new.channel_session_id
        using errcode = '23514';
    end if;

  elsif tg_table_name = 'decisoes_de_comentario' then
    if (novo_registro or new.social_comment_id is distinct from old.social_comment_id
        or new.organization_id is distinct from old.organization_id)
       and not exists (
         select 1 from public.social_comments s
          where s.id = new.social_comment_id and s.organization_id = new.organization_id
       ) then
      raise exception 'decisao_de_comentario_invalida: o comentário % não é desta organização', new.social_comment_id
        using errcode = '23514';
    end if;
    if new.agent_id is not null
       and (novo_registro or new.agent_id is distinct from old.agent_id
            or new.organization_id is distinct from old.organization_id)
       and not exists (
         select 1 from public.ai_agents a
          where a.id = new.agent_id and a.organization_id = new.organization_id
       ) then
      raise exception 'decisao_de_comentario_invalida: o agente % não é desta organização', new.agent_id
        using errcode = '23514';
    end if;
    if new.regra_id is not null
       and (novo_registro or new.regra_id is distinct from old.regra_id
            or new.organization_id is distinct from old.organization_id)
       and not exists (
         select 1 from public.agentes_de_comentarios_canais r
          where r.id = new.regra_id and r.organization_id = new.organization_id
       ) then
      raise exception 'decisao_de_comentario_invalida: a regra % não é desta organização', new.regra_id
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

comment on function public.fn_agente_de_comentarios_mesma_org() is
  'Gatilho das tabelas do agente de comentários: toda referência é da mesma organização da linha; o agente é channel = comments; a etapa é do funil; funil apagado desliga criar_lead. Migration 9841.';

revoke execute on function public.fn_agente_de_comentarios_mesma_org() from public, anon, authenticated;
grant  execute on function public.fn_agente_de_comentarios_mesma_org() to service_role;

drop trigger if exists trg_agentes_de_comentarios_mesma_org on public.agentes_de_comentarios;
create trigger trg_agentes_de_comentarios_mesma_org
  before insert or update on public.agentes_de_comentarios
  for each row execute function public.fn_agente_de_comentarios_mesma_org();

drop trigger if exists trg_agentes_de_comentarios_canais_mesma_org on public.agentes_de_comentarios_canais;
create trigger trg_agentes_de_comentarios_canais_mesma_org
  before insert or update on public.agentes_de_comentarios_canais
  for each row execute function public.fn_agente_de_comentarios_mesma_org();

drop trigger if exists trg_publicacoes_sociais_mesma_org on public.publicacoes_sociais;
create trigger trg_publicacoes_sociais_mesma_org
  before insert or update on public.publicacoes_sociais
  for each row execute function public.fn_agente_de_comentarios_mesma_org();

drop trigger if exists trg_decisoes_de_comentario_mesma_org on public.decisoes_de_comentario;
create trigger trg_decisoes_de_comentario_mesma_org
  before insert or update on public.decisoes_de_comentario
  for each row execute function public.fn_agente_de_comentarios_mesma_org();

-- ── 8. updated_at ──────────────────────────────────────────────────────────
drop trigger if exists trg_agentes_de_comentarios_updated_at on public.agentes_de_comentarios;
create trigger trg_agentes_de_comentarios_updated_at
  before update on public.agentes_de_comentarios
  for each row execute function public.fn_set_updated_at();

drop trigger if exists trg_agentes_de_comentarios_canais_updated_at on public.agentes_de_comentarios_canais;
create trigger trg_agentes_de_comentarios_canais_updated_at
  before update on public.agentes_de_comentarios_canais
  for each row execute function public.fn_set_updated_at();

drop trigger if exists trg_publicacoes_sociais_updated_at on public.publicacoes_sociais;
create trigger trg_publicacoes_sociais_updated_at
  before update on public.publicacoes_sociais
  for each row execute function public.fn_set_updated_at();

drop trigger if exists trg_decisoes_de_comentario_updated_at on public.decisoes_de_comentario;
create trigger trg_decisoes_de_comentario_updated_at
  before update on public.decisoes_de_comentario
  for each row execute function public.fn_set_updated_at();

-- ── 9. RLS e privilégios (o molde de social_comments, 9810/9819) ───────────
alter table public.agentes_de_comentarios enable row level security;
alter table public.agentes_de_comentarios_canais enable row level security;
alter table public.publicacoes_sociais enable row level security;
alter table public.decisoes_de_comentario enable row level security;

drop policy if exists tenant_isolation_agentes_de_comentarios_select on public.agentes_de_comentarios;
create policy tenant_isolation_agentes_de_comentarios_select on public.agentes_de_comentarios
  for select using (
    (select public.fn_is_platform_admin())
    or ((organization_id in (select public.fn_user_org_ids()))
        and public.fn_role_at_least(organization_id, 'manager'))
  );

drop policy if exists tenant_isolation_agentes_de_comentarios_canais_select on public.agentes_de_comentarios_canais;
create policy tenant_isolation_agentes_de_comentarios_canais_select on public.agentes_de_comentarios_canais
  for select using (
    (select public.fn_is_platform_admin())
    or ((organization_id in (select public.fn_user_org_ids()))
        and public.fn_role_at_least(organization_id, 'manager'))
  );

drop policy if exists tenant_isolation_publicacoes_sociais_select on public.publicacoes_sociais;
create policy tenant_isolation_publicacoes_sociais_select on public.publicacoes_sociais
  for select using (
    (select public.fn_is_platform_admin())
    or ((organization_id in (select public.fn_user_org_ids()))
        and public.fn_role_at_least(organization_id, 'manager'))
  );

drop policy if exists tenant_isolation_decisoes_de_comentario_select on public.decisoes_de_comentario;
create policy tenant_isolation_decisoes_de_comentario_select on public.decisoes_de_comentario
  for select using (
    (select public.fn_is_platform_admin())
    or ((organization_id in (select public.fn_user_org_ids()))
        and public.fn_role_at_least(organization_id, 'manager'))
  );

-- `ALTER DEFAULT PRIVILEGES … GRANT ALL ON TABLES TO anon` do baseline alcança
-- toda tabela criada depois dele: sem estes revokes, a anon key leria tudo.
revoke all on public.agentes_de_comentarios from anon, authenticated;
revoke all on public.agentes_de_comentarios_canais from anon, authenticated;
revoke all on public.publicacoes_sociais from anon, authenticated;
revoke all on public.decisoes_de_comentario from anon, authenticated;
grant select on public.agentes_de_comentarios to authenticated;
grant select on public.agentes_de_comentarios_canais to authenticated;
grant select on public.publicacoes_sociais to authenticated;
grant select on public.decisoes_de_comentario to authenticated;
grant all on public.agentes_de_comentarios to service_role;
grant all on public.agentes_de_comentarios_canais to service_role;
grant all on public.publicacoes_sociais to service_role;
grant all on public.decisoes_de_comentario to service_role;

notify pgrst, 'reload schema';
