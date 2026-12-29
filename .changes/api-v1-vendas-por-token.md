---
impacto: capacidade_nova
secao: adicionado
titulo: Vendas registradas também pela API com token de integração
---

`/api/v1/vendas` (registrar e listar) e `/api/v1/vendas/{id}` (apagar) passam a aceitar
`Authorization: Bearer dsk_…`, além da sessão da tela. Registrar pede o escopo `mcp:write` e
papel `agent`; listar pede `mcp:read`; apagar pede `mcp:write` e papel `manager`, porque o token
não é a pessoa que registrou. A organização é sempre a do token, o negócio e o contato informados
são conferidos contra ela, o `Idempotency-Key` evita a venda em dobro no reenvio, e a auditoria
registra o token como autor. O botão "Registrar venda" e o painel continuam iguais.
