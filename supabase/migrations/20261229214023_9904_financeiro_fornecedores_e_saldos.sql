-- manifest: **Fornecedores com cadastro próprio, saldo por conta e totais da seleção (Módulo Financeiro, fase 1 — telas aprovadas pelo Lucas em 30/12/2026).** Tabela nova `financial_suppliers` (nome, CPF/CNPJ/NIF, e-mail, telefone, categoria padrão de SAÍDA, observação, `is_active`; único por nome entre os ativos), com RLS igual às tabelas do catálogo financeiro (leitura: organização ou admin de plataforma; escrita: `manager+`, admin de plataforma com scope='full'). `financial_entries.supplier_id` (FK `on delete restrict`, só em SAÍDA por CHECK, fornecedor da mesma organização por trigger 23503). Duas leituras SQL `security invoker`, sem nada gravado: `fn_financeiro_saldo_das_contas` (saldo inicial + entradas pagas − saídas pagas, por conta e na moeda da conta) e `fn_financeiro_totais_da_selecao` (em aberto, vencido e pago da seleção de A receber/A pagar, por moeda). ADITIVA: nenhuma linha existente muda. Espelho no apêndice do `supabase/baseline.sql`, antes da VARREDURA anon. Prova em `tests/invariants/financeiro-fornecedores-e-saldos.test.ts`.
--
-- ─── Por que um cadastro de fornecedor separado dos contatos ────────────────────
--
-- Decisão do Lucas em 30/12/2026 (spec 2026-12-29-modulo-financeiro-design.md,
-- seção 7.1): A pagar escolhe o fornecedor de um cadastro do Financeiro, e não
-- um contato do CRM. Contato é quem conversa com a empresa; fornecedor é para
-- quem ela paga (aluguel, contador, distribuidora). Misturar os dois poria o
-- contador na fila do atendimento e o aluguel no funil.
--
-- ─── Por que `is_active` (e não `active`) ───────────────────────────────────────
--
-- As outras cinco tabelas do catálogo financeiro (`financial_accounts`,
-- `payment_methods`, `account_plans`, `commission_rules`, `recurring_entries`)
-- usam `is_active`, e a rota genérica `/api/v1/financeiro/catalogo/[tipo]` lê,
-- desativa e reativa por essa coluna. Mesmo nome, mesma porta.
--
-- ─── Por que `on delete restrict` no `supplier_id` ──────────────────────────────
--
-- Fornecedor não se apaga: desativa-se (a tela e a rota só fazem isso). O
-- `restrict` garante que nem um DELETE direto leve o histórico de quem a empresa
-- pagou. Os lançamentos de saída que hoje apontam para contato continuam com o
-- contato: a migration não converte contato em fornecedor.
--
-- ─── Por que as leituras são `security invoker` ─────────────────────────────────
--
-- Com a sessão, a RLS de `financial_entries`/`financial_accounts` continua sendo
-- o piso; com a service role (token do agente), quem chama filtra `p_org` da
-- linha do token. Nenhuma das duas grava nada: o saldo é DERIVADO por soma, como
-- manda a 0350, e nunca vira coluna.
--
-- Idempotente: `create table if not exists`, `add column if not exists`,
-- `drop constraint if exists` + `add`, `drop policy if exists` + `create`,
-- `create or replace function`, `drop trigger if exists` + `create`.

-- ─── (1) o cadastro de fornecedores ─────────────────────────────────────────────
create table if not exists public.financial_suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  document text,
  email text,
  phone text,
  default_account_plan_id uuid references public.account_plans(id) on delete set null,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.financial_suppliers
  drop constraint if exists financial_suppliers_tamanho_check;
alter table public.financial_suppliers
  add constraint financial_suppliers_tamanho_check
  check (
    char_length(name) between 2 and 120
    and (document is null or char_length(document) <= 40)
    and (email is null or char_length(email) <= 200)
    and (phone is null or char_length(phone) <= 40)
    and (notes is null or char_length(notes) <= 500)
  );

create unique index if not exists financial_suppliers_org_nome_key
  on public.financial_suppliers (organization_id, lower(name))
  where is_active;
create index if not exists financial_suppliers_org_idx
  on public.financial_suppliers (organization_id, is_active);

comment on table public.financial_suppliers is
  'Para quem a empresa paga: o cadastro de fornecedores do Financeiro, separado dos contatos do CRM. A pagar escolhe o fornecedor daqui (financial_entries.supplier_id). Desativa-se, não se apaga. Migration 9904.';
comment on column public.financial_suppliers.document is
  'CPF, CNPJ ou NIF, opcional, como a pessoa escreveu. Migration 9904.';
comment on column public.financial_suppliers.default_account_plan_id is
  'A categoria (plano de contas de SAÍDA) que já vem escolhida no novo a pagar deste fornecedor. Opcional. Migration 9904.';

alter table public.financial_suppliers enable row level security;

drop policy if exists tenant_isolation_financial_suppliers_read on public.financial_suppliers;
create policy tenant_isolation_financial_suppliers_read on public.financial_suppliers
  for select
  using (organization_id in (select public.fn_user_org_ids()) or public.fn_is_platform_admin());

