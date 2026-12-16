---
impacto: capacidade_nova
secao: corrigido
titulo: Automação "quando uma mensagem for enviada" passa a rodar
---

Dois gatilhos novos nas automações: "Quando alguém enviar mensagem pelo CRM" e "Quando o
WhatsApp confirmar uma mensagem enviada". Uma regra com esses eventos já gravada antes
desta versão nunca rodava, porque o evento era fechado como registro no nascimento; agora
ela roda para as mensagens enviadas depois da atualização (as antigas não são
reprocessadas). O caso típico é avisar um sistema externo, por webhook, do que a equipe
escreveu ao cliente.

Nesses dois gatilhos a automação não pode enviar mensagem (WhatsApp, IA, fluxo ou pesquisa
de satisfação): a própria mensagem dispararia a regra de novo, sem fim. A tela explica o
motivo e não oferece essas ações.
