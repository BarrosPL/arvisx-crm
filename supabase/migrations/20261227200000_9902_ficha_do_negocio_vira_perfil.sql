-- manifest: **A ficha do negócio vira o perfil que chega aos agentes** (PR-B do "Vix implantador", 27/12/2026). Seis campos novos em `assistente_fichas` (servicos, equipe, onde_atende, canais_de_entrada, como_vende, politicas), com o mesmo teto de 1.500 caracteres por CHECK, e a tabela nova `assistente_fichas_historico`: uma linha por campo alterado, com o texto de antes e de depois, quem mudou, quando e por onde (tela, vix ou modelo). Leitura por qualquer membro da empresa (RLS `tenant_isolation_assistente_fichas_historico_select`); escrita só pelo servidor (a função `gravarPerfil`, chamada pela rota da ficha e pelo cartão `ficha_atualizar`, depois de conferir o papel). ADITIVA: nenhuma coluna existente muda. Espelho no apêndice do `supabase/baseline.sql`.
--
-- ─── Por que o histórico guarda o TEXTO, e a auditoria não ──────────────────────
--
-- A trilha (`api_audit_log`, ação `assistente.ficha_alterada`) guarda só os NOMES
-- dos campos: ela é append-only por 5 anos e não pode reter texto que a empresa
-- quer apagar. O dono, porém, precisa VER o que mudou e VOLTAR o texto de antes
-- (a ficha agora muda o que os agentes da Equipe pronta dizem). O histórico é
-- dado da empresa: cai junto com ela (`on delete cascade`).
--
-- ─── Por que `origem` tem CHECK ─────────────────────────────────────────────────
--
-- Vocabulário FECHADO e novo (nenhum clone tem linha legada): os três caminhos
-- que gravam a ficha. O TypeScript usa a mesma lista (`ORIGENS_DA_FICHA`).

alter table public.assistente_fichas add column if not exists servicos text not null default '';
alter table public.assistente_fichas add column if not exists equipe text not null default '';
alter table public.assistente_fichas add column if not exists onde_atende text not null default '';
alter table public.assistente_fichas add column if not exists canais_de_entrada text not null default '';
alter table public.assistente_fichas add column if not exists como_vende text not null default '';
alter table public.assistente_fichas add column if not exists politicas text not null default '';

alter table public.assistente_fichas
  drop constraint if exists assistente_fichas_tamanho_novos_check;
alter table public.assistente_fichas
  add constraint assistente_fichas_tamanho_novos_check
  check (
    char_length(servicos) <= 1500
    and char_length(equipe) <= 1500
    and char_length(onde_atende) <= 1500
    and char_length(canais_de_entrada) <= 1500
    and char_length(como_vende) <= 1500
    and char_length(politicas) <= 1500
  );

create table if not exists public.assistente_fichas_historico (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  campo text not null,
  antes text not null default '',
  depois text not null default '',
  origem text not null,
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.assistente_fichas_historico
  drop constraint if exists assistente_fichas_historico_origem_check;
alter table public.assistente_fichas_historico
  add constraint assistente_fichas_historico_origem_check
  check (origem in ('tela', 'vix', 'modelo'));

alter table public.assistente_fichas_historico
  drop constraint if exists assistente_fichas_historico_tamanho_check;
alter table public.assistente_fichas_historico
  add constraint assistente_fichas_historico_tamanho_check
  check (char_length(campo) <= 64 and char_length(antes) <= 1500 and char_length(depois) <= 1500);

create index if not exists assistente_fichas_historico_org_quando_idx
  on public.assistente_fichas_historico (organization_id, created_at desc);

comment on table public.assistente_fichas_historico is
  'O histórico da ficha do negócio do Vix: uma linha por campo alterado, com o texto de antes e de depois, quem mudou e por onde (tela, vix ou modelo). Membros leem; só o servidor grava (gravarPerfil). Migration 9902.';

alter table public.assistente_fichas_historico enable row level security;

drop policy if exists tenant_isolation_assistente_fichas_historico_select on public.assistente_fichas_historico;
create policy tenant_isolation_assistente_fichas_historico_select on public.assistente_fichas_historico
  for select to authenticated
  using (organization_id in (select public.fn_user_org_ids()));

-- `ALTER DEFAULT PRIVILEGES … GRANT ALL ON TABLES TO anon` do baseline alcança
-- toda tabela criada depois dele: sem estes revokes, a anon key leria tudo.
revoke all on public.assistente_fichas_historico from anon, authenticated;
grant select on public.assistente_fichas_historico to authenticated;
grant all on public.assistente_fichas_historico to service_role;
