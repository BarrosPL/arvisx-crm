---
impacto: nada_mudou
secao: corrigido
titulo: "Conferir promessas em texto livre" aparece ligada quando o motor a roda
---

Em **IA › Agentes › Confere antes de enviar**, a conferência de promessas em texto livre
aparecia como "Desligada — vem da configuração do servidor" quando `PROMISE_SEMANTIC_ENABLED`
estava vazia no `.env`. O motor, porém, trata vazio como `true` e rodava a conferência a cada
rascunho: cada recusa custava uma consulta ao modelo e uma nova redação, e a resposta ao cliente
chegava a levar de 40 a 70 segundos sem que a tela explicasse por quê.

A tela, o onboarding e o guia agora leem a mesma regra do motor: ligada, salvo
`PROMISE_SEMANTIC_ENABLED=false` ou a escolha salva em **/admin/sistema**, que vence o `.env`.
O motor não mudou. Quem quiser respostas mais rápidas pode desligar a conferência na tela do
agente; as conferências fixas antes de enviar continuam rodando.