drop policy if exists tenant_isolation_financial_suppliers_insert on public.financial_suppliers;
create policy tenant_isolation_financial_suppliers_insert on public.financial_suppliers
  for insert with check (
    public.fn_is_platform_admin_full()
      or (organization_id in (select public.fn_user_org_ids())
          and public.fn_role_at_least(organization_id, 'manager'))
  );

drop policy if exists tenant_isolation_financial_suppliers_write on public.financial_suppliers;
create policy tenant_isolation_financial_suppliers_write on public.financial_suppliers
  for update using (
    organization_id in (select public.fn_user_org_ids())
      or (select public.fn_is_platform_admin_full())
  ) with check (
    public.fn_is_platform_admin_full()
      or (organization_id in (select public.fn_user_org_ids())
          and public.fn_role_at_least(organization_id, 'manager'))
  );

drop policy if exists tenant_isolation_financial_suppliers_delete on public.financial_suppliers;
create policy tenant_isolation_financial_suppliers_delete on public.financial_suppliers
  for delete using (
    (select public.fn_is_platform_admin_full())
      or (organization_id in (select public.fn_user_org_ids())
          and public.fn_role_at_least(organization_id, 'manager'))
  );

-- `ALTER DEFAULT PRIVILEGES … GRANT ALL ON TABLES TO anon` do baseline alcança
-- toda tabela criada depois dele: sem este revoke, a anon key leria tudo.
revoke all on public.financial_suppliers from anon;
grant select, insert, update, delete on public.financial_suppliers to authenticated;
grant all on public.financial_suppliers to service_role;

do $$
begin
  if exists (select 1 from pg_proc where proname = 'fn_touch_updated_at') then
    drop trigger if exists trg_financial_suppliers_touch on public.financial_suppliers;
    create trigger trg_financial_suppliers_touch before update on public.financial_suppliers
      for each row execute function public.fn_touch_updated_at();
  end if;
end $$;

