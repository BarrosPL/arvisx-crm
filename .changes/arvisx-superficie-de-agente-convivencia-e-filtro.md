---
impacto: capacidade_nova
secao: adicionado
titulo: O agente externo fica sabendo quando uma pessoa assume a conversa, e a empresa pode barrar mensagens por regra antes da IA
---

- **O agente externo sabe ficar calado:** `crm_get_conversation` informa se a IA está pausada e quem assumiu; `conversation.ai_paused` e `conversation.ai_resumed` saem pelo webhook das automações.
- **Prazo de silêncio:** depois que alguém responde pela tela, a IA se cala (padrão 5 minutos; `screen_reply_silence_minutes`, só pela rota de atendimento).
- **Filtro de entrada:** a empresa cadastra termos de ofensa, spam e assunto fora do escopo; a mensagem que casar não vai a modelo nenhum e recebe resposta curta, ou nada. Nasce desligado e sem lista (`docs/arvisx/SUPERFICIE-DE-AGENTE.md`).

Migration 9811: gatilho em `conversations`, sem dado alterado.
