---
impacto: capacidade_nova
secao: adicionado
titulo: Teste grátis com data de início e de fim escolhidas no painel da empresa
---

No card **Cobrança** da empresa (Admin › Empresas), o dono da instalação agora escolhe quando o
teste grátis começa e quando termina. A empresa isenta para a demonstração pode ter o teste
**agendado** para o dia em que o agente entra no ar: até lá ela continua isenta, sem limite nem
régua, e no dia marcado o cron `cobranca` cria a assinatura em teste com o fim escolhido (sem fim,
vale a duração do plano). Em teste sem provedor de pagamento, **Mudar fim do teste** troca a data
de fim e a régua volta a avisar três dias antes da nova data. Teste de no máximo 90 dias; início
até 180 dias à frente. Cada ação fica na auditoria (`cobranca.teste_agendado`,
`cobranca.teste_ajustado`, `cobranca.teste_agendado_cancelado`, `cobranca.teste_iniciado`).
Migration 9853.
