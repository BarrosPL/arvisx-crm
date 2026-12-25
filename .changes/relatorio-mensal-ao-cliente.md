---
impacto: capacidade_nova
secao: adicionado
titulo: Relatório mensal automático por e-mail, com resumo opcional no WhatsApp
---

No 1º dia útil de cada mês, a partir das 8h no fuso da empresa, o novo cron `relatorio-mensal`
gera o resultado do mês anterior e o envia por e-mail a quem administra a empresa (e a até 10
e-mails extras). O relatório usa linguagem de resultado e compara cada número com o mês
anterior: contatos e conversas atendidos pela IA, conversas que a IA atendeu fora do horário
da equipe, mediana do tempo da 1ª resposta (geral e da IA), contatos novos, agendamentos
(total e feitos pela IA) e vendas no valor da moeda da empresa. Número que não pode ser medido
aparece como "sem dado", nunca como zero. Todos os meses ficam em **Análise › Relatório mensal**,
com os botões **Gerar** e **Gerar e enviar agora**.
Em **Configurações › Envio do relatório mensal** dá para desligar o envio, acrescentar e-mails e ligar um resumo curto no WhatsApp, que
vai para o número cadastrado em **Avisos no WhatsApp**. Ligado por padrão (só e-mail); o
WhatsApp começa desligado. Migration 9856.
