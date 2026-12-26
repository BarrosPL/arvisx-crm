-- manifest: **O Vix passa a ser medido (Fase 1, decisão do dono de 25/12/2026).** `assistente_usos` ganha o custo estimado em centavos de dólar, os tokens de cache (lidos e gravados), as ferramentas chamadas no turno e quantos cartões o turno propôs. Três funções de leitura para o painel de uso em /admin › Chamados (por empresa, por ferramenta e por cartão, num período) e uma que soma o custo do dia da empresa, usada pelo teto de custo por empresa por dia. Nada é semeado; nenhuma linha antiga muda.
--
-- 9860 — medição do Vix (custo, cache, ferramentas e cartões).
--
-- Faixa 98xx, a do fork (ArvisX CRM).
--
-- ═══ Por quê ═══
--
-- Até aqui `assistente_usos` guardava só tokens de entrada e de saída. Sem o
-- custo e sem os tokens de cache não dá para saber quanto o Vix gasta (o cache
-- de 1 hora cobra 2× a entrada para gravar e 0,1× para ler), e sem as
-- ferramentas não dá para saber o que ele faz. O dono decidiu medir antes de
-- crescer (o Vix passa a rodar em Claude Sonnet 5.5), com um teto de custo por
-- empresa por dia.
--
-- ═══ O que muda ═══
--
-- 1. `assistente_usos`: `tokens_cache_leitura`, `tokens_cache_escrita`,
--    `custo_usd_cents` (numeric; NULL = custo desconhecido, nunca inventado),
--    `ferramentas` (os NOMES das ferramentas chamadas, com repetição; nunca o
--    que foi lido) e `cartoes_propostos`. Continua sem texto de mensagem.
-- 2. `fn_assistente_custo_do_dia(org)`: o custo do dia corrente (UTC) da
--    empresa, para o teto diário. Só o `service_role` executa.
-- 3. `fn_assistente_painel_de_uso(desde)`, `fn_assistente_ferramentas_de_uso(desde)`
--    e `fn_assistente_cartoes_de_uso(desde)`: o painel da administração da
--    plataforma. Só o `service_role` executa; a rota exige administrador da
--    plataforma.
--
-- Idempotente; sem BEGIN/COMMIT. Espelho no apêndice do `supabase/baseline.sql`.

alter table public.assistente_usos
  add column if not exists tokens_cache_leitura integer not null default 0,
  add column if not exists tokens_cache_escrita integer not null default 0,
  add column if not exists custo_usd_cents numeric(12, 4),
  add column if not exists ferramentas text[] not null default '{}'::text[],
  add column if not exists cartoes_propostos integer not null default 0;

comment on column public.assistente_usos.custo_usd_cents is
  'Custo estimado da resposta em centavos de dólar, pela tabela de preços do motor (lib/agent-engine/edge/llm/pricing.ts). NULL = desconhecido. Migration 9860.';
comment on column public.assistente_usos.ferramentas is
  'Os nomes das ferramentas que o modelo chamou no turno, com repetição. Nunca o conteúdo lido. Migration 9860.';

create or replace function public.fn_assistente_custo_do_dia(p_org uuid)
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(sum(u.custo_usd_cents), 0)::numeric
    from public.assistente_usos u
   where u.organization_id = p_org
     and u.created_at >= date_trunc('day', now());
$$;

comment on function public.fn_assistente_custo_do_dia(uuid) is
  'Custo do Vix no dia corrente (UTC) da organização, em centavos de dólar: a régua do teto diário (VIX_TETO_DIARIO_USD_CENTS). Só o service_role executa. Migration 9860.';

revoke execute on function public.fn_assistente_custo_do_dia(uuid) from public, anon, authenticated;
grant execute on function public.fn_assistente_custo_do_dia(uuid) to service_role;

