---
impacto: nada_mudou
secao: corrigido
titulo: Equipe pronta ativa sem chave de embedding quando os agentes usam a leitura direta
---

O item "base de conhecimento" do checklist da Equipe pronta exigia a base preparada
(indexada), e preparar pede uma chave de embedding (OpenAI, OpenRouter ou Google). A empresa
que só tem a chave da conversa ficava com "Ativar para todos" travado, mesmo com os agentes
no modo "Leitura direta", que não usa embedding e já respondia certo.

Agora o item fica verde quando todos os agentes da equipe que leem a base estão em
"Leitura direta". No modo "Busca por assunto" continua valendo a base preparada. O texto do
checklist e a explicação do modo no agente dizem o que cada um precisa.
