---
impacto: capacidade_nova
secao: corrigido
titulo: Responder uma conversa de número excluído leva a mensagem ao número certo
---

Conversas presas a um número excluído da Central de Conexões — o histórico de um número
antigo ou de uma importação — falhavam ao serem respondidas, com "Esse número foi excluído
da Central de Conexões". Agora a resposta de quem atende vai para a conversa do mesmo
contato num número conectado: reaberta se já existe, criada se não. O histórico continua
onde está, e a tela abre a conversa nova logo depois do envio.

O compositor avisa antes de enviar: "Esta conversa é do histórico de …, um número
excluído. Sua mensagem vai pelo número …". O número sai, nesta ordem, do funil de entrada
do número (Conexões) igual ao funil do negócio aberto do contato, de quem é responsável
pelo número ("Quem atende cada número") ser o dono do negócio, da conversa mais recente do
contato, ou de ser o único conectado. Quando nada disso decide, o aviso vira um seletor.
Automações e agentes de IA continuam sem enviar por número excluído.

O atalho "Abrir conversa" do funil e da lista de contatos passa a abrir a conversa do
número conectado, e não a do histórico, quando o contato tem as duas.
