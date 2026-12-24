---
impacto: capacidade_nova
secao: adicionado
titulo: Financeiro pelo MCP — contas, resumo, lançamentos, baixa e estorno
---

Os agentes de IA conectados por MCP passam a operar o financeiro (os lançamentos da tela Faturamento) com seis ferramentas novas: `financeiro_contas_e_categorias` (as contas e as categorias de entrada e saída), `financeiro_resumo` (o relatório do período por moeda, o mesmo da tela), `financeiro_listar_lancamentos` (com período, situação pendente, pago ou vencido, contato e negócio), `financeiro_lancar`, `financeiro_dar_baixa` (com a referência externa e o comprovante do pagamento) e `financeiro_estornar` (contra-lançamento; o original continua no histórico).

Ler pede o escopo `mcp:read`. Lançar, dar baixa e estornar pedem `mcp:write` e a permissão nova "Lançar, dar baixa e estornar no financeiro", marcada na criação do token em Configurações › Tokens de API — um token já emitido não ganha esse poder sozinho. O mesmo pagamento não dá baixa em dois lançamentos: o agente recebe a recusa com o nome do caso. Dentro de uma conversa com cliente, o resumo e as escritas recusam, e a listagem mostra só os lançamentos daquele cliente. Todas entram desligadas nos agentes da casa; quem quiser liga uma a uma. Sem migration nesta parte.
