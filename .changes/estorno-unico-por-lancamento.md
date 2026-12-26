---
impacto: nada_mudou
secao: corrigido
titulo: Um lançamento só se estorna uma vez, mesmo com dois pedidos ao mesmo tempo
---

Dois estornos do mesmo lançamento feitos ao mesmo tempo (dois agentes, a tela e um agente, dois tokens) podiam passar os dois pela conferência de "já estornado" e criar dois contra-lançamentos, deixando o saldo menor do que é. Agora o banco aceita um só (migration 9853, índice único em `reverses_entry_id`), e quem perde a corrida recebe a mesma recusa de "já estornado", com o id do estorno que ficou. Se uma instalação já tiver estornos repetidos, a atualização mantém o mais antigo ligado e marca os outros na descrição com "[estorno repetido, desvinculado pela migration 9853]" — nenhum lançamento é apagado; a correção do saldo fica com quem cuida do caixa.
