-- manifest: **O lançamento que nasce da comanda herda o cliente e o negócio.** `fn_lancamento_vinculo_da_organizacao` (o BEFORE INSERT/UPDATE da 9850 em `financial_entries`) passa a preencher, no INSERT de linha com `sale_id`, o `contact_id` com o cliente da comanda (`sales.contact_id`) e o `crm_lead_id` com o negócio que abriu a comanda no ganho (`crm_lead_links`, `target_kind = 'order'`, `link_kind = 'comanda_no_ganho'`) — só quando quem gravou não disse outro. Vale para a finalização (`fn_finalizar_comanda`, chamada pela rota e pelo faturar-lote) e para o estorno (`fn_estornar_comanda`). Os lançamentos de comanda que já existem ganham o vínculo que faltava (só preenche nulo; nenhum valor, conta ou data muda). Prova em `tests/invariants/financeiro-contato-negocio-prova.test.ts`.
--
-- ─── Por que no banco, e não na rota ───────────────────────────────────────────
--
-- A 9850 deu ao lançamento `contact_id` e `crm_lead_id`, e a ficha do contato e a
-- do negócio passaram a mostrar o bloco "Financeiro". Mas o lançamento de comanda
-- nasce DENTRO de `fn_finalizar_comanda` (SECURITY DEFINER), que tem dois chamadores
-- (`comandas/[id]/finalizar` e `faturar-lote`) e é executável por `authenticated`
-- pelo PostgREST. Gravar o vínculo numa rota deixaria as outras portas soltas — e
-- o estorno, que nasce em outra função, também. O trigger da 9850 já é o lugar
-- onde o lançamento herda o vínculo (o negócio do molde recorrente, o contato do
-- negócio); a comanda é mais uma origem da mesma herança.
--
-- Achado no teste da conta modelo (24/12/2026): o ganho abriu a comanda #0001 da
-- Carla, a comanda foi finalizada com Pix, e a ficha dela dizia "Nenhum
-- lançamento ligado".
--
-- ─── O que não muda ─────────────────────────────────────────────────────────────
--
-- A conferência de organização da 9850 continua valendo para o que foi herdado:
-- o negócio é relido em `crm_leads` com a organização da linha e o contato em
-- `contacts`. A comanda é lida com a organização da linha (a FK de `sales.contact_id`
-- não garante a empresa; `fn_finalizar_comanda` já recusa contato de outra
-- organização desde a 9413). Só INSERT herda: um UPDATE nunca troca o vínculo.
--
-- Idempotente: `create or replace function`; o preenchimento só toca linha com
-- `sale_id` e vínculo nulo, e a segunda passada não encontra nada.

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

  -- 9852: o lançamento da COMANDA herda o cliente da comanda e o negócio que a
  -- abriu no ganho (só na criação, e só o que quem gravou não disse).
  if tg_op = 'INSERT' and new.sale_id is not null then
    if new.contact_id is null then
      select s.contact_id into new.contact_id
        from public.sales s
       where s.id = new.sale_id
         and s.organization_id = new.organization_id;
    end if;
    if new.crm_lead_id is null then
      select l.lead_id into new.crm_lead_id
        from public.crm_lead_links l
       where l.organization_id = new.organization_id
         and l.target_kind = 'order'
         and l.link_kind = 'comanda_no_ganho'
         and l.target_id = new.sale_id
       order by l.created_at, l.id
       limit 1;
    end if;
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
  'Trigger BEFORE INSERT/UPDATE OF contact_id, crm_lead_id em financial_entries: herda crm_lead_id do molde recorrente; no lançamento de comanda, contact_id da comanda e crm_lead_id do negócio que a abriu no ganho (9852); contact_id do negócio; recusa (23503) contato ou negócio de outra organização. SECURITY INVOKER. Migrations 9850 e 9852.';

-- O que já existe: lançamentos de comanda sem o vínculo ganham o que a comanda
-- sabe. Só preenche nulo; contato/negócio que não é da organização fica de fora.
-- `sales` é tabela de MÓDULO (ADR-0002): sem o financeiro instalado ela não
-- existe, e não há lançamento de comanda a preencher. O `if` vem antes da
-- leitura: plpgsql só resolve a tabela ao executar o comando.
do $$
begin
  if to_regclass('public.sales') is null then
    return;
  end if;
  update public.financial_entries f
     set contact_id = coalesce(f.contact_id, s.contact_id),
         crm_lead_id = coalesce(
           f.crm_lead_id,
           (select l.lead_id
              from public.crm_lead_links l
              join public.crm_leads cl on cl.id = l.lead_id and cl.organization_id = l.organization_id
             where l.organization_id = f.organization_id
               and l.target_kind = 'order'
               and l.link_kind = 'comanda_no_ganho'
               and l.target_id = f.sale_id
             order by l.created_at, l.id
             limit 1)
         )
    from public.sales s
   where s.id = f.sale_id
     and s.organization_id = f.organization_id
     and (f.contact_id is null or f.crm_lead_id is null)
     and (s.contact_id is null or exists (
           select 1 from public.contacts c
            where c.id = s.contact_id and c.organization_id = f.organization_id));
end $$;
