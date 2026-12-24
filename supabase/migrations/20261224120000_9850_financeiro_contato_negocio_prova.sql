-- manifest: **O lançamento financeiro ganha cliente, negócio e a prova do pagamento.** `financial_entries` recebe `contact_id` e `crm_lead_id` (FKs `on delete set null`, índices parciais por organização), `external_provider` (CHECK `asaas | reduniq | pix | transferencia | outro`), `external_ref` (exige o provedor) e `proof_url`. O índice único parcial `(organization_id, external_provider, external_ref) where external_ref is not null` impede que o mesmo pagamento dê baixa duas vezes (deduplicado antes). `fn_lancamento_pago_e_imutavel` passa a travar também provedor, referência e prova depois de pago. `fn_lancamento_vinculo_da_organizacao` (BEFORE INSERT/UPDATE) herda o negócio do molde recorrente e o contato do negócio, e recusa com 23503 contato ou negócio de outra organização. ADITIVA: nenhuma linha existente muda de valor. Espelho no apêndice do `supabase/baseline.sql`, antes da VARREDURA anon. Prova em `tests/invariants/financeiro-contato-negocio-prova.test.ts`.
--
-- ─── Por que o lançamento precisa saber de quem é ───────────────────────────────
--
-- O agente financeiro (e a tela do negócio) precisa responder "o que este cliente
-- me deve" e "o que este negócio já pagou". Sem as duas colunas a resposta seria
-- casar descrição por texto — anti-pattern 4 (FK ausente que vira inferência por
-- nome). `on delete set null` é a regra da casa para coluna de origem (0357,
-- 9316): o lançamento pago é história e não some quando o contato ou o negócio
-- é apagado; só perde o vínculo.
--
-- ─── Por que o CHECK em `external_provider` (e não só no TypeScript) ────────────
--
-- A exceção de vocabulário aberto (CLAUDE.md, Modelagem) vale para coluna em que
-- um clone pode ter valor legado. Esta coluna nasce AGORA, vazia em todo banco:
-- não existe valor legado que o `update.sh` pudesse tropeçar. A tupla do
-- TypeScript é `PROVEDORES_EXTERNOS` em `lib/financeiro/lancamentos.ts`, e o par
-- está em `tests/invariants/vocabulario-banco-x-typescript.test.ts`.
--
-- ─── Por que o índice único é a trava da baixa dupla ────────────────────────────
--
-- Duas baixas com a mesma referência do Asaas (o webhook chegando duas vezes, o
-- agente repetindo a ferramenta) seriam dois lançamentos pagos para um único
-- dinheiro — o saldo mentiria para cima. A leitura antes da escrita não fecha a
-- corrida; o índice fecha. `external_ref` exige `external_provider` (CHECK) porque
-- NULL não colide em índice único: sem o provedor a trava teria um buraco.
--
-- ─── Ordem dentro do arquivo ────────────────────────────────────────────────────
--
-- A deduplicação vem ANTES de estender o trigger de imutabilidade: depois dele, o
-- UPDATE que limpa a referência repetida de um lançamento pago seria recusado.
-- Com o índice criado, nenhuma repetição volta a existir, então a reaplicação
-- não encontra o que deduplicar.
--
-- Idempotente: `add column if not exists`, `drop constraint if exists` + `add`,
-- índices `if not exists`, `create or replace function`, `drop trigger if exists`.

-- ─── (1) as colunas ─────────────────────────────────────────────────────────────
alter table public.financial_entries
  add column if not exists contact_id uuid references public.contacts(id) on delete set null,
  add column if not exists crm_lead_id uuid references public.crm_leads(id) on delete set null,
  add column if not exists external_provider text,
  add column if not exists external_ref text,
  add column if not exists proof_url text;

comment on column public.financial_entries.contact_id is
  'O cliente do lançamento. Nullable; on delete set null (o lançamento pago é história). Herdado do negócio quando só crm_lead_id vem. Migration 9850.';
comment on column public.financial_entries.crm_lead_id is
  'O negócio do lançamento. Nullable; on delete set null. Na recorrência, herdado do molde (recurring_entries.crm_lead_id). Migration 9850.';
comment on column public.financial_entries.external_provider is
  'Por onde o pagamento passou: asaas, reduniq, pix, transferencia ou outro. Gravado com a baixa; imutável depois de pago. Migration 9850.';
comment on column public.financial_entries.external_ref is
  'O identificador do pagamento no provedor. Único por (organização, provedor) — impede a baixa dupla. Exige external_provider. Imutável depois de pago. Migration 9850.';
comment on column public.financial_entries.proof_url is
  'Endereço do comprovante. Gravado com a baixa; imutável depois de pago. Migration 9850.';

-- ─── (2) o vocabulário do provedor e a referência que exige provedor ────────────
-- Auto-cura antes da constraint: valor fora da lista vira `outro`; referência sem
-- provedor ganha `outro`. Em banco novo nenhuma linha casa.
update public.financial_entries
   set external_provider = 'outro'
 where external_provider is not null
   and external_provider not in ('asaas', 'reduniq', 'pix', 'transferencia', 'outro');

update public.financial_entries
   set external_provider = 'outro'
 where external_ref is not null
   and external_provider is null;

alter table public.financial_entries
  drop constraint if exists financial_entries_external_provider_check,
  add constraint financial_entries_external_provider_check
    check (external_provider in ('asaas', 'reduniq', 'pix', 'transferencia', 'outro'));

