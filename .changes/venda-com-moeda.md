---
impacto: capacidade_nova
secao: adicionado
titulo: A venda registrada pela API aceita a moeda
---

`POST /api/v1/vendas` aceita o campo `currency` (uma das moedas que o produto serve).
Assim, um contrato em euro lançado num negócio que está em real sai em euro, e não
como o mesmo número em real. Sem o campo, a moeda continua sendo a do negócio, ou a
da organização quando a venda não tem negócio.
