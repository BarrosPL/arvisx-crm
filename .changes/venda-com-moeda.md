---
impacto: capacidade_nova
secao: adicionado
titulo: A venda registrada pela API aceita a moeda
---

`POST /api/v1/vendas` aceita o campo `currency`: contrato em euro num negócio em real sai em euro. Sem o campo, vale a moeda do negócio ou, sem negócio, a da organização.
