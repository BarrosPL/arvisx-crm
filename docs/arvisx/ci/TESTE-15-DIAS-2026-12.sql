-- TESTE GRÁTIS DE 15 DIAS — script para o Lucas rodar À MÃO, junto com o deploy
-- do PR que troca o texto da página para "15 dias de teste grátis".
--
-- NÃO é migration e não entra no baseline: mexe em dado desta instalação (os
-- planos que a ArvisX vende), e não em schema. Decisão do dono em 22/12/2026:
-- teste de 15 dias, sem cartão e sem garantia de reembolso.
--
-- O que faz: põe `trial_dias = 15` nos planos não arquivados que o cliente vê
-- (oferecidos na vitrine) e no plano padrão do cadastro, desde que já tenham
-- teste (plano com `trial_dias = 0` cobra na entrada e continua assim).
-- O que NÃO faz: não toca em `cobranca_assinaturas`. Quem JÁ está em teste fica
-- com o `trial_ate` que ganhou ao criar a conta (7 dias). Os 15 dias valem para
-- contas criadas depois deste script: o gatilho `fn_trial_na_criacao_da_org`
-- lê `trial_dias` do plano no momento em que a empresa nasce.
-- Não muda preço, limite, moeda, textos nem vitrine.
--
-- Idempotente: rodar de novo não muda nada.
-- Como rodar:  psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f docs/arvisx/ci/TESTE-15-DIAS-2026-12.sql

-- ── ANTES ────────────────────────────────────────────────────────────────────
select nome, trial_dias, oferecido_ao_cliente, padrao_no_cadastro
  from public.cobranca_planos
 where arquivado_em is null
 order by preco_cents;

-- ── TROCAR ───────────────────────────────────────────────────────────────────
update public.cobranca_planos
   set trial_dias = 15
 where arquivado_em is null
   and (oferecido_ao_cliente or padrao_no_cadastro)
   and trial_dias > 0
   and trial_dias <> 15;

-- ── CONFERIR ─────────────────────────────────────────────────────────────────
-- Esperado: Start, Growth e Scale (e o padrão do cadastro, se for outro) com 15.
select nome, trial_dias, oferecido_ao_cliente, padrao_no_cadastro
  from public.cobranca_planos
 where arquivado_em is null
 order by preco_cents;
