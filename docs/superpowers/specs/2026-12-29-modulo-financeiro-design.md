# Módulo Financeiro — design (29/12/2026)

Status: **rascunho para revisão**. Desenho aprovado pelo Lucas em 29/12/2026 (grupo "Financeiro" no
menu, sete telas, duas fases). Este documento fixa o desenho antes do código; o protótipo clicável
está em `docs/arvisx/prototipo/financeiro/index.html` e a revisão crítica das telas em
`docs/superpowers/specs/2026-12-29-modulo-financeiro-analise.md`.

## 1. Intenção

Hoje o dinheiro do CRM está espalhado em quatro lugares que não se apontam:

| Onde | O que faz | Onde mora no menu |
|---|---|---|
| `/app/faturamento` | relatório do período + lista única de lançamentos (entrada e saída juntas) + "Lançar" | Análise |
| `/app/vendas` | painel de vendas (negócios ganhos) | Análise (só no hub) |
| `/app/honorarios` | contratos e parcelas de honorários (módulo opcional) | Análise |
| `/app/settings/tenant/financeiro` | contas, formas de pagamento, plano de contas, comissão, recorrências | Configurações › Sua empresa |

Quem cuida do dinheiro todo dia (dono, financeiro, e o agente de IA por token) precisa responder
quatro perguntas em segundos: **quanto tenho, quanto entra, quanto sai, o que venceu**. Nenhuma
tela responde as quatro. O módulo junta o que existe num grupo próprio e, na fase 2, fecha as
lacunas que impedem uma empresa de trocar um sistema financeiro dedicado (o caso que motivou: a
troca do XFIN numa empresa de serviços — mas **nada aqui é desenhado para uma empresa só**).

## 2. Metas

1. Grupo **Financeiro** no menu, aberto, com sete telas, cada uma com endereço próprio:
   Visão geral · A receber · A pagar · Vendas · Honorários · Relatórios · Cadastros.
2. **Fase 1 só reorganiza**: nenhuma função nova para o usuário; o que já existe muda de lugar e a
   lista única de lançamentos se divide em A receber e A pagar.
3. **Fase 2 fecha as lacunas** de um financeiro de pequena empresa: baixa parcial com juros, multa e
   desconto; DRE por categoria; fluxo de caixa projetado; importar extrato (OFX/CSV) para conferir;
   importar títulos em aberto de outro sistema.
4. Respeitar os **planos atuais**: quem tinha Faturamento continua com as mesmas telas; quem não
   tinha, continua sem. Nenhuma migração de plano na fase 1.
5. **Paridade total no celular** (abaixo de 1024 px), tela por tela.
6. **A mesma regra nas duas portas**: tela e agente (MCP/REST) gravam e leem pelas mesmas funções de
   `lib/financeiro/lancamentos.ts` — o que a tela recusa, o agente também recusa.

## 3. Não-metas

- **Emitir nota fiscal ou fatura legal** (NFS-e no Brasil, fatura certificada AT em Portugal). O CRM
  **integra** com emissor certificado; não emite. Ver a análise, seção "Fiscal".
- Contabilidade (partidas dobradas, balanço patrimonial, SPED, SAF-T de contabilidade).
- Conciliação automática por Open Finance / API de banco (fase futura; a fase 2 é por arquivo).
- Mudar Comandas: o caixa do atendimento fica onde está (Vendas e CRM › Comandas).
- Centro de custo, rateio, orçamento — propostos na análise, fora deste desenho.
- Qualquer coisa específica de uma empresa (nomes de conta, categorias, importador de um sistema
  só como função do núcleo).

## 4. Abordagens consideradas

### A. Só trocar o item de menu de lugar (mover Faturamento para um grupo novo)
Barato, mas não resolve a pergunta "o que venceu e quem me deve": a lista continua misturando
entrada e saída, e Cadastros continua escondido em Configurações. **Recusada.**

