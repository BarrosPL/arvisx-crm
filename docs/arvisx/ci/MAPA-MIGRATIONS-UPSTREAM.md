# Migrations do upstream (DeskcommCRM) no ArvisX: faixas, renumeração e mapa

Atualizado em 26/12/2026, na sincronização com o Deskcomm 1.146 a 1.177 (blocos A, B e C).

## Como a produção aplica migration

- O deploy do ArvisX (`deploy/arvisx/crm/init.sh`) **não lê** `supabase/migrations/`. Ele aplica,
  na ordem, só os nomes de `deploy/arvisx/crm/migracoes-pos-baseline.txt`, uma vez cada, e grava o
  nome em `public.arvisx_migracoes_aplicadas`.
- Instalação nova aplica o `supabase/baseline.sql` inteiro; o `test:db` do CI também parte dele.
- Por isso toda migration nova (nossa ou do upstream) entra na lista **e** tem espelho no baseline,
  e a **última definição** de cada função tem de ser a mesma nos dois caminhos.

## Faixas de número

| Faixa | De quem | Observação |
|---|---|---|
| 0001–97xx | upstream | o Deskcomm numera em sequência; em 25/12/2026 estava na 9809 |
| 9800–9861 | ArvisX | nossas até 26/12/2026; todas aplicadas (ou em PR) — **não renumerar** |
| **9900–9999** | **ArvisX, daqui em diante** | toda migration nova nossa usa a próxima livre desta faixa |
| 9870–9899 | upstream renumerado | migration do upstream cujo número colide com uma nossa |

O upstream cria ~60 migrations por semana. Ele vai entrar na faixa 98xx (já está) e chegar à 99xx
em poucas semanas. A regra abaixo resolve cada colisão na hora da sincronização.

## Regra para cada sincronização

1. Liste as migrations novas do upstream: `git diff --name-only --diff-filter=A <base> <tag> -- supabase/migrations`.
2. **Número que colide com uma nossa** (o teste `tests/unit/manifest-x-migrations.test.ts` reprova
   número repetido): renomeie o arquivo do upstream para o próximo número livre da faixa 9870–9899
   (esgotada, abra outra faixa livre e anote aqui), **mantendo o carimbo de tempo** (a ordem de
   execução vem do carimbo). Atualize as referências ao nome antigo em testes e no baseline, e
   registre a linha na tabela do mapa abaixo.
3. **Carimbo de tempo repetido**: some +1 s no do upstream (como em 09/12: 9313, 9332, 9343, 9434).
4. Acrescente as novas a `migracoes-pos-baseline.txt` em ordem de nome.
5. Rode `python sobrepoe.py <base> <tag>` (script do relato da sincronização; procura `create function`
   e `create policy` das nossas 98xx/99xx que o upstream redefine). Para cada função redefinida,
   uma migration nossa de **reconciliação** (faixa 99xx, carimbo depois da última do upstream) junta as
   duas versões, e o baseline ganha o espelho antes da VARREDURA anon.
6. CHECK de provider/canal que o upstream recria tem de manter os valores nossos (ex.: `meta_social`
   em `channel_sessions_provider_check` e `channel_sessions_provider_ref_check`). Sem isso o `init.sh`
   para na migration em produção (já aconteceu com a 9342 e a 9471).

## Mapa: número original do upstream → número no ArvisX

| Upstream (arquivo original) | Versão | ArvisX (arquivo) | Motivo |
|---|---|---|---|
| (preenchido no bloco C) | | | |

## Migrations do ArvisX criadas pela sincronização

| Arquivo | O que faz |
|---|---|
| `20261226120000_9900_reconciliacao_deskcomm_1160.sql` | junta 9711+9825 (`fn_gasto_de_ia_do_mes`, `fn_update_budget_consumption`), 9735+9844 (`fn_publish_ai_agent_version`), 9765+9846 (`fn_inbox_contagens`); recoloca a régua do setor da 9839 nas policies que a 9750 reescreve |

## Migrations do upstream alteradas ao entrar

| Arquivo | Alteração |
|---|---|
| `20261216013721_9732_canal_de_sms.sql` | `meta_social` mantido nos dois CHECKs de `channel_sessions` |
