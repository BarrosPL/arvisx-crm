---
impacto: capacidade_nova
secao: adicionado
titulo: Histórico da conversa pelo MCP diz se a mensagem chegou
---

A ferramenta `crm_get_conversation_history` passa a devolver, em cada mensagem, quando ela foi entregue (`delivered_at`), quando foi lida (`read_at`) e o código do erro do canal quando o envio falhou (`error_code`), ao lado do `status` que já vinha. Um agente externo que envia um template pelo MCP agora confere se ele chegou ao cliente sem precisar da chave de serviço do banco. Os campos são só acrescentados: nenhum nome mudou, e quem já lia o histórico continua lendo igual. A descrição de `crm_move_lead_stage` também passa a ensinar ao agente o caminho da venda paga que continua em outro funil: mover para a etapa de ganho e deixar a automação "negócio ganho → criar card no outro funil" abrir o pós-venda, com o negócio original continuando ganho.
