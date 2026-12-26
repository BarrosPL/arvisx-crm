-- manifest: **Um lançamento só se estorna uma vez — agora pelo banco.** Índice único parcial `financial_entries_um_estorno_por_lancamento_uidx` em `financial_entries (reverses_entry_id) where reverses_entry_id is not null`. Fecha a corrida que `lib/financeiro/estorno.ts` declarava como limite conhecido: dois estornos simultâneos do mesmo lançamento passavam os dois pela leitura de "já estornado" e nasciam dois contra-lançamentos (o saldo mentia para baixo). Deduplica ANTES: fica ligado o estorno mais antigo; os repetidos perdem o vínculo e ganham na descrição a marca "[estorno repetido, desvinculado pela migration 9853]" — nenhum é apagado (lançamento pago é história e a correção do saldo é decisão humana). O estorno da comanda (`fn_estornar_comanda`) já produzia no máximo um por entrada (trava `for update` na comanda), então não muda. A rota/ferramenta trata o 23505 como "já estornado". Espelho no fim do apêndice do `supabase/baseline.sql`. Prova em `tests/invariants/financeiro-um-estorno-por-lancamento.test.ts`.
--
-- ─── Por que o índice e não só a leitura ────────────────────────────────────────
--
-- A conferência "já existe estorno para esta linha?" é leitura antes da escrita:
-- duas requisições ao mesmo tempo leem "não" e escrevem as duas. A chave de
-- idempotência do MCP fecha só a repetição do MESMO pedido; a tela, outro agente
-- ou um segundo token passavam. O índice fecha a corrida no único lugar que vê as
-- duas escritas.
--
-- ─── Por que desvincular e não apagar a repetida ────────────────────────────────
--
-- O contra-lançamento repetido está pago e já pode ter entrado num extrato ou num
-- relatório. Apagá-lo reescreveria a história sem rastro. `reverses_entry_id` não
-- é coberto pelo trigger de imutabilidade (`fn_lancamento_pago_e_imutavel`), então
-- o UPDATE que solta o vínculo passa; a descrição ganha a marca para quem cuida do
-- caixa achar a linha e decidir (lançar o acerto ou deixar).
--
-- Idempotente: com o índice criado nenhuma repetição volta a existir, então a
-- reaplicação não encontra o que deduplicar; `create unique index if not exists`.

-- ─── (1) deduplicar ─────────────────────────────────────────────────────────────
with repetidos as (
  select id,
         row_number() over (
           partition by reverses_entry_id
           order by created_at, id
         ) as n
    from public.financial_entries
   where reverses_entry_id is not null
)
update public.financial_entries f
   set reverses_entry_id = null,
       description = left(
         '[estorno repetido, desvinculado pela migration 9853] ' || coalesce(f.description, ''),
         300
       )
  from repetidos r
 where f.id = r.id
   and r.n > 1;

-- ─── (2) a trava ────────────────────────────────────────────────────────────────
create unique index if not exists financial_entries_um_estorno_por_lancamento_uidx
  on public.financial_entries (reverses_entry_id)
  where reverses_entry_id is not null;

comment on index public.financial_entries_um_estorno_por_lancamento_uidx is
  'Um lançamento tem no máximo um contra-lançamento. Fecha a corrida de dois estornos simultâneos (a leitura de "já estornado" não fecha). Migration 9853.';
