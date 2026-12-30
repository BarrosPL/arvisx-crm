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
   número repetido): renomeie o arquivo do upstream para o próximo número livre da faixa 9870–9899 (próximo livre: 9885)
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
| `20261224180000_9802_indicacao_repasses.sql` | deskcomm/main bccfc29e8d (depois da 1.177.0) | `20261224180001_9870_indicacao_repasses.sql` | o número colide com uma migration nossa da faixa 9802-9809; o carimbo colidia com a nossa 9852 (20261224180000) e ganhou +1 s (regra 3) |
| `20261224150000_9803_memoria_lida_pela_gestao.sql` | deskcomm/main bccfc29e8d (depois da 1.177.0) | `20261224150000_9871_memoria_lida_pela_gestao.sql` | o número colide com uma migration nossa da faixa 9802-9809 |
| `20261224160000_9804_contato_pessoal_da_pessoa_do_cadastro.sql` | deskcomm/main bccfc29e8d (depois da 1.177.0) | `20261224160000_9872_contato_pessoal_da_pessoa_do_cadastro.sql` | o número colide com uma migration nossa da faixa 9802-9809 |
| `20261224170000_9805_proposta_segue_o_negocio.sql` | deskcomm/main bccfc29e8d (depois da 1.177.0) | `20261224170000_9873_proposta_segue_o_negocio.sql` | o número colide com uma migration nossa da faixa 9802-9809 |
| `20261224163500_9806_contagens_do_inbox_sem_jit.sql` | deskcomm/main bccfc29e8d (depois da 1.177.0) | `20261224163500_9874_contagens_do_inbox_sem_jit.sql` | o número colide com uma migration nossa da faixa 9802-9809 |
| `20261225100000_9807_faturacao_do_negocio.sql` | deskcomm/main bccfc29e8d (depois da 1.177.0) | `20261225100001_9875_faturacao_do_negocio.sql` | o número colide com uma migration nossa da faixa 9802-9809; o carimbo colidia com a nossa 9856 (20261225100000) e ganhou +1 s (regra 3) |
| `20261225100100_9808_faturacao_do_negocio_na_anonimizacao.sql` | deskcomm/main bccfc29e8d (depois da 1.177.0) | `20261225100100_9876_faturacao_do_negocio_na_anonimizacao.sql` | o número colide com uma migration nossa da faixa 9802-9809 |
| `20261225100200_9809_faturacao_acompanha_a_troca_de_funil.sql` | deskcomm/main bccfc29e8d (depois da 1.177.0) | `20261225100200_9877_faturacao_acompanha_a_troca_de_funil.sql` | o número colide com uma migration nossa da faixa 9802-9809 |
| `20261228230000_9800_lembrete_da_agenda_por_email.sql` | DeskcommCRM 1.178.0 a 1.180.0 | `20261228230000_9878_lembrete_da_agenda_por_email.sql` | o número colide com a nossa 9800 |
| `20261229050000_9830_uso_das_capacidades_conta_o_atendimento_real.sql` | DeskcommCRM 1.178.0 a 1.180.0 | `20261229050000_9879_uso_das_capacidades_conta_o_atendimento_real.sql` | o número colide com a nossa 9830 |
| `20261229162655_9837_cobranca_na_conversa.sql` | DeskcommCRM 1.178.0 a 1.180.0 | `20261229162655_9880_cobranca_na_conversa.sql` | o número colide com a nossa 9837 |
| `20261229162710_9838_cobranca_depois.sql` | DeskcommCRM 1.178.0 a 1.180.0 | `20261229162710_9881_cobranca_depois.sql` | o número colide com a nossa 9838 |
| `20261229162725_9839_a_ia_cobra.sql` | DeskcommCRM 1.178.0 a 1.180.0 | `20261229162725_9882_a_ia_cobra.sql` | o número colide com a nossa 9839 |
| `20261229175231_9841_lembrete_e_followup_da_cobranca.sql` | DeskcommCRM 1.178.0 a 1.180.0 | `20261229175231_9883_lembrete_e_followup_da_cobranca.sql` | o número colide com a nossa 9841 |
| `20261229170000_9842_trabalhadores_base.sql` | DeskcommCRM 1.178.0 a 1.180.0 | `20261229170000_9884_trabalhadores_base.sql` | o número colide com a nossa 9842 |

## Migrations do ArvisX criadas pela sincronização

| Arquivo | O que faz |
|---|---|
| `20261226120000_9900_reconciliacao_deskcomm_1160.sql` | junta 9711+9825 (`fn_gasto_de_ia_do_mes`, `fn_update_budget_consumption`), 9735+9844 (`fn_publish_ai_agent_version`), 9765+9846 (`fn_inbox_contagens`); recoloca a régua do setor da 9839 nas policies que a 9750 reescreve |
| `20261226150000_9901_devolver_do_setor_sobre_a_9793.sql` | junta 9793 (upstream: a conversa sem dono só para conversa nova/setor/participante; contato pessoal só de quem marcou) + 9837/9838 (devolver ao automático a conversa vista pelo SETOR) em `fn_conversation_assign` |

## Migrations do upstream alteradas ao entrar

| Arquivo | Alteração |
|---|---|
| `20261216013721_9732_canal_de_sms.sql` | `meta_social` mantido nos dois CHECKs de `channel_sessions` |
| as 8 renumeradas (9870-9877) | quando o cabeçalho começava pelo número, a primeira linha diz o novo e o original (`-- 9874 (upstream 9806)`) |
| `20261229162655_9880_cobranca_na_conversa.sql` | `mensagem_sem_atendente` (nossa 9847) mantido no CHECK `agent_inbox_items_kind_check`, que a migration recria |
| as 7 renumeradas (9878-9884) | as referências ao número antigo, nelas e no baseline, passaram ao novo |
