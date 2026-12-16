# Agente de comentários — guia de uso

> **Para quem é:** o administrador ou gerente da empresa que vai pôr um agente de IA para cuidar
> dos comentários do Instagram e da página do Facebook.
> **Antes de começar:** a empresa precisa ter o Instagram e/ou a página do Facebook ligados em
> **Conexões › Facebook / Instagram** (conexão direta com a Meta). Sem essa conexão, o item
> "Comentários" nem aparece no menu.
> **Como funciona por dentro:** [`docs/integracao/comentarios-sociais.md`](../integracao/comentarios-sociais.md).
> **No app:** o Guia de uso (menu › Guia de uso › Agentes) tem as lições "Criar um agente de
> comentários", "Configurar o agente de comentários" e "Aprovar as sugestões do agente", com a foto
> de cada tela.

O agente lê cada comentário novo e decide o que fazer: responder em público, chamar a pessoa no
privado, criar contato e negócio, ocultar um comentário ofensivo ou passar para a equipe. Ele
nasce **sugerindo**: nada sai sem alguém aprovar. Só quando você quiser ele passa a **responder
sozinho**.

---

## 1. Liberar os comentários na conexão

1. Abra **Conexões › Facebook / Instagram**.
2. No cartão do Instagram (ou da página do Facebook), clique em **Reautorizar para comentários**
   e aceite as permissões que a Meta mostrar. Quem faz isso precisa poder moderar a página.
3. No mesmo cartão, deixe os comentários em **Registrando**. Nesse modo tudo funciona, mas
   nenhuma resposta é publicada: ela fica marcada como "simulada". É o modo de treino.

## 2. Criar o agente

1. Vá em **IA › Agentes** e clique em **Criar novo**.
2. Escolha o tipo **Comentários**, dê um nome e continue.
3. Na aba **Instruções**, escreva como o agente deve falar e o que nunca deve dizer. Exemplo:
   "Tom simpático. Agradeça elogios. Quem perguntar preço, convide para o privado."
   Escolha a chave de IA e salve.
4. Na aba **Conhecimento**, ligue o material que ele pode consultar. Preço e condição só saem
   na resposta se estiverem no conhecimento ou no catálogo; sem isso, o agente não fala de preço.
5. Na aba **Redes**, diga em quais conexões ele atende. Dá para ter mais de um agente na mesma
   conta: um por campanha, por publicação ou por palavra, e um padrão para o resto.
6. Na aba **Ações**, ligue o que ele pode fazer. "Criar contato e negócio" pede o funil.
   "Pode dizer preço em público" vem desligado.
7. Na aba **Testar**, escreva um comentário de exemplo e veja o que ele faria. O teste não
   publica nada e não grava comentário (só consome IA).
8. Clique em **Publicar**.

Ações, Autonomia, Limites e Redes valem na hora. Instruções e conhecimento só valem depois de
publicar de novo.

## 3. Aprovar as sugestões

Com o agente no ar, cada comentário novo ganha uma sugestão. O item **Comentários** do menu
mostra quantas estão esperando.

1. Abra **Comentários › Para aprovar**.
2. Em cada cartão: **Aprovar** (sai como está), **Editar** (muda o texto e aprova),
   **Descartar** (o comentário volta para a equipe) ou **Responder eu mesmo**.
3. Se você escrever na edição um telefone ou e-mail em público, ou um palavrão, a tela avisa e
   pergunta se quer seguir mesmo assim.
4. O que o agente passou para a equipe fica em **Comentários › Com a equipe**.

Só gerente e administrador aprovam. Se duas pessoas aprovarem a mesma sugestão ao mesmo tempo,
só a primeira vale; a outra recebe um aviso.

## 4. Passar a publicar de verdade

Depois de alguns dias aprovando e vendo que as sugestões estão boas:

1. Em **Conexões**, troque os comentários da conexão de **Registrando** para **Ativo**. A partir
   daí, o que for aprovado é publicado na rede.

## 5. Deixar o agente responder sozinho

1. Abra o agente em **IA › Agentes** e vá na aba **Autonomia**.
2. A tela mostra quantas sugestões dos últimos 7 dias foram aprovadas sem edição. Use esse número
   para decidir.
3. Clique em **Responder sozinho** e confirme.

A partir daí:

- o agente publica sem aprovação nas conexões em **Ativo** (em **Registrando**, continua só
  simulando);
- ele espera pelo menos 20 segundos entre uma resposta pública e outra na mesma conta;
- o que ele passar para a equipe ou ocultar vira aviso na **Central** e aparece em
  **Comentários › Com a equipe**;
- a resposta que ele publicou aparece em **Comentários › Todos** com o selo
  "Pelo agente <nome>";
- se ele chamar alguém no privado, a conversa entra no Inbox e o agente de atendimento do canal
  continua o atendimento normalmente (a resposta do agente de comentários não pausa a IA).

Para voltar atrás, escolha **Só sugerir** na mesma aba. Vale na hora.

## 6. Custo

Cada comentário que o agente lê usa IA. Comentários que são só emoji, marcação de amigo, da
própria conta ou com mais de 48 horas não chamam a IA. Cada comentário **respondido de verdade**
(em público e/ou no privado, não simulado) conta como **uma conversa** da franquia do plano.
Sugestão descartada, resposta simulada, ocultar e passar para a equipe não contam.

Se a empresa usa chave de IA própria, nada disso gasta a franquia.

## 7. Quando algo dá errado

| O que você vê | O que fazer |
|---|---|
| Comentários chegam sem sugestão | Veja se o agente está **No ar** e se a conexão está na aba Redes dele. Na Central, procure aviso de limite de IA ou de teto por hora. |
| Aviso "teto de respostas por hora" na Central | O agente parou de decidir naquela conta até a próxima hora. Aumente o teto em **Limites** ou responda pela tela. |
| Cartão pede "Reautorizar para comentários" | A Meta não deu a permissão. Refaça o passo 1. |
| Aviso na Central "Sugestões do agente de comentários esperando aprovação há mais de 24 horas" | Há comentário sem resposta esperando alguém aprovar. Abra **Comentários › Para aprovar**. O aviso some sozinho quando a fila esvaziar; se você fechá-lo antes, ele volta no dia seguinte. |
| Sugestão "vencida" | A resposta no privado passou do prazo de 7 dias da Meta. Edite e aprove só a pública. |
| O agente passou um comentário para a equipe com "O agente não conseguiu concluir" | A rede não confirmou a resposta ou a permissão caiu. Confira o comentário na rede antes de responder de novo. |
