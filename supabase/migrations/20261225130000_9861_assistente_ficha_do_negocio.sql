-- manifest: **A ficha do negócio do Vix.** Tabela `assistente_fichas`, UMA linha por organização (PK = `organization_id`, FK `on delete cascade`): o que o Vix aprendeu da empresa e que precisa durar entre conversas — o que vende, para quem, preços, horários, tom, o que pode e o que não pode prometer, quando chamar uma pessoa e observações. Só texto livre, com teto de tamanho por CHECK. Leitura por qualquer membro da empresa (RLS `tenant_isolation_assistente_fichas_select`); escrita só pelo servidor (rota `/api/v1/assistente/ficha`, que exige administrador, e o cartão `ficha_atualizar` do Vix, que só o clique executa). ADITIVA: nenhuma tabela existente muda. Espelho no apêndice do `supabase/baseline.sql`. Decisão do dono de 25/12/2026 (Fase 1 do Vix, item 4).
--
-- ─── Por que uma tabela, e não `organizations.settings` ─────────────────────────
--
-- A ficha é escrita pelo Vix e pela tela do Vix, com autoria e data próprias, e
-- é lida em TODA mensagem do assistente. Guardada em `settings`, cada leitura
-- traria o jsonb inteiro da empresa, e cada escrita disputaria o
-- read-modify-write do `settings` com as telas de configuração (o mesmo
-- problema que a rota de Propostas documenta). Tabela própria: uma linha, sem
-- disputa, com RLS de leitura simples.
--
-- ─── Por que colunas, e não um jsonb ────────────────────────────────────────────
--
-- Anti-pattern 6 (jsonb lock-in): a tela, o prompt e o cartão leem os mesmos
-- campos com nome. O vocabulário dos campos é fechado e pequeno; campo novo é
-- uma migration, como deve ser.
--
-- ─── Por que a escrita não tem policy ───────────────────────────────────────────
--
-- Quem escreve é o servidor, com a chave de serviço, depois de conferir o papel
-- (administrador) na rota ou de revalidar o cartão no clique. Sem policy de
-- escrita, `authenticated` não grava nem com a anon key na mão.

create table if not exists public.assistente_fichas (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  o_que_vende text not null default '',
  para_quem text not null default '',
  precos text not null default '',
  horarios text not null default '',
  tom text not null default '',
  pode_prometer text not null default '',
  nao_pode_prometer text not null default '',
  quando_chamar_humano text not null default '',
  observacoes text not null default '',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.assistente_fichas
  drop constraint if exists assistente_fichas_tamanho_check;
alter table public.assistente_fichas
  add constraint assistente_fichas_tamanho_check
  check (
    char_length(o_que_vende) <= 1500
    and char_length(para_quem) <= 1500
    and char_length(precos) <= 1500
    and char_length(horarios) <= 1500
    and char_length(tom) <= 1500
    and char_length(pode_prometer) <= 1500
    and char_length(nao_pode_prometer) <= 1500
    and char_length(quando_chamar_humano) <= 1500
    and char_length(observacoes) <= 1500
  );

comment on table public.assistente_fichas is
  'A ficha do negócio que o Vix lê em toda conversa: o que a empresa vende, preços, horários, tom e o que pode prometer. Uma linha por organização. Membros leem; só o servidor grava (rota da ficha para administrador e cartão ficha_atualizar). Migration 9861.';

alter table public.assistente_fichas enable row level security;

drop policy if exists tenant_isolation_assistente_fichas_select on public.assistente_fichas;
create policy tenant_isolation_assistente_fichas_select on public.assistente_fichas
  for select to authenticated
  using (organization_id in (select public.fn_user_org_ids()));

-- `ALTER DEFAULT PRIVILEGES … GRANT ALL ON TABLES TO anon` do baseline alcança
-- toda tabela criada depois dele: sem estes revokes, a anon key leria tudo.
revoke all on public.assistente_fichas from anon, authenticated;
grant select on public.assistente_fichas to authenticated;
grant all on public.assistente_fichas to service_role;
