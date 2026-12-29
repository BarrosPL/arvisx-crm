# Módulo Financeiro — Fase 1 — Plano de implementação

> **Para quem executa:** siga tarefa por tarefa. Passos com checkbox (`- [ ]`).

**Objetivo:** levar ao código as telas do Financeiro aprovadas pelo Lucas em 30/12/2026 (fase 1):
um item "Financeiro" no menu, sete telas com endereço próprio e abas internas, saldo por conta,
A receber e A pagar separados com totais do servidor, e o cadastro de Fornecedores.

**Arquitetura:** dois PRs empilhados. **PR 1 (servidor):** uma migration (fornecedores +
`financial_entries.supplier_id` + duas leituras SQL: saldo por conta e totais da seleção), as
regras em `lib/financeiro`, a REST (`/api/v1/financeiro/...`) e o MCP chamando as mesmas
funções. **PR 2 (telas):** `app/app/financeiro/**`, a faixa de abas (computador) e o seletor
(celular), o item único no menu, os redirects dos endereços antigos e os testes.

**Stack:** Next.js 16 App Router, React 19, TanStack Query, Supabase (Postgres + RLS), Zod, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-modulo-financeiro-design.md` (branch
`docs/modulo-financeiro`, PR #137), análise `2026-12-29-modulo-financeiro-analise.md`, protótipo
`docs/arvisx/prototipo/financeiro/index.html`.

## Restrições globais

- Tela aprovada vai IGUAL ao protótipo: lugar, ordem e texto. Desvio só registrado no PR.
- Fase 1 reorganiza: nada some. `/app/faturamento` → `/app/financeiro/a-receber` (preserva a query);
  `/app/settings/tenant/financeiro` → `/app/financeiro/ajustes/contas` (preserva a query).
- Totais sempre do servidor, por moeda; moedas nunca se somam.
- Criar/editar em modal pequeno; cada sub-tela com endereço; skeleton ao carregar; spinner no botão.
- Celular: paridade total, nada sai da tela, botões de 44 px.
- Todo texto por `t()` com chave nos dicionários (pt, en, es).
- Planos não mudam: as páginas novas herdam a trava por `PAGINAS_COM_DESTINO`.
- Migration com o próximo número livre (`pnpm checar:colisao-de-migration`), idempotente,
  `-- manifest:`, apêndice no `supabase/baseline.sql`, funções com `revoke ... from public, anon`.

## Pontos de atenção (não cobertos pelos testes de cada tarefa)

1. Empresa com duas moedas: cada total mostra a moeda da empresa e as outras como "+ valor" — nunca somadas.
2. Fornecedor/plano de outra empresa no corpo: recusa 422 com nome (trigger no banco + conferência na regra).
3. Fornecedor em lançamento de ENTRADA: recusado (CHECK `supplier_id is null or direction = 'out'`).
4. Link antigo com `?situacao=vencidos&contact_id=…`: chega em A receber já filtrado.
5. Plano sem Faturamento mas com Vendas: o item "Financeiro" aparece e leva à primeira aba permitida.

---

## PR 1 — servidor

### Tarefa 1: migration `financeiro_fornecedores_e_saldos`

**Arquivos:** `supabase/migrations/<ts>_<NNNN>_financeiro_fornecedores_e_saldos.sql`, apêndice em `supabase/baseline.sql`.

- Tabela `financial_suppliers` (`id`, `organization_id` cascade, `name` 2..120, `document` ≤ 40,
  `email` ≤ 200, `phone` ≤ 40, `default_account_plan_id` → `account_plans` on delete set null,
  `notes` ≤ 500, `is_active`, `created_at`, `updated_at`); único `(organization_id, lower(name)) where is_active`.
  `is_active` (não `active`) para o catálogo genérico (`/api/v1/financeiro/catalogo/[tipo]`) servir igual às outras quatro.
- RLS igual a `account_plans` depois da 9615/9617: `_read` (select: org ou admin de plataforma),
  `_insert`/`_write`/`_delete` com `fn_role_at_least(organization_id, 'manager')`.
- Trigger `fn_fornecedor_categoria_da_organizacao`: categoria padrão da mesma empresa e de SAÍDA.
- `financial_entries.supplier_id` → `financial_suppliers` on delete restrict + índice + CHECK só em saída
  + trigger `fn_lancamento_fornecedor_da_organizacao` (fornecedor da mesma empresa).
- `fn_financeiro_saldo_das_contas(p_org uuid)` → conta, tipo, moeda, saldo inicial, entradas pagas, saídas pagas, saldo.
- `fn_financeiro_totais_da_selecao(p_org, p_hoje, p_direction, p_de, p_ate, p_contact, p_lead, p_account, p_supplier, p_currency)`
  → por moeda: `aberto_qtd/cents` (pendentes, vencidos inclusos), `vencido_qtd/cents`, `pago_qtd/cents`.
- As duas: `language sql stable security invoker`; `revoke execute ... from public, anon`; grant a `authenticated, service_role`.
- Prova: `pnpm test:db` (CI) com `tests/invariants/financeiro-fornecedores.test.ts` (isolamento entre duas empresas, CHECK de saída, saldo derivado).

### Tarefa 2: regra em `lib/financeiro`

- `lib/financeiro/catalogo.ts`: entidade `fornecedores` → `financial_suppliers` com `fornecedorSchema`.
- `lib/financeiro/lancamentos.ts`: `supplier_id` em `criarLancamentoSchema` (recusa em entrada),
  `COLUNAS_DO_LANCAMENTO` com `supplier_id`, filtro `direction`, `account_id`, `supplier_id`.
- `lib/financeiro/saldos.ts`: `saldoDasContas(supabase, orgId)` e `totaisDaSelecao(supabase, orgId, filtro)`.
- Testes unitários: `lib/financeiro/saldos.test.ts`, extensão de `lib/financeiro/catalogo.test.ts`.

### Tarefa 3: REST e MCP

- `GET /api/v1/financeiro/lancamentos` aceita `direction`, `account_id`, `supplier_id`.
- `GET /api/v1/financeiro/lancamentos/totais` (filtro igual + `vence_em_dias`), `GET /api/v1/financeiro/contas/saldos`.
- MCP: `financeiro_listar_lancamentos` ganha `conta`, `fornecedor`; `financeiro_lancar` ganha `supplier_id`;
  `financeiro_contas_e_categorias` devolve `fornecedores`; `financeiro_resumo` devolve `saldo_das_contas`.
- `lib/cobranca/rotas-do-plano.ts`: as duas rotas novas herdam `/app/faturamento`.

## PR 2 — telas

### Tarefa 4: casca do Financeiro
- `components/financeiro/NavegacaoDoFinanceiro.tsx` (faixa de abas lg+ e seletor do celular com folha),
  `lib/financeiro/telas.ts` (as sete telas, rótulos, ícones, destino do catálogo que decide cada uma).
- `app/app/financeiro/layout.tsx`; `/app/vendas` e `/app/honorarios` usam a mesma navegação.
- Menu: um item "Financeiro" em "Vendas e CRM" depois de Comandas (`decidePorQualquer`), saem de Análise
  Faturamento, Vendas e Honorários; `PAGINAS_COM_DESTINO` para `/app/financeiro` e `/app/financeiro/ajustes`.

### Tarefa 5: Visão geral, A receber, A pagar
### Tarefa 6: Relatórios › Resumo do período (o painel do Faturamento de hoje, movido)
### Tarefa 7: Ajustes (seis sub-páginas, modais) e Fornecedores
### Tarefa 8: redirects, links internos (bloco Financeiro do contato/negócio, curso), testes unit/e2e, docs/architecture, `.changes/`
