---
impacto: capacidade_nova
secao: adicionado
titulo: O agente reescreve o título e o texto de uma tarefa, em vez de abrir outra
---

`crm_update_task` passa a aceitar `title` e `description` (além de `due_date` e `assigned_to`). `description` substitui o texto atual e `null` apaga. O serviço e a rota da tela já faziam isso; só a ferramenta do agente escondia os campos.

Serve a quem mantém uma tarefa por cliente e por pessoa e vai juntando os pedidos novos nela (o Pedro, no Kommo). Valem as mesmas regras de antes: só tarefa do cliente da conversa no turno de atendimento, auditoria e o agente como autor. Custa 53 tokens a mais por passo do agente.