### B. Uma tela "Financeiro" com abas internas (sem endereço próprio)
Menos rotas, mas viola a regra "sub-tela = página própria" (não dá para mandar o link de "A pagar
vencidos" a ninguém, nem o agente apontar para ela) e pesa no celular. **Recusada.**

### C. Grupo próprio no menu, sete páginas com endereço, reaproveitando os componentes atuais (**escolhida**)
- Cada tela é uma página do App Router; os componentes de hoje (`ListaDeLancamentos`,
  `NovoLancamento`, `BlocoDaMoeda`, painel de vendas, honorários, cadastros) são **movidos**, não
  reescritos.
- A unidade do plano continua sendo o destino do catálogo que já existe (`/app/faturamento`,
  `/app/settings/tenant/financeiro`, `/app/vendas`, `/app/honorarios`); as páginas novas herdam a
  trava pelo `PAGINAS_COM_DESTINO` de `lib/cobranca/rotas-do-plano.ts`. Por isso a fase 1 não toca
  em `cobranca_planos.interface_settings`.

## 5. As telas e os endereços

| # | Tela | Endereço | Fase 1 (o que já existe, reorganizado) | Fase 2 (novo) |
|---|---|---|---|---|
| 1 | Visão geral | `/app/financeiro` | saldo por conta e moeda; a receber e a pagar dos próximos 30 dias; vencidos (receber/pagar); entrou × saiu no mês; o que vence nos próximos 7 dias | botão "Conferir extrato" |
| 2 | A receber | `/app/financeiro/a-receber` | lançamentos `direction=in`; filtros Situação (Em aberto · Vencidos · Recebidos · Todos), período de vencimento, pessoa, negócio, moeda (só com mais de uma), conta; totais da seleção; "Novo a receber"; "Receber" (baixa cheia) | baixa parcial com juros/multa/desconto; "Importar títulos" |
| 3 | A pagar | `/app/financeiro/a-pagar` | o mesmo, `direction=out`; "Pagar" | idem |
| 4 | Vendas | `/app/vendas` (não muda) | painel de vendas, igual | — |
| 5 | Honorários | `/app/honorarios` (não muda) | igual; só aparece com o módulo `honorarios` instalado e ligado | — |
| 6 | Relatórios | `/app/financeiro/relatorios` (Resumo do período) · `/relatorios/dre` · `/relatorios/fluxo-de-caixa` | **Resumo do período** = o painel do Faturamento de hoje (faturado, entrou/saiu/saldo, ticket médio, por forma de pagamento, comissão por pessoa, serviços, clientes, rankings de negócios ganhos) | DRE por categoria; fluxo de caixa realizado + projetado |
| 7 | Cadastros | `/app/financeiro/cadastros/contas` · `/formas-de-pagamento` · `/plano-de-contas` · `/comissao` · `/recorrencias` | o que hoje está em Configurações › Financeiro, uma sub-página por bloco; criar/editar em modal pequeno | grupo da DRE no plano de contas |

**Endereços antigos continuam funcionando** (redirect permanente, preservando a query):

- `/app/faturamento` → `/app/financeiro/a-receber` (com `?situacao=vencidos`, `contact_id`,
  `crm_lead_id` mantidos). O bloco "Financeiro" do contato/negócio passa a apontar direto para
  A receber ou A pagar conforme o link.
- `/app/faturamento` sem query que hoje é aberto para ver o "relatório do mês" → quem quer o
  relatório acha em Relatórios; o redirect vai para A receber porque é o uso diário mais comum
  (decisão a conferir — ver seção 12).
- `/app/settings/tenant/financeiro` → `/app/financeiro/cadastros/contas`. Configurações › Sua
  empresa mantém o cartão "Financeiro", agora apontando para Cadastros.

## 6. O que muda de lugar (fase 1, inventário fechado)

| Peça de hoje | Vai para |
|---|---|
| Faturamento › filtro De/Até + cartões Faturado/Entrou/Saiu/Saldo/Ticket médio | Relatórios › Resumo do período |
| Faturamento › "Entrou, saiu e saldo" | Visão geral (do mês) **e** Resumo do período |
| Faturamento › Serviços, Forma de pagamento, Comissão, Clientes, Rankings de negócios ganhos | Relatórios › Resumo do período |
| Faturamento › lista de lançamentos + "Lançar" + "Pagar" + "Remover" | A receber (entradas) e A pagar (saídas); "Lançar" vira "Novo a receber"/"Novo a pagar" com o Tipo já escolhido |
| Faturamento › filtro "Vencidos" + cartões Vencidos a receber/a pagar | Situação "Vencidos" em cada lista; o resumo dos dois na Visão geral |
| Faturamento › filtro de moeda | igual, em cada lista |
| Configurações › Financeiro › Contas · Formas · Plano de contas · Comissão · Recorrências | Cadastros, uma sub-página cada |
| Menu › Análise › Faturamento, Vendas, Honorários | Menu › Financeiro |

Nada sai do produto. Comandas fica em Vendas e CRM.

**O que a fase 1 precisa no servidor (leitura, sem tabela nova):**
1. `GET /api/v1/financeiro/lancamentos` aceitar `direction=in|out` e `account_id` (o MCP já filtra
   por `direcao`; a REST não). Vai para `aplicarFiltroDeLancamentos`, que as duas portas usam.
2. Uma leitura de **saldo corrente por conta** (`saldo inicial + entradas pagas − saídas pagas`,
   por conta e moeda), derivada por soma como manda a migration 0350 — nunca gravada. Pode ser
   função SQL só de leitura ou soma no servidor; a mesma resposta alimenta a ferramenta MCP
   `financeiro_resumo` (para o agente responder "quanto tenho no banco X").
3. Totais da seleção de A receber/A pagar (em aberto, vencido, recebido/pago no período) calculados
   no servidor, por moeda — a tela não soma página (regra já escrita no cabeçalho do `_client.tsx`).

Isso é leitura do que já existe. Se o Lucas entender que "saldo por conta" é função nova, ela desce
para a fase 2 e a Visão geral da fase 1 mostra só o entrou × saiu e os títulos (ver seção 12).

## 7. Menu, catálogo e gating por plano

- `lib/navigation/menu-lateral.ts`: grupo novo `financeiro` ("Financeiro"), entre "Vendas e CRM" e
  "Agentes de IA", com os sete itens. Saem de Análise: Faturamento, Vendas, Honorários.
- `lib/navigation/catalogo.ts`: grupo novo `financeiro` em `NAV_GROUPS`; os destinos
  `/app/faturamento`, `/app/vendas`, `/app/honorarios` e `/app/settings/tenant/financeiro` passam
  para esse grupo (o `href` do destino continua o mesmo — é a chave que os planos guardam).
  Visão geral, A receber, A pagar e Relatórios entram como **páginas com destino**
  (`PAGINAS_COM_DESTINO["/app/financeiro"] = "/app/faturamento"`), Cadastros como página com destino
  `/app/settings/tenant/financeiro`.
- Plano (`lib/cobranca/rotas-do-plano.ts` e `comparativo.ts`): sem mudança de regra.
  - Plano com Faturamento → Visão geral, A receber, A pagar, Relatórios.
  - Plano com Configurações › Financeiro → Cadastros.
  - Vendas e Honorários → como hoje.
  - Nenhuma das telas no plano → o grupo some inteiro.
- Módulo opcional `honorarios` (`modulos_instalados` + `settings` da empresa): a porta só aparece
  instalado e ligado, como hoje.
- Papel: ver é `viewer`; lançar, dar baixa, importar e cadastrar seguem `manager+` (RLS decide),
  como hoje.
- **Teto do menu**: `tests/unit/interface-por-empresa.test.ts` mede 15 itens visíveis. O grupo novo
  soma 7 e tira 3 de Análise. O teste precisa ser revisto com o Lucas (o teto é decisão de produto,
  não do teste) — ver riscos.
- Living System (DoD 13/14): as páginas novas têm porta (menu + hub + ⌘K), e o mapa
  `docs/architecture/` ganha o grupo.

## 8. Celular (abaixo de 1024 px)

- Casca de sempre: cabeçalho + barra inferior de 5 abas (Conversas · Funil · Agenda · Contatos ·
  Mais). Financeiro se abre pelo **Mais**, onde o grupo aparece com os sete itens.
- Dentro do Financeiro, o cabeçalho mostra o nome da tela com um seletor ("A receber ▾") que abre
  uma folha de baixo com as sete telas — troca de tela sem voltar ao Mais. Nada de fileira de abas
  cortada.
- Listas viram cartões (vencimento, pessoa, valor, situação, ação principal). Filtros ficam num
  botão "Filtros (n)" que abre uma folha; a Situação fica visível como seletor segmentado de 4
  opções que cabe em 358 px.
- Botões em proporção de celular (44 px de altura de toque, sem largura total fora de formulário).
- Modais viram folha de baixo com o mesmo conteúdo.
- Prova: prints de 390 px em `docs/arvisx/prototipo/financeiro/_shots`.

## 9. Fase 2 — migrações previstas

Número de cada migration medido na hora com `pnpm checar:colisao-de-migration` (faixa 98xx do fork).
Todas idempotentes, com `-- manifest:` e apêndice no `baseline.sql`.

1. **Baixa parcial, juros, multa e desconto** — `financeiro_baixa_parcial`.
   - Escolhida: **desmembrar em lançamentos**, mantendo a invariante "saldo é soma de lançamentos".
     A baixa de 400 num título pendente de 738 vira, atômica, numa função
     `fn_financeiro_baixar(entry, valor, juros, multa, desconto, pago_em, conta, prova)`:
     o título pago de 400 + um pendente de 338 (mesma parcela, mesmo `source_ref` com sufixo),
     ligados por `parent_entry_id`. Juros/multa = lançamento pago à parte (categoria escolhida,
     ex. "Juros e multas recebidos"); desconto = lançamento de sentido oposto ligado ao título.
   - Colunas: `financial_entries.parent_entry_id uuid references financial_entries(id) on delete
     restrict`; `origin` ganha `split` e `adjustment` (CHECK estendido).
   - Recusada: tabela de baixas (`settlements`) — obrigaria reescrever relatório, saldo, MCP e
     DRE para ler duas fontes.
   - MCP: `financeiro_dar_baixa` ganha `valor_cents`, `juros_cents`, `multa_cents`,
     `desconto_cents` (opcionais; sem eles, baixa cheia como hoje).
2. **Grupo da DRE no plano de contas** — `financeiro_plano_de_contas_dre`.
   - `account_plans.dre_group text` com CHECK (receita_bruta, deducoes, custos,
     despesas_operacionais, despesas_financeiras, receitas_financeiras, outras,
     nao_operacional).
   - Mais `code text` opcional, para ordenar e casar com o plano de outro sistema ("1.2").
   - Sem grupo, a categoria cai em "Sem grupo" e aparece na DRE do mesmo jeito.
   - DRE por **caixa** (data da baixa) e por **competência** (vencimento), escolhidos na tela.
3. **Fluxo de caixa projetado** — sem tabela.
   - Leitura `fn_financeiro_fluxo(org, de, ate, moeda)`: saldo inicial + realizado (pagos) +
     projetado (pendentes por vencimento + recorrências ainda não geradas).
   - `revoke execute` de `public, anon`.
4. **Importar extrato para conferir** — `financeiro_extrato`. Formatos: OFX (padrão no Brasil), CSV com mapa de colunas e camt.053 (comum em Portugal, onde não achamos banco com OFX); MT940 depois. Fontes na análise.
   - `bank_statement_imports` (conta, arquivo, formato, período, hash do arquivo; único por conta +
     hash).
   - `bank_statement_lines` (import, data, valor, descrição, `fitid`, `matched_entry_id`,
     situação `pendente|conferida|ignorada|lancada`; único por conta + `fitid`, ou + hash da linha
     quando o arquivo não traz `fitid`).
   - Sugestão de par por valor + data ±3 dias + nome. Conferir só liga; **nunca** dá baixa sem
     clique. RLS por `organization_id`; auditoria em cada conferência.
5. **Importar títulos em aberto de outro sistema** — sem tabela nova obrigatória.
   - Usa o `source_ref` único por organização (migration 9854) para ser repetível sem duplicar.
   - Fluxo: arquivo CSV/planilha → mapear colunas → simular (contagem, totais por moeda e
     direção, pessoas sem contato) → gravar → conferir totais.
   - Recibo da importação em `api_audit_log` (e, se o volume pedir, `financial_imports` com
     contagem e totais — decidir no plano de implementação).
   - O XFIN é **uma fonte** (exportação em planilha); o importador é genérico. A migração da VNE
     usa o script que já existe pelo MCP.
6. **Escrita do catálogo por token** (contas, categorias, recorrências) — sem migration: rotas e
   ferramentas MCP com `area.financeiro.escrita`.

## 10. Riscos

| Risco | Efeito | Mitigação |
|---|---|---|
| Teto de 15 itens do menu | grupo de 7 estoura o teste | decidir com o Lucas: grupo conta como bloco; ou Vendas/Honorários só no hub do grupo |
| Links antigos (bloco Financeiro do contato/negócio, e-mails, agentes, curso) para `/app/faturamento` | 404 ou tela errada | redirect preservando query + teste; trocar links internos no mesmo PR |
| Planos guardam `href` do destino | renomear destino tiraria tela de quem paga | fase 1 não renomeia destino; páginas novas herdam pelo `PAGINAS_COM_DESTINO` |
| Total da seleção somado na tela | relatório que mente | totais sempre do servidor, por moeda |
| Moedas misturadas | soma BRL + EUR | regra atual mantida: um bloco por moeda, nunca soma |
| Baixa parcial mal desenhada quebra imutabilidade do pago | divergência de saldo | desmembrar em lançamentos novos; o pago nunca é editado |
| Conferência de extrato vira baixa automática errada | dinheiro marcado como recebido sem ter entrado | conferir é sugestão; baixa só com clique; desfazer pelo estorno |
| Importação duplicada | títulos em dobro | `source_ref` único + simulação obrigatória antes de gravar |
| i18n | texto novo sem tradução | todo texto por `t()`; chaves novas nos dicionários no mesmo PR |
| e2e da tela de Faturamento | testes quebram com a mudança de endereço | atualizar os specs e manter os `data-testid` |
| Agente de IA por token | ferramenta sem o filtro novo | `direction`/`account_id`/saldo entram em `lib/financeiro` e o MCP chama a mesma função |

## 11. Destino (DoD 18)

**Núcleo.** O caixa (`financial_accounts`, `financial_entries`, catálogo) já é núcleo (ADR D9);
Comandas e Honorários continuam módulos. Se nenhuma organização usar o financeiro, a operação comum
continua inteira — mas a reorganização é de tela de núcleo, não extensão.

## 12. Para o Lucas decidir

1. `/app/faturamento` sem filtro redireciona para A receber (uso diário) ou para Relatórios (o
   relatório do mês que a tela mostrava no topo)?
2. "Saldo por conta" na Visão geral entra na fase 1 (leitura nova, sem tabela) ou desce para a fase 2?
3. Teto de 15 itens no menu: aceitar o grupo de 7, ou deixar Vendas e Honorários só no hub do grupo?
4. Importar do XFIN: importador **genérico** por planilha no produto (proposto) e a migração da VNE
   pelo script do agente — ou um conector XFIN dedicado?
5. Fornecedor: hoje A pagar filtra "pessoa" pelos contatos do CRM. Fornecedor vira contato com
   marca "fornecedor", ou cadastro próprio? (proposta na análise)

### Decididas pelo Lucas (30/12/2026)

1. `/app/faturamento` sem filtro → **A receber** (uso diário). O resumo do mês fica em Relatórios.
2. **Saldo por conta entra na fase 1** (leitura derivada, sem tabela; alimenta também o `financeiro_resumo` do MCP).
3. **Menu: um item só, "Financeiro".** Ao entrar, a pessoa acessa tudo do financeiro; a navegação
   entre as sete telas fica DENTRO da tela principal do Financeiro (desenho a definir no protótipo e
   aprovar). O teto de 15 itens do menu continua valendo: o grupo soma 1 item e tira 3 de Análise.
4. **Importador genérico por planilha** no produto (simulação obrigatória antes de gravar); a VNE
   migra do XFIN exportando planilha. Sem conector XFIN dedicado.
5. **Fornecedor tem cadastro próprio** (Financeiro › Cadastros › Fornecedores), separado dos contatos;
   A pagar escolhe o fornecedor desse cadastro. É tabela e tela novas: entra na fase em que A pagar
   precisar dele (definir na revisão das telas).
