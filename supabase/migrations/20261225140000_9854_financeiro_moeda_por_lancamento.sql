-- manifest: **O lançamento financeiro escolhe a moeda, e ganha parcela "n de m" e a referência de origem.** `financial_entries.currency` e `financial_accounts.currency` passam a ter CHECK de código ISO-4217 (`^[A-Z]{3}$`, auto-cura antes: maiúsculas e, o que não for código, a moeda da organização). `financial_entries` recebe `installment_number` e `installment_count` (os dois juntos ou nenhum, 1 ≤ n ≤ m ≤ 600) e `source_ref` (o id do lançamento no sistema de origem — XFIN, Asaas —, até 200 caracteres, único por organização: a mesma importação não entra duas vezes). `fn_lancamento_pago_e_imutavel` passa a travar também a MOEDA depois de pago (agora que a moeda é escolhida por lançamento, trocá-la seria reescrever o valor). ADITIVA: nenhuma linha válida muda de valor. Espelho no apêndice do `supabase/baseline.sql`, antes da VARREDURA anon. Prova em `tests/invariants/financeiro-moeda-por-lancamento.test.ts`.
--
-- ─── Por que a moeda deixa de ser só "a da organização" ─────────────────────────
--
-- Decisão do dono do produto (25/12/2026): a mesma empresa recebe em reais e em
-- euros (escritório no Brasil com clientes em Portugal). A linha de dinheiro já
-- carregava a própria unidade (`currency`, #3379) e o relatório já separava por
-- moeda (0444, 9675); faltava a ESCRITA aceitar outra moeda. A regra mora no
-- servidor (`lib/financeiro/lancamentos.ts`): o lançamento nasce na moeda da
-- CONTA, e a conta nasce na moeda que quem a cadastrou escolheu (padrão: a da
-- organização). Assim o saldo de uma conta nunca mistura moedas.
--
-- ─── Por que o CHECK de ISO agora ───────────────────────────────────────────────
--
-- Enquanto a moeda vinha só de `organizations.currency` (que já tem
-- `organizations_currency_iso`), a forma estava garantida pela origem. Com a
-- moeda vindo do pedido, a coluna precisa da própria cerca: `char_length = 3`
-- aceitaria `eur` e `R$ ` — e `eur` e `EUR` seriam dois baldes no relatório.
--
-- ─── Por que `source_ref` e não reaproveitar `external_ref` ─────────────────────
--
-- `external_ref` (9850) é a referência do PAGAMENTO, gravada na baixa e travada
-- depois de pago. A referência de ORIGEM é outra coisa: o id do título no
-- sistema de onde ele veio, conhecido na criação, antes de qualquer pagamento.
-- Guardar as duas no mesmo campo faria a baixa por outro provedor apagar a
-- origem — e com ela a trava contra importar o mesmo título duas vezes.
--
-- Idempotente: `add column if not exists`, `drop constraint if exists` + `add`,
-- índice `if not exists`, `create or replace function`, `drop trigger if exists`.

-- ─── (1) a moeda tem forma de código ISO-4217 ───────────────────────────────────
-- Auto-cura ANTES das constraints: minúsculas sobem; o que não for código vira a
-- moeda da organização (ou BRL, o default da coluna). Em banco novo nada casa.
update public.financial_accounts
   set currency = upper(currency)
 where currency is distinct from upper(currency);

update public.financial_accounts a
   set currency = coalesce((select o.currency from public.organizations o where o.id = a.organization_id), 'BRL')
 where a.currency !~ '^[A-Z]{3}$';

alter table public.financial_accounts
  drop constraint if exists financial_accounts_currency_iso,
  add constraint financial_accounts_currency_iso check (currency ~ '^[A-Z]{3}$');

-- `financial_entries` tem o gatilho de imutabilidade: a forma de uma linha PAGA
-- não muda por ele (a 9854 só passa a travar a moeda na seção 3, depois desta).
update public.financial_entries
   set currency = upper(currency)
 where currency is distinct from upper(currency);

update public.financial_entries e
   set currency = coalesce((select o.currency from public.organizations o where o.id = e.organization_id), 'BRL')
 where e.currency !~ '^[A-Z]{3}$';

alter table public.financial_entries
  drop constraint if exists financial_entries_currency_iso,
  add constraint financial_entries_currency_iso check (currency ~ '^[A-Z]{3}$');

-- ─── (2) parcela "n de m" e a referência de origem ──────────────────────────────
alter table public.financial_entries
  add column if not exists installment_number integer,
  add column if not exists installment_count integer,
  add column if not exists source_ref text;

comment on column public.financial_entries.installment_number is
  'A parcela deste lançamento (o "n" de "n de m"). Nullable; anda junto com installment_count. Migration 9854.';
comment on column public.financial_entries.installment_count is
  'Quantas parcelas o título tem (o "m" de "n de m"). Nullable; anda junto com installment_number. Migration 9854.';
comment on column public.financial_entries.source_ref is
  'O id do lançamento no sistema de origem (XFIN, Asaas...), gravado na criação. Único por organização: a mesma importação não entra duas vezes. Não é a referência do pagamento (external_ref). Migration 9854.';

-- Auto-cura (colunas novas: em banco nenhum há valor fora da regra, mas a
-- reaplicação não pode tropeçar).
update public.financial_entries
   set installment_number = null, installment_count = null
 where (installment_number is null) <> (installment_count is null)
    or installment_number < 1
    or installment_count > 600
    or installment_number > installment_count;

alter table public.financial_entries
  drop constraint if exists financial_entries_parcela_n_de_m,
  add constraint financial_entries_parcela_n_de_m check (
    (installment_number is null and installment_count is null)
    or (installment_number is not null and installment_count is not null
        and installment_number between 1 and installment_count and installment_count <= 600)
  );

alter table public.financial_entries
  drop constraint if exists financial_entries_source_ref_tamanho,
  add constraint financial_entries_source_ref_tamanho check (
    source_ref is null or char_length(source_ref) between 1 and 200
  );

create unique index if not exists financial_entries_source_ref_uidx
  on public.financial_entries (organization_id, source_ref)
  where source_ref is not null;

-- ─── (3) pago é imutável — agora também a moeda ─────────────────────────────────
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
    -- 9854: a moeda é escolhida por lançamento. Trocar EUR por BRL num
    -- lançamento pago mudaria o valor sem mudar o número.
    or new.currency          is distinct from old.currency
  ) then
    -- Não é capricho: um lançamento pago já foi conciliado com extrato. Mudá-lo
    -- faz o relatório de ontem contar outra história hoje, sem deixar rastro.
    -- O caminho certo é o contra-lançamento.
    raise exception 'lancamento_pago_imutavel'
      using errcode = '42501',
            hint = 'Um lançamento já pago não muda de valor, moeda, conta, direção, data, provedor, referência ou comprovante. Estorne com um contra-lançamento.';
  end if;
  return new;
end $$;

revoke execute on function public.fn_lancamento_pago_e_imutavel() from public, anon, authenticated;

drop trigger if exists trg_financial_entries_imutavel on public.financial_entries;
create trigger trg_financial_entries_imutavel
  before update on public.financial_entries
  for each row execute function public.fn_lancamento_pago_e_imutavel();
