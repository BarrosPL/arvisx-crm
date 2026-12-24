---
impacto: capacidade_nova
secao: adicionado
titulo: Lançamento financeiro com cliente, negócio e prova do pagamento; filtro de vencidos na API
---

O lançamento do financeiro passa a saber **de quem é**: `POST /api/v1/financeiro/lancamentos`
aceita `contact_id` e `crm_lead_id` (recusa com 422 contato ou negócio de outra empresa), e,
quando só o negócio vem, o contato do negócio é preenchido sozinho. Os lançamentos que a
recorrência gera herdam o negócio do molde e o contato desse negócio.

A baixa (`PATCH /api/v1/financeiro/lancamentos/{id}` com `pay: true`) aceita a **prova do
pagamento**: `external_provider` (`asaas`, `reduniq`, `pix`, `transferencia` ou `outro`),
`external_ref` e `proof_url`. A prova é gravada junto com a baixa e não muda depois de pago.
A mesma referência do mesmo provedor não quita dois lançamentos: a segunda baixa recebe 409.

`GET /api/v1/financeiro/lancamentos` filtra por `contact_id`, `crm_lead_id` e
`status=overdue` (pendentes com vencimento antes de hoje, no fuso da empresa).

A atualização aplica sozinha a migration 9850; nada a fazer na VPS.
