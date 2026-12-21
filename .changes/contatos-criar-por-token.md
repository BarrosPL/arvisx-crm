---
impacto: capacidade_nova
secao: adicionado
titulo: Token com "Criar e editar contatos" cria contato sem enviar mensagem
---

O escopo `contacts:write` da tela API Tokens passou a criar contato de verdade: `POST /api/v1/contacts` aceita o token
(`Authorization: Bearer dsk_…`) e a ferramenta MCP nova `crm_create_contact` faz o mesmo. Sem esse escopo, a criação por
token é recusada com 403. Telefone, documento ou e-mail repetido não cria nada e devolve o contato que já existe. Nenhuma
mensagem é enviada.
