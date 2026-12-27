---
impacto: capacidade_nova
secao: adicionado
titulo: Vix medido por mensagem, no Claude Sonnet 5.5, com teto de custo por empresa por dia
---

O assistente Vix passa a gravar, a cada mensagem, os tokens (inclusive os do cache), o custo
estimado, os nomes das ferramentas consultadas e quantos cartões propôs (migration 9860). A
administração da plataforma ganha o **Painel de uso do Vix** em `/admin/chamados`: mensagens,
empresas, custo, custo médio por mensagem, fração vinda do cache, uso por empresa, por
ferramenta e a taxa de aceite de cada cartão, em períodos de hoje, 7, 30 e 90 dias.

Com o pagador `chave_plataforma`, o modelo padrão passa a ser `claude-sonnet-5-5` com esforço
baixo. Três chaves novas em Painel › Configuração, todas com padrão (nada a editar para
atualizar): `VIX_MODELO` (volta ao `claude-haiku-5-5` sem deploy), `VIX_ESFORCO` e
`VIX_TETO_DIARIO_USD_CENTS` (padrão 500 = US$ 5 por empresa por dia; no teto o Vix avisa que
volta amanhã e o CRM segue funcionando).

O prompt do Vix também foi corrigido: ensina a tela **Conexões** (e não "Canais"), começa a
implantação pelo **modelo pronto** do segmento, propõe o material do agente por cartão e
responde no idioma de quem usa o CRM em todos os idiomas da interface.