create or replace function public.fn_assistente_painel_de_uso(p_desde timestamptz)
returns table (
  organization_id uuid,
  mensagens integer,
  pessoas integer,
  conversas integer,
  falhas integer,
  tokens_de_entrada bigint,
  tokens_de_saida bigint,
  tokens_cache_leitura bigint,
  tokens_cache_escrita bigint,
  custo_usd_cents numeric,
  sem_custo integer,
  chamadas_de_ferramenta integer,
  cartoes_propostos integer,
  modelos text[]
)
language sql
stable
security invoker
set search_path = ''
as $$
  select u.organization_id,
         count(*)::integer,
         count(distinct u.user_id)::integer,
         count(distinct u.conversa_id)::integer,
         (count(*) filter (where u.falhou))::integer,
         coalesce(sum(u.tokens_de_entrada), 0)::bigint,
         coalesce(sum(u.tokens_de_saida), 0)::bigint,
         coalesce(sum(u.tokens_cache_leitura), 0)::bigint,
         coalesce(sum(u.tokens_cache_escrita), 0)::bigint,
         coalesce(sum(u.custo_usd_cents), 0)::numeric,
         (count(*) filter (where u.custo_usd_cents is null))::integer,
         coalesce(sum(cardinality(u.ferramentas)), 0)::integer,
         coalesce(sum(u.cartoes_propostos), 0)::integer,
         coalesce(array_agg(distinct u.modelo) filter (where u.modelo is not null), '{}'::text[])
    from public.assistente_usos u
   where u.created_at >= p_desde
   group by u.organization_id;
$$;

comment on function public.fn_assistente_painel_de_uso(timestamptz) is
  'Uso do Vix desde a data, por organização: mensagens, pessoas, conversas, falhas, tokens (com cache), custo estimado, chamadas de ferramenta, cartões propostos e modelos. Para a administração da plataforma. Só o service_role executa. Migration 9860.';

revoke execute on function public.fn_assistente_painel_de_uso(timestamptz) from public, anon, authenticated;
grant execute on function public.fn_assistente_painel_de_uso(timestamptz) to service_role;

create or replace function public.fn_assistente_ferramentas_de_uso(p_desde timestamptz)
returns table (
  ferramenta text,
  chamadas integer,
  organizacoes integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select f.ferramenta,
         count(*)::integer,
         count(distinct u.organization_id)::integer
    from public.assistente_usos u
    cross join lateral unnest(u.ferramentas) as f(ferramenta)
   where u.created_at >= p_desde
   group by f.ferramenta;
$$;

comment on function public.fn_assistente_ferramentas_de_uso(timestamptz) is
  'Quantas vezes cada ferramenta do Vix foi chamada desde a data, e por quantas organizações. Só o service_role executa. Migration 9860.';

revoke execute on function public.fn_assistente_ferramentas_de_uso(timestamptz) from public, anon, authenticated;
grant execute on function public.fn_assistente_ferramentas_de_uso(timestamptz) to service_role;

create or replace function public.fn_assistente_cartoes_de_uso(p_desde timestamptz)
returns table (
  capacidade text,
  propostos integer,
  executados integer,
  recusados integer,
  falharam integer,
  expirados integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.capacidade,
         count(*)::integer,
         (count(*) filter (where a.estado = 'executada'))::integer,
         (count(*) filter (where a.estado = 'cancelada'))::integer,
         (count(*) filter (where a.estado = 'falhou'))::integer,
         (count(*) filter (where a.estado = 'expirada'
                            or (a.estado = 'proposta' and a.expira_em < now())))::integer
    from public.assistente_acoes a
   where a.created_at >= p_desde
   group by a.capacidade;
$$;

comment on function public.fn_assistente_cartoes_de_uso(timestamptz) is
  'Cartões do Vix desde a data, por capacidade: propostos, executados (aceitos), recusados (cancelados pela pessoa), que falharam e que expiraram sem clique. Só o service_role executa. Migration 9860.';

revoke execute on function public.fn_assistente_cartoes_de_uso(timestamptz) from public, anon, authenticated;
grant execute on function public.fn_assistente_cartoes_de_uso(timestamptz) to service_role;
