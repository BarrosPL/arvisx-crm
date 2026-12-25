---
impacto: capacidade_nova
secao: adicionado
titulo: Financeiro em mais de uma moeda na mesma empresa, parcela "n de m" e correção de pendentes
---

A mesma empresa passa a lançar em reais e em euros (ou outra moeda ISO-4217 com centavos). Em Configurações › Financeiro, cada conta nova escolhe a sua moeda (padrão: a da empresa), e ela não muda depois de criada. O lançamento nasce na moeda da conta escolhida: um banco em euro lança em euro. Na tela Faturamento, com mais de uma moeda, o valor do lançamento novo é lido na moeda da conta, a conta mostra a moeda ao lado do nome e a lista ganha o filtro "Moeda". Os totais e o relatório continuam separados por moeda, nunca somados, e o estorno sai na moeda do original.

Pela API (`POST /api/v1/financeiro/lancamentos`) e pelo MCP (`financeiro_lancar`), o lançamento aceita `currency` (tem de ser a da conta), parcela `installment_number` de `installment_count`, a referência de origem `source_ref` (o id no sistema de onde veio; a mesma referência não entra duas vezes na empresa) e, quando já nasce pago, `paid_on` com a data do pagamento e a prova do pagamento. A baixa aceita `paid_on` para pagamento de dia passado (nunca futuro). O `PATCH` sem `pay` corrige o vencimento e a descrição de um lançamento pendente, e a listagem filtra por `currency`. Duas ferramentas novas no MCP: `financeiro_editar_pendente` e `financeiro_cancelar` (pendente lançado à mão; o registro de auditoria guarda o motivo). Pago continua imutável, agora também na moeda.

Migration 9853, aditiva: a moeda de contas e lançamentos ganha a forma de código ISO (o que estiver minúsculo sobe para maiúsculas), e os lançamentos ganham as colunas da parcela e da origem. Nada a fazer na atualização.
