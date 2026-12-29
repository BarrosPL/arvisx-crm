# Módulo Financeiro — design (29/12/2026)

Status: **TELAS APROVADAS pelo Lucas em 30/12/2026** (todas as telas do protótipo, inclusive o lugar do item "Financeiro" no menu e Fornecedores na fase 1). Desenho aprovado pelo Lucas em 29/12/2026 (sete telas, duas
fases) e ajustado às decisões de 30/12/2026 (um item só "Financeiro" no menu, com a navegação entre
as sete telas dentro do Financeiro; saldo por conta na fase 1; fornecedor com cadastro próprio). Este documento fixa o desenho antes do código; o protótipo clicável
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

1. **Um item "Financeiro"** no menu lateral. Ao entrar, a navegação entre as sete telas fica
   **dentro** do Financeiro (abas no topo da área de conteúdo), e cada tela tem endereço próprio:
   Visão geral · A receber · A pagar · Vendas · Honorários · Relatórios · Ajustes.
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
entrada e saída, e Ajustes continua escondido em Configurações. **Recusada.**

### B. Uma tela "Financeiro" com abas internas (sem endereço próprio)
Menos rotas, mas viola a regra "sub-tela = página própria" (não dá para mandar o link de "A pagar
vencidos" a ninguém, nem o agente apontar para ela) e pesa no celular. **Recusada.**

### C. Sete páginas com endereço, reaproveitando os componentes atuais (**escolhida**)
Em 30/12 o Lucas trocou o grupo de sete itens no menu por **um item só, "Financeiro"**, e a troca
entre as telas passou para dentro do Financeiro (seção 7). Continua valendo o que recusou a B:
cada aba interna é uma página do App Router com endereço próprio, não estado escondido na tela.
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
| 3 | A pagar | `/app/financeiro/a-pagar` | o mesmo, `direction=out`; "Pagar". O filtro e o "Novo a pagar" escolhem o **fornecedor** do cadastro próprio (não o contato do CRM) | idem |
| 4 | Vendas | `/app/vendas` (não muda) | painel de vendas, igual | — |
| 5 | Honorários | `/app/honorarios` (não muda) | igual; só aparece com o módulo `honorarios` instalado e ligado | — |
| 6 | Relatórios | `/app/financeiro/relatorios` (Resumo do período) · `/relatorios/dre` · `/relatorios/fluxo-de-caixa` | **Resumo do período** = o painel do Faturamento de hoje (faturado, entrou/saiu/saldo, ticket médio, por forma de pagamento, comissão por pessoa, serviços, clientes, rankings de negócios ganhos) | DRE por categoria; fluxo de caixa realizado + projetado |
| 7 | Ajustes | `/app/financeiro/ajustes/contas` · `/formas-de-pagamento` · `/plano-de-contas` · `/comissao` · `/recorrencias` · `/fornecedores` | o que hoje está em Configurações › Financeiro, uma sub-página por bloco; criar/editar em modal pequeno. **Fornecedores** (novo, fase 1 a confirmar — seção 7.1) | grupo da DRE no plano de contas |

**Endereços antigos continuam funcionando** (redirect permanente, preservando a query):

- `/app/faturamento` → `/app/financeiro/a-receber` (com `?situacao=vencidos`, `contact_id`,
  `crm_lead_id` mantidos). O bloco "Financeiro" do contato/negócio passa a apontar direto para
  A receber ou A pagar conforme o link.
- `/app/faturamento` sem query que hoje é aberto para ver o "relatório do mês" → quem quer o
  relatório acha em Relatórios; o redirect vai para A receber porque é o uso diário mais comum
  (decisão a conferir — ver seção 12).
- `/app/settings/tenant/financeiro` → `/app/financeiro/ajustes/contas`. Configurações › Sua
  empresa mantém o cartão "Financeiro", agora apontando para Ajustes.

## 6. O que muda de lugar (fase 1, inventário fechado)

| Peça de hoje | Vai para |
|---|---|
| Faturamento › filtro De/Até + cartões Faturado/Entrou/Saiu/Saldo/Ticket médio | Relatórios › Resumo do período |
| Faturamento › "Entrou, saiu e saldo" | Visão geral (do mês) **e** Resumo do período |
| Faturamento › Serviços, Forma de pagamento, Comissão, Clientes, Rankings de negócios ganhos | Relatórios › Resumo do período |
| Faturamento › lista de lançamentos + "Lançar" + "Pagar" + "Remover" | A receber (entradas) e A pagar (saídas); "Lançar" vira "Novo a receber"/"Novo a pagar" com o Tipo já escolhido |
| Faturamento › filtro "Vencidos" + cartões Vencidos a receber/a pagar | Situação "Vencidos" em cada lista; o resumo dos dois na Visão geral |
| Faturamento › filtro de moeda | igual, em cada lista |
| Configurações › Financeiro › Contas · Formas · Plano de contas · Comissão · Recorrências | Ajustes, uma sub-página cada |
| Menu › Análise › Faturamento, Vendas, Honorários | Menu › **um item** "Financeiro"; as telas viram abas dentro dele |

Nada sai do produto. Comandas fica em Vendas e CRM.

**Exceções aprovadas à regra "fase 1 só reorganiza"** (30/12): o saldo por conta (leitura, abaixo) e,
se confirmado, o cadastro de Fornecedores (seção 7.1).

**O que a fase 1 precisa no servidor (leitura, sem tabela nova):**
1. `GET /api/v1/financeiro/lancamentos` aceitar `direction=in|out` e `account_id` (o MCP já filtra
   por `direcao`; a REST não). Vai para `aplicarFiltroDeLancamentos`, que as duas portas usam.
2. Uma leitura de **saldo corrente por conta** (`saldo inicial + entradas pagas − saídas pagas`,
   por conta e moeda), derivada por soma como manda a migration 0350 — nunca gravada. Pode ser
   função SQL só de leitura ou soma no servidor; a mesma resposta alimenta a ferramenta MCP
   `financeiro_resumo` (para o agente responder "quanto tenho no banco X").
3. Totais da seleção de A receber/A pagar (em aberto, vencido, recebido/pago no período) calculados
   no servidor, por moeda — a tela não soma página (regra já escrita no cabeçalho do `_client.tsx`).

Isso é leitura do que já existe. **Decidido em 30/12: saldo por conta entra na fase 1.** O protótipo
já o mostra na Visão geral (cartão "Saldo nas contas": total por moeda e a lista conta por conta).

## 7. Menu, catálogo e gating por plano

- `lib/navigation/menu-lateral.ts`: **um item só, "Financeiro"** (`/app/financeiro`). Proposta do
  protótipo: no grupo "Vendas e CRM", logo depois de Comandas (**a confirmar**; a alternativa é o
  lugar de Faturamento em Análise). Saem de Análise: Faturamento, Vendas, Honorários. O item fica
  ativo em qualquer tela do Financeiro — inclusive em `/app/vendas` e `/app/honorarios`, que mantêm
  o endereço.
- **Navegação interna** (componente novo do layout de `/app/financeiro`, reaproveitado por
  `/app/vendas` e `/app/honorarios`): uma faixa de abas no topo da área de conteúdo, com o rótulo
  "Financeiro" e as sete telas (ícone + nome; A receber e A pagar com o número de vencidos;
  Honorários com a marca "módulo"). Cada aba é um link para o endereço da tela, com
  `aria-current="page"` na ativa. Aba de tela fora do plano não aparece (mesma regra do menu).
  Relatórios e Ajustes mantêm, abaixo do título, as suas abas de seção (segundo nível).
- `lib/navigation/catalogo.ts`: grupo novo `financeiro` em `NAV_GROUPS`; os destinos
  `/app/faturamento`, `/app/vendas`, `/app/honorarios` e `/app/settings/tenant/financeiro` passam
  para esse grupo (o `href` do destino continua o mesmo — é a chave que os planos guardam).
  Visão geral, A receber, A pagar e Relatórios entram como **páginas com destino**
  (`PAGINAS_COM_DESTINO["/app/financeiro"] = "/app/faturamento"`), Ajustes como página com destino
  `/app/settings/tenant/financeiro`.
- Plano (`lib/cobranca/rotas-do-plano.ts` e `comparativo.ts`): sem mudança de regra.
  - Plano com Faturamento → Visão geral, A receber, A pagar, Relatórios.
  - Plano com Configurações › Financeiro → Ajustes.
  - Vendas e Honorários → como hoje.
  - Nenhuma das telas no plano → o grupo some inteiro.
- Módulo opcional `honorarios` (`modulos_instalados` + `settings` da empresa): a porta só aparece
  instalado e ligado, como hoje.
- Papel: ver é `viewer`; lançar, dar baixa, importar e cadastrar seguem `manager+` (RLS decide),
  como hoje.
- **Teto do menu**: `tests/unit/interface-por-empresa.test.ts` mede 15 itens visíveis. Com o item
  único, o Financeiro soma 1 e tira 3 de Análise: o teto continua valendo sem mudar o teste.
- Living System (DoD 13/14): as páginas novas têm porta (item do menu + abas internas + ⌘K), e o
  mapa `docs/architecture/` ganha o Financeiro. No catálogo, as sete telas continuam declaradas
  (é o que o `navegacao-completude` mede); o menu mostra só o item de entrada.

### 7.1 Fornecedores (decidido em 30/12: cadastro próprio)

- **Tela:** Financeiro › Ajustes › Fornecedores (`/app/financeiro/ajustes/fornecedores`). Lista
  com nome, CPF/CNPJ/NIF, e-mail · telefone, categoria padrão e observação; Editar e Desativar por
  linha (nada é apagado). Criar e editar em **modal pequeno** sobre a lista.
- **Campos mínimos:** nome (obrigatório); documento CPF, CNPJ ou NIF (opcional); e-mail; telefone;
  categoria padrão (opcional, do plano de contas de saída); observação.
- **A pagar:** o filtro "Fornecedor" e o campo "Fornecedor" do "Novo a pagar" escolhem deste
  cadastro. A categoria padrão do fornecedor vem preenchida no novo a pagar. O modal traz o atalho
  "Cadastrar fornecedor", que abre o modal de fornecedor sem sair da tela.
- **Importar títulos (A pagar):** a coluna de pessoa casa com o cadastro de fornecedores (por
  documento, depois por nome); o que não casar entra sem fornecedor e se liga depois.
- **Modelo (para o plano de implementação):** tabela `financial_suppliers` (`organization_id`, RLS
  `tenant_isolation_*`, `name`, `document` opcional, `email`, `phone`, `default_account_plan_id`
  FK opcional, `notes`, `active`); `financial_entries.supplier_id` FK opcional, usada só em saída.
  Os lançamentos de saída que hoje apontam para contato continuam com o contato; a migração não
  converte contato em fornecedor sozinha. MCP e REST ganham a mesma leitura e escrita (regra "a
  mesma regra nas duas portas").
- **Fase — proposta: fase 1 (a confirmar).** Motivo: A pagar nasce na fase 1 e a decisão é que ele
  escolha o fornecedor deste cadastro; começar por contato e trocar na fase 2 seria fazer o filtro
  duas vezes e migrar dados no meio. É uma tabela pequena, sem regra de dinheiro. Se o Lucas preferir
  a fase 1 sem tabela nova, Fornecedores desce para a fase 2 e, até lá, A pagar segue filtrando por
  contato como hoje.

## 8. Celular (abaixo de 1024 px)

- Casca de sempre: cabeçalho + barra inferior de 5 abas (Conversas · Funil · Agenda · Contatos ·
  Mais). Financeiro se abre pelo **Mais**, onde aparece como um item só (igual ao menu lateral).
- A navegação interna do celular é a mesma do computador em outra forma: o cabeçalho mostra
  "Financeiro" e o nome da tela com um seletor ("A receber ▾") que abre uma folha de baixo com as
  sete telas (com os vencidos) — troca de tela sem voltar ao Mais. A faixa de abas do computador
  não aparece no celular, para não virar fileira cortada; as abas de seção de Relatórios e
  Ajustes (seis, com Fornecedores) quebram linha em pílulas de toque normal.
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
| Teto de 15 itens do menu | ~~grupo de 7 estoura o teste~~ resolvido em 30/12: um item só | a navegação entre as telas fica dentro do Financeiro (seção 7) |
| Abas internas divergem do plano | aba de tela que a empresa não tem leva a 403/redirect | a faixa de abas usa o mesmo filtro de plano/módulo do menu; teste de unidade da lista de abas |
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

Abertas depois das decisões de 30/12 (o protótipo já mostra a proposta):

6. Onde fica o item "Financeiro" no menu lateral: em "Vendas e CRM", depois de Comandas (proposta),
   ou no lugar de Faturamento em Análise?
7. Fornecedores entra na fase 1 (proposta, seção 7.1) ou na fase 2?

### Decididas pelo Lucas (30/12/2026)

1. `/app/faturamento` sem filtro → **A receber** (uso diário). O resumo do mês fica em Relatórios.
2. **Saldo por conta entra na fase 1** (leitura derivada, sem tabela; alimenta também o `financeiro_resumo` do MCP).
3. **Menu: um item só, "Financeiro".** Ao entrar, a pessoa acessa tudo do financeiro; a navegação
   entre as sete telas fica DENTRO da tela principal do Financeiro (desenho a definir no protótipo e
   aprovar). O teto de 15 itens do menu continua valendo: o grupo soma 1 item e tira 3 de Análise.
4. **Importador genérico por planilha** no produto (simulação obrigatória antes de gravar); a VNE
   migra do XFIN exportando planilha. Sem conector XFIN dedicado.
5. **Fornecedor tem cadastro próprio** (Financeiro › Ajustes › Fornecedores), separado dos contatos;
   A pagar escolhe o fornecedor desse cadastro. É tabela e tela novas: entra na fase em que A pagar
   precisar dele (definir na revisão das telas).
6. A aba "Cadastros" passa a se chamar **"Ajustes"** (endereço `/app/financeiro/ajustes/...`).
7. **Todas as telas do protótipo aprovadas** (30/12), inclusive os itens que estavam "a confirmar" (lugar do item no menu, Fornecedores na fase 1).
8. **Os 9 desvios da fase 1 em relação ao protótipo ficam como estão** (30/12, depois de ver as
   telas reais lado a lado com o protótipo; PRs #141 e #142):
   1. Ícone do item "Financeiro" no menu: `money` (o do catálogo), não `currency-circle-dollar`.
   2. No celular, a busca global continua no topo, ao lado do seletor do Financeiro.
   3. O "…" de cada título reúne Editar vencimento, Cancelar lançamento e Abrir comprovante.
   4. Cliente·negócio continua em A pagar (filtro e coluna) e no modal de lançar.
   5. Comissão e Recorrências mantêm "Editar" além de remover.
   6. "Moedas diferentes não se somam" só aparece quando há mais de uma moeda.
   7. O período de A receber e A pagar começa vazio (qualquer data), para os títulos em aberto
      antigos aparecerem.
   8. Honorários continua alcançável também pelo hub de Análise.
   9. Configurações › Financeiro continua no hub de Configurações e leva a Financeiro › Ajustes.
