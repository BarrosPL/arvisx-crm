---
impacto: capacidade_nova
secao: adicionado
titulo: Financeiro ganha cadastro de fornecedores, saldo por conta e totais de A receber e A pagar
---

O Financeiro passa a ter um cadastro próprio de fornecedores: para quem a empresa paga
(aluguel, contador, distribuidora), separado dos contatos do CRM. Cada fornecedor pode ter
CPF, CNPJ ou NIF, e-mail, telefone, observação e uma categoria padrão de saída, que já vem
escolhida no novo a pagar. Fornecedor não se apaga: desativa-se.

Duas leituras novas, pela API e pelos agentes: o saldo atual de cada conta (saldo inicial
mais o que entrou menos o que saiu, na moeda da conta) e os totais em aberto, vencidos e
pagos de uma seleção de lançamentos, sempre por moeda. A lista de lançamentos ganhou os
filtros de conta, fornecedor e direção (entrada ou saída).

A atualização aplica a migration 9904 sozinha; nada muda nos lançamentos que já existem.