-- A categoria padrão é da MESMA organização e de SAÍDA. A FK só exige que a
-- categoria exista, e a RLS de escrita confere a empresa da LINHA — não a da
-- categoria apontada (o mesmo buraco do #4845 nas contas).
create or replace function public.fn_fornecedor_categoria_da_organizacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.default_account_plan_id is not null
     and (tg_op = 'INSERT' or new.default_account_plan_id is distinct from old.default_account_plan_id) then
    perform 1
       from public.account_plans p
      where p.id = new.default_account_plan_id
        and p.organization_id = new.organization_id
        and p.direction = 'out';
    if not found then
      raise exception 'categoria_do_fornecedor_invalida'
        using errcode = '23503',
              hint = 'A categoria padrão precisa ser um plano de contas de saída desta organização.';
    end if;
  end if;
  return new;
end $$;

revoke execute on function public.fn_fornecedor_categoria_da_organizacao() from public, anon, authenticated;

comment on function public.fn_fornecedor_categoria_da_organizacao() is
  'Trigger BEFORE INSERT/UPDATE OF default_account_plan_id em financial_suppliers: recusa (23503) categoria de outra organização ou de entrada. SECURITY INVOKER. Migration 9904.';

drop trigger if exists trg_financial_suppliers_categoria on public.financial_suppliers;
create trigger trg_financial_suppliers_categoria
  before insert or update of default_account_plan_id on public.financial_suppliers
  for each row execute function public.fn_fornecedor_categoria_da_organizacao();

-- ─── (2) o lançamento aponta para o fornecedor ──────────────────────────────────
alter table public.financial_entries
  add column if not exists supplier_id uuid references public.financial_suppliers(id) on delete restrict;

comment on column public.financial_entries.supplier_id is
  'O fornecedor (financial_suppliers) de um lançamento de SAÍDA. Nullable; nunca em entrada (CHECK). Migration 9904.';

-- Coluna nova, vazia em todo banco: o CHECK não tem linha legada para recusar.
alter table public.financial_entries
  drop constraint if exists financial_entries_fornecedor_so_em_saida_check;
alter table public.financial_entries
  add constraint financial_entries_fornecedor_so_em_saida_check
  check (supplier_id is null or direction = 'out');

create index if not exists financial_entries_org_fornecedor_idx
  on public.financial_entries (organization_id, supplier_id)
  where supplier_id is not null;

create or replace function public.fn_lancamento_fornecedor_da_organizacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.supplier_id is not null
     and (tg_op = 'INSERT' or new.supplier_id is distinct from old.supplier_id) then
    perform 1
       from public.financial_suppliers s
      where s.id = new.supplier_id
        and s.organization_id = new.organization_id;
    if not found then
      raise exception 'fornecedor_de_outra_organizacao'
        using errcode = '23503',
              hint = 'O fornecedor informado não existe nesta organização.';
    end if;
  end if;
  return new;
end $$;

revoke execute on function public.fn_lancamento_fornecedor_da_organizacao() from public, anon, authenticated;

comment on function public.fn_lancamento_fornecedor_da_organizacao() is
  'Trigger BEFORE INSERT/UPDATE OF supplier_id em financial_entries: recusa (23503) fornecedor de outra organização. SECURITY INVOKER. Migration 9904.';

drop trigger if exists trg_financial_entries_fornecedor on public.financial_entries;
create trigger trg_financial_entries_fornecedor
  before insert or update of supplier_id on public.financial_entries
  for each row execute function public.fn_lancamento_fornecedor_da_organizacao();

-- ─── (3) o saldo de cada conta, derivado ────────────────────────────────────────
create or replace function public.fn_financeiro_saldo_das_contas(p_org uuid)
-- Saldo CALCULADO na leitura, nunca gravado (invariante 2 do módulo, em
-- tests/unit/comanda-invariantes-no-schema.test.ts): as colunas de saldo do
-- retorno ficam na mesma linha de outra para não parecerem coluna de tabela.
returns table (
  account_id uuid, name text, kind text, currency text,
  is_active boolean, opening_balance_cents bigint,
  entradas_cents bigint, saidas_cents bigint, saldo_cents bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.id,
         a.name,
         a.kind,
         a.currency,
         a.is_active,
         a.opening_balance_cents::bigint,
         coalesce(sum(e.amount_cents) filter (where e.direction = 'in'), 0)::bigint,
         coalesce(sum(e.amount_cents) filter (where e.direction = 'out'), 0)::bigint,
         (a.opening_balance_cents
           + coalesce(sum(e.amount_cents) filter (where e.direction = 'in'), 0)
           - coalesce(sum(e.amount_cents) filter (where e.direction = 'out'), 0))::bigint
    from public.financial_accounts a
    left join public.financial_entries e
      on e.account_id = a.id
     and e.organization_id = a.organization_id
     and e.status = 'paid'
   where a.organization_id = p_org
   group by a.id, a.name, a.kind, a.currency, a.is_active, a.opening_balance_cents
   order by a.is_active desc, lower(a.name);
$$;

revoke execute on function public.fn_financeiro_saldo_das_contas(uuid) from public, anon;
grant execute on function public.fn_financeiro_saldo_das_contas(uuid) to authenticated, service_role;

comment on function public.fn_financeiro_saldo_das_contas(uuid) is
  'Saldo corrente de cada conta da organização: saldo inicial + entradas pagas − saídas pagas, na moeda da conta. Só leitura, SECURITY INVOKER (a RLS vale com a sessão; com a service role, p_org vem da linha do token). Migration 9904.';

-- ─── (4) os totais da seleção de A receber / A pagar ────────────────────────────
create or replace function public.fn_financeiro_totais_da_selecao(
  p_org uuid,
  p_hoje date,
  p_direction text default null,
  p_de date default null,
  p_ate date default null,
  p_contact uuid default null,
  p_lead uuid default null,
  p_account uuid default null,
  p_supplier uuid default null,
  p_currency text default null
)
returns table (
  currency text,
  aberto_qtd bigint,
  aberto_cents bigint,
  vencido_qtd bigint,
  vencido_cents bigint,
  pago_qtd bigint,
  pago_cents bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select e.currency,
         count(*) filter (where e.status = 'pending'),
         coalesce(sum(e.amount_cents) filter (where e.status = 'pending'), 0)::bigint,
         count(*) filter (where e.status = 'pending' and e.entry_date < p_hoje),
         coalesce(sum(e.amount_cents) filter (where e.status = 'pending' and e.entry_date < p_hoje), 0)::bigint,
         count(*) filter (where e.status = 'paid'),
         coalesce(sum(e.amount_cents) filter (where e.status = 'paid'), 0)::bigint
    from public.financial_entries e
   where e.organization_id = p_org
     and (p_direction is null or e.direction = p_direction)
     and (p_de is null or e.entry_date >= p_de)
     and (p_ate is null or e.entry_date <= p_ate)
     and (p_contact is null or e.contact_id = p_contact)
     and (p_lead is null or e.crm_lead_id = p_lead)
     and (p_account is null or e.account_id = p_account)
     and (p_supplier is null or e.supplier_id = p_supplier)
     and (p_currency is null or e.currency = p_currency)
   group by e.currency
   order by e.currency;
$$;

revoke execute on function public.fn_financeiro_totais_da_selecao(uuid, date, text, date, date, uuid, uuid, uuid, uuid, text) from public, anon;
grant execute on function public.fn_financeiro_totais_da_selecao(uuid, date, text, date, date, uuid, uuid, uuid, uuid, text) to authenticated, service_role;

comment on function public.fn_financeiro_totais_da_selecao(uuid, date, text, date, date, uuid, uuid, uuid, uuid, text) is
  'Totais da seleção de A receber/A pagar, por moeda (nunca somadas): em aberto (pendentes, vencidos inclusos), vencido (pendente com vencimento antes de p_hoje, o dia civil da organização) e pago. Mesmos filtros do GET /api/v1/financeiro/lancamentos. Só leitura, SECURITY INVOKER. Migration 9904.';

notify pgrst, 'reload schema';