alter table public.financial_entries
  drop constraint if exists financial_entries_external_ref_exige_provedor,
  add constraint financial_entries_external_ref_exige_provedor
    check (external_ref is null or external_provider is not null);

-- ─── (3) deduplicar e criar a trava da baixa dupla ──────────────────────────────
-- Fica a referência na linha mais antiga; as repetidas perdem a referência (o
-- lançamento continua, só deixa de afirmar que é aquele pagamento).
with repetidas as (
  select id,
         row_number() over (
           partition by organization_id, external_provider, external_ref
           order by created_at, id
         ) as n
    from public.financial_entries
   where external_ref is not null
)
update public.financial_entries f
   set external_ref = null
  from repetidas r
 where f.id = r.id
   and r.n > 1;

create unique index if not exists financial_entries_ref_externa_uidx
  on public.financial_entries (organization_id, external_provider, external_ref)
  where external_ref is not null;

create index if not exists financial_entries_org_contato_idx
  on public.financial_entries (organization_id, contact_id)
  where contact_id is not null;

create index if not exists financial_entries_org_negocio_idx
  on public.financial_entries (organization_id, crm_lead_id)
  where crm_lead_id is not null;

-- ─── (4) pago é imutável — agora também a prova ─────────────────────────────────
create or replace function public.fn_lancamento_pago_e_imutavel()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.paid_at is not null and (
       new.amount_cents      is distinct from old.amount_cents
    or new.account_id        is distinct from old.account_id
    or new.direction         is distinct from old.direction
    or new.entry_date        is distinct from old.entry_date
    -- 9850: a prova do pagamento é gravada JUNTO com a baixa. Trocá-la depois
    -- seria reescrever qual dinheiro quitou o lançamento — e liberaria a
    -- referência para uma segunda baixa do mesmo pagamento.
    or new.external_provider is distinct from old.external_provider
    or new.external_ref      is distinct from old.external_ref
    or new.proof_url         is distinct from old.proof_url
  ) then
    -- Não é capricho: um lançamento pago já foi conciliado com extrato. Mudá-lo
    -- faz o relatório de ontem contar outra história hoje, sem deixar rastro.
    -- O caminho certo é o contra-lançamento.
    raise exception 'lancamento_pago_imutavel'
      using errcode = '42501',
            hint = 'Um lançamento já pago não muda de valor, conta, direção, data, provedor, referência ou comprovante. Estorne com um contra-lançamento.';
  end if;
  return new;
end $$;

revoke execute on function public.fn_lancamento_pago_e_imutavel() from public, anon, authenticated;

drop trigger if exists trg_financial_entries_imutavel on public.financial_entries;
create trigger trg_financial_entries_imutavel
  before update on public.financial_entries
  for each row execute function public.fn_lancamento_pago_e_imutavel();

-- ─── (5) o vínculo é da MESMA organização, e a recorrência herda ────────────────
-- A FK só exige que o contato/negócio EXISTA; a RLS de escrita confere a empresa
-- da LINHA, não a do contato apontado (o mesmo buraco do #4845 com a conta).
-- SECURITY INVOKER de propósito: com a sessão de quem grava, a RLS de contacts e
-- crm_leads já é a cerca — não se vincula o que não se enxerga. O cron da
-- recorrência usa a service role e enxerga o que precisa.
create or replace function public.fn_lancamento_vinculo_da_organizacao()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_contato uuid;
begin
  -- A recorrência herda o negócio do molde (só na criação, e só quando quem
  -- gravou não disse outro).
  if tg_op = 'INSERT' and new.recurring_entry_id is not null and new.crm_lead_id is null then
    select r.crm_lead_id into new.crm_lead_id
      from public.recurring_entries r
     where r.id = new.recurring_entry_id
       and r.organization_id = new.organization_id;
  end if;

  if new.crm_lead_id is not null
     and (tg_op = 'INSERT' or new.crm_lead_id is distinct from old.crm_lead_id) then
    select l.contact_id into v_contato
      from public.crm_leads l
     where l.id = new.crm_lead_id
       and l.organization_id = new.organization_id;
    if not found then
      raise exception 'negocio_de_outra_organizacao'
        using errcode = '23503',
              hint = 'O negócio informado não existe nesta organização.';
    end if;
    -- O contato do negócio, quando quem gravou não disse qual.
    if tg_op = 'INSERT' and new.contact_id is null then
      new.contact_id := v_contato;
    end if;
  end if;

  if new.contact_id is not null
     and (tg_op = 'INSERT' or new.contact_id is distinct from old.contact_id) then
    perform 1
       from public.contacts c
      where c.id = new.contact_id
        and c.organization_id = new.organization_id;
    if not found then
      raise exception 'contato_de_outra_organizacao'
        using errcode = '23503',
              hint = 'O contato informado não existe nesta organização.';
    end if;
  end if;

  return new;
end $$;

revoke execute on function public.fn_lancamento_vinculo_da_organizacao() from public, anon, authenticated;

comment on function public.fn_lancamento_vinculo_da_organizacao() is
  'Trigger BEFORE INSERT/UPDATE OF contact_id, crm_lead_id em financial_entries: herda crm_lead_id do molde recorrente e contact_id do negócio; recusa (23503) contato ou negócio de outra organização. SECURITY INVOKER. Migration 9850.';

drop trigger if exists trg_financial_entries_vinculo on public.financial_entries;
create trigger trg_financial_entries_vinculo
  before insert or update of contact_id, crm_lead_id on public.financial_entries
  for each row execute function public.fn_lancamento_vinculo_da_organizacao();
