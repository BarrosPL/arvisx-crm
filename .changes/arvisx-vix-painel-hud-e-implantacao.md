---
impacto: nada_mudou
secao: alterado
titulo: Vix com visual novo, botão que avisa e implantação que termina para quem trabalha sozinho
---

O painel do Vix ganha o visual de painel de comando nas cores do CRM (petróleo e dourado da marca, acompanhando o tema claro ou escuro). O botão fechado passa a mostrar o andamento da implantação num anel, um ponto âmbar quando há canal fora do ar ou regra com falha, e "Pensando…" / "Resposta pronta" quando a resposta corre com o painel fechado.

A condução da implantação muda: o painel abre sozinho **só na primeira visita**; nos dias seguintes, enquanto faltar passo, o próximo passo aparece num balão pequeno ("Vamos" / "Depois"), sem cobrir a tela. Lista e fala apontam o mesmo próximo passo (a equipe de IA antes do canal). **Convidar a equipe, dar conhecimento ao agente e ter contatos no CRM viraram opcionais**, e o progresso conta só os passos obrigatórios (criar o agente, conectar o canal, publicar): quem trabalha sozinho, ou ainda não recebeu mensagem, chega ao fim da implantação. Quando o Vix fecha a implantação, o onboarding da empresa fica marcado como concluído (antes, com o Vix conduzindo, ele nunca era concluído). O passo feito por uma tela aparece na hora, sem recarregar. **O Vix começa em texto**: a voz é ligada pela pessoa no alto do painel.

**O Vix conduz a implantação passo a passo.** No painel, uma trilha mostra cada passo com o tempo que leva e dois caminhos: "Me leva até lá" (o Vix abre a tela certa, recolhe o painel num cartão pequeno e acende o botão a clicar) e "Faz comigo" (pela conversa). O cartão mostra o passo em partes e acompanha a tela (abriu o QR, avança sozinho); "Travei aqui" abre a conversa já sabendo onde a pessoa está. Quando um passo fica pronto, o cartão engata o próximo. No último passo obrigatório, o painel abre uma vez com o que ficou pronto (agentes, número, contatos) e o que é opcional. A Equipe pronta em ensaio (só telefones de teste) não conta mais como publicada: falta ativá-la para todos.

**Resumo do dia.** Depois da implantação, na primeira entrada do dia, o botão do Vix mostra um balão com três números da conta; "Ver o resumo" abre um panorama pelo papel da pessoa (dono: fila, negócios parados há mais de 7 dias, fechado na semana, tarefas atrasadas; gerente: fila, atendentes disponíveis, parados, atrasadas; atendente: minhas conversas, tarefas de hoje, meus parados), cada número leva à tela, e o Vix sugere por onde começar. "Mais tarde" adia para a próxima entrada; o balão pode ser desligado no próprio resumo, que segue no cabeçalho do painel. Rota nova só de leitura: `GET /api/v1/assistente/resumo`.

Nada a fazer na VPS: não há migration, variável nova nem mudança de configuração.