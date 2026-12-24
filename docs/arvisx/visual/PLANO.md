# Visual novo ("Órbita") — plano das etapas

## Onde paramos 14/12

**Feito e mesclado em `visual/integracao`** (nada na main, sem deploy):

- Etapas 1, 1b, login (cores) e 3, primeira passada do Funil (PR #55).
- Etapa 3, segunda passada: resumo e lista de funis, dossiê do lead, visões Lista e Calendário (PR #58).
- Etapas 4 Contatos (#59), 5 Agenda (#60), 6 Propostas (#61), 7 Agentes de IA (#62), 8 Atendimento (#63), 9 Tarefas (#64), 10 Telefonia (#65), 11 Financeiro (#68), 12 Fora do plano (#69), 13 CRM (#70), 14 Marketing (#71), 15 Integrações (#72), 16 IA (#73), 18 Configurações, Equipe, Conexões e hubs (#74).
- Conserto do e2e do PR rascunho #53 (PR #67): nome acessível do menu do usuário, fonte Onest, tema escuro padrão e grupos do menu que começam fechados.

**Em andamento (PRs abertos, base `visual/integracao`, esperando o CI):**

- PR #75, branch `visual/etapa-17-19-vix-canais`: etapa 17 Vix (sem mudança, de propósito) e títulos das etapas 19 a 23 (Webhooks, Cadências, LGPD, Ouvidoria, Auditoria, Análise, Métricas, Ajuda) e das verticais (Hotelaria, Serviços, Vendas, Operação, Lista de espera, Amigo). Falta o CI ficar verde e mesclar.
- PR #76, branch `visual/etapa-25-admin`, empilhado sobre o #75: títulos do painel da instalação (`/admin`) e este bloco. Mesclar o #76 com CI verde fecha também o #75.
- PR rascunho #53 (nunca mesclar): o e2e roda de novo sobre a integração com #74 e #67. Na rodada anterior, as falhas foram só as que o #67 consertou. Conferir o resultado.

**Próximas etapas:**

- Etapa 24 Casca, 26 Entrada e conta (o login não muda mais), 27 Onboarding (só herda tokens, não desfazer), 28 Páginas públicas e 29 Erros e bloqueios.
- Segunda passada das etapas 4 a 25: conferir cartão a cartão contra os prints do protótipo. A primeira passada trouxe títulos, `.seg`, tabelas, badges e cartões; o que o protótipo tem e o app não tem (KPIs, filtros, avatares, barra lateral da Agenda) segue anotado como desvio em cada etapa.
- Hub de IA pelo `NavHub` (pendente da etapa 7).

Este é o plano para trazer o protótipo aprovado `frontend-novo` ("Órbita") para o app. O protótipo fica fora do git, em `docs/arvisx/prototipo/frontend-novo/` no clone de trabalho.

## Regras que valem em todas as etapas

- **Nenhuma função se perde.** A mudança é de lugar e de aparência. Não entra função, fluxo nem botão novo.
- **Fiel ao protótipo.** Os textos ficam como estão. A única troca de vocabulário aprovada é "Negócio" para "Lead".
- **O onboarding guiado pelo Vix fica como está:** agente, funil, canal, publicar e primeira resposta, com holofote, mapa de estações e "Faz pra mim". A chave do assistente continua no cartão do Vix.
- **Sem dado de mentira em produção.** Ícones de marca são os oficiais.
- **Criar e configurar abrem em modal pequeno.** Cada sub-tela tem endereço próprio. Telas usam skeleton, e botões mostram spinner.
- **Contraste conferido nos dois temas.** O escuro é o padrão, e o claro continua disponível.
- **A marca própria (white-label) não pode quebrar.** Isso vale para `cssDaMarca`, para a régua de contraste e para os testes `branding-*`. Token novo não usa o sufixo `-soft`, porque `extrairRegua` trata `-soft` como superfície tingida.
- **Telas dos agentes de comentários ficam fora desta frente.**
- **Fluxo de git:** cada etapa sai de `visual/integracao`, abre PR com base `visual/integracao` e é mesclada com o CI verde. A ida para a `main` e o deploy ficam com o coordenador, depois de todas as etapas.

## Decisão: tela de entrada (login) só muda as cores

Decisão do Lucas (14/12/2026). A fachada de acesso — `app/(public)/layout.tsx`, login, MFA, esqueci a senha e trocar senha — fica com o layout, a estrutura, os textos e os elementos de hoje. Nenhuma etapa redesenha essas telas, e o login do protótipo `frontend-novo` NÃO é usado. Muda só a paleta: o painel continua escuro nos dois temas, trocando o petróleo e o ouro antigos pelo navy (`#111a2b`) e o ouro do Órbita; o celular de amostra do painel (`fachada.css`) usa as superfícies escuras do Órbita; o formulário deixou de ser preso no claro e segue o tema, escuro por padrão, com os tokens da etapa 1. Feito no PR da branch `visual/login-cores`.

## Decisão: paleta "Cinza claro" e o app abre no claro (16/12/2026)

Decisão do Lucas. O desenho Órbita fica; mudam só as cores. Branco e cinza dominam (fundo `#eff0f2`, cartões `#ffffff`), o botão principal é cinza-chumbo (`#3d434b`, `--color-cta`) e o verde entra no lugar do ouro como sinal (`--color-ouro*` = `#2e9b6e` / texto `#1c6e4d`). A rampa do accent é `rampaDeSemente("#1c6e4d")`. Sem escolha salva, o app abre no **claro**; o escuro segue no menu do usuário. O logo da marca não muda. Comparação das opções em `docs/arvisx/prototipo/frontend-novo/comparar-cores.html` (fora do git).

Etapas 24, 26, 27, 28 e 29: conferidas em 16/12 — as telas já pintam pelos tokens, então a paleta nova chega nelas sem mudança de componente. A segunda passada das etapas 8 a 25 contra os prints ficou para depois da entrada em produção (decisão do Lucas, 16/12).

## Desvio aprovado: lápis no nome do contato no painel do inbox (21/12/2026)

Aprovado pelo Lucas em 21/12/2026. O protótipo `frontend-novo` (e o `ATENDIMENTO-PROTOTIPO-EXATO.md`) não tem edição de nome; o painel do contato no inbox ganha um lápis ao lado do nome, e clicar no nome ou no lápis abre o campo ali mesmo (`components/inbox/NomeDoContatoEditavel.tsx`). Salvar também renomeia o título dos negócios abertos que levavam o nome antigo. É o único desvio do protótipo nessa tela; qualquer redesign do painel mantém o componente no lugar do nome.

## Desvios da rodada de fidelidade — casca (21/12/2026)

Menu lateral, barra do celular, "Mais", Configurações e `components/ui` seguem o protótipo aprovado (`reorg.js`, `app.js`, `ds.css`/`app.css`/`areas.css`). O que mudou de lugar:

| Antes | Agora |
| --- | --- |
| Configurações, Guia de uso e Ajuda no rodapé fixo do menu | Configurações e "Ajuda e treinamento" no grupo Organização (protótipo); o Guia de uso segue dentro de Ajuda |
| Respostas rápidas, Casos e Roteadores no menu | Fora do menu, como no protótipo: Respostas rápidas pelo "Configurar" de Conversas; Casos e Roteadores nas abas de Agentes de IA e no hub de IA; todos no Ctrl K |
| "Setores e distribuição" não existia | Item do grupo Atendimento, leva a `/app/settings/atendimento` (funciona com o módulo Setores desligado) |
| "Painel" era "Painel de atendimento" no hub | Item "Painel" de Análise → `/app/painel` |
| Idioma e tema ao lado do avatar | Dentro do menu "…" da conta (Idioma em submenu; Alternar tema com o atalho de sempre) |
| Admin da plataforma só pelo Modo administrador | Item "Admin da plataforma" no menu "…" (só dono do servidor) → `/admin/dashboard` |
| Configurações listava as telas de toda área | Você, Empresa e Acesso por sistemas (protótipo). Equipe, LGPD, Ouvidoria, Extensões, Automações e Setores moram no menu; as telas que o protótipo põe no "Configurar" da área ficam também em "Outras configurações", no fim do índice, até cada frente encaixar o `BotaoConfigurarDaArea` |
| Busca do índice de Configurações | Filtra os itens pelo nome, na própria tela |
| Bolinha de pendência em grupo fechado | Não entrou: pediria uma consulta a mais por grupo |
| Borda de controle (botão secundário, campo) em `--c-line-strong`, 1,6:1 | Fica em `border-control` (3:1, WCAG 1.4.11, cerca `contraste-dos-tokens-de-base`): a borda do protótipo some para quem tem vista cansada |
| Respiro do conteúdo 24px (`p-6` do `<main>`) | Igual ao `.page`: 16px no celular, 32/40px de 1024px para cima (`respiro-da-pagina`); Inbox, editor de canvas e Meta Ads saem com `tela-cheia` |
| Celular abaixo de 768px (`md`) | Celular abaixo de 1024px (`lg`), o corte do protótipo: menu lateral só de 1024px para cima; abaixo, cabeçalho e barra de abas |
| Cabeçalho do celular com hambúrguer, organização, busca, sino, idioma, tema e conta | `.mhead` do protótipo: título da tela, busca e orbe do Vix. A organização ("Trocar de empresa"), os avisos, o idioma, o tema, o Admin da plataforma e o Sair estão na tela "Mais"; o título vem do `<h1>` da tela, que sai da vista no celular como o `.page__head` |
| Gaveta de navegação no celular (hambúrguer) | Tela "Mais" (`/app/mais`), aberta pela quinta aba; os atalhos externos da empresa aparecem nela, depois dos grupos do menu |

## Desvios da rodada de fidelidade — operação (21/12/2026)

Respostas rápidas, Radar, Conexões, Campanhas, Cadências, Webhooks/Automações, Cold Call, Nuvemshop, Atividades, Chamadas, Importações e Produtos seguem o protótipo aprovado (`completo-*.js`, `kit.js`, `reorg.js`). O que mudou de lugar ou ficou diferente:

| Antes | Agora |
| --- | --- |
| Webhooks em `/app/webhooks`, com abas internas (Receber dados · Leads recebidos · Automações · Atividade) | Área Automações do protótipo: `/app/automacoes` (Automações), `/app/automacoes/webhooks` (Receber dados, `?aba=leads`, `?aba=atividade`) e `/app/automacoes/followups` (Follow-ups, `?aba=fila`). As abas internas subiram para as abas da área (`ABAS_DA_AREA.automacoes`); `/app/webhooks` redireciona, e `/app/ai/followups` continua valendo |
| Fila de Follow-ups com contador na aba ("Fila 42") | A aba da área não tem contador: `AbasDaArea` (casca) não recebe número. Pendente da casca |
| Excluir grupo de respostas sem confirmação | Confirmação "As respostas dele continuam na lista." (texto do protótipo) |
| Campanha: chip "Entregues" no filtro de destinatários | Saiu do filtro: o contador "Entregues" do Progresso do envio vira botão e filtra a lista (22/12) |
| Conexões: "Detalhes para suporte" só com erro | Recolhível sempre que há número ou erro: sessão, estado e último evento por número, e o botão "Copiar detalhes" (22/12) |
| Conexões: "Proxy de saída" como recolhível | Seção do cartão com título, origem e o botão com escudo; o formulário abre embaixo do botão |
| Conexões: "Contatos novos entram no funil padrão (nome)" | Sem o nome do funil padrão (o protótipo não mostra); com o interruptor desligado, a frase fica e a linha "Sem efeito…" vem embaixo |
| Conexões: "Conversas novas criam negócio no funil" | "Conversas novas criam lead no funil" (texto do protótipo) |
| Produtos: Editar, Fotos (n) e Desativar à vista na linha | No menu "⋯" da linha. O protótipo tem "Excluir"; o app só desativa, então fica "Desativar/Reativar" |
| Produtos: "Baixar planilha modelo" e a regra da coluna foto soltos na tela | Na janela "Importar planilha de produtos" |
| Produtos: texto explicativo no cartão "Catálogo por feed" | Saiu (o protótipo não tem); o cartão vem depois da paginação |
| Importações: arquivo e conferência num cartão na tela | Na gaveta "Importar arquivo" (botão do cabeçalho), com a conferência e o dono da carteira |
| Importações: cartão "Progresso da importação" | Não entrou: o app não guarda lotes enviados por lote; o estado aparece na etiqueta da linha |
| Status cru das importações (`completed`) | Etiquetas "Lote processado", "Processando", "Falhou" |
| Radar: "Com atendente" sem nome | Nome de quem atende embaixo, pela lista de membros |
| Cold Call sem funil: título solto e cartão com ícone | Cabeçalho do kit e `K.card("Monte sua fila de ligações")` |
| Telas com `p-6` próprio dentro do `<main>` | Sem respiro próprio: vale o `respiro-da-pagina` da casca |
| Layout de celular abaixo de 768px (`md:`) | Abaixo de 1024px (`lg:`) nas telas da operação, como a casca pediu. Celular: aguarda protótipo mobile (nenhum outro ajuste de celular) |
| Radar: linha do lead com título do negócio e "parado há" | "aberta há X" (protótipo); o título do negócio sai da linha e segue no card do funil (22/12) |
| Radar: "Assumir" só em demanda sem dono | "Assumir" em toda demanda com conversa, como no protótipo; "Ver compromisso" só aparece quando há compromisso (22/12) |
| Radar: proposta vencida só com o título | "P-NNNN · título" e "contato · venceu em dd/mm · parado há N dias", do banco (22/12) |
| Conexões: "Gerar novo QR" em todo número parado | Só no número que nunca pareou e está em FAILED/STOPPED (segurança: não derruba sessão viva) (22/12) |
| Automações: ícone FlowArrow em "Montar no designer" | Ícone `route` do protótipo (22/12) |
| Gatilho "Quando um negócio for ganho/perdido" | "Quando um lead for ganho/perdido" (texto do protótipo) (22/12) |
| Extensões: cartão "Admitir catálogo" no topo da tela, em duas colunas, com texto explicativo | Primeiro cartão da aba Catálogo (`K.card("Oriente o trabalho com novos guias")`), sem o parágrafo explicativo, com "Antes de admitir" recolhido (22/12) |
| Extensões: dica "SHA-256 conferido ao escolher" do protótipo | Não entrou: o app confere o SHA-256 ao admitir, não ao escolher; a frase seria falsa (22/12) |
| Extensões: "Atividade recente" com o id do pedido à vista | Cartão com lista (recibo, "Tipo · alvo", "quando · estado"); o id do pedido fica no `title` da linha (22/12) |
| Extensões: categoria "Todas as categorias" | "Todas" (protótipo); as categorias seguem as do app (Produtividade, Vendas, Atendimento) (22/12) |
| Equipe (`/app/team`) com `md:p-6` próprio | Sem respiro próprio (achado da casca; nenhuma frente era dona) (22/12) |
| Atividades: contadores em 4 colunas | `kgrid` de 180px do protótipo (3 cartões de ~215px), número 22px (22/12) |
| Extensões › Admitir catálogo: dica "SHA-256 conferido ao escolher" no campo do arquivo | Sem a dica: o app não confere o arquivo ao escolher (o resumo SHA-256 só vira a chave do pedido ao admitir); a frase seria falsa (decisão do dono, 22/12) |
| Cold Call: coluna "Contatos" mostrava o título do negócio | Mostra o nome do contato, como o protótipo; a busca procura no nome do contato E no título do negócio (decisão do dono, 22/12) |
| Cold Call: guia "Como deixar o Cold Call funcionando" abria sozinho na primeira visita | Abre pela aba "Como configurar", como no protótipo (a marca "visto" do navegador segue gravada ao fechar) (22/12) |
| Novo canal: ícones de traço (WhatsApp, Instagram) e sem Configurar | Logotipos oficiais (WhatsApp em verde da marca, Instagram em gradiente), "Configurar" da área no cabeçalho e largura de 780px (22/12) |
| Prospecção | Topo refeito como o protótipo: "Configurar busca" em cartão sempre aberto (chave em meia largura, "Salvar chave" pequeno), Voz e vocabulário em 2 colunas, Pausa da IA recolhível, "1. Encontrar empresas" em largura toda com abas sublinhadas, "Suas campanhas" em cartão com o vazio dentro, etapas 2 e 3 empilhadas. Conferir pela foto o miolo (2. Preparar / 3. Acompanhar) |
| Prospecção: lista de campanhas em botões agrupados por nicho, com "Arquivar" em cada uma | Seletor "Campanha aberta" no título de "Suas campanhas", com um grupo por nicho (#4956); Arquivar/Desarquivar no menu ⋯ da campanha. O protótipo só mostra uma campanha (22/12, operacao-prospeccao) |
| Prospecção: etiqueta "Prioridade média" ao lado do nome da campanha (protótipo) | Etiqueta da situação da campanha (Pausada, Em andamento…): o app não tem prioridade de campanha (22/12) |
| Prospecção: botões soltos no cartão (Pausar, Editar ritmo, Usar lista, Editar instrução, Adicionar, Retomar, Baixar lista) e formulários abertos no cartão | Fileira Pausar · Retomar · Editar ritmo · Ver arquivadas sempre à vista (desabilitada quando não vale) e menu ⋯ com Pausar, Retomar, Editar ritmo, Editar instrução e critérios, Adicionar empresas, Usar lista em outra campanha, Baixar lista e Arquivar; cada um abre janela (`prosp-ritmo`, `xc2-prosp-*`) (22/12) |
| Prospecção: "Voz: nome" na linha do ritmo | Saiu da linha (o protótipo não tem); a voz continua no cartão "Voz e vocabulário" (22/12) |
| Prospecção: janela em texto "Seg, Ter, Qua, Qui, Sex, 7h–12h" | "seg a sex, 7h às 12h" (protótipo); dias soltos continuam separados por vírgula (22/12) |
| Prospecção: ritmo (máximo em 24 h e intervalo) como campos da etapa 2 do rascunho | Botão "Editar ritmo" abre a mesma janela do ritmo da campanha pausada; no rascunho ela edita o formulário, que só vai ao servidor no "Iniciar" (22/12) |
| Prospecção: rascunho em conversa sem agente escondia o formulário e o "Iniciar" | Formulário à vista embaixo da conversa (protótipo); o "Iniciar" fica desabilitado até a conversa entregar o agente (22/12) |
| Prospecção: blocos da etapa 2 abertos | Recolhíveis do protótipo (horário próprio, entrada no funil, opção de parar, etiquetas/base legal/arquivo); abrem sozinhos quando há problema dentro, para o "Iniciar" desabilitado ter motivo à vista (22/12) |
| Prospecção: colunas Empresa e Informações com categoria, telefone, endereço, avaliações, e-mails e link do site | Linha curta do protótipo ("site · Instagram · WhatsApp verificado", "Sem site"); a ficha inteira foi para a gaveta "Detalhes da empresa" (`prosp-auditoria`), aberta pelo botão "Score N" (ou "A verificar") (22/12) |
| Prospecção: "Prioridade N", veredito e "Ver detalhes" na coluna Auditoria | Botão "Score N" (veredito no `title`); "Prioridade N" e o veredito ficam no topo da gaveta (22/12) |
| Prospecção: filtros em chips que somam (E) | Botão "Filtrar:" com a cara do seletor do protótipo; abre um menu com marcas, os filtros somam (E) e o botão diz "Todas", o nome do filtro ou "N filtros" (decisão do dono, 22/12) |
| Prospecção: sem "Motivo do primeiro contato" | Seletor do protótipo na etapa 2 (e na janela Editar instrução e critérios), com "Pela auditoria de cada empresa" como padrão. Grava `motivo_do_contato` na `config` (sem migration); a escolha entra na instrução da primeira mensagem e no contexto das respostas; fica de fora (e o seletor desabilitado) com "Prompt do agente" ou sem a ficha digital (decisão do dono, 22/12) |
| Prospecção: construtor com o modo em abas (Configurar conversando / Testar como cliente) e o Publicar dentro do resumo | "Modo do assistente" em segmento do protótipo (Configurar conversando · Usar agente existente / configurar manualmente, que leva ao modo manual); "Testar como cliente" e "Publicar e usar agente" na fileira de baixo; continuidade em interruptor; "Resumo do agente" em cartão com as definições em 2 colunas (22/12) |
| Prospecção: "Marcar todas" | Saiu (o protótipo não tem): a caixa do cabeçalho da tabela marca e desmarca todas (22/12) |
| Prospecção: contagens nos rótulos ("Sites verificados: 3 de 4", "Verificar agora (2)", "Mostrar desmarcadas (1)", "Excluir desmarcadas (1)") | Mantidas: o protótipo mostra só o número, mas o total e as contagens dizem o que o botão vai fazer (22/12) |
| Prospecção: excluir desmarcadas com confirmação na linha | Janela "Excluir desmarcadas" com "Confirmar exclusão" (22/12) |
| Prospecção: planilha com o campo "Público ou segmento" | Mantido (o protótipo não tem): é o nicho da campanha, que agrupa a lista e preenche as etiquetas (22/12) |
| Prospecção: ordenar "Prioridade" | "Score" (mesmo critério) (22/12) |

## Etapa 1 — fundação (feita)

- **Tokens** (`app/globals.css`):
  - Paleta do protótipo nos dois temas, com o escuro como padrão.
  - Rampa navy gerada por `rampaDeSemente("#15213e")`.
  - Ouro como sinal: `--color-ouro`, `--color-ouro-texto`, `--color-ouro-fundo`, `--color-ouro-linha`.
  - `--color-on-status`.
  - Raios 6/10/14/20 e sombras do protótipo.
  - A régua congelada (`lib/branding/regua-do-produto.ts`) foi regerada.
- **Fontes:** Onest no texto, Familjen Grotesk nos títulos, IBM Plex Mono nos rótulos. Todas são versionadas em `app/fonts`.
- **Componentes base** (`components/ui`), com a mesma API de antes:
  - Botão de canto 6px com controles de 40px.
  - Campos de canto 6px.
  - Etiqueta de 24px.
  - Aba com fio de ouro.
  - Interruptor verde quando ligado.
- **Casca:**
  - Menu em coluna sólida com fio à direita e grupos com rótulo mono em caixa alta.
  - Item ativo com fundo e barra de ouro.
  - Grupos renomeados para "Vendas e CRM" e "Agentes de IA".
  - A barra do celular ficou Conversas, Funil, Agenda, Contatos e Mais, com o ouro no item ativo.
  - Sem a folha flutuante: o conteúdo fica sobre `--color-bg`, e o cabeçalho do celular é translúcido.

### O que ficou diferente do protótipo na etapa 1, e por quê

1. **[Resolvido na etapa 1b]** **Os controles globais continuam no topo, no computador.** São eles: organização, busca, sino, aviso de proposta, painel do módulo e menu do usuário. No protótipo eles moram na coluna do menu.
   - Por que ficou assim: movê-los obriga a montar cada controle uma vez só, e não duas escondidas por CSS. Duas montagens duplicam `data-testid` e quebram os e2e no modo estrito. Também duplicariam a busca de avisos.
   - Fica para a **etapa 1b**: os controles vão para a coluna do menu com uma montagem só, e o `TopBar` fica só no celular.
2. **[Resolvido na etapa 1b]** **Os grupos do menu continuam abertos por padrão.** No protótipo, abrem só Atendimento, Vendas e CRM e o grupo da tela atual.
   - Por que ficou assim: os testes de unidade do menu contam com tudo aberto.
   - Fica para a etapa 1b, junto com o teste da dobra (`tests/e2e/navegacao.spec.ts`, 1280×900).
3. **O anel de foco segue o accent (navy), não o ouro.** Assim ele acompanha a cor do revendedor (`cssDaMarca`).
4. **No escuro, o accent é o degrau 300 da rampa.** O 400 não chega a 3:1 contra as superfícies escuras do protótipo. Por isso a cor exata de uma marca clara do cliente aparece um degrau acima no escuro (por exemplo, o amarelo `#f5c518` vira `#ffcc08`).
5. **As cores de estado (sucesso, aviso, erro, info) ficaram as da `main`.** São quase iguais às do protótipo, e a reconciliação de marca está calibrada nelas.
6. **Textos corridos ainda citam "CRM ›" e "Agente de IA ›"** em vários avisos, por exemplo "Cadastre em CRM › Ver tudo em CRM › Etapas do funil". Eles devem acompanhar os nomes novos dos grupos. Fica para a etapa de cada tela, com as traduções.

## Etapa 1b — controles globais no menu (feita)

PR #52 (base `visual/integracao`).

- **Controles na coluna do menu, no computador:** organização, busca (Ctrl K), sino e painel do módulo no alto; a conta, com idioma e tema ao lado, no rodapé. No menu recolhido (64px) eles ficam em coluna, só o ícone.
- **Uma montagem só:** a casca lê a largura por `useTelaLarga` (`lib/ui/tela-larga.ts`, corte de 48rem) e monta cada controle ou no menu (tela larga) ou no cabeçalho do celular (`TopBar`, agora `md:hidden`). Enquanto a largura é desconhecida (servidor e hidratação), os dois lugares reservam o espaço sem nada clicável. Nenhum `data-testid` duplica.
- **Painel do módulo:** o provider foi para `Sidebar`, ao lado do botão, fora do `<aside>`. O cartão de proposta em destaque continua montado no `TopBar` (é portal, aparece em qualquer largura).
- **`--altura-do-topo`:** 3.5rem no celular e 0 de `md` para cima. As telas que se dimensionam por `100dvh` (Inbox, Funil, Casos, Painel, editor de canvas, painel do módulo) descontam a variável, não o `3.5rem` literal.
- **Grupos do menu:** abrem por padrão Atendimento, Vendas e CRM e o grupo da tela atual. A escolha fica no navegador (`sidebar-grupos-abertos`). Grupo fechado continua na árvore com `hidden`.
- **Testes ajustados:** unitários do menu (`hidden: true` para links de grupo fechado, caso novo dos grupos abertos), e2e da dobra (mede só links à vista), de Atividades (abre o grupo Análise antes) e da lista do menu por empresa (`includeHidden`).

O que ficou diferente do protótipo:

- ~~O botão de recolher o menu continua na linha da logo (no protótipo ele fica na linha da busca). Os testes `sidebar-botao-recolher` prendem esse lugar.~~ → resolvido na fidelidade
- ~~O menu da conta tem os mesmos itens de antes (nome e e-mail, Modo administrador, Sair). Idioma e tema ficam como botões ao lado do avatar, e não dentro do menu: "trocar de idioma em dois cliques de qualquer tela" é contrato do `SeletorDeIdioma`, e os e2e de idioma clicam nele direto. Os itens a mais do menu do protótipo (Meu perfil, Notificações, Trocar de empresa, Ajuda) não entraram, para não criar porta nova.~~ → resolvido na fidelidade
- ~~A organização não mostra o nome do plano embaixo (o protótipo mostra "Plano Profissional"): a casca não tem esse dado.~~ → resolvido na fidelidade
- ~~O botão do Vix e o aviso de nova versão ficaram onde já estavam.~~ → resolvido na fidelidade

## Etapas seguintes

A ordem é a que o Lucas aprovou: Conversas, Funil, Contatos, Agenda, Propostas, Agentes de IA, e depois o resto do inventário.

Cada etapa:

1. Redesenha só as telas dela, seguindo o protótipo.
2. Confere a lista abaixo, item por item. A lista sai do `INVENTARIO.md` do protótipo, com 1259 funções no total.
3. Mede o contraste nos dois temas.
4. Roda a suíte e abre o PR em `visual/integracao`.

A coluna "rodada 4" do inventário (reorganização do menu, com 276 funções mudando de endereço, como Automações, Módulos e IA reduzida) **não está em nenhuma etapa de tela**. Ela é uma etapa própria de navegação, depois das telas. Os endereços antigos precisam continuar abrindo e levar ao novo.


### Etapa 2 — Conversas (99 funções)

**Estado: feita no PR #54** (base `visual/integracao`). Só aparência: nenhuma das 99 funções abaixo mudou de lugar ou de comportamento.

- Lista: título "Conversas" e "Iniciar conversa" (agora o botão principal) na mesma linha; linha da conversa como a `.conv` do protótipo (76px, 14px de respiro), a aberta em ouro (`bg-ouro-fundo` e fio de 3px), hora em mono, não lidas no selo vermelho.
- Cabeçalho da conversa com 64px, na superfície, nome na fonte de título. Passagem em aberto no cartão de ouro. Nota interna e o campo em modo nota em amarelo tracejado. Responder/Nota interna viraram segmento.
- Ficha do contato: títulos das seções em 13px no tom secundário.

Diferente do protótipo: os ícones de filtro do cabeçalho da lista não entraram (os filtros continuam na barra de filtros, como antes); o atalho "Comentários do Instagram e do Facebook" continua abaixo do cabeçalho; as etiquetas "Esperando a equipe"/"aguardando N min" continuam como o produto já as mostra (bolinha de comando com rótulo e posição na fila), sem selo novo; o painel lateral não ganhou avatar centralizado nem seções recolhíveis (seriam controles novos).

Telas do inventário: Atendimento › Inbox.

- [ ] Sem organização ativa: aviso + link "Configurar minha organização" — ``/app/inbox`` (`app/app/inbox/page.tsx`) · protótipo ``#/estados``
- [ ] Link direto da conversa (redireciona para /app/inbox?id=) — ``/app/inbox/[id]`` (`app/app/inbox/[id]/page.tsx`) · protótipo ``#/inbox/c/v1``
- [ ] Rascunho sugerido por link (?rascunho=): texto pré-preenchido ou aviso (expirado, já usado, não encontrado, de outra conversa) — ``/app/inbox`` (`components/inbox/Composer.tsx`) · protótipo ``#/inbox``
- [ ] Carregando inbox (skeleton) — ``/app/inbox`` (`app/app/inbox/loading.tsx`) · protótipo ``#/inbox``
- [ ] Layout em 3 colunas: lista, conversa, ficha do contato — ``/app/inbox`` (`components/inbox/InboxLayout.tsx`) · protótipo ``#/inbox``
- [ ] Arrastar divisórias para ajustar largura da lista e da ficha (duplo clique restaura, teclado) — ``/app/inbox`` (`components/inbox/InboxLayout.tsx`) · protótipo ``#/inbox``
- [ ] Celular: botão "Conversas" (voltar) e "Ficha" (abre ficha em painel lateral) — ``/app/inbox`` (`components/inbox/InboxLayout.tsx`) · protótipo ``#/inbox``
- [ ] Nenhuma selecionada: "Selecione uma conversa / Ou navegue com J e K" — ``/app/inbox`` (`components/inbox/InboxLayout.tsx`) · protótipo ``#/estados``
- [ ] "Conversa não encontrada ou fora do seu acesso." — ``/app/inbox`` (`components/inbox/InboxLayout.tsx`) · protótipo ``#/estados``
- [ ] Suporte: acompanhamento somente leitura (composer e atalhos travados) — ``/app/inbox`` (`components/inbox/InboxLayout.tsx`) · protótipo ``#/inbox``
- [ ] Abas da fila: Automático, Fila, Minhas, Todas, Fechadas, Arquivadas (com contadores e setas Aba anterior/Próxima aba) — ``/app/inbox`` (`components/inbox/InboxFilters.tsx`) · protótipo ``#/inbox``
- [ ] Buscar por nome, telefone ou última mensagem — ``/app/inbox`` (`components/inbox/InboxFilters.tsx`) · protótipo ``#/inbox``
- [ ] Alternar "Não lidos" — ``/app/inbox`` (`components/inbox/InboxFilters.tsx`) · protótipo ``#/inbox``
- [ ] Alternar "Grupos" (só conversas de grupo) — ``/app/inbox`` (`components/inbox/InboxFilters.tsx`) · protótipo ``#/inbox``
- [ ] Filtrar por número de WhatsApp (Todos os números / Número removido) — ``/app/inbox`` (`components/inbox/InboxFilters.tsx`) · protótipo ``#/inbox``
- [ ] Filtrar por tag: busca de etiqueta, múltiplas, modo Todas (E) / Qualquer uma (OU), "Todas as tags" limpa — ``/app/inbox`` (`components/inbox/InboxFilters.tsx`) · protótipo ``#/estados``
- [ ] Filtrar por atendente (Todos os atendentes / Atendente removido) — ``/app/inbox`` (`components/inbox/SeletorDeAtendente.tsx`) · protótipo ``#/inbox``
- [ ] Filtros lembrados por organização — ``/app/inbox`` (`components/inbox/InboxLayout.tsx`) · protótipo ``#/inbox``
- [ ] Botão "Nova conversa" (iniciar conversa) — ``/app/inbox`` (`components/inbox/PainelIniciarConversa.tsx`) · protótipo ``#/inbox``
- [ ] Iniciar conversa: Para quem (Contato existente busca por telefone/nome ou Novo contato com Nome opcional), Primeira mensagem opcional, Usar modelo de mensagem, Criar conversa (abre atribuída a você) — ``/app/inbox`` (`components/inbox/PainelIniciarConversa.tsx`) · protótipo ``#/inbox``
- [ ] Atalho "Comentários do Instagram" (gerente/admin com conexão direta) — ``/app/inbox`` (`components/inbox/AtalhoDosComentarios.tsx`) · protótipo ``#/inbox``
- [ ] Item da lista: nome, canal "Entrou por", última mensagem, tempo esperando ("Aguardando"/"Desde quando o cliente espera resposta"), posição "na fila", atendente, selos Grupo/Bloqueado/Anonimizado, não lidas — ``/app/inbox`` (`components/inbox/ConversationListItem.tsx`) · protótipo ``#/inbox``
- [ ] Marcar conversa como "Exemplo para a IA" / "Deixar de usar como exemplo" — ``/app/inbox`` (`components/inbox/ConversationListItem.tsx`) · protótipo ``#/inbox``
- [ ] Checkbox selecionar conversa e "Selecionar todas" visíveis — ``/app/inbox`` (`components/inbox/ConversationList.tsx`) · protótipo ``#/estados``
- [ ] Carregar mais conversas (paginação) — ``/app/inbox`` (`components/inbox/ConversationList.tsx`) · protótipo ``#/inbox``
- [ ] Lista carregando / "Erro ao carregar conversas." / aviso aba Grupos vazia (ligar em Conexões › Grupos) — ``/app/inbox`` (`components/inbox/ConversationList.tsx`) · protótipo ``#/estados``
- [ ] Vazio por filtro: "Nenhuma conversa com esses filtros" + filtros ativos + Limpar filtros — ``/app/inbox`` (`components/inbox/EmptyPorFiltro.tsx`) · protótipo ``#/inbox``
- [ ] Ações em lote: Marcar como lida, Arquivar, Pausar IA, Devolver ao automático, Limpar seleção, contador de selecionadas — ``/app/inbox`` (`components/inbox/BarraDeAcoesEmLote.tsx`) · protótipo ``#/inbox``
- [ ] Transferir em lote: Para quem (atendente), Motivo opcional — ``/app/inbox`` (`components/inbox/BarraDeAcoesEmLote.tsx`) · protótipo ``#/inbox``
- [ ] Cabeçalho da conversa: nome, status (Aberta/Fechada/Resolvida/Arquivada), selo da janela, logo do canal, "Entrou por", atendente — ``/app/inbox`` (`components/inbox/ConversationHeader.tsx`) · protótipo ``#/inbox``
- [ ] Faixa "Este cliente pertence à carteira de {nome}" — ``/app/inbox`` (`components/inbox/FaixaDaCarteira.tsx`) · protótipo ``#/inbox``
- [ ] Selo da janela 24h: tempo restante, "Janela fechada há", "O cliente nunca escreveu" — ``/app/inbox`` (`components/inbox/JanelaSelo.tsx`) · protótipo ``#/estados``
- [ ] Buscar nesta conversa (barra de busca nas mensagens carregadas, Esc fecha) — ``/app/inbox`` (`components/inbox/InboxLayout.tsx`) · protótipo ``#/inbox``
- [ ] Assumir conversa (atendimento automático para) — ``/app/inbox`` (`components/inbox/ConversationHeader.tsx`) · protótipo ``#/inbox``
- [ ] Liberar conversa (fica sem dono; volta à fila ou ao automático) — ``/app/inbox`` (`components/inbox/ConversationHeader.tsx`) · protótipo ``#/inbox``
- [ ] Devolver ao automático — ``/app/inbox`` (`components/inbox/ConversationHeader.tsx`) · protótipo ``#/inbox``
- [ ] Pausar o automático (dono não muda) — ``/app/inbox`` (`components/inbox/ConversationHeader.tsx`) · protótipo ``#/inbox``
- [ ] Transferir conversa: escolher atendente (Admin/Gestor/Atendente), Motivo opcional, Continuar por outro número conectado (Conectado/Desconectado) — ``/app/inbox`` (`components/inbox/ReassignDialog.tsx`) · protótipo ``#/inbox``
- [ ] Lembrar (snooze): Em 1 hora, Em 3 horas, Em 24 horas; Lembrete ativo / Cancelar lembrete — ``/app/inbox`` (`components/inbox/SnoozeButton.tsx`) · protótipo ``#/inbox``
- [ ] Fechar esta conversa? (contato com equipe: Manter com a equipe / Devolver ao automático ao fechar) — ``/app/inbox`` (`components/inbox/ConversationHeader.tsx`) · protótipo ``#/inbox``
- [ ] Reabrir conversa encerrada — ``/app/inbox`` (`components/inbox/ConversationHeader.tsx`) · protótipo ``#/inbox``
- [ ] Arquivar esta conversa? (encerra e guarda em Arquivadas) — ``/app/inbox`` (`components/inbox/ConversationHeader.tsx`) · protótipo ``#/inbox``
- [ ] Marcar este contato como pessoal? / Desmarcar pessoal (tira/devolve da operação) — ``/app/inbox`` (`components/inbox/ConversationHeader.tsx`) · protótipo ``#/inbox``
- [ ] Ver contato (abre ficha completa) — ``/app/inbox`` (`components/inbox/ConversationHeader.tsx`) · protótipo ``#/inbox``
- [ ] Videochamada: Abrir sala em nova aba, Copiar link, Enviar link na conversa — ``/app/inbox`` (`components/inbox/VideoCallButton.tsx`) · protótipo ``#/inbox``
- [ ] Participantes: Quem participa, Convidar colega para atender junto (Escolha o colega), Remover participante, Sair do atendimento — ``/app/inbox`` (`components/inbox/ParticipantesDaConversa.tsx`) · protótipo ``#/inbox``
- [ ] Fio de mensagens com separadores Hoje/Ontem/data — ``/app/inbox`` (`components/inbox/ChatThread.tsx`) · protótipo ``#/inbox``
- [ ] Carregar mais antigas; "Novas mensagens · Ir para o fim" — ``/app/inbox`` (`components/inbox/ChatThread.tsx`) · protótipo ``#/estados``
- [ ] Mensagens carregando / "Erro ao carregar mensagens." + Tentar novamente / "Nenhuma mensagem nesta conversa." — ``/app/inbox`` (`components/inbox/ChatThread.tsx`) · protótipo ``#/estados``
- [ ] Balão: autor (Cliente/Atendente/Automação/Sistema/Celular), hora, status Enviada/Entregue/Lida/Falhou/Aguardando conexão, editada, reações — ``/app/inbox`` (`components/inbox/MessageBubble.tsx`) · protótipo ``#/inbox``
- [ ] Opções da mensagem: Responder, Encaminhar, Editar mensagem, Apagar para todos, Ocultar no CRM / Restaurar no CRM — ``/app/inbox`` (`components/inbox/MessageBubble.tsx`) · protótipo ``#/inbox``
- [ ] Reenviar mensagem falhada ("Enviar esta mensagem de novo?") — ``/app/inbox`` (`components/inbox/MessageBubble.tsx`) · protótipo ``#/inbox``
- [ ] Mensagem "Pulada pela agenda" com link Abrir compromisso — ``/app/inbox`` (`components/inbox/MessageBubble.tsx`) · protótipo ``#/estados``
- [ ] Mensagem apagada / mídia apagada pela política de retenção / Modelo do WhatsApp / Opções enviadas ao cliente — ``/app/inbox`` (`components/inbox/MessageBubble.tsx`) · protótipo ``#/inbox``
- [ ] Encaminhar mensagem: Buscar conversa, escolher conversa destino — ``/app/inbox`` (`components/inbox/EncaminharDialog.tsx`) · protótipo ``#/inbox``
- [ ] Mídias: áudio (play, velocidade, progresso), imagem (ampliar), vídeo, documento (Baixar), localização (Abrir no mapa), cartão de contato (Abrir conversa), sticker, Mídia indisponível — ``/app/inbox`` (`components/inbox/media/MediaRenderer.tsx`) · protótipo ``#/inbox``
- [ ] Nota interna no fio (só o time vê), Excluir nota — ``/app/inbox`` (`components/inbox/NoteCard.tsx`) · protótipo ``#/inbox``
- [ ] Cartão de passagem da IA: O cliente quer, Resumo da IA, Últimas palavras, se o cliente foi avisado, Assumir e responder — ``/app/inbox`` (`components/inbox/PassagemCard.tsx`) · protótipo ``#/inbox``
- [ ] Cartão "Anúncio da Meta" com Ver anúncio — ``/app/inbox`` (`components/inbox/AnuncioCard.tsx`) · protótipo ``#/inbox``
- [ ] Aviso de retenção/veto acima do composer — ``/app/inbox`` (`components/inbox/RetentionNotice.tsx`) · protótipo ``#/inbox``
- [ ] "O número desta conversa não está conectado" + Responder por outro número — ``/app/inbox`` (`components/inbox/NumeroForaDoAr.tsx`) · protótipo ``#/estados``
- [ ] Janela 24h fechada: escolher modelo aprovado e Enviar modelo (link de mídia, salvar link no modelo; sem modelos → Conexões › Templates) — ``/app/inbox`` (`components/inbox/JanelaFechadaAviso.tsx`) · protótipo ``#/inbox``
- [ ] Composer: modo Responder / Nota interna — ``/app/inbox`` (`components/inbox/Composer.tsx`) · protótipo ``#/inbox``
- [ ] Caixa de texto (Enter envia, Shift+Enter quebra linha) e botão Enviar — ``/app/inbox`` (`components/inbox/Composer.tsx`) · protótipo ``#/inbox``
- [ ] Composer bloqueado: "Assuma esta conversa para responder" + Assumir; conversa fechada; motivo de bloqueio com "Abrir a conversa" — ``/app/inbox`` (`components/inbox/Composer.tsx`) · protótipo ``#/estados``
- [ ] Responder a mensagem citada (Cancelar resposta) — ``/app/inbox`` (`components/inbox/Composer.tsx`) · protótipo ``#/inbox``
- [ ] Anexar: Fotos e vídeos, Documento, Contato — ``/app/inbox`` (`components/inbox/composer/AttachMenu.tsx`) · protótipo ``#/inbox``
- [ ] Arrastar/colar arquivo para anexar ("Solte o arquivo para anexar") — ``/app/inbox`` (`components/inbox/Composer.tsx`) · protótipo ``#/inbox``
- [ ] Prévia do anexo: Legenda opcional, Remover imagem, Enviar — ``/app/inbox`` (`components/inbox/composer/AttachmentPreviewDialog.tsx`) · protótipo ``#/inbox``
- [ ] Enviar contato: buscar na base ou informar Nome/Telefone — ``/app/inbox`` (`components/inbox/composer/ContactPickerDialog.tsx`) · protótipo ``#/inbox``
- [ ] Gravar áudio (cancelar/enviar; erro de microfone) — ``/app/inbox`` (`components/inbox/composer/AudioRecorder.tsx`) · protótipo ``#/inbox``
- [ ] Emoji — ``/app/inbox`` (`components/inbox/composer/EmojiButton.tsx`) · protótipo ``#/inbox``
- [ ] Menção @ de atendentes na nota — ``/app/inbox`` (`components/inbox/composer/MentionMenu.tsx`) · protótipo ``#/inbox``
- [ ] Respostas rápidas pelo atalho / (Templates de script) — ``/app/inbox`` (`components/inbox/composer/TemplateMenu.tsx`) · protótipo ``#/inbox``
- [ ] Barra de recursos: Respostas rápidas / Respostas do grupo / Abordagem (recolhível) — ``/app/inbox`` (`components/inbox/composer/BarraDeRecursos.tsx`) · protótipo ``#/inbox``
- [ ] Aviso de variáveis {{nome}} literais quando contato sem nome — ``/app/inbox`` (`components/inbox/Composer.tsx`) · protótipo ``#/inbox``
- [ ] Sugerir resposta (IA) — ``/app/inbox`` (`components/inbox/composer/DraftReplyButton.tsx`) · protótipo ``#/inbox``
- [ ] Revisão da sugestão: Aprovar e enviar, Rejeitar com feedback, obsoleta, ações propostas — ``/app/inbox`` (`components/inbox/composer/ReplyReviewPanel.tsx`) · protótipo ``#/inbox``
- [ ] J próxima, K anterior, R focar resposta, A assumir, E fechar (confirma), ? atalhos, Enter/Shift+Enter — ``/app/inbox`` (`components/inbox/InboxKeyboardShortcuts.tsx`) · protótipo ``#/inbox``
- [ ] Atalhos de teclado (ajuda) — ``/app/inbox`` (`components/inbox/ShortcutsHelpDialog.tsx`) · protótipo ``#/inbox``
- [ ] Recolher/Expandir painel do contato — ``/app/inbox`` (`components/inbox/CRMSidePanel.tsx`) · protótipo ``#/inbox``
- [ ] Personalizar lateral: mostrar/ocultar e reordenar módulos, Restaurar padrão, Salvar — ``/app/inbox`` (`components/inbox/DialogoDosModulos.tsx`) · protótipo ``#/inbox``
- [ ] Ficha sem conversa: "Selecione uma conversa para ver detalhes do contato." — ``/app/inbox`` (`components/inbox/CRMSidePanel.tsx`) · protótipo ``#/estados``
- [ ] Módulo Contato (dados, Ver contato) — ``/app/inbox`` (`components/inbox/CRMSidePanel.tsx`) · protótipo ``#/inbox``
- [ ] Módulo Tags do contato e tags do negócio (adicionar, criar com cor, remover) — ``/app/inbox`` (`components/inbox/ContactTagsEditor.tsx`) · protótipo ``#/inbox``
- [ ] Módulo Carteira — ``/app/inbox`` (`components/inbox/CRMSidePanel.tsx`) · protótipo ``#/inbox``
- [ ] Módulo Anúncio de origem: Campanha, Conjunto, Anúncio, data do clique — ``/app/inbox`` (`components/inbox/AnuncioDoContato.tsx`) · protótipo ``#/inbox``
- [ ] Módulo Sobre a empresa: Site, Endereço, Avaliações Google, E-mails, Redes sociais — ``/app/inbox`` (`components/inbox/LeadEnrichment.tsx`) · protótipo ``#/inbox``
- [ ] Módulo Tags da conversa (adicionar, criar com cor, remover) — ``/app/inbox`` (`components/inbox/ConversationTagsEditor.tsx`) · protótipo ``#/inbox``
- [ ] Módulo Demandas abertas: estado, próximo passo, Marcar próximo passo, Marcar compromisso — ``/app/inbox`` (`components/inbox/CRMSidePanel.tsx`) · protótipo ``#/inbox``
- [ ] Encerrar demanda: Desfecho (Resolvida, Convertida, Perdida, Não procede etc.), Confirmar desfecho — ``/app/inbox`` (`components/inbox/CRMSidePanel.tsx`) · protótipo ``#/inbox``
- [ ] Módulo Tarefas desta demanda (+ Nova tarefa) — ``/app/inbox`` (`components/inbox/TarefasDaDemanda.tsx`) · protótipo ``#/inbox``
- [ ] Módulo Follow-up: escolher fluxo, Iniciar / Parar follow-up — ``/app/inbox`` (`components/inbox/FollowupDoContato.tsx`) · protótipo ``#/inbox``
- [ ] Módulo Memória do contato (fatos duráveis) — ``/app/inbox`` (`components/inbox/CRMSidePanel.tsx`) · protótipo ``#/inbox``
- [ ] Módulo Respostas dos roteiros de atendimento — ``/app/inbox`` (`components/inbox/CRMSidePanel.tsx`) · protótipo ``#/inbox``
- [ ] Módulo Negócios recentes: etapa do funil, campos extras, Novo negócio, Abrir no funil, Levar para outro funil — ``/app/inbox`` (`components/inbox/CRMSidePanel.tsx`) · protótipo ``#/inbox``
- [ ] Módulos Últimas compras e Pedidos recentes — ``/app/inbox`` (`components/inbox/CRMSidePanel.tsx`) · protótipo ``#/inbox``
- [ ] Módulo Atividade (linha do tempo) — ``/app/inbox`` (`components/inbox/CRMSidePanel.tsx`) · protótipo ``#/inbox``
- [ ] Módulo Acervo: Perguntar ao acervo (busca RAG com origem dos trechos) — ``/app/inbox`` (`components/inbox/AcervoSearch.tsx`) · protótipo ``#/inbox``

#### Desvios da 2ª passada (Conversas, 21/12/2026)

Mudanças de lugar (nenhuma função saiu):

| Função | Antes | Agora |
|---|---|---|
| Etiquetas do contato e da conversa | chips no cartão da lista | cabeçalho da conversa, ao lado do nome (decisão de 21/12, "Opção 2"); continuam no painel e no filtro da lista |
| Pôr/tirar etiqueta | só no painel do contato | também no cabeçalho: "+" (busca, "Contato" ou "Só esta conversa"), "x" no chip, "+N" com a lista inteira |
| Selo do ciclo de vida ("Aberta"/"Fechada") | linha do nome | à direita, antes dos ícones (protótipo `.chat__head`); some no celular como no protótipo |
| Porta "Ver dados de …" | avatar + nome + sublinha, um botão só | o nome (o avatar continua atalho de mouse); os chips têm botões próprios |
| Editar o nome do contato (PR #90) | — | lápis no nome, topo do painel do contato (`NomeDoContatoEditavel`, `h2`) |

O que o protótipo mostra e ainda não está igual:

- ~~Ícone "Abrir lead" (funil) no cabeçalho: o cabeçalho não tem o negócio aberto em mãos (ele vem do `crm-summary`, lido só pelo painel, que já mede mais de 1 s). Fica no painel ("Abrir no funil") até existir uma leitura leve do negócio aberto.~~ → resolvido na fidelidade (o ícone leva a `/app/contacts/<id>/lead-aberto`, que acha o negócio aberto só no clique).

#### Decisão aprovada: cabeçalho F1 da conversa (16/12/2026)

Aprovado pelo Lucas em 16/12/2026: "no cabeçalho, chip do canal ao lado de 'Aberta' e na sublinha responsável · telefone. Ações (Assumir/Reabrir/Transferir/Fechar) saem do cabeçalho para o '…' e a faixa de estado; cabeçalho de altura fixa em todos os estados." O resto do cabeçalho segue o `#/inbox/c/v1`: etiquetas ao lado do nome, ícones ligar, vídeo, agenda, funil (Abrir lead) e "…"; a faixa "A resposta sai por" logo abaixo.

#### Desvios da rodada de fidelidade (Conversas, 21/12/2026)

Nenhuma função saiu; mudaram de lugar para o ponto mais próximo que o protótipo sugere:

| Função | Antes | Agora |
|---|---|---|
| Chip do canal ("Entrou por") | linha do nome; na lista, só com mais de um canal | cabeçalho: ao lado do selo "Aberta" (F1); lista: sempre à vista no cartão |
| Selo do motivo do atendimento humano / "IA com o dono" | sublinha do cabeçalho | faixa de estado logo abaixo do cabeçalho (mesmos `data-testid`) |
| Usar como exemplo para a IA | botão na linha da lista | menu "…" da conversa (como no `convMenu` do protótipo); a lista mostra só a estrela |
| Marcar como não lida | menu de contexto/lote da lista | também no "…" da conversa |
| Atalhos de teclado | tecla `?` | também no "…" da conversa |
| Faixa "A resposta sai por" | só com mais de um número | sempre que há número de resposta |
| "Marcar sem interesse" e o selo "Sem interesse em ofertas" | botão e selo na seção Contato | seção nova "Ofertas": interruptor "Sem interesse em ofertas" com a dica "Fica fora de campanhas e ofertas." (a mesma confirmação; com recusa registrada fica ligado e travado) |
| Dono da carteira no painel | "Dono da carteira: <nome>" / "Sem vendedor dono. O atendimento segue o fluxo de sempre." | "Carteira: <nome>" + "Trocar" / "Carteira: sem dono" (a ficha do contato continua com o texto longo) |
| Sugestão da IA (rascunho assistido) | campo editável dentro do bloco + campo de feedback | o texto com "Sugestão da IA:", botão "Usar" (leva ao campo de mensagem, onde se edita) e o feedback no modal "Rejeitar sugestão" (chips do que estava errado + comentário); o comentário OPCIONAL ao aprovar voltou (decisão do Lucas, 23/12) na revisão aberta por "Editar", embaixo do texto, e vai junto com "Aprovar e enviar" |
| Dica do ícone de ligar | — | "Ligar para o contato" (a chave "Ligar" do dicionário já quer dizer "ativar") |
| Aprovar e enviar / Rejeitar da sugestão | à direita do texto (espremia a sugestão numa coluna estreita) | debaixo do texto; à direita fica só o "Usar", como no `.composer__suggest` |
| Comentários: título e "Atualizar" | "Comentários" + frase longa; "Atualizar" no cartão de filtros | "Comentários do Instagram e do Facebook" (o protótipo só tem Instagram; a tela lista os dois) + "Responda em público ou leve para o privado"; "Atualizar" no canto do título |
| Chip do canal no cabeçalho com a coluna estreita | sempre à vista (empurrava o nome para 2 letras) | sai abaixo de 34rem de cabeçalho (painel do contato aberto); o canal segue em "A resposta sai por" e no cartão da lista |
| Lixeira da nota interna | só no hover onde há mouse | sempre à vista, como na `.msg--note` |
| Configurar da lista de conversas | menu local (`ConfigurarConversas`) | o `BotaoConfigurarDaArea` da casca (`area="inbox"`), mesmos itens |
| Comentários: filtros | cartão com rótulos "Conexão"/"Estado" | barra sem cartão: os dois seletores, "Só desta publicação" (ligado quando a lista está presa a uma publicação) e "Mostrar todas as publicações" à direita; as abas Para aprovar/Todos/Com a equipe continuam (o protótipo não as tem) |
| Registrar venda (22/12) | bloco "Vendas" com botão largo e "Nenhuma venda registrada neste negócio." | botão "Registrar venda" (ícone de dinheiro) na linha Abrir no funil · Levar para outro funil · Novo negócio; as vendas registradas aparecem logo abaixo só quando existem |
| Campos do lead (22/12) | seção recolhível com todos os campos e "Salvar" largo | bloco do protótipo (`CAMPOS_BLOCO`): título em negrito, "N de M preenchidos", "Gerenciar campos" (leva a Configurações › Funis), campos preenchidos à vista, "Campos vazios (N)" recolhidos, "Salvar campos" à direita |
| Demandas abertas (22/12) | "<Estado> · há Nh"; próximo passo solto; "Marcar compromisso" no fim da seção | "<Assunto> · aberta há N h" (sem assunto, o estado), "Próximo passo: …", "Responder à nova mensagem do cliente" como botão que leva ao campo de mensagem; "Marcar compromisso" na linha de ações da demanda vigente, entre "Marcar próximo passo" e "Encerrar demanda" (as ações continuam por demanda) |
| Anotações do cliente no painel (22/12) | botão largo "+ Adicionar anotação" que abre a edição; lápis no título | a anotação à vista com o lápis ao lado; embaixo, o campo e "Adicionar anotação", que acrescenta uma linha ao fim do mesmo texto (o dossiê do funil continua como era) |
| Cartão da passagem (22/12) | "Por que a IA passou para você", ícone de robô; resumo depois das últimas palavras | "A IA passou a conversa para a equipe" (a passagem não grava o nome do agente), ícone da mão, ordem do protótipo. O motivo continua numa linha logo abaixo do título: a faixa do app mostra o motivo do silêncio, não o da passagem |
| Usar como exemplo para a IA (22/12) | item do "…" sem dica | com dica curta (`title`), como os outros itens do menu |
| Lista vazia (22/12) | "Sem conversas por aqui" em toda aba | o `empty()` do protótipo: arte da órbita, "Ninguém esperando na fila" / "Nada em <aba>", a frase de cada aba e "Ver todas as conversas" (some para quem não tem a aba Todas) |
| Leads recentes (22/12, função que mudou de lugar) | lista de cartões dentro de "Lead em destaque" (título, funil · etapa, tags, status e valor) | a lista do protótipo dentro de "Últimas compras e pedidos": título e valor; tocar num lead continua escolhendo o lead em destaque (#943), com funil, etapa e status na dica e no texto do leitor de tela |
| Tags do lead (22/12) | só leitura, "Tags do lead:" no pé do lead em destaque | seção própria do protótipo depois da Atividade: chip com "×" e "Adicionar tag", gravando em `crm_leads.tags` (o PATCH do lead que já existia, `tags_adicionar`/`tags_remover`) |
| Checklist do card (22/12) | dentro de "Tarefas desta demanda"; sumia sem plano aplicado | seção própria depois de Anotações, como no protótipo; sem plano aplicado mostra o vazio com o botão "Planos de tarefa" (a ação mais próxima: é lá que o plano é montado) |
| Botão de criar lead no painel (22/12) | "Novo negócio" | "Novo lead", como o protótipo (o título do diálogo é da frente funil-contatos) |
| "Perguntar" do acervo (22/12) | apagado com o campo vazio | aceso, como no protótipo; com o campo vazio, o clique leva o foco ao campo e não envia |
| Cartão de comentário (22/12) | conexão · data em cima, @usuário, a linha "Publicação: TIPO · id" e quatro botões de contorno | avatar com iniciais, nome (ou @usuário), "Publicação: TIPO · há X · conexão" (a data inteira na dica), Responder e Responder em privado com ícone, Ocultar e Ignorar sem contorno; "Publicação: TIPO" no cabeçalho é o próprio atalho "Só desta publicação" (o protótipo não tem botão por cartão); avatar na cor do protótipo (avatar 3) e cartão com 20px de respiro |

Progresso (21/12, fim do dia): desktop 1440 conferido contra o protótipo com o banco completo das fotos (lista, conversa, painel, comentários). **Celular: aguarda protótipo mobile** — o que já mudou no celular nesta rodada fica; a troca do corte md→lg (InboxLayout, ConversationHeader, ConversationList, Composer, InboxFilters `matchMedia(768)`, porta "Ficha" de 768–1279) espera o protótipo exclusivo de celular.

Construídos (o protótipo mostra, o app não tinha): ícones ligar (voz pelo navegador quando pareada, senão `tel:`), vídeo (desligado com aviso quando a instalação não tem servidor de vídeo) e Abrir lead no cabeçalho; "Carregar mais conversas" sempre no fim da lista; linha de e-mail e cidade sob o nome no painel (lidos de `contacts` pelo `crm-summary`); seção "Agenda" (próximo horário do contato pela rota da Agenda + "Marcar"); seção "Ofertas"; "Ver todas" na linha das respostas rápidas mesmo sem resposta cadastrada.
- Medida em 1280 com o painel aberto: o nome tem piso de 48px e as etiquetas cedem antes de ele ficar abaixo de ~130px (`EtiquetasNoCabecalho`); a prova é de browser (o jsdom não mede).

### Etapa 3 — Funil (83 funções)

**Estado: feita no PR #55** (base `visual/integracao`), primeira passada. Só aparência: nenhuma das 83 funções abaixo mudou.

- Quadro: colunas como a `.col` do protótipo (fundo `surface-2` opaco, sem contorno), nome da etapa na fonte de título, contagem em mono, total sem fio. A cor da etapa (`corNaColuna`) continua pintando por cima.
- Cartão: sombra leve que cresce no passar do mouse, valor na fonte de título, borda de estado de 3px.

Pendências e diferenças: a largura da coluna continua 320px (o protótipo usa 284px; os e2e do quadro medem a dobra com a largura atual).

**Segunda passada: PR da branch `visual/etapa-3b-funil`** (base `visual/integracao`). Só aparência, nenhuma função mudou:

- Título da página no tamanho do `.page__title` do protótipo (36px na tela larga, 24px no celular) no funil, em Funis e na página do negócio; o seletor "Trocar de funil" veste o mesmo tamanho.
- Quadro / Lista / Calendário e Mês / Semana no segmento `.seg` (trilho em `surface-elevated`, marcado na superfície).
- Lista de funis sobre a superfície; nome na fonte de título; "Padrão" na etiqueta de ouro e "Clientes" na etiqueta de informação; o /slug em mono.
- Lista do funil como a `.table` do protótipo (moldura na superfície, cabeçalho de 12px semibold, células de 12px por 16px).
- Calendário: grade na superfície, dia da semana em mono caixa alta alinhado à esquerda, número do dia em mono, hoje no círculo de ouro e o negócio na etiqueta de ouro.
- Dossiê: títulos das seções como a `.dossier-sec` (13px semibold, tom principal, fonte do texto); valor na fonte de título; título da gaveta na fonte de título.

Diferente do protótipo, de propósito:

- **O resumo do funil (`.funnel-sum`) não entrou.** "R$ em aberto · N negócios", "ganho no mês" e "com próximo passo atrasado" não existem no app hoje; pôr os três números seria informação nova, não reorganização.
- **O dossiê continua gaveta**, com a página do negócio (`Expandir`) como hoje. Os botões "Marcar como perdido" e "Ganho" no alto do dossiê do protótipo não entraram: essas ações continuam no menu do card, sem porta nova.
- A barra de filtros continua com os controles de hoje (Responsável, Tag, Status, Motivo, Apenas atrasados, Limpar filtros). Os atalhos "Meus", "Atrasados", "Com IA" e "Mais filtros" do protótipo seriam controles novos.
- O calendário não ganhou o título "Funil — calendário" nem a nota "Funil sem campo de data?"; as mensagens de vazio continuam as de hoje. → resolvido na fidelidade (22/12, frente funil-calendario).

Telas do inventário: CRM › Funis (lista), CRM › Funil, CRM › Funil - Quadro, CRM › Funil - Card, CRM › Funil - Novo negócio, CRM › Funil - Lote, CRM › Funil - Lista, CRM › Funil - Calendário, CRM › Dossiê do negócio, CRM › Negócio (link).

- [ ] Lista de funis com nome, selos "Padrão"/"Clientes", descrição e /slug; clicar abre o quadro — ``/app/kanban`` (`app/app/kanban/_client.tsx`) · protótipo ``#/funil/funis``
- [ ] Novo funil: campo inline "Nome do funil" + Criar funil/Cancelar (Enter/Esc), só manager+ — ``/app/kanban`` (`app/app/kanban/_client.tsx`) · protótipo ``#/funil/funis``
- [ ] Subir/Descer funil na lista (reordenar) — ``/app/kanban`` (`app/app/kanban/_client.tsx`) · protótipo ``#/funil/funis``
- [ ] Renomear funil inline (Salvar/Cancelar) — ``/app/kanban`` (`app/app/kanban/_client.tsx`) · protótipo ``#/funil/funis``
- [ ] Tornar padrão — ``/app/kanban`` (`app/app/kanban/_client.tsx`) · protótipo ``#/funil/funis``
- [ ] Funil de clientes / Deixar de ser funil de clientes (só se "Clientes pela agenda/venda" estiver ligado) — ``/app/kanban`` (`app/app/kanban/_client.tsx`) · protótipo ``#/estados``
- [ ] Arquivar funil: painel inline de confirmação com Arquivar / Excluir de vez / Cancelar, mostra a recusa do servidor — ``/app/kanban`` (`app/app/kanban/_client.tsx`) · protótipo ``#/funil/funis``
- [ ] Gaveta "Funis arquivados (N)": abrir sem desarquivar, Tirar do arquivo, Excluir de vez — ``/app/kanban`` (`app/app/kanban/_client.tsx`) · protótipo ``#/estados``
- [ ] Excluir de vez funil arquivado (AlertDialog com erro do servidor inline) — ``/app/kanban`` (`app/app/kanban/_client.tsx`) · protótipo ``#/funil/funis``
- [ ] Importar planilha: Funil de destino, Escolher arquivo CSV, Baixar planilha modelo; resultado (leads criados, contatos novos, linhas, colunas não reconhecidas, erros por linha) — agent+ — ``/app/kanban`` (`app/app/kanban/_components/ImportarLeads.tsx`) · protótipo ``#/funil/funis``
- [ ] Vazio: "Criar meu primeiro funil" (manager+) ou EmptyPipeline sem ação — ``/app/kanban`` (`app/app/kanban/_client.tsx`) · protótipo ``#/funil/funis``
- [ ] Rodapé explicando roteamento do funil de clientes + link "Abrir Tipos de agendamento" — ``/app/kanban`` (`app/app/kanban/_client.tsx`) · protótipo ``#/estados``
- [ ] Sem permissão de gestão: só leitura (sem botões de criar/editar/arquivar e sem gaveta) — ``/app/kanban`` (`app/app/kanban/page.tsx`) · protótipo ``#/funil/funis``
- [ ] Bloco do guia (roteiro guiado) no topo — ``/app/kanban`` (`app/app/kanban/page.tsx`) · protótipo ``#/funil/funis``
- [ ] Loading skeleton — ``/app/kanban`` (`app/app/kanban/loading.tsx`) · protótipo ``#/funil/funis``
- [ ] Título é seletor "Trocar de funil" (quando há >1 funil) — ``/app/pipelines/[id]`` (`app/app/pipelines/[id]/_client.tsx`) · protótipo ``#/funil``
- [ ] Quadro / Lista / Calendário (visão na URL ?visao=) — ``/app/pipelines/[id]`` (`app/app/pipelines/[id]/_client.tsx`) · protótipo ``#/funil``
- [ ] Interruptor "Compacta" (densidade dos cards, só no Quadro) — ``/app/pipelines/[id]`` (`app/app/pipelines/[id]/_client.tsx`) · protótipo ``#/funil``
- [ ] Novo negócio (desabilitado sem etapas) — ``/app/pipelines/[id]`` (`app/app/pipelines/[id]/_client.tsx`) · protótipo ``#/funil``
- [ ] Funil arquivado: quadro somente leitura, sem abas/novo negócio, aviso com link "Funis" — ``/app/pipelines/[id]`` (`app/app/pipelines/[id]/_client.tsx`) · protótipo ``#/funil``
- [ ] Erro "Não consegui carregar este funil" / Carregando… — ``/app/pipelines/[id]`` (`app/app/pipelines/[id]/_client.tsx`) · protótipo ``#/funil``
- [ ] Buscar por título… — ``/app/pipelines/[id]`` (`components/kanban/FilterBar.tsx`) · protótipo ``#/funil``
- [ ] Responsável: Todos / Eu / Sem responsável / Agente / membros — ``/app/pipelines/[id]`` (`components/kanban/FilterBar.tsx`) · protótipo ``#/funil``
- [ ] Tag (multi) com modo Todas (E) / Qualquer uma (OU) — ``/app/pipelines/[id]`` (`components/kanban/FilterBar.tsx`) · protótipo ``#/funil``
- [ ] Status (aberto/ganho/perdido) — ``/app/pipelines/[id]`` (`components/kanban/FilterBar.tsx`) · protótipo ``#/funil``
- [ ] Motivo de perda e Categoria do motivo — ``/app/pipelines/[id]`` (`components/kanban/FilterBar.tsx`) · protótipo ``#/funil``
- [ ] Apenas atrasados — ``/app/pipelines/[id]`` (`components/kanban/FilterBar.tsx`) · protótipo ``#/funil``
- [ ] Limpar filtros (filtros persistidos na URL) — ``/app/pipelines/[id]`` (`components/kanban/FilterBar.tsx`) · protótipo ``#/funil``
- [ ] Arrastar card entre etapas e reordenar dentro da etapa (drag-and-drop, tempo real) — ``/app/pipelines/[id]`` (`components/kanban/KanbanBoard.tsx`) · protótipo ``#/funil``
- [ ] Cabeçalho da etapa: cor, nome, contagem, valor total e "ponderado", "vazio" — ``/app/pipelines/[id]`` (`components/kanban/StageColumn.tsx`) · protótipo ``#/funil``
- [ ] Renomear etapa inline no cabeçalho (manager+, Enter/Esc) — ``/app/pipelines/[id]`` (`components/kanban/StageColumn.tsx`) · protótipo ``#/funil``
- [ ] Selecionar/Desmarcar todos em <etapa> (checkbox com indeterminado) — ``/app/pipelines/[id]`` (`components/kanban/StageColumn.tsx`) · protótipo ``#/funil``
- [ ] "Nenhum negócio neste funil ainda." / "Falha ao carregar o board." — ``/app/pipelines/[id]`` (`components/kanban/KanbanBoard.tsx`) · protótipo ``#/estados``
- [ ] Card: título, tag canônica, valor + recorrente "/mês" ("Sem valor único"), etapa/tempo — ``/app/pipelines/[id]`` (`components/kanban/KanbanCard.tsx`) · protótipo ``#/estados``
- [ ] Checkbox Selecionar card (seleção para lote) — ``/app/pipelines/[id]`` (`components/kanban/KanbanCard.tsx`) · protótipo ``#/funil``
- [ ] Selo de responsável (humano/agente IA/sem responsável) — ``/app/pipelines/[id]`` (`components/kanban/OwnerBadge.tsx`) · protótipo ``#/funil``
- [ ] Telefone e e-mail do contato no card — ``/app/pipelines/[id]`` (`components/kanban/ContatoNoCard.tsx`) · protótipo ``#/funil``
- [ ] Contagem de tarefas abertas/atrasadas — ``/app/pipelines/[id]`` (`components/kanban/TarefasNoCard.tsx`) · protótipo ``#/funil``
- [ ] Arquivos anexados no card (abrir arquivo / "Nenhum arquivo anexado") — ``/app/pipelines/[id]`` (`components/kanban/ArquivosNoCard.tsx`) · protótipo ``#/estados``
- [ ] Slot de conversa: última mensagem, "sem ler", abrir conversa no Inbox — ``/app/pipelines/[id]`` (`components/kanban/ConversaSlot.tsx`) · protótipo ``#/funil``
- [ ] Próxima ação sugerida pela IA: Aprovar / Ignorar — ``/app/pipelines/[id]`` (`components/kanban/NextActionSlot.tsx`) · protótipo ``#/funil``
- [ ] Reativação "Este negócio parou de responder": Retomar / Encerrar (prazo da sugestão) — ``/app/pipelines/[id]`` (`components/kanban/ReactivationSlot.tsx`) · protótipo ``#/funil``
- [ ] Probabilidade (score) com "Ver o porquê" e evidências — ``/app/pipelines/[id]`` (`components/kanban/ScoreSlot.tsx`) · protótipo ``#/funil``
- [ ] Eco do valor (valor refletido no card) — ``/app/pipelines/[id]`` (`components/kanban/EcoDoValor.tsx`) · protótipo ``#/funil``
- [ ] Ações do negócio: Editar, Responsável (atribuir/Sem responsável), Marcar como ganho, Marcar como perdido, Mover para… (etapa), Levar para outro funil, Excluir — ``/app/pipelines/[id]`` (`components/kanban/KanbanCardActions.tsx`) · protótipo ``#/funil``
- [ ] Excluir negócio (confirmação; proposta continua em Propostas) — ``/app/pipelines/[id]`` (`components/kanban/KanbanCardActions.tsx`) · protótipo ``#/funil``
- [ ] Editar negócio: Título, Descrição, Valor, Fechamento previsto, Valor recorrente (mensal), Duração (meses)/sem prazo, Tags do negócio — ``/app/pipelines/[id]`` (`components/kanban/EditLeadDialog.tsx`) · protótipo ``#/funil``
- [ ] Marcar como perdido: Motivo (lista do funil), Detalhe (opcional) — ``/app/pipelines/[id]`` (`components/kanban/LoseLeadDialog.tsx`) · protótipo ``#/funil``
- [ ] Campos obrigatórios ao mover/ganhar: campos exigidos pela etapa, Motivo do ganho; Mover agora — ``/app/pipelines/[id]`` (`components/kanban/CamposObrigatoriosDialog.tsx`) · protótipo ``#/funil``
- [ ] Levar para outro funil: Funil de destino, Etapa de entrada (padrão primeira aberta); aviso se só há um funil — ``/app/pipelines/[id]`` (`components/kanban/MoveToOtherPipelineDialog.tsx`) · protótipo ``#/funil``
- [ ] Retomar como novo negócio (negócio encerrado) — ``/app/pipelines/[id]`` (`components/kanban/RetomarComoNovoNegocioDialog.tsx`) · protótipo ``#/funil``
- [ ] Novo negócio: Contato (buscar/trocar/criar contato), Título, Descrição, Etapa, Valor, Fechamento previsto, Valor recorrente, Duração, Tags (vírgula), campos do funil/anexos exigidos pela etapa — ``/app/pipelines/[id]`` (`components/kanban/NewLeadDialog.tsx`) · protótipo ``#/funil``
- [ ] Criar negócio / Salvar e iniciar conversa — ``/app/pipelines/[id]`` (`components/kanban/NewLeadDialog.tsx`) · protótipo ``#/funil``
- [ ] Aviso sem contato (sem WhatsApp/automações); duplicado "já tem negócio aberto"→ Criar mesmo assim/Não criar; campos obrigatórios faltando — ``/app/pipelines/[id]`` (`components/kanban/NewLeadDialog.tsx`) · protótipo ``#/estados``
- [ ] Seletor de contato: busca nome/telefone, "Criar contato" — ``/app/pipelines/[id]`` (`components/kanban/SeletorDeContato.tsx`) · protótipo ``#/funil``
- [ ] Barra de lote "N selecionados": Mover para… (etapa) — ``/app/pipelines/[id]`` (`components/kanban/BulkActionBar.tsx`) · protótipo ``#/funil``
- [ ] Lote: Responsável… (Eu / membro / Remover responsável) — ``/app/pipelines/[id]`` (`components/kanban/BulkActionBar.tsx`) · protótipo ``#/funil``
- [ ] Lote: adicionar tag (nova tag/existentes) — ``/app/pipelines/[id]`` (`components/kanban/BulkActionBar.tsx`) · protótipo ``#/funil``
- [ ] Lote: Marcar como perdido… — ``/app/pipelines/[id]`` (`components/kanban/BulkActionBar.tsx`) · protótipo ``#/funil``
- [ ] Lote: Excluir (confirmação irreversível) / Cancelar seleção — ``/app/pipelines/[id]`` (`components/kanban/BulkActionBar.tsx`) · protótipo ``#/funil``
- [ ] Tabela: Negócio, Etapa, Valor (+/mês), Última atividade — ``/app/pipelines/[id]?visao=lista`` (`components/kanban/ListaDoFunil.tsx`) · protótipo ``#/funil``
- [ ] Paginação Anterior / página N / Próxima — ``/app/pipelines/[id]?visao=lista`` (`components/kanban/ListaDoFunil.tsx`) · protótipo ``#/funil``
- [ ] Aviso de filtros que não valem na Lista; vazio "Nenhum negócio com este filtro"; erro; carregando — ``/app/pipelines/[id]?visao=lista`` (`components/kanban/ListaDoFunil.tsx`) · protótipo ``#/estados``
- [ ] Campo de data, Campo de data final / Sem intervalo — ``/app/pipelines/[id]?visao=calendario`` (`components/kanban/CalendarioDoFunil.tsx`) · protótipo ``#/funil/calendario``
- [ ] Mês / Semana com navegação anterior/próximo; "+mais" no dia — ``/app/pipelines/[id]?visao=calendario`` (`components/kanban/CalendarioDoFunil.tsx`) · protótipo ``#/funil/calendario``
- [ ] Sem campo de data no funil; nenhum negócio com o campo/no período — ``/app/pipelines/[id]?visao=calendario`` (`components/kanban/CalendarioDoFunil.tsx`) · protótipo ``#/funil/calendario``
- [ ] Painel lateral (Sheet) com título; abre por ?lead= — ``/app/pipelines/[id]?lead=`` (`components/kanban/LeadDossier.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Cabeçalho: valor, etapa (trocar etapa), responsável, probabilidade, "Editar campos", "Probabilidade recalculada automaticamente" — ``/app/pipelines/[id]?lead=`` (`components/kanban/LeadDossier.tsx`) · protótipo ``#/estados``
- [ ] Trocar etapa pelo seletor "Etapa do funil" — ``/app/pipelines/[id]?lead=`` (`components/kanban/EtapaNoDossie.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Atalhos do negócio (links configurados: tel:, URLs com marcadores) — ``/app/pipelines/[id]?lead=`` (`components/kanban/AtalhosDoCard.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Conversa: abrir conversa no Inbox, "sem ler"; Abrir conversa (sem telefone desabilita) — ``/app/pipelines/[id]?lead=`` (`components/kanban/ConversaNoDossie.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Seção recolhível Contato: abas Dados / Links — ``/app/pipelines/[id]?lead=`` (`components/kanban/ContatoDoNegocio.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Vincular contato (busca nome/telefone) / Desvincular contato — ``/app/pipelines/[id]?lead=`` (`components/kanban/ContatoDoNegocio.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Telefone/e-mail do contato, Abrir no WhatsApp, Ver ficha completa do contato — ``/app/pipelines/[id]?lead=`` (`components/kanban/ContatoDoNegocio.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Pessoas relacionadas/participantes: + telefone, Nome, Papel; Ligar ao negócio; Remover; Abrir conversa — ``/app/pipelines/[id]?lead=`` (`components/kanban/ContatoDoNegocio.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Links do contato: editar e Salvar links (validação http/s) — ``/app/pipelines/[id]?lead=`` (`components/kanban/ContatoDoNegocio.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Seção recolhível Dados do negócio: Título, Descrição, Valor, Fechamento, Recorrente, Duração, Tags, Campos do funil; Salvar — ``/app/pipelines/[id]?lead=`` (`components/kanban/LeadFieldsForm.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Campo de arquivo: arrastar/soltar, visualizar, baixar, remover (PDF/PNG/JPG/WebP até 50 MB) — ``/app/pipelines/[id]?lead=`` (`components/kanban/FileUploadCustomField.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Dados lidos no documento: Abrir o documento, Corrigir, Está certo/salvar, Descartar por campo — ``/app/pipelines/[id]?lead=`` (`components/kanban/RevisaoDoDocumento.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Tarefas: abertas/atrasadas, Nova tarefa, estado vazio — ``/app/pipelines/[id]?lead=`` (`components/kanban/TarefasDoNegocio.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Linha do tempo recolhível (3 últimas + Ver tudo), estados carregando/erro/vazio — ``/app/pipelines/[id]?lead=`` (`components/kanban/LeadTimeline.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Propostas do negócio: lista, Rascunho, Nova proposta (some se capacidade desligada) — ``/app/pipelines/[id]?lead=`` (`components/kanban/PropostasDoNegocio.tsx`) · protótipo ``#/funil/dossie/d1``
- [ ] Redireciona para o funil com o dossiê aberto; 404 se não existir — ``/app/leads/[id]`` (`app/app/leads/[id]/page.tsx`) · protótipo ``#/funil/dossie/d1``

#### Desvios da 2ª passada (branch `visual2/funil-contatos`)

O que mudou para ficar igual ao protótipo: o segmento do cabeçalho tem só Quadro e Lista (com ícone), e o Calendário virou o botão "Calendário" da barra de baixo (a mesma visão, com `?visao=calendario`); a barra `.fbar` ficou na ordem do protótipo (Calendário, Compacta como interruptor de trilho, Cor na coluna, Tag, Responsável, Status, Motivo e Categoria quando o status é Perdidos, Limpar filtros, Funis), sem moldura; a busca desceu para a segunda linha com a lupa e o fundo da superfície 2, e "Apenas atrasados" virou o chip ao lado dela; o link da lista de funis se chama "Funis" (ícone de lista) e mora no fim da barra. Cartão: nome em 600, valor em 16px, respiro de 12px. Gaveta do negócio: "Valor estimado" grande, as etapas como os botões do `.stage-pick` ("Etapa — toque para mover"; a atual na tinta da ação principal) e o atalho da página inteira com o nome "Dossiê completo". Lista: a etapa na etiqueta `.tag`.

Ficou diferente, de propósito:

- **Título "Funil de vendas" com o funil embaixo.** O título continua sendo o nome do funil (o seletor "Trocar de funil"): um título fixo "Funil de vendas" seria falso num funil de pós-venda, suporte ou recompra. O resumo `.funnel-sum` segue fora (sem dado). → resolvido na fidelidade (título é "Funil de vendas", o funil (seletor/link) é o subtítulo; resumo `.funnel-sum` calculado dos negócios).
- **"Selecionar", "Meus", "Atrasados" (com contagem), "Com IA" e "Mais filtros".** Não existem no app: a seleção é pela caixa de cada cartão (e Ctrl/Shift+clique), e os outros seriam atalhos novos. "Apenas atrasados" ocupa o lugar do chip "Atrasados", sem contagem. O "⋯ Importar planilha" do protótipo continua na lista de Funis. → resolvido na fidelidade (os quatro chips e o "Selecionar" (modo de seleção) existem; motivo/categoria da perda foram para "Mais filtros"; "⋯ Importar planilha" na barra).
- **Cor na coluna** fica logo depois de Compacta, como no protótipo; "Limpar filtros" só aparece com filtro ligado. → resolvido na fidelidade ("Limpar filtros" sempre à vista).
- **Link "Funis" só com um funil.** Com vários, o seletor do título já é a saída (regra do #5769, com teste). → resolvido na fidelidade ("Funis" sempre na barra (agent+)).
- **Cartão sem avatar de iniciais.** O cartão mostra a foto do contato quando ela existe; sem foto, nada (o disco de iniciais do rodapé é o do responsável). O título do cartão é o do negócio (que segue o nome do contato, PR #90), não o nome do contato em cima do título. → resolvido na fidelidade (avatar (foto ou iniciais na cor do contato, anel se IA), nome do contato em destaque e o título do negócio embaixo).
- **Gaveta: título é o do negócio**, e não "Negócio"; não há o bloco "Próximo passo / Feito", nem os botões grandes Conversar / Marcar / Proposta, nem Editar / Responsável / Outro funil no topo: essas ações continuam no menu do cartão, na conversa e nas propostas do dossiê. O histórico é a seção "Linha do tempo" recolhível.
- **Calendário** segue sem o título próprio "Funil — calendário" (é uma visão da mesma página). → resolvido na fidelidade (página própria `/app/pipelines/:id/calendario` com "‹ Quadro", título, subtítulo, "Fechamento previsto" como campo padrão e o aviso "Funil sem campo de data?").

#### Desvios da rodada de fidelidade (frente funil-contatos, 21/12/2026)

| Antes | Agora |
|---|---|
| Motivo e Categoria da perda na barra (só com Perdidos) | Dentro do chip "Mais filtros"; escolher um leva o status para Perdidos |
| "Importar etiquetas do WhatsApp" e o filtro "Origem" na barra de Contatos | No "⋯" do cabeçalho de Contatos (o protótipo não tem lugar para eles) |
| "⋯ Importar planilha" do funil | Leva à lista de Funis, onde a importação escolhe o funil |
| Cartão: empresa na linha de identidade | Segue na linha de baixo, depois do título do negócio |
| Cartão: chip do canal, prévia da última mensagem, telefone/e-mail, responsável, fechamento previsto e tempo na etapa | Na gaveta e na página do lead (Conversa, Contato, Dados do negócio); o cartão mostra "N tarefas abertas · N arquivo · sem ler" e o próximo passo (tarefa aberta mais próxima, ou a sugestão da IA) com o botão Mover |
| Cartão: "+" de registrar venda na face | Item "Registrar venda" no "⋯" do cartão |
| Total da coluna com centavos e "· ponderado" na mesma linha | Sem centavos; o ponderado numa linha menor embaixo |
| Filtro Status começava em "Todos" | Começa em "Abertos"; "Todos" vai na URL (`?status=all`) |
| Gaveta do lead: anotações, atalhos, classificação comercial, conversa, contato, números, dados do negócio, vendas, tarefas e propostas empilhados | Gaveta igual ao `dealBody` do protótipo (contato e "desde", valor, etapas, próximo passo com Feito, Conversar/Marcar/Proposta, Editar/Responsável/Outro funil/Dossiê completo/⋯, telefone e Chance, sugestão da IA, Histórico, Perdido/Ganho); as outras seções ficam inteiras no "Dossiê completo" (`/app/leads/:id/pagina`) |
| Gaveta: título do negócio no cabeçalho e "Dossiê completo" ao lado | Cabeçalho "Lead" com lápis (Editar) e fechar; "Dossiê completo" na fileira de ações |
| Gaveta: "Registrar venda" e "Retomar como novo" | No "⋯" da gaveta ("Retomar como novo" só para negócio encerrado); "Campos obrigatórios" do protótipo é a janela que abre sozinha ao mover sem os campos, não um item de menu |
| Cartão compacto com dono, tempo e faixa da IA | Como o `.deal--compact`: nome, linha de baixo e valor |
| Cartão: bloco com os nomes dos arquivos | "N arquivos" no corpo do cartão (abre o anexo mais recente); a lista inteira fica nos campos do dossiê |
| "⋯" do cartão sem "Abrir dossiê" e "Abrir conversa" | Os dois entram (protótipo); "Mover para…" continua no "⋯" além do botão Mover, por ser o caminho do teclado/celular |
| Dossiê do lead: as seções em duas colunas | Uma coluna só, na ordem do protótipo (Conversa, números, Contato, Dados, Vendas, Classificação, Tarefas, Linha do tempo, Propostas); as anotações do cliente (#5713) seguem no topo do cartão. A barra de etapas virou o seletor "Etapa do funil"; "dias na etapa" fica no cartão do quadro |
| Ficha do contato com abas (Visão geral, Linha do tempo, Diagnóstico, LGPD) | Sem abas: Linha do tempo e Diagnóstico viram cartões na coluna da esquerda; LGPD (acessos externos, recusa de ofertas, anonimizar) e "Foto do contato" (trocar/remover imagem) vão para o fim da coluna da direita. Textos "na aba LGPD" viraram "na seção LGPD" |
| Barra da ficha com 7 a 10 botões (Desbloquear, Pessoal, Sempre humano, Sem interesse, Juntar, Agenda do celular) | Cabeçalho como o protótipo: Conversar (abre ou inicia a conversa, com o seletor de canal), Chamar, Editar e ⋯; o resto mora no ⋯ com os mesmos gates e as mesmas confirmações |
| Cartão: faixa do agente sempre reservada | Só aparece quando há o que mostrar (proposta, reativação, esfriando, chance), como o `.deal__ai` |
| Contatos: subtítulo "N pessoas · N novas", "Etiquetas: todas", "Duplicados (N)" | Voltou à versão final do protótipo (`completo-nucleo.js`): "Customer 360 — …", "Tag: todas", "Duplicados" com o número num selo; telefone escrito "+55 41 99812-4471" (`telefoneLegivel`); setas de ordenar só na coluna ordenada ou no hover |
| Diálogo de criação "Novo negócio" | "Novo lead", "Criar lead", "Lead criado" (decisão do coordenador, protótipo vence); o botão do painel da Inbox também diz "Novo lead" |
| Ações por funil na lista de Funis | Renomear, tornar padrão, funil de clientes e arquivar foram para o ⋯ de cada linha, como o protótipo (confirmado pelo dono em 22/12) |
| "N leads abertos" na lista de Funis | Leitura nova: contagem embutida do PostgREST pela FK `crm_leads_pipeline_id_fkey`, uma consulta só; falhou, a linha sai sem o número |
| Bolinha da cor da etapa na coluna | Só aparece com "Cor na coluna" ligada, como o protótipo (decisão do dono em 22/12) |
| Meta de vendas | Os dois números lado a lado: o do indicador escolhido é obrigatório e o outro é opcional; preenchido e mudado, grava a meta do outro indicador no mesmo salvar. Tabela "Metas deste mês" lista o que o mês já tem. Os textos de explicação fora do protótipo saíram da tela |
| Conversões | Segunda fileira de abas dentro de Configuração (Meta, Google Ads, Quem chegou pelo site, Pendências, `?sub=`); a volta da autorização do Google abre a aba Google. "Deduzir a origem do site pelo horário do clique" saiu de Links rastreáveis e foi para o cartão "Outros envios à Meta", como o protótipo (decisão do dono, 22/12) |
| Lista do funil (`?visao=lista`) | Colunas do protótipo (Lead com foto e nome do contato, Etapa, Valor, Próximo passo, Responsável). A descrição e o fechamento previsto (#5825) ficaram embaixo do lead e do valor, e a última atividade embaixo do responsável. A rota `/api/v1/pipelines/:id/leads` passou a anexar contato e tarefas da página com os mesmos anexadores do quadro: duas consultas por página |
| Conversões (cartões da Meta) | Cartões como o protótipo: "Meta (API de Conversões)" em duas colunas, "Página e conta do WhatsApp Business…" lado a lado, "Outros envios à Meta" num cartão só e a tabela "O que cada etapa do funil informa à Meta"; Descartar volta ao gravado. As chaves de "Outros envios" gravam ao mudar, como antes, então esse cartão não tem rodapé Descartar/Salvar. Nas chaves, só o nome (como o protótipo); o texto longo de cada uma fica atrás de "Saiba mais" (decisão do dono, 22/12). Também atrás de "Saiba mais": a explicação do cartão da Página/WhatsApp Business e os dois textos da tabela de regras. Os textos de ajuda dos campos de texto ficaram |
| Dossiê — Contato | Seção "Dados do lead" (antes "Dados do negócio", decisão do dono 22/12). Contato: Nome, Telefone, E-mail e Cidade em colunas (o protótipo não mostra o Nome, que está no cabeçalho; o bloco também é usado sem cabeçalho). "Trocar contato" abre o mesmo seletor do "Vincular contato" e grava pelo mesmo PATCH de `contact_id` (sem função nova). A cidade vem do cadastro do contato (cidade e bairro). A descrição do lead ficou embaixo da grade dos dados (o protótipo não mostra) |
| Contatos — etiquetas | As etiquetas mantêm a cor escolhida pelo cliente (dado, não estilo; o protótipo usa cinza) — decisão do dono, 22/12. Ficam lado a lado: as duas primeiras e um "+N" cuja dica (e o leitor de tela) lista as outras. O e-mail longo corta com reticências; o endereço inteiro fica na dica e no leitor de tela — decisão do dono, 22/12 |
| Lista do funil — destino | No protótipo final, o botão "Lista" do quadro leva a Funis; o app mantém a vista de lista de negócios (`?visao=lista`) para nada sumir — decisão do dono, 22/12 |

#### Desvios da rodada de fidelidade (frente funil-etapas, 22/12/2026)

Configurar do Funil › Etapas (`/app/settings/tenant/pipelines` ↔ `#/funil/configurar/etapas`). Nenhuma função saiu; o que mudou de lugar:

| Antes | Agora |
|---|---|
| Sanfona: cada funil com cabeçalho que abre e fecha, um aberto por vez (#4083) | Seletor "Funil" no topo; só o funil escolhido aparece, os outros ficam escondidos sem desmontar (o rascunho não salvo continua). Âncoras `#etapas-<id>`/`#mapeamento-<id>` escolhem o funil |
| Busca "Buscar funis" acima dos cartões, escondia os que não casam (#4593) | Busca "Buscar por nome ou etapa…" entre a lista e "Etapas deste funil" (protótipo); tira do seletor os que não casam e leva ao primeiro que casa. Sem nada, aviso e o funil de antes |
| "Novo funil" só na lista de Funis | Também no topo desta tela, em diálogo ("Nome do funil", "Criar funil") |
| Ganho e Perdido como linhas numeradas da lista, com seletor de papel na linha | Linha fixa no fim da lista (protótipo); tocar abre a etapa em "Etapa selecionada", onde está o "Papel da etapa" |
| Cada campo da linha gravava ao sair (nome, chance, janela, aviso, agente, critério, cor) | Lista curta (nome e dias) com "Descartar"/"Salvar etapas"; o resto em "Etapa selecionada", com "Descartar"/"Salvar etapa" (um PATCH só, com o que mudou). O Escape que desfazia o rascunho virou "Descartar" |
| Janela de esfriando em dois campos (dias + horas) | Um número e a unidade (dias ou horas); nos dias da lista, só dias |
| Setas subir/descer em cada linha | Alça com setas do teclado na linha (grava na hora, como o arrasto) e "Mover uma coluna para trás/frente" na etapa selecionada |
| Arquivar, marcar papel e acrescentar etapa abriam painel embaixo da linha | Diálogos (protótipo `etapa-arquivar`, `etapa-papel`, `etapa-nova`); lixeira na linha e "Arquivar" na etapa selecionada |
| Taxa histórica e tempo na etapa ao lado do campo de cada linha | Na dica do campo "Chance de fechamento" da etapa selecionada; "Usar N%?" põe o número no campo (grava no "Salvar etapa") |
| Explicações dos passos do mapeamento visíveis em cada linha | No `title` do rótulo "Etapa para <passo>" (grade de 2 colunas do protótipo) |
| Subtítulo da página e exportar/importar no topo | Subtítulo sai (o protótipo não tem); "Exportar e importar funis" vira o cartão do fim da tela |
| Editor de vocabulário fechado até "Editar vocabulário e campos deste funil" | Nasce aberto no funil escolhido (protótipo), em seções: Vocabulário e campos, Motivos de ganho e de perda, Categorias de perda, Regras do funil, Campos do lead, Atalhos do card; "Recolher" esconde sem desmontar. Botões "Vocabulário" e "Campos do lead" no topo levam às seções |
| Caixas de marcar (reabrir perdido, encerrado abre novo, comanda, exigir motivo) | Interruptores em linha (protótipo) |
| "Esconder do quadro encerrados" = caixa + dias | Só o campo de dias: vazio é não esconder (salvar vazio manda 0) |
| Categorias de perda como chips editáveis no lugar | Lista do protótipo com Renomear/Esconder por ícone e diálogo "Categoria de perda"; "em uso: N" virou "N motivos" |
| Atalhos do card em grade de 4 colunas | Grade de 2 campos por atalho; a lista de marcadores aceitos fica na dica (title) do endereço |
| "negócio" nos textos desta tela | "lead", como no protótipo (vocabulário do card: Contato / Lead / Ganho / Perdido) |


Progresso (21/12, 17h40): celular: aguarda protótipo mobile (abas de etapa e botão "Novo" do funil não feitos). Pendentes no desktop: gaveta e página do lead (título "Lead", Próximo passo/Feito, Conversar/Marcar/Proposta, Perdido/Ganho), ficha do contato sem abas, coluna do nome/telefone/etiqueta em Contatos, conferência foto a foto de Lista, Calendário, Funis, Configurar etapas, arquivado, duplicados, Empresas/Pessoas.

### Etapa 4 — Contatos (38 funções)

**Estado: PR da branch `visual/etapa-4-contatos`** (base `visual/integracao`). Só aparência: nenhuma das 38 funções abaixo mudou.

- Título da página e nome do contato no tamanho do `.page__title` (36px na tela larga).
- Tabela: nome em semibold; selos de estado nas cores do protótipo ("Ativo" informação, "Cliente" sucesso, "Bloqueado" erro; "Anonimizado" e "Pessoal" como antes).
- Ficha: cartões com o respiro de 20px do protótipo, títulos dos cartões em 16px, rótulos dos dados em 12px médio; "O assistente ouviu isto na conversa" no cartão de ouro.

Diferente do protótipo: o subtítulo da lista continua "Customer 360 — busque, filtre e gerencie contatos." (o protótipo mostra contagem de pessoas e de novas na semana, dado que a tela não tem); a tabela não ganhou avatar nem botão de conversa sempre visível além dos de hoje; a ficha continua em abas (Visão geral, Linha do tempo, Diagnóstico, LGPD) em vez do layout em duas colunas sem abas, e o cabeçalho da ficha não ganhou o botão "Conversar" nem o "+ Etiqueta" ao lado do nome.

Telas do inventário: CRM › Contatos, CRM › Ficha do contato.

- [ ] Duplicados (abre sugestões de junção) — ``/app/contacts`` (`app/app/contacts/_client.tsx`) · protótipo ``#/contatos``
- [ ] Importar CSV — ``/app/contacts`` (`app/app/contacts/_client.tsx`) · protótipo ``#/contatos``
- [ ] Sincronizar agenda (celular) — ``/app/contacts`` (`app/app/contacts/_client.tsx`) · protótipo ``#/contatos``
- [ ] Exportar: Exportar CSV / Exportar vCard — ``/app/contacts`` (`app/app/contacts/_client.tsx`) · protótipo ``#/contatos``
- [ ] Novo contato — ``/app/contacts`` (`app/app/contacts/_client.tsx`) · protótipo ``#/contatos``
- [ ] Buscar por nome, email ou telefone — ``/app/contacts`` (`app/app/contacts/_client.tsx`) · protótipo ``#/contatos``
- [ ] Tag (multi) Todas (E)/Qualquer uma (OU); Pessoais; Itens por página; Limpar filtros — ``/app/contacts`` (`app/app/contacts/_client.tsx`) · protótipo ``#/contatos``
- [ ] Tabela: seleção, Nome, Email, Telefone, Tags, Última atividade, Status (Anonimizado/Bloqueado/Pessoal/Cliente/Ativo), Ações — ``/app/contacts`` (`components/contacts/ContactsTable.tsx`) · protótipo ``#/contatos``
- [ ] Linha: Abrir/Iniciar conversa no Inbox (sem ler), Editar contato, Excluir contato (confirmação) — ``/app/contacts`` (`components/contacts/ContactsTable.tsx`) · protótipo ``#/contatos``
- [ ] Carregar mais (paginação por cursor) / "há mais resultados" — ``/app/contacts`` (`app/app/contacts/_client.tsx`) · protótipo ``#/contatos``
- [ ] Erro ao carregar + Tentar novamente; Carregando; loading skeleton — ``/app/contacts`` (`app/app/contacts/_client.tsx`) · protótipo ``#/contatos``
- [ ] Lote: Adicionar etiqueta, Remover etiqueta, Mudar responsável (carteira), Preencher campo personalizado, Limpar seleção — ``/app/contacts`` (`components/contacts/BarraDeContatosEmLote.tsx`) · protótipo ``#/contatos``
- [ ] Novo contato: Nome, Email, Telefone (DDD/E.164), Tags; Criar contato / Salvar e iniciar conversa — ``/app/contacts`` (`components/contacts/NewContactDialog.tsx`) · protótipo ``#/contatos``
- [ ] Editar contato: Nome, Telefone, Data de nascimento, CEP/UF/Logradouro/Número/Complemento/Bairro/Cidade, Tipo de contato, Tags, Campos personalizados — ``/app/contacts`` (`components/contacts/EditContactDialog.tsx`) · protótipo ``#/contatos``
- [ ] Importar contatos de planilha: Arquivo CSV; resultado importados/existentes/erros por linha — ``/app/contacts`` (`components/contacts/ImportContactsDialog.tsx`) · protótipo ``#/contatos``
- [ ] Sincronizar agenda do celular: Escolha o número; resultado; Continuar de onde parou / Sincronizar de novo — ``/app/contacts`` (`components/contacts/SyncPhoneContactsDialog.tsx`) · protótipo ``#/contatos``
- [ ] Contatos duplicados: grupos, Manter este cadastro, Juntar, "Não são a mesma empresa" (dispensar, gestor) — ``/app/contacts`` (`components/contacts/MergeDialog.tsx`) · protótipo ``#/contatos``
- [ ] Nova etiqueta: nome, cor (seletor/Sem cor), prévia — ``/app/contacts`` (`components/tags/DialogoDeNovaEtiqueta.tsx`) · protótipo ``#/contatos``
- [ ] Selos: Bloqueado, Pessoal, Fornecedor, Sempre atendimento humano, Anonimizado — ``/app/contacts/[id]`` (`app/app/contacts/[id]/_client.tsx`) · protótipo ``#/contatos/c1``
- [ ] Desbloquear (confirmação) — ``/app/contacts/[id]`` (`app/app/contacts/[id]/_client.tsx`) · protótipo ``#/contatos/c1``
- [ ] Marcar/Desmarcar como pessoal (confirmação) — ``/app/contacts/[id]`` (`app/app/contacts/[id]/_client.tsx`) · protótipo ``#/contatos/c1``
- [ ] Marcar como sempre humano / Remover marca de humano — ``/app/contacts/[id]`` (`app/app/contacts/[id]/_client.tsx`) · protótipo ``#/contatos/c1``
- [ ] Editar contato — ``/app/contacts/[id]`` (`app/app/contacts/[id]/_client.tsx`) · protótipo ``#/contatos/c1``
- [ ] Juntar com outra ficha: buscar nome/telefone, Comparar fichas lado a lado, Manter este cadastro, Juntar — ``/app/contacts/[id]`` (`components/contacts/JuntarComOutraFicha.tsx`) · protótipo ``#/contatos/c1``
- [ ] Confirmar junção "Juntar estes cadastros?" — ``/app/contacts/[id]`` (`components/contacts/ConfirmarJuncao.tsx`) · protótipo ``#/contatos/c1``
- [ ] Visão geral: Nome, Nome na agenda do celular, Telefones (Fixo/Celular, WhatsApp sim/não, Principal), Links, Data de nascimento, Endereço — ``/app/contacts/[id]`` (`app/app/contacts/[id]/_client.tsx`) · protótipo ``#/contatos/c1``
- [ ] Origem: Agenda do celular / Campanha, Conjunto, Anúncio, Posicionamento; Última atividade, Criado em, Cliente desde — ``/app/contacts/[id]`` (`app/app/contacts/[id]/_client.tsx`) · protótipo ``#/contatos/c1``
- [ ] Etiquetas: adicionar (busca/sugestões/criar), remover, cor da etiqueta — ``/app/contacts/[id]`` (`components/contacts/EtiquetasDoContato.tsx`) · protótipo ``#/contatos/c1``
- [ ] Carteira: Dono da carteira (escolher vendedor/Sem vendedor), Salvar carteira — ``/app/contacts/[id]`` (`components/contacts/CartaoDaCarteira.tsx`) · protótipo ``#/contatos/c1``
- [ ] Campos personalizados (select, multi, busca, telefone E.164, anexos no negócio) — ``/app/contacts/[id]`` (`components/contacts/CustomFieldsEditor.tsx`) · protótipo ``#/contatos/c1``
- [ ] "O assistente ouviu isto na conversa": Está certo/salvar / Descartar — ``/app/contacts/[id]`` (`components/contacts/PropostasDeDado.tsx`) · protótipo ``#/contatos/c1``
- [ ] Respostas dos roteiros de atendimento (escolher/confirmar negócio) — ``/app/contacts/[id]`` (`components/contacts/RoteirosDoContato.tsx`) · protótipo ``#/contatos/c1``
- [ ] Últimas compras (Ganho em…, Abrir negócio) — ``/app/contacts/[id]`` (`components/contacts/UltimasCompras.tsx`) · protótipo ``#/contatos/c1``
- [ ] Timeline de atividades (Hoje/Ontem, Carregar mais, erro/vazio) — ``/app/contacts/[id]`` (`components/contacts/TimelineView.tsx`) · protótipo ``#/contatos/c1``
- [ ] Acessos a sistemas externos (MCP): escopos, último uso, Revogar — se módulo ligado — ``/app/contacts/[id]`` (`components/contacts/AcessosMcpDoContato.tsx`) · protótipo ``#/contatos/c1``
- [ ] Painéis de módulo da entidade contato (dados externos) — ``/app/contacts/[id]`` (`app/app/contacts/[id]/page.tsx`) · protótipo ``#/contatos/c1``
- [ ] Anonimizar contato (LGPD): Justificativa (≥10 caracteres), digitar confirmação, Anonimizar permanentemente — ``/app/contacts/[id]`` (`components/contacts/AnonymizeDialog.tsx`) · protótipo ``#/contatos/c1``
- [ ] Contato anonimizado — edição bloqueada; erro ao carregar; 404 — ``/app/contacts/[id]`` (`app/app/contacts/[id]/_client.tsx`) · protótipo ``#/contatos/c1``

#### Desvios da 2ª passada (branch `visual2/funil-contatos`)

O que mudou: a barra de filtros perdeu a moldura, a busca ficou com 360px, lupa e fundo da superfície 2, e "Limpar filtros" foi para o fim da linha; o menu de exportar virou o "⋯" do protótipo (nome acessível e dica continuam "Exportar"); a tabela ganhou o avatar (foto ou iniciais) ao lado do nome, o cabeçalho "E-mail" e o botão de conversa com contorno; a Visão geral da ficha passou para as duas colunas do protótipo (à esquerda dados, campos, pessoa/empresa e roteiros; à direita Carteira, Últimas compras e painéis dos módulos).

Ficou diferente, de propósito:

- **"Tags" e "Tag: todas" em vez de "Etiquetas".** A lição de Contatos do curso (`content/ajuda-curso/licoes/textos/contatos.json`) cita os dois textos e clica no botão "Tag: todas"; trocar pede atualizar o curso junto (pedido registrado). → resolvido na fidelidade ("Etiquetas: todas", "Combinar" (E/OU) à vista e coluna "Etiquetas").
- **Linha: lápis e lixeira continuam à vista** em vez do "⋯" (Editar / Excluir). O curso e o e2e `contatos-em-cartao-no-celular` clicam nesses botões direto. → resolvido na fidelidade (Editar/Excluir no "⋯" da linha).
- **"Pessoais" continua botão-interruptor**, não caixa de seleção (o curso descreve "ligado, ele fica colorido"). "Origem" e "Importar etiquetas do WhatsApp" seguem na tela (o protótipo não tem lugar para eles; continuam ao lado dos vizinhos de hoje). → resolvido na fidelidade ("Pessoais" é caixa de seleção; Origem e Importar etiquetas do WhatsApp foram para o "⋯" do cabeçalho).
- **Duplicados sem contagem** e subtítulo sem "N pessoas · N novas" (sem dado). → resolvido na fidelidade ("Duplicados (N)" e "N pessoas · N novas esta semana" contados do banco).
- **Ficha: abas continuam** (Visão geral, Linha do tempo, Diagnóstico, LGPD): Diagnóstico e LGPD não têm lugar no protótipo. O cabeçalho continua com a foto e os botões de foto acima do nome, e as ações (Desbloquear, Pessoal, Sempre humano, Juntar, Editar, Salvar na agenda) seguem à vista em vez do "⋯": os e2e as acham pelos `data-testid` na barra. Sem o link "‹ Contatos" (a ficha tem o contrato de zero links). Origem continua dentro do cartão de Visão geral.

### Etapa 5 — Agenda (29 funções)

**Estado: PR da branch `visual/etapa-5-agenda`** (base `visual/integracao`). Só aparência: nenhuma das 29 funções abaixo mudou.

- Título da Agenda e do Aviso de agendamento no tamanho do `.page__title` (36px na tela larga).
- Dia / Semana / Mês no segmento `.seg` (antes o marcado era o botão cheio no accent).
- Grade: dia da semana em mono caixa alta; hoje no círculo de ouro (semana, dia e mês), como no protótipo.

Diferente do protótipo: a agenda não ganhou a coluna lateral com o minicalendário, o cartão "Hoje" e o seletor de Pessoas em cartão (o filtro de pessoas, o cartão do Google e o Histórico continuam onde estão); o subtítulo continua o texto de hoje, sem "mês · N compromissos"; as trilhas de cor por pessoa continuam as oito de hoje (medidas pelo `agenda-kit-visual`).

Telas do inventário: Atendimento › Agenda, Atendimento › Aviso de agendamento.

- [ ] Visão Dia / Semana / Mês (celular abre em Dia) — ``/app/agenda`` (`app/app/agenda/_client.tsx`) · protótipo ``#/agenda``
- [ ] Navegar: Período anterior, Hoje, Próximo período — ``/app/agenda`` (`app/app/agenda/_client.tsx`) · protótipo ``#/agenda``
- [ ] Pessoas: Todos ou "Ver só a agenda de" uma pessoa — ``/app/agenda`` (`components/agenda/FiltroDePessoas.tsx`) · protótipo ``#/agenda``
- [ ] Grade com horários livres e blocos Google "Ocupado" — ``/app/agenda`` (`components/agenda/AgendaInterativa.tsx`) · protótipo ``#/agenda``
- [ ] Clicar horário livre na grade para marcar — ``/app/agenda`` (`components/agenda/GradeDaAgenda.tsx`) · protótipo ``#/agenda``
- [ ] Arrastar compromisso para remarcar (confirma) — ``/app/agenda`` (`components/agenda/AgendaInterativa.tsx`) · protótipo ``#/agenda``
- [ ] Botão Novo agendamento — ``/app/agenda`` (`app/app/agenda/_client.tsx`) · protótipo ``#/agenda``
- [ ] Painel de marcação: Tipo, dia/horário livre, Duração, Título, Endereço, Quem será atendido, Conversa vinculada, Observação, E-mail do convidado, Agendar — ``/app/agenda`` (`components/agenda/PainelDeMarcacao.tsx`) · protótipo ``#/agenda``
- [ ] Horários não publicados → Configurar meus horários; dia fora da jornada; Google não verificado — ``/app/agenda`` (`components/agenda/PainelDeMarcacao.tsx`) · protótipo ``#/agenda``
- [ ] Remarcar agendamento — ``/app/agenda`` (`app/app/agenda/_client.tsx`) · protótipo ``#/agenda``
- [ ] Cancelar agendamento: Por que está cancelando? — ``/app/agenda`` (`app/app/agenda/_client.tsx`) · protótipo ``#/agenda``
- [ ] Histórico: Próximos, Aguardando confirmação, Passados, Cancelados (com contadores) — ``/app/agenda`` (`components/agenda/HistoricoDaAgenda.tsx`) · protótipo ``#/agenda``
- [ ] Histórico: Confirmar, Remarcar, Cancelar; Realizado/Faltou — ``/app/agenda`` (`components/agenda/HistoricoDaAgenda.tsx`) · protótipo ``#/agenda``
- [ ] Detalhe do compromisso (?compromisso=): Confirmar horário, Compareceu/Faltou, Lembrar em uma hora, Ver contato, Cancelar — ``/app/agenda`` (`components/agenda/DetalheDoCompromisso.tsx`) · protótipo ``#/agenda``
- [ ] Detalhe: Google Meet (criar, copiar link, Enviar link ao cliente, Mandar de novo) — ``/app/agenda`` (`components/agenda/MeetDoCompromisso.tsx`) · protótipo ``#/agenda``
- [ ] Detalhe: Sincronização Google (conflitos: usar horário do Google, manter daqui, publicar alteração) — ``/app/agenda`` (`components/agenda/SincronizacaoDoCompromisso.tsx`) · protótipo ``#/agenda``
- [ ] Turmas e reservas coletivas: confirmar, remarcar ou cancelar por pessoa — ``/app/agenda`` (`components/agenda/ReservasColetivas.tsx`) · protótipo ``#/agenda``
- [ ] Cartão Google Agenda: Conectar Google, Desconectar, credenciais ausentes — ``/app/agenda`` (`app/app/agenda/_components/CartaoDaConexaoGoogle.tsx`) · protótipo ``#/agenda``
- [ ] Aviso pós-OAuth Google: sucesso, cancelado ou erros + Conectar de novo — ``/app/agenda`` (`app/app/agenda/_components/AvisoDaConexaoGoogle.tsx`) · protótipo ``#/agenda``
- [ ] Sem tipos: "Cadastre um tipo de agendamento para começar"; carregando; erro + Tentar de novo — ``/app/agenda`` (`app/app/agenda/_client.tsx`) · protótipo ``#/agenda``
- [ ] Abrir agenda com contexto de contato/conversa via URL — ``/app/agenda`` (`components/agenda/EntradaDaAgenda.tsx`) · protótipo ``#/agenda``
- [ ] Só admin (senão 403) — ``/app/agenda/avisos`` (`app/app/agenda/avisos/page.tsx`) · protótipo ``#/configuracoes/avisos-agendamento``
- [ ] Ligar "Receber avisos de agendamento no WhatsApp" — ``/app/agenda/avisos`` (`app/app/agenda/avisos/_components/AvisoDeAgendamento.tsx`) · protótipo ``#/configuracoes/avisos-agendamento``
- [ ] Conexão que envia os avisos — ``/app/agenda/avisos`` (`app/app/agenda/avisos/_components/AvisoDeAgendamento.tsx`) · protótipo ``#/configuracoes/avisos-agendamento``
- [ ] Número que recebe (ou usar o mesmo do aviso de caso), validação +55 — ``/app/agenda/avisos`` (`app/app/agenda/avisos/_components/AvisoDeAgendamento.tsx`) · protótipo ``#/configuracoes/avisos-agendamento``
- [ ] Grupo do WhatsApp que também recebe (opcional) — ``/app/agenda/avisos`` (`app/app/agenda/avisos/_components/AvisoDeAgendamento.tsx`) · protótipo ``#/configuracoes/avisos-agendamento``
- [ ] Salvar e Enviar teste — ``/app/agenda/avisos`` (`app/app/agenda/avisos/_components/AvisoDeAgendamento.tsx`) · protótipo ``#/configuracoes/avisos-agendamento``
- [ ] Últimos avisos (Novo, Remarcado, Cancelado, Resumo do dia) — ``/app/agenda/avisos`` (`app/app/agenda/avisos/_components/AvisoDeAgendamento.tsx`) · protótipo ``#/configuracoes/avisos-agendamento``
- [ ] Sem número conectado; erro ao abrir — ``/app/agenda/avisos`` (`app/app/agenda/avisos/_components/AvisoDeAgendamento.tsx`) · protótipo ``#/configuracoes/avisos-agendamento``

#### Desvios da 2ª passada (Agenda)

- ~~Coluna da esquerda como no protótipo (minicalendário, Pessoas, Google, Outlook, Datas dos negócios, Hoje). No celular ela desce para DEPOIS da grade: nada some, só muda de lugar.~~ → resolvido na fidelidade
- ~~O minicalendário só move a grade para o dia escolhido (a mesma navegação de "Hoje" e das setas); o ponto embaixo do dia vem dos compromissos já carregados na janela visível, não de uma busca do mês inteiro.~~ → resolvido na fidelidade
- ~~"Histórico" do cabeçalho leva à lista do histórico, que continua abaixo da grade na mesma tela (não virou página própria, porque remarcar/cancelar de lá abrem o painel da Agenda).~~ → resolvido na fidelidade
- ~~"Lista de espera" no cabeçalho só aparece com o módulo `lista_de_espera` instalado (sem ele a rota é 404).~~ → resolvido na fidelidade
- ~~Cartão do Google: sem "Meus horários" e sem a frase "horários ocupados aparecem como Ocupado" (o app não tem esse botão; a frase não existia). "Configurar suas agendas" virou botão discreto ao lado de Desconectar. O ícone é o "G" oficial do Google.~~ → resolvido na fidelidade
- Celular: o protótipo mostra uma fileira de dias + lista do dia; o app mantém a grade com o alternador de visão (mesma função) e a coluna abaixo. Não refeito nesta passada. (PENDENTE na fidelidade)
- ~~O alternador ainda tem "Quadro" (quando há mais de uma pessoa que atende): função do app que o protótipo não mostra.~~ → resolvido na fidelidade
- Novo agendamento: o painel de marcação já mostra só horários livres e não mudou de estrutura nesta passada (continua Sheet lateral, não modal), porque é largo (três colunas) e os testes de largura medem o Sheet. (PENDENTE na fidelidade)


### Etapa 6 — Propostas (23 funções)

**Estado: PR da branch `visual/etapa-6-propostas`** (base `visual/integracao`), primeira passada. Só aparência: nenhuma das 23 funções abaixo mudou.

- Lista: título no tamanho do `.page__title`; tabela como a `.table` do protótipo (superfície, cabeçalho de 12px semibold); número em mono; título em semibold; o status vira etiqueta com a cor do protótipo (Enviada informação, Aceita sucesso, Recusada erro, Vencida aviso, as demais neutras) com o mesmo texto; "Aguardando revisão" na etiqueta de ouro (antes um âmbar fixo que não seguia o tema escuro).
- Proposta: o campo do título na fonte de título com o contorno de controle; o total na superfície, valor na fonte de título.

Diferente do protótipo: os quatro números do topo (Em aberto, Abertas pelo cliente, Aceitas no mês, Vencem esta semana), a busca e os filtros por status não entraram (informação e controles novos); a lista não ganhou o nome do cliente sob o título nem a coluna "Atualizada" (dados que a rota da lista não traz). Configurações › Propostas, Modelos e o editor de modelo ficam para a etapa de Configurações.

Telas do inventário: CRM › Propostas, CRM › Nova proposta, CRM › Proposta, Configurações › Propostas, Configurações › Modelos de proposta, Configurações › Editor de modelo.

- [ ] Número, Título, Status (Rascunho/Enviando/Enviada/Aceita/Recusada/Vencida/Cancelada/Substituída), Valor, "Aguardando revisão" — ``/app/proposals`` (`app/app/proposals/_client.tsx`) · protótipo ``#/propostas``
- [ ] Nova proposta (agent+) — ``/app/proposals`` (`app/app/proposals/_client.tsx`) · protótipo ``#/propostas``
- [ ] Vazio; erro + Tentar novamente; 404 se capacidade "propostas" desligada — ``/app/proposals`` (`app/app/proposals/layout.tsx`) · protótipo ``#/propostas``
- [ ] Formulário: Negócio (filtrar por título/cliente/telefone), Título, Validade, Condições de pagamento/Observações; Criar e abrir editor — ``/app/proposals/novo`` (`app/app/proposals/novo/_client.tsx`) · protótipo ``#/propostas/nova``
- [ ] Título, Condições, Válido até, Prazo (dias úteis), Forma de pagamento — ``/app/proposals/[id]`` (`app/app/proposals/[id]/_client.tsx`) · protótipo ``#/propostas/p1``
- [ ] Itens: Descrição, Qtd, Preço unit., Desconto, Subtotal, Total; + Item à mão; Buscar produto no catálogo — ``/app/proposals/[id]`` (`app/app/proposals/[id]/_client.tsx`) · protótipo ``#/propostas/p1``
- [ ] Aviso de preço mudou no catálogo: Atualizar preços / Ignorar aviso — ``/app/proposals/[id]`` (`app/app/proposals/[id]/_client.tsx`) · protótipo ``#/propostas/p1``
- [ ] Salvar; Enviar ao cliente; Aprovar e deixar o agente enviar; Descartar rascunho — ``/app/proposals/[id]`` (`app/app/proposals/[id]/_client.tsx`) · protótipo ``#/propostas/p1``
- [ ] Ver como o cliente recebe (prévia) — ``/app/proposals/[id]`` (`app/app/proposals/[id]/_client.tsx`) · protótipo ``#/propostas/p1``
- [ ] Marcar como aceita / Marcar como recusada (motivo opcional) / Revisar esta proposta — ``/app/proposals/[id]`` (`app/app/proposals/[id]/_client.tsx`) · protótipo ``#/propostas/p1``
- [ ] Último envio falhou; Na fila do WhatsApp; conflito de versão "Recarregue"; sem papel de gestor — ``/app/proposals/[id]`` (`app/app/proposals/[id]/_client.tsx`) · protótipo ``#/propostas/p1``
- [ ] Modelo do documento: modelo sugerido pela IA, Usar este modelo/Trocar; seções Preencher/Salvar seção/Voltar ao texto do modelo; pendências; Preencher com a conversa — ``/app/proposals/[id]`` (`app/app/proposals/[id]/_components/DocumentoCanvas.tsx`) · protótipo ``#/propostas/p1``
- [ ] Assistente: pedir mudança, Gerar, diff, Aplicar/Descartar — ``/app/proposals/[id]`` (`app/app/proposals/[id]/_components/AssistantPanel.tsx`) · protótipo ``#/propostas/p1``
- [ ] Ligar propostas comerciais, Validade padrão (dias), Condições padrão, Avisar no WhatsApp quando IA rascunhar — ``/app/settings/tenant/proposals`` (`app/app/settings/tenant/proposals/_client.tsx`) · protótipo ``#/configuracoes/propostas``
- [ ] Modelos de proposta — ``/app/settings/tenant/proposals`` (`app/app/settings/tenant/proposals/_client.tsx`) · protótipo ``#/configuracoes/propostas``
- [ ] Criar a partir da proposta que a empresa já usa (upload, IA monta seções) — ``/app/settings/tenant/proposals/modelos`` (`app/app/settings/tenant/proposals/modelos/_client.tsx`) · protótipo ``#/configuracoes/modelos-proposta``
- [ ] Novo modelo em branco (nome) — ``/app/settings/tenant/proposals/modelos`` (`app/app/settings/tenant/proposals/modelos/_client.tsx`) · protótipo ``#/configuracoes/modelos-proposta``
- [ ] Usar/Não usar, Personalizar, Editar, Voltar ao modelo da plataforma, Remover — ``/app/settings/tenant/proposals/modelos`` (`app/app/settings/tenant/proposals/modelos/_client.tsx`) · protótipo ``#/configuracoes/modelos-proposta``
- [ ] Propostas desligadas (ir para Configurações › Propostas), IA indisponível, leitura demorada — ``/app/settings/tenant/proposals/modelos`` (`app/app/settings/tenant/proposals/modelos/_client.tsx`) · protótipo ``#/configuracoes/modelos-proposta``
- [ ] Nome do modelo, Para que serve — ``/app/settings/tenant/proposals/modelos/[slug]`` (`app/app/settings/tenant/proposals/modelos/[slug]/_client.tsx`) · protótipo ``#/configuracoes/modelos-proposta/cozinha``
- [ ] Seções: título, texto, Obrigatória, Só aparece se tiver dado, Subir/Descer, Remover, + Seção — ``/app/settings/tenant/proposals/modelos/[slug]`` (`app/app/settings/tenant/proposals/modelos/[slug]/_client.tsx`) · protótipo ``#/configuracoes/modelos-proposta/cozinha``
- [ ] Campos usados ({{campo}}) e "Este modelo vai pedir ao cliente" — ``/app/settings/tenant/proposals/modelos/[slug]`` (`app/app/settings/tenant/proposals/modelos/[slug]/_client.tsx`) · protótipo ``#/configuracoes/modelos-proposta/cozinha``
- [ ] Modelo da plataforma somente leitura / importado expirado — ``/app/settings/tenant/proposals/modelos/[slug]`` (`app/app/settings/tenant/proposals/modelos/[slug]/_client.tsx`) · protótipo ``#/configuracoes/modelos-proposta/cozinha``

#### Desvios da 2ª passada (Propostas)

- ~~Lista: sem os números "Abertas pelo cliente" e "Aceitas no mês" (o app não registra abertura nem guarda a data do aceite na rota da lista). Ficaram "Em aberto" (soma só quando todas as propostas abertas têm a mesma moeda) e "Vencem esta semana".~~ → resolvido na fidelidade
- ~~Lista: sem a busca e os chips de situação (seriam função nova); sem o nome do cliente e sem a coluna "Atualizada" (a rota não traz esses dados); sem o sub "Acompanhe quem abriu…" (o app não registra abertura).~~ → resolvido na fidelidade
- ~~Proposta: sem o nome do cliente no sub (a rota não traz). Sem PDF e Copiar link no cabeçalho; a prévia continua em "Ver como o cliente recebe", na coluna Situação.~~ → resolvido na fidelidade
- ~~Proposta: os avisos (falha, fila, modelo, aprovação) ficam dentro de "Situação", acima dos botões. "Descartar" continua contorno e vai por último. O texto de papel/desconto do protótipo não entrou.~~ → resolvido na fidelidade
- ~~Proposta: o modelo do documento e o assistente ficam abaixo do cartão Dados + Itens, na coluna da esquerda.~~ → resolvido na fidelidade
- ~~Nova proposta: a descrição do cartão virou o sub da página.~~ → resolvido na fidelidade


### Etapa 7 — Agentes de IA (106 funções)

**Estado: PR da branch `visual/etapa-7-agentes`** (base `visual/integracao`), primeira passada: a lista de agentes. Só aparência, nenhuma função mudou.

- Título no tamanho do `.page__title`.
- Cartão do agente com o respiro de 20px e o nome em 15px semibold na fonte de título.
- Destaque "Equipe de IA pronta" sobre a superfície (sem o degradê do accent); selo e ícones dos quatro papéis em ouro, como as etiquetas de papel do protótipo.

- Editor de agente (e Novo agente, que é o mesmo formulário): nome do agente no tamanho do `.page__title` com a descrição em 16px; cartões das seções com 20px de respiro e título em 16px semibold, como "Operação do agente" no protótipo.

Pendente: o Hub de IA (`NavHub`, compartilhado com os outros hubs; fica para a etapa de navegação) e as abas internas do editor (Teste, Capacidades, Execuções, Histórico, Propostas), que herdam os componentes base. Diferente do protótipo: o cartão do agente não ganhou avatar, contagem de conversas, versão nem canais (dados que o cartão não tem hoje); os filtros continuam busca + seletor de status + "Incluir arquivados", sem virar pílulas.

Telas do inventário: IA › Hub de IA, IA › Agentes, IA › Novo agente, IA › Editor de agente, IA › Editor de agente (voz).

- [ ] NavHub do grupo "ia": cartões de todas as telas de IA agrupados (montar, ensinar, acompanhar), com título "Agente de IA" e subtítulo — ``/app/ai`` (`app/app/ai/page.tsx`) · protótipo ``#/ia``
- [ ] Cartões filtrados por papel, admin da plataforma, módulos ligados e interface_settings da org — ``/app/ai`` (`app/app/ai/page.tsx`) · protótipo ``#/ia``
- [ ] Sem permissão: abaixo de manager redireciona para /403 — ``/app/ai/agents`` (`app/app/ai/agents/page.tsx`) · protótipo ``#/agentes``
- [ ] Faixa "Os agentes da Equipe de IA pronta estão pausados: o plano atual não inclui a equipe" (bloqueado pelo plano) — ``/app/ai/agents`` (`app/app/ai/agents/page.tsx`) · protótipo ``#/agentes``
- [ ] BlocoDoGuia: passo do roteiro guiado "setup-ai" — ``/app/ai/agents`` (`app/app/ai/agents/page.tsx`) · protótipo ``#/agentes``
- [ ] Botão "Abrir a equipe pronta" (quando a equipe já está instalada e está no plano) — ``/app/ai/agents`` (`app/app/ai/agents/page.tsx`) · protótipo ``#/agentes``
- [ ] Destaque Equipe de IA pronta (modo vazio/compacto): 4 papéis Atendimento, Agendamento, Propostas, Recuperação de vendas — ``/app/ai/agents`` (`app/app/ai/agents/_components/EquipeProntaDestaque.tsx`) · protótipo ``#/agentes``
- [ ] "Montar minha equipe em minutos" (abre equipe pronta) — ``/app/ai/agents`` (`app/app/ai/agents/_components/EquipeProntaDestaque.tsx`) · protótipo ``#/agentes``
- [ ] "Quero que o Vix me guie" (abre o assistente Vix) — ``/app/ai/agents`` (`app/app/ai/agents/_components/EquipeProntaDestaque.tsx`) · protótipo ``#/agentes``
- [ ] Busca "Buscar por nome…" — ``/app/ai/agents`` (`app/app/ai/agents/_components/AgentsListFilters.tsx`) · protótipo ``#/agentes``
- [ ] Status: Todos, Publicado, Pausado, Arquivado — ``/app/ai/agents`` (`app/app/ai/agents/_components/AgentsListFilters.tsx`) · protótipo ``#/agentes``
- [ ] Caixa "Incluir arquivados" — ``/app/ai/agents`` (`app/app/ai/agents/_components/AgentsListFilters.tsx`) · protótipo ``#/agentes``
- [ ] "Criar novo" agente (só admin) — ``/app/ai/agents`` (`app/app/ai/agents/_components/AgentsList.tsx`) · protótipo ``#/agentes``
- [ ] Vazio "Nenhum agente configurado" e "Nenhum agente corresponde aos filtros atuais." — ``/app/ai/agents`` (`app/app/ai/agents/_components/AgentsList.tsx`) · protótipo ``#/agentes``
- [ ] Cartão do agente: nome, descrição, badge de status (Publicado/Rascunho/Pausado/Arquivado/Inválido), modelo da versão publicada ou do cadastro, Tipo, Prioridade — ``/app/ai/agents`` (`app/app/ai/agents/_components/AgentCard.tsx`) · protótipo ``#/agentes``
- [ ] Botão "Editar" ou "Visualizar" (somente leitura para manager) — ``/app/ai/agents`` (`app/app/ai/agents/_components/AgentCard.tsx`) · protótipo ``#/agentes``
- [ ] Menu de ações: Editar, Duplicar, Renomear, Pausar/Despausar, Arquivar (o agente padrão não pode ser arquivado) — ``/app/ai/agents`` (`app/app/ai/agents/_components/AgentRowMenu.tsx`) · protótipo ``#/agentes``
- [ ] Confirmar arquivamento: Cancelar / Arquivar — ``/app/ai/agents`` (`app/app/ai/agents/_components/AgentRowMenu.tsx`) · protótipo ``#/agentes``
- [ ] Renomear agente: Nome (só o nome interno muda; versões e histórico preservados) — ``/app/ai/agents`` (`app/app/ai/agents/_components/RenameAgentDialog.tsx`) · protótipo ``#/agentes``
- [ ] Sem permissão: abaixo de admin vai para /403 — ``/app/ai/agents/new`` (`app/app/ai/agents/new/page.tsx`) · protótipo ``#/agentes/novo``
- [ ] Formulário AgentForm em modo criar com botão "Criar agente"; provedor padrão herdado da org — ``/app/ai/agents/new`` (`app/app/ai/agents/new/page.tsx`) · protótipo ``#/agentes/novo``
- [ ] Sem permissão: abaixo de manager /403; manager vê tudo somente leitura; agente inexistente 404 — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/page.tsx`) · protótipo ``#/agentes/lia``
- [ ] Operação do agente: Modo de operação Assistido (revisar antes de enviar) / Automático — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentOperation.tsx`) · protótipo ``#/agentes/lia``
- [ ] Recuperar agente legado: Canal, Provedor, Modelo, Credencial da recuperação (chave da instalação) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/LegacyRecovery.tsx`) · protótipo ``#/agentes/lia``
- [ ] Agente de voz abre editor simples (AgentEditor) sem versões — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/page.tsx`) · protótipo ``#/agentes/lia``
- [ ] Abas Configuração, Teste (desabilitada sem versão), Capacidades, Execuções, Histórico, Propostas — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentTabs.tsx`) · protótipo ``#/agentes/lia``
- [ ] Cabeçalho com badge Novo/Publicado/Pausado/Sem versão, "editando a vN" e aviso de rascunho vN superado — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] "Descartar alterações" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] "Salvar rascunho" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] "Publicar vN" (bloqueado por credencial inválida, sem número, erros de formulário ou rascunho não salvo) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] Papéis do agente: Conversa com o cliente / Organiza o sistema / Confere antes de enviar — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] Quem é este agente: Nome (até 120), Descrição, Ordem de preferência (0 a 1000) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] A inteligência que ele usa: Empresa de inteligência artificial, Modelo, Chave de acesso — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] ModelPicker: busca "Buscar modelo", preço por 1 milhão de tokens (Entrada/Saída, Grátis), digitar identificador manual — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ModelPicker.tsx`) · protótipo ``#/agentes/lia``
- [ ] ModelPicker: carregando, "Nenhum modelo encontrado", erro ao carregar lista, aviso de modelo de lote, "Conecte a assinatura do ChatGPT" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ModelPicker.tsx`) · protótipo ``#/agentes/lia``
- [ ] CredentialPicker: "Escolha uma chave", "A chave desta instalação", link "Cadastrar credencial" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/CredentialPicker.tsx`) · protótipo ``#/agentes/lia``
- [ ] Credencial inválida/não validada bloqueia publicação; instalação sem chave do provedor — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] Por qual número ele atende: Número conectado; aviso de roteador; "Conectar WhatsApp"; sem número não publica — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] Aviso "Este número está em modo de teste" com "Configurar acesso da IA" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AvisoDoModoDeTeste.tsx`) · protótipo ``#/agentes/lia``
- [ ] Freios de segurança: Ações por atendimento (1-25), Volume de texto, Custo máximo (centavos), Mensagens anteriores lidas, Tamanho do histórico, Esperar antes de responder (s), Pausa entre respostas (s) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] As instruções dele (prompt, até 20.000 caracteres, com contador e erro) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] Estilo de resposta: várias mensagens curtas e tamanho máximo por bolha (80-4000) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] Responder falando: nota de voz; Quando falar: só quando cliente mandar áudio / Sempre / Nunca — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] O que o agente pode fazer (ToolPicker): pacotes de capacidades, contador "capacidades ligadas", limite máximo — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ToolPicker.tsx`) · protótipo ``#/agentes/lia``
- [ ] ToolPicker: "Escolher uma a uma (modo avançado)" / "Esconder a lista completa" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ToolPicker.tsx`) · protótipo ``#/agentes/lia``
- [ ] ToolPicker: limite atingido, pacote parcial, capacidades que não existem mais com "Desligar", erro e carregando — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ToolPicker.tsx`) · protótipo ``#/agentes/lia``
- [ ] O que ele consulta antes de responder (BasesDoAgente): marcar materiais do acervo, nº de trechos — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/BasesDoAgente.tsx`) · protótipo ``#/agentes/lia``
- [ ] Bases: nenhum material, material ainda não preparado, arquivado marcado bloqueia salvar; link "Ver o acervo" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/BasesDoAgente.tsx`) · protótipo ``#/agentes/lia``
- [ ] Quais skills ele usa: "Usar todas as skills da organização (padrão)" ou lista própria — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/SkillsDoAgente.tsx`) · protótipo ``#/agentes/lia``
- [ ] Skills: org sem skill (link "Ver as skills"), skill marcada que não existe, nenhuma marcada — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/SkillsDoAgente.tsx`) · protótipo ``#/agentes/lia``
- [ ] TriggerEditor "O que faz ele responder": mensagem nova, não responder em grupos, ignorar mensagens do próprio número, palavras específicas — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/TriggerEditor.tsx`) · protótipo ``#/agentes/lia``
- [ ] Público do agente: atender só/não atender etiquetas — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/TriggerEditor.tsx`) · protótipo ``#/agentes/lia``
- [ ] Público do agente: atender só/não atender quem está em funis — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/TriggerEditor.tsx`) · protótipo ``#/agentes/lia``
- [ ] Público do agente: atender só/não atender origens (WhatsApp, Prospecção, Site, Anúncio Meta/Google, Manual, CSV, Agenda do celular) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/TriggerEditor.tsx`) · protótipo ``#/agentes/lia``
- [ ] Quantos atendimentos ao mesmo tempo: um por conversa / um por cliente — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/TriggerEditor.tsx`) · protótipo ``#/agentes/lia``
- [ ] Horário de funcionamento: Fuso, Início, Fim, Dias, Mensagem fora do horário — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/TriggerEditor.tsx`) · protótipo ``#/agentes/lia``
- [ ] Fotos que o cliente envia: "Ver as fotos que o cliente envia" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] Passar para uma pessoa: chamar humano quando não for caso dele; assunto jurídico (Procon, advogado, processo) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] HandoffKeywordsInput "Palavras que chamam uma pessoa na hora": adicionar com Enter, remover chip — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/HandoffKeywordsInput.tsx`) · protótipo ``#/agentes/lia``
- [ ] Limiar de sentimento: nota mínima do clima de 0 a 1, botão Padrão — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/LimiarDeSentimento.tsx`) · protótipo ``#/agentes/lia``
- [ ] "Pedir ajuda sem sair da conversa" (pedir tarefa a alguém) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] Propostas comerciais: rascunhar proposta quando o cliente pedir orçamento — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] Follow-up: o agente marca retornos por conta própria; habilitar gatilhos automáticos — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AgentForm.tsx`) · protótipo ``#/agentes/lia``
- [ ] FollowupWindowEditor "Só enviar follow-up nestes horários": Início, Fim, Dias Dom-Sáb — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/FollowupWindowEditor.tsx`) · protótipo ``#/agentes/lia``
- [ ] FollowupFlowPicker: fluxos publicados (máx. 20); vazio, carregando e erro — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/FollowupFlowPicker.tsx`) · protótipo ``#/agentes/lia``
- [ ] Comandos pelo celular: aceitar #on/#off — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ComandosDoCelular.tsx`) · protótipo ``#/agentes/lia``
- [ ] Servidor de ferramentas externo no atendimento: ligar, "Recarregar a lista", marcar ferramentas Leitura/Escrita — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ServidorExternoNoAtendimento.tsx`) · protótipo ``#/agentes/lia``
- [ ] Servidor externo: sem ferramentas anunciadas, ferramentas que sumiram com "Tirar estas ferramentas da versão", erro de conexão — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ServidorExternoNoAtendimento.tsx`) · protótipo ``#/agentes/lia``
- [ ] Servidores MCP do agente (módulo mcp_por_agente): lista com status inativo, nº de ferramentas e ações permitidas — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ServidoresMcpDoAgente.tsx`) · protótipo ``#/agentes/lia``
- [ ] Adicionar/Editar servidor MCP: Nome de exibição, Autenticação, Endereço (Streamable HTTP), Chave de acesso, Hosts, Escopos, Cliente OAuth manual, Manter acesso (horas), Permitir ações de escrita, Servidor ativo — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ServidoresMcpDoAgente.tsx`) · protótipo ``#/agentes/lia``
- [ ] MCP "Testar conexão": descoberta OAuth, PKCE, registro automático, revogação, endereço de retorno — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ServidoresMcpDoAgente.tsx`) · protótipo ``#/agentes/lia``
- [ ] MCP ferramentas: marcar Leitura/Escrita e "Adicionar ferramenta" pelo nome — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ServidoresMcpDoAgente.tsx`) · protótipo ``#/agentes/lia``
- [ ] MCP Editar / Remover com "Confirmar remoção" (revoga acessos dos clientes) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ServidoresMcpDoAgente.tsx`) · protótipo ``#/agentes/lia``
- [ ] Organiza o sistema (PainelDoOperador): "Como está indo (últimos N dias)" com conversas organizadas e promessas com responsável — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/PainelDoOperador.tsx`) · protótipo ``#/agentes/lia``
- [ ] Operador: "Deixar o agente organizar o sistema depois de cada conversa", modelo próprio ou "A mesma que conversa", "O que ele pode mexer no sistema" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/PainelDoOperador.tsx`) · protótipo ``#/agentes/lia``
- [ ] Operador vazio: "Nenhuma conversa passou por aqui nos últimos N dias" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/PainelDoOperador.tsx`) · protótipo ``#/agentes/lia``
- [ ] FunisDoAgente "Em que negócios ele pode mexer": marcar funis, funil padrão, cobertura de etapas — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/FunisDoAgente.tsx`) · protótipo ``#/agentes/lia``
- [ ] Funis: sem funil; funil marcado sem etapas traduzidas; funil das conversas novas não marcado; links "Etapas do funil" e "Ver tudo em CRM" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/FunisDoAgente.tsx`) · protótipo ``#/agentes/lia``
- [ ] Confere antes de enviar (PainelDeSeguranca): camadas "Antes de o assistente ler" e "Antes de cada mensagem sair", ligada/desligada por você ou pelo servidor, custo — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/PainelDeSeguranca.tsx`) · protótipo ``#/agentes/lia``
- [ ] Ajustes de estilo: ligar/desligar camadas de estilo antes de cada mensagem sair — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/AjustesDeEstilo.tsx`) · protótipo ``#/agentes/lia``
- [ ] Link para Provedores de IA (escolher modelo das camadas) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/PainelDeSeguranca.tsx`) · protótipo ``#/agentes/lia``
- [ ] PublishConfirmDialog "Publicar vN": Empresa, Modelo, Tools adicionadas/removidas, diferença do prompt; Cancelar / Publicar — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/PublishConfirmDialog.tsx`) · protótipo ``#/agentes/lia``
- [ ] Teste: Versão alvo (publicada/rascunho) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/TestPanel.tsx`) · protótipo ``#/agentes/lia``
- [ ] Teste: Mensagem do cliente, Nome (opcional), Telefone (opcional) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/TestPanel.tsx`) · protótipo ``#/agentes/lia``
- [ ] Teste: "Executar teste" (dry-run, não envia WhatsApp, consome créditos) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/TestPanel.tsx`) · protótipo ``#/agentes/lia``
- [ ] Teste Resultado: Status, Latência, Tokens in/out, Custo, trace de tool calls, "Mensagem que SERIA enviada" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/TestPanel.tsx`) · protótipo ``#/agentes/lia``
- [ ] Teste: verificações da resposta (palavras internas) e "Ações propostas: precisam de autorização separada" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/TestPanel.tsx`) · protótipo ``#/agentes/lia``
- [ ] Teste: sem versão salva, nenhum teste executado, executando, erro — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/TestPanel.tsx`) · protótipo ``#/agentes/lia``
- [ ] Capacidades: uso por capacidade nos últimos N dias (usos, falhas, em teste, última vez, desligada) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/UsoDasCapacidades.tsx`) · protótipo ``#/agentes/lia``
- [ ] Capacidades: "Atualizar" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/UsoDasCapacidades.tsx`) · protótipo ``#/agentes/lia``
- [ ] Capacidades: carregando, erro, "Nada pedindo decisão no momento." — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/UsoDasCapacidades.tsx`) · protótipo ``#/agentes/lia``
- [ ] Execuções: Início, Status, Tipo (teste/produção), Tokens in/out, Custo, Latência, Steps, Ações — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/RunsTable.tsx`) · protótipo ``#/agentes/lia``
- [ ] Execuções: "Atualizar" e "Detalhes" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/RunsTable.tsx`) · protótipo ``#/agentes/lia``
- [ ] Execuções: carregando, erro, "Nenhuma execução ainda." — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/RunsTable.tsx`) · protótipo ``#/agentes/lia``
- [ ] RunDetailDrawer: Iniciado, Concluído, Tokens, Custo, Latência, Steps, erro, Trace (Args/Result/Error); "Ver conversa", "Ver inbound" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/RunDetailDrawer.tsx`) · protótipo ``#/agentes/lia``
- [ ] Histórico: versões com número, status, "publicada em" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/VersionHistory.tsx`) · protótipo ``#/agentes/lia``
- [ ] Histórico: "Diff" entre versões (VersionDiff: Configuração, Tools, Skills, Handoff keywords, Follow-up, System prompt) — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/VersionDiff.tsx`) · protótipo ``#/agentes/lia``
- [ ] Histórico "Reverter para vN": cria e publica versão idêntica; Confirmar revert — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/VersionHistory.tsx`) · protótipo ``#/agentes/lia``
- [ ] Histórico: nenhuma versão, nada para comparar — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/VersionHistory.tsx`) · protótipo ``#/agentes/lia``
- [ ] Propostas: "Aplicar como memória da org" / "Aplicar como versão nova" — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ProposalsPanel.tsx`) · protótipo ``#/agentes/lia``
- [ ] Propostas: "Nenhuma proposta ainda", status aplicada/pendente — ``/app/ai/agents/[id]`` (`app/app/ai/agents/[id]/_components/ProposalsPanel.tsx`) · protótipo ``#/agentes/lia``
- [ ] Abas Geral, Modelo, Voz; Salvar/Descartar — ``/app/ai/agents/[id]`` (`components/ai/AgentEditor.tsx`) · protótipo ``#/agentes/lia``
- [ ] Geral: Nome, Descrição, Agent ativo, Default (somente leitura), Janela de contexto (1-50) — ``/app/ai/agents/[id]`` (`components/ai/AgentEditor.tsx`) · protótipo ``#/agentes/lia``
- [ ] Voz: Modelo de voz, Voz do modelo, Velocidade da fala (0,25-1,5) — ``/app/ai/agents/[id]`` (`components/ai/AgentEditor.tsx`) · protótipo ``#/agentes/lia``
- [ ] SystemPromptEditor: prompt de 20 a 10.000 caracteres, inserir Placeholders — ``/app/ai/agents/[id]`` (`components/ai/SystemPromptEditor.tsx`) · protótipo ``#/agentes/lia``
- [ ] GuardrailsEditor: adicionar/remover guardrail (conteúdo sensível, exigir citação, termo proibido, janela 7h-22h, pular se pediu humano) — ``/app/ai/agents/[id]`` (`components/ai/GuardrailsEditor.tsx`) · protótipo ``#/agentes/lia``

#### Desvios da 2ª passada (Etapa 7, frente agentes-ia)

~~Cartão do agente: o protótipo mostra conversas, versão, "atualizado" e canais; o app não tem esses números na lista. Ficaram de fora (nada inventado) e o cartão mostra Tipo e Prioridade, que já existiam.~~ → resolvido na fidelidade
~~Lista: o seletor "Tipo do agente" continua na barra (o protótipo não tem; sem ele o filtro sumiria). Status virou pílulas.~~ → resolvido na fidelidade
~~Aviso "equipe pausada pelo plano": sem o botão "Ver planos" (não existe no app).~~ → resolvido na fidelidade
- Editor: os botões (Descartar, Salvar rascunho, Publicar) e as etiquetas de estado moram no cabeçalho, mas só aparecem na aba Configuração, porque são o estado do formulário.
- Abas com endereço por `?aba=` (configuracao, teste, capacidades, execucoes, historico, propostas), não por segmento de caminho. A antiga aba "Desempenho" virou Execuções, Histórico e Propostas.
- ~~Papéis do agente continuam escolha única (pílulas com o mesmo comportamento das abas antigas).~~ → resolvido na fidelidade
- ~~Modo de operação virou dois cartões de rádio (Automático / Assistido); o salvamento é o mesmo PATCH.~~ → resolvido na fidelidade

### Etapa 8 — Atendimento (27 funções)

**Estado: PR da branch `visual/etapa-8-atendimento`** (base `visual/integracao`), primeira passada: títulos de Comentários, Respostas rápidas, Radar de risco e Atividades no tamanho do `.page__title` (36px na tela larga). O resto destas telas já herda os tokens e os componentes base da etapa 1 (superfícies, botões, campos, etiquetas, abas); nenhuma função mudou. Pendente: conferir cartão a cartão contra os prints `inbox_comentarios`, `respostas`, `radar` e `atividades` do protótipo.

#### Comentários (9)

> Fora desta frente: as telas dos agentes de comentários são de outra entrega (branch `comentarios/*`). Só conferir que nada quebrou.

- [ ] Só gerente/admin (redireciona); "sem permissão" se o papel mudar — ``/app/inbox/comentarios`` (`app/app/inbox/comentarios/page.tsx`) · protótipo ``#/comentarios``
- [ ] Filtrar por conexão, por estado (Novo/Respondido/Ignorado/Oculto), Só desta publicação — ``/app/inbox/comentarios`` (`components/comentarios/ComentariosClient.tsx`) · protótipo ``#/comentarios``
- [ ] Responder em público — ``/app/inbox/comentarios`` (`components/comentarios/ComentariosClient.tsx`) · protótipo ``#/comentarios``
- [ ] Responder em privado (até 7 dias; cria contato e conversa) — ``/app/inbox/comentarios`` (`components/comentarios/ComentariosClient.tsx`) · protótipo ``#/comentarios``
- [ ] Ocultar este comentário? — ``/app/inbox/comentarios`` (`components/comentarios/ComentariosClient.tsx`) · protótipo ``#/comentarios``
- [ ] Marcar como sem ação: Motivo opcional — ``/app/inbox/comentarios`` (`components/comentarios/ComentariosClient.tsx`) · protótipo ``#/comentarios``
- [ ] Resposta Incerta/Simulada → Conferi, enviar de novo — ``/app/inbox/comentarios`` (`components/comentarios/ComentariosClient.tsx`) · protótipo ``#/comentarios``
- [ ] Atualizar, Carregar mais, Voltar ao Inbox — ``/app/inbox/comentarios`` (`components/comentarios/ComentariosClient.tsx`) · protótipo ``#/comentarios``
- [ ] Vazio "Nenhum comentário por aqui." / erro ao carregar — ``/app/inbox/comentarios`` (`components/comentarios/ComentariosClient.tsx`) · protótipo ``#/comentarios``

#### Respostas rápidas (6)

- [ ] Nova resposta rápida — ``/app/templates`` (`app/app/templates/_components/TemplatesClient.tsx`) · protótipo ``#/respostas``
- [ ] Resposta rápida: Título, Atalho, Mensagem com variáveis, Grupo, Imagens (até 5), Áudio, Compartilhar com a equipe, Mostrar na barra do Inbox — ``/app/templates`` (`app/app/templates/_components/TemplateFormDialog.tsx`) · protótipo ``#/respostas``
- [ ] Editar, Excluir (confirma), arrastar para reordenar — ``/app/templates`` (`app/app/templates/_components/ListaDeRespostas.tsx`) · protótipo ``#/respostas``
- [ ] Grupos: Novo grupo, Renomear, Excluir, mover para cima/baixo; seção Sem grupo — ``/app/templates`` (`app/app/templates/_components/TemplatesClient.tsx`) · protótipo ``#/respostas``
- [ ] Selos Compartilhado/Pessoal, Imagens, Áudio — ``/app/templates`` (`app/app/templates/_components/ListaDeRespostas.tsx`) · protótipo ``#/respostas``
- [ ] Vazio "Nenhuma resposta rápida ainda." / grupo vazio; compartilhar só gerente+ — ``/app/templates`` (`app/app/templates/_components/TemplatesClient.tsx`) · protótipo ``#/respostas``

#### Radar de risco (5)

- [ ] Contadores Crítico / Em risco / Em voo — ``/app/radar`` (`app/app/radar/_components/RiskRadarList.tsx`) · protótipo ``#/radar``
- [ ] Demandas sem próximo passo: contato, dono, motivo — ``/app/radar`` (`app/app/radar/_components/RiskRadarList.tsx`) · protótipo ``#/radar``
- [ ] Propostas sem decisão e rascunhos da IA não revisados — ``/app/radar`` (`app/app/radar/_components/RiskRadarList.tsx`) · protótipo ``#/radar``
- [ ] Assumir demanda; Ver compromisso — ``/app/radar`` (`app/app/radar/_components/RiskRadarList.tsx`) · protótipo ``#/radar``
- [ ] Vazio "Nenhuma demanda em risco" — ``/app/radar`` (`app/app/radar/_components/RiskRadarList.tsx`) · protótipo ``#/radar``

#### Atividades (7)

- [ ] Atividades / Por etiqueta (?aba=etiquetas) — ``/app/activities`` (`app/app/activities/_components/Relatorios.tsx`) · protótipo ``#/atividades``
- [ ] Período: Últimos 7/30/90 dias — ``/app/activities`` (`app/app/activities/_components/ActivityReportClient.tsx`) · protótipo ``#/atividades``
- [ ] Totais equipe x agentes e série diária — ``/app/activities`` (`app/app/activities/_components/ActivityReportClient.tsx`) · protótipo ``#/atividades``
- [ ] Linha do tempo: Quando, Quem fez, O que foi feito, Ver conversas — ``/app/activities`` (`app/app/activities/_components/ActivityReportClient.tsx`) · protótipo ``#/atividades``
- [ ] Carregando / erro / "Nada aconteceu neste período" — ``/app/activities`` (`app/app/activities/_components/ActivityReportClient.tsx`) · protótipo ``#/atividades``
- [ ] Por etiqueta: Conversas, Abertas, Resolvidas, Espera média, Fatia, Ver conversas — ``/app/activities`` (`app/app/activities/_components/TagReportClient.tsx`) · protótipo ``#/atividades``
- [ ] Por etiqueta: nenhuma em uso; limite de leitura atingido — ``/app/activities`` (`app/app/activities/_components/TagReportClient.tsx`) · protótipo ``#/atividades``

#### Desvios da 2ª passada (frente operação, 21/12/2026)

- ~~**Respostas rápidas:** o campo "Buscar resposta…" do protótipo ficou de fora: o app não tem busca nessa tela (nada de função nova). Editar e Excluir foram para o menu "⋯" da linha ("Ações de <título>"). Excluir grupo segue sem confirmação, como antes. Exportar e Importar continuam só para gerente ou acima. O selo de vídeo perdeu a contagem (o app não conta vídeos). O botão de importar passou a dizer "Importar respostas rápidas", e o envio do diálogo continua "Importar".~~ → resolvido na fidelidade
- ~~**Radar de risco:** no protótipo, "sem próximo passo" e a tabela de risco estão num cartão só. No app são dados diferentes, então a tabela de itens vem sem título logo depois dos contadores, e "N demandas abertas sem próximo passo" ficou num cartão próprio (contato e "aberta há"). O subtítulo virou o texto do protótipo. O nível aparece em minúsculo, e "em voo" ficou verde.~~ → resolvido na fidelidade
- ~~**Atividades:** os cabeçalhos da tabela "Por etiqueta" seguem sem "#".~~ → resolvido na fidelidade
- **Comentários:** "Voltar ao Inbox" virou a volta acima do título, e o cabeçalho passou para o kit. O título segue "Comentários" com o subtítulo do app: o do protótipo ("Comentários do Instagram · @conta") é dado de exemplo de uma conta só. A lista não foi mexida.
- **Distribuição/rodízio:** a tela mora em Configurações › Distribuição de atendimento (Etapa 18, frente config-casca). Não foi tocada aqui.


### Etapa 9 — Tarefas (11 funções)

**Estado: PR da branch `visual/etapa-9-tarefas`** (base `visual/integracao`), primeira passada: título de Tarefas e de Planos de tarefa no tamanho do `.page__title`; Lista / Calendário / Quadro / Cartões no segmento `.seg`. O resto herda os tokens e componentes da etapa 1; nenhuma função mudou.

#### Tarefas (8)

- [ ] Visão Lista / Calendário — ``/app/tasks`` (`app/app/tasks/_components/TarefasClient.tsx`) · protótipo ``#/tarefas/calendario``
- [ ] Minhas / Todos (?assigned_to=me), Responsável, Funil, Situação — ``/app/tasks`` (`app/app/tasks/_components/TarefasClient.tsx`) · protótipo ``#/tarefas``
- [ ] Nova tarefa e Atualizar — ``/app/tasks`` (`app/app/tasks/_components/TarefasClient.tsx`) · protótipo ``#/tarefas``
- [ ] Tarefa: Título, Detalhes, Prazo, Horário, Prioridade, Responsável, Situação — ``/app/tasks`` (`app/app/tasks/_components/FormularioDeTarefa.tsx`) · protótipo ``#/tarefas``
- [ ] Grupos: Atrasadas, Hoje, Esta semana, Mais tarde, Sem prazo, Encerradas — ``/app/tasks`` (`app/app/tasks/_components/ListaDeTarefas.tsx`) · protótipo ``#/tarefas``
- [ ] Concluir, Reabrir, Editar, Apagar (confirma) — ``/app/tasks`` (`app/app/tasks/_components/ListaDeTarefas.tsx`) · protótipo ``#/tarefas``
- [ ] Calendário mensal de tarefas — ``/app/tasks`` (`app/app/tasks/_components/CalendarioDeTarefas.tsx`) · protótipo ``#/tarefas/calendario``
- [ ] Vazio / erro + Tentar novamente; viewer só vê — ``/app/tasks`` (`app/app/tasks/_components/TarefasClient.tsx`) · protótipo ``#/tarefas``

#### Planos de tarefa (3)

- [ ] Novo plano, Editar, Excluir — ``/app/tasks/planos`` (`app/app/tasks/planos/_client.tsx`) · protótipo ``#/tarefas/planos``
- [ ] Plano: Nome, Descrição, Passos (Título, Vence em dias, Prioridade, Atribuir a) — ``/app/tasks/planos`` (`app/app/tasks/planos/_client.tsx`) · protótipo ``#/tarefas/planos``
- [ ] Vazio; erro trava criação — ``/app/tasks/planos`` (`app/app/tasks/planos/_client.tsx`) · protótipo ``#/tarefas/planos``

#### Desvios da 2ª passada (Tarefas)

- ~~Responsável continua num seletor só (Todos, Minhas, colegas, Sem responsável); o protótipo separa em chips + seletor. Os testes de "Minhas tarefas no celular" medem esse seletor.~~ → resolvido na fidelidade
- ~~As visões Lista / Calendário / Quadro / Por card viraram abas com fio de ouro numa linha própria; no celular seguem escondidas (lá fica só a lista, como antes).~~ → resolvido na fidelidade
- ~~"Atualizar" ficou só com o ícone (com nome acessível), entre "Planos de tarefa" e "Nova tarefa".~~ → resolvido na fidelidade
- ~~Planos de tarefa: cartões em grade com Editar e Excluir no menu "…"; os passos continuam à vista no cartão (o protótipo só resume).~~ → resolvido na fidelidade


### Etapa 10 — Telefonia (19 funções)

**Estado: PR da branch `visual/etapa-10-telefonia`** (base `visual/integracao`), primeira passada: título de Chamadas no tamanho do `.page__title`. O Cold Call (módulo opcional, desligado por padrão) não foi mexido: o `h1` dele já sai na fonte de título pela base, e o resto herda os tokens da etapa 1. Nenhuma função mudou.

#### Chamadas (4)

- [ ] Nova ligação: Número, Ligar com IA — ``/app/calls`` (`app/app/calls/_client.tsx`) · protótipo ``#/chamadas``
- [ ] Quem é, Número, Direção, Status, Duração, Data, Atendido por — ``/app/calls`` (`app/app/calls/_client.tsx`) · protótipo ``#/chamadas``
- [ ] Abrir chamada e ver transcrição — ``/app/calls`` (`app/app/calls/_client.tsx`) · protótipo ``#/chamadas``
- [ ] "Nenhuma chamada ainda." — ``/app/calls`` (`app/app/calls/_client.tsx`) · protótipo ``#/chamadas``

#### Cold Call (15)

- [ ] Módulo desligado = 404 — ``/app/cold-call`` (`app/app/cold-call/layout.tsx`) · protótipo ``#/cold-call``
- [ ] Ações manuais, Roteiro, Funil, Como configurar — ``/app/cold-call`` (`app/app/cold-call/_client.tsx`) · protótipo ``#/cold-call``
- [ ] Sem funil: Criar funil de cold call — ``/app/cold-call`` (`app/app/cold-call/_client.tsx`) · protótipo ``#/cold-call``
- [ ] Guia: conectar voz, liberar microfone, importar lista — ``/app/cold-call`` (`app/app/cold-call/_guia.tsx`) · protótipo ``#/cold-call``
- [ ] Importar planilha de leads — ``/app/cold-call`` (`app/app/cold-call/_client.tsx`) · protótipo ``#/cold-call``
- [ ] Fila: Contatos, Etapa, Tentativas, Atribuído a, Data; paginação — ``/app/cold-call`` (`app/app/cold-call/_client.tsx`) · protótipo ``#/cold-call``
- [ ] Buscar por nome/telefone e filtrar por etapa — ``/app/cold-call`` (`app/app/cold-call/_client.tsx`) · protótipo ``#/cold-call``
- [ ] Selecionar em massa, Selecionar responsável, Tirar da fila — ``/app/cold-call`` (`app/app/cold-call/_client.tsx`) · protótipo ``#/cold-call``
- [ ] Vamos começar (modo ligação um a um) — ``/app/cold-call`` (`app/app/cold-call/_client.tsx`) · protótipo ``#/cold-call``
- [ ] Ligação: Ligar, Desligar, Rediscar, Copiar número, Anterior/Próxima — ``/app/cold-call`` (`app/app/cold-call/_client.tsx`) · protótipo ``#/cold-call``
- [ ] Resultado (Não atendeu, Pediu reunião, Número errado etc.) + Anotação — ``/app/cold-call`` (`app/app/cold-call/_client.tsx`) · protótipo ``#/cold-call``
- [ ] Pediu reunião → abrir agenda — ``/app/cold-call`` (`app/app/cold-call/_client.tsx`) · protótipo ``#/cold-call``
- [ ] Painel: Resumo, Roteiro/Abertura editável, histórico — ``/app/cold-call`` (`app/app/cold-call/_client.tsx`) · protótipo ``#/cold-call``
- [ ] Conversa WhatsApp do lead e tarefas — ``/app/cold-call`` (`app/app/cold-call/_client.tsx`) · protótipo ``#/cold-call``
- [ ] Fila vazia/concluída, sem telefone, erros — ``/app/cold-call`` (`app/app/cold-call/_client.tsx`) · protótipo ``#/cold-call``

#### Desvios da 2ª passada (frente operação, 21/12/2026)

- ~~**Chamadas:** cabeçalho pelo kit, com "Nova ligação" (o discador) como ação. A tabela não mudou.~~ → resolvido na fidelidade
- ~~**Cold Call:** não mexido. A tela tem visual próprio (fila, sessão de ligação) em 1.555 linhas; trocar exigiria reescrever o arquivo.~~ → resolvido na fidelidade


### Etapa 11 — Financeiro (16 funções)

**Estado: PR da branch `visual/etapa-11-financeiro`** (base `visual/integracao`), primeira passada: título de Comandas, Honorários e Faturamento no tamanho do `.page__title` (antes 20px). O resto herda os tokens e componentes da etapa 1. Nenhuma função mudou.

#### Comandas (7)

- [ ] Módulo financeiro desinstalado = 404 — ``/app/comandas`` (`app/app/comandas/layout.tsx`) · protótipo ``#/comandas``
- [ ] Nova comanda; lista Aberta/Finalizada/Cancelada — ``/app/comandas`` (`app/app/comandas/_client.tsx`) · protótipo ``#/comandas``
- [ ] Itens: Serviço ou Avulso, Descrição, Valor; Incluir/Remover; Total — ``/app/comandas`` (`app/app/comandas/_client.tsx`) · protótipo ``#/comandas``
- [ ] Finalizar com Forma de pagamento e pontos de fidelidade — ``/app/comandas`` (`app/app/comandas/_client.tsx`) · protótipo ``#/comandas``
- [ ] Cancelar comanda; Estornar com motivo (gerente) — ``/app/comandas`` (`app/app/comandas/_client.tsx`) · protótipo ``#/comandas``
- [ ] Atendimentos sem comanda: Faturar — ``/app/comandas`` (`app/app/comandas/_pendentes.tsx`) · protótipo ``#/comandas``
- [ ] Vazio; forma sem conta de destino; viewer só vê — ``/app/comandas`` (`app/app/comandas/_client.tsx`) · protótipo ``#/comandas``

#### Honorários (4)

- [ ] Criar contrato: Modelo, Valor fixo, % de êxito, Repasse, ID do lead — ``/app/honorarios`` (`app/app/honorarios/_client.tsx`) · protótipo ``#/honorarios``
- [ ] Lista de contratos — ``/app/honorarios`` (`app/app/honorarios/_client.tsx`) · protótipo ``#/honorarios``
- [ ] Parcelas: Adicionar, Pagar com conta — ``/app/honorarios`` (`app/app/honorarios/_parcelas.tsx`) · protótipo ``#/honorarios``
- [ ] Vazio/erro; editar só gerente+ — ``/app/honorarios`` (`app/app/honorarios/_client.tsx`) · protótipo ``#/honorarios``

#### Faturamento (5)

- [ ] Período De / Até — ``/app/faturamento`` (`app/app/faturamento/_client.tsx`) · protótipo ``#/faturamento``
- [ ] Resumo: Faturado, Entrou, Saiu, Saldo, Ticket médio — ``/app/faturamento`` (`app/app/faturamento/_client.tsx`) · protótipo ``#/faturamento``
- [ ] Rankings: forma de pagamento, comissão, serviços, clientes — ``/app/faturamento`` (`app/app/faturamento/_client.tsx`) · protótipo ``#/faturamento``
- [ ] Lançamentos: Lançar, Pagar, Remover — ``/app/faturamento`` (`app/app/faturamento/_lancamentos.tsx`) · protótipo ``#/faturamento``
- [ ] Períodos vazios/erro — ``/app/faturamento`` (`app/app/faturamento/_client.tsx`) · protótipo ``#/faturamento``

### Etapa 12 — Plano (2 funções)

**Estado: PR da branch `visual/etapa-12-plano`** (base `visual/integracao`), primeira passada: o título "Isso não está no seu plano" passa a 24px na fonte de título. Diferente do protótipo: o título continua dentro do cartão (no protótipo ele fica acima, como título de página) e o cartão não ganhou a ilustração da órbita com lupa. Nenhuma função mudou.

#### Fora do plano (2)

- [ ] "Isso não está no seu plano" (dados guardados) — ``/app/fora-do-plano`` (`app/app/fora-do-plano/page.tsx`) · protótipo ``#/fora-do-plano``
- [ ] Admin: Ver planos; outros: pedir ao admin; Voltar — ``/app/fora-do-plano`` (`app/app/fora-do-plano/page.tsx`) · protótipo ``#/fora-do-plano``

### Etapa 13 — CRM (25 funções)

**Estado: PR da branch `visual/etapa-13-crm`** (base `visual/integracao`), primeira passada: títulos de Empresas, Empresa, Pessoas, Pessoa, Produtos, Importações e Importação no tamanho do `.page__title` (antes 20px). O resto herda os tokens e componentes da etapa 1. Nenhuma função mudou. O Hub CRM (`NavHub`) fica para a etapa de navegação.

#### Hub CRM (2)

- [ ] Hub de navegação CRM (cartões por capacidade/módulo/papel) com subtítulo — ``/app/crm`` (`app/app/crm/page.tsx`) · protótipo ``#/crm``
- [ ] Guias das extensões ativas no hub; estado "extensões indisponíveis" — ``/app/crm`` (`app/app/crm/page.tsx`) · protótipo ``#/crm``

#### Empresas (4)

- [ ] Nova empresa: Consultar CNPJ (BrasilAPI), Nome fantasia, Razão social, E-mail, Telefone, endereço; aviso de CNPJ duplicado — ``/app/companies`` (`app/app/companies/_client.tsx`) · protótipo ``#/empresas``
- [ ] Buscar por nome ou CNPJ — ``/app/companies`` (`app/app/companies/_client.tsx`) · protótipo ``#/empresas``
- [ ] Nome fantasia, Razão social, Cidade/UF, Situação, Atualizado — ``/app/companies`` (`app/app/companies/_client.tsx`) · protótipo ``#/empresas``
- [ ] Vazio "Nenhuma empresa ainda"; carregando; 404 se módulo crm_b2b desligado — ``/app/companies`` (`app/app/companies/layout.tsx`) · protótipo ``#/empresas``

#### Empresa (4)

- [ ] Enriquecer CNPJ — ``/app/companies/[id]`` (`app/app/companies/[id]/_client.tsx`) · protótipo ``#/empresas/e1``
- [ ] Editar empresa: Nome fantasia, E-mail, Telefone, Rua, Número, Complemento, Bairro, Cidade — ``/app/companies/[id]`` (`app/app/companies/[id]/_client.tsx`) · protótipo ``#/empresas/e1``
- [ ] Excluir empresa (confirmação) — ``/app/companies/[id]`` (`app/app/companies/[id]/_client.tsx`) · protótipo ``#/empresas/e1``
- [ ] Dados cadastrais (Razão social, Situação, Porte, Endereço), Enriquecimento, Pessoas/decisores, Telefones — ``/app/companies/[id]`` (`app/app/companies/[id]/_client.tsx`) · protótipo ``#/empresas/e1``

#### Pessoas (3)

- [ ] Nova pessoa: Nome completo — ``/app/people`` (`app/app/people/_client.tsx`) · protótipo ``#/pessoas``
- [ ] Buscar por nome ou e-mail — ``/app/people`` (`app/app/people/_client.tsx`) · protótipo ``#/pessoas``
- [ ] Nome, Atualizado; vazio "Nenhuma pessoa ainda" — ``/app/people`` (`app/app/people/_client.tsx`) · protótipo ``#/pessoas``

#### Pessoa (1)

- [ ] Empresas vinculadas, Telefones (contacts); vazios — ``/app/people/[id]`` (`app/app/people/[id]/_client.tsx`) · protótipo ``#/pessoas/p1``

#### Produtos (8)

- [ ] Buscar por nome, código ou marca (URL ?busca) — ``/app/products`` (`app/app/products/_client.tsx`) · protótipo ``#/produtos``
- [ ] Novo produto: Código, Nome, Marca, Categoria, Preço de venda, Custo (opcional), Descrição, Controlar estoque/Quantidade — ``/app/products`` (`app/app/products/_client.tsx`) · protótipo ``#/produtos``
- [ ] Importar planilha + Baixar planilha modelo; resumo novos/atualizados/linhas ignoradas/colunas não usadas — ``/app/products`` (`app/app/products/_client.tsx`) · protótipo ``#/produtos``
- [ ] Lista: foto, nome, preço, estoque/"sem controle de estoque", "sem descrição" — ``/app/products`` (`app/app/products/_client.tsx`) · protótipo ``#/produtos``
- [ ] Editar produto (campos acima); produto sincronizado avisa "Edite na origem" — ``/app/products`` (`app/app/products/_edicao.tsx`) · protótipo ``#/produtos``
- [ ] Fotos: adicionar (JPG/PNG ≤5MB, máx 5), remover, mover esquerda/direita (capa = primeira) — ``/app/products`` (`app/app/products/_client.tsx`) · protótipo ``#/produtos``
- [ ] Paginação Página anterior/Próxima — ``/app/products`` (`app/app/products/_client.tsx`) · protótipo ``#/produtos``
- [ ] Vazio "Nenhum produto cadastrado ainda" com dica; sem resultado de busca; só manager+ edita — ``/app/products`` (`app/app/products/page.tsx`) · protótipo ``#/produtos``

#### Importações (2)

- [ ] Importar arquivo CSV/XLSX (empresa, CNPJ, pessoa, cargo, telefone, e-mail) — ``/app/imports`` (`app/app/imports/_client.tsx`) · protótipo ``#/importacoes``
- [ ] Status, Linhas, Sucesso, Conflitos, Falhas, Data; vazio — ``/app/imports`` (`app/app/imports/_client.tsx`) · protótipo ``#/importacoes``

#### Importação (1)

- [ ] Resumo certas/conflitos/falhas + filtro "Só conflitos"; linhas com Status/Erro — ``/app/imports/[id]`` (`app/app/imports/[id]/_client.tsx`) · protótipo ``#/importacoes/i1``

#### Desvios da 2ª passada (frente operação, 21/12/2026)

- ~~**Empresas, Pessoas, Importações, Produtos:** cabeçalho pelo kit, com os textos do protótipo. O subtítulo de Importações virou "Empresas, pessoas e contatos em lote (CSV/XLSX)". A busca e as tabelas seguem como estavam.~~ → resolvido na fidelidade
- **Ficha da empresa, da pessoa e da importação:** a volta virou o link com seta do protótipo, e o título passou para o kit. As ações da empresa (Enriquecer CNPJ, Editar, Excluir) seguem à vista; o protótipo não mostra um menu para elas.
- **Hub do CRM:** usa o `NavHub` da casca, então não foi tocado.


### Etapa 14 — Marketing (37 funções)

**Estado: PR da branch `visual/etapa-14-marketing`** (base `visual/integracao`), primeira passada: títulos de Prospecção, Campanhas (lista, nova, campanha, editar, configuração) e Meta Ads no tamanho do `.page__title` (36px na tela larga, 24px no celular). O resto herda os tokens e componentes da etapa 1. Nenhuma função mudou.

#### Prospecção (16)

- [ ] Só admin (outros redirecionados ao Inbox); carregando/erro — ``/app/prospecting`` (`app/app/prospecting/page.tsx`) · protótipo ``#/prospeccao``
- [ ] Configurar busca: Chave da Apify (Salvar chave) — ``/app/prospecting`` (`app/app/prospecting/_client.tsx`) · protótipo ``#/prospeccao``
- [ ] Voz e vocabulário: Seu nome, O que você faz, Diferencial, Vocabulário por nicho — ``/app/prospecting`` (`app/app/prospecting/_client.tsx`) · protótipo ``#/prospeccao``
- [ ] 1. Encontrar empresas: Buscar no Google Maps / Usar minha planilha — ``/app/prospecting`` (`app/app/prospecting/_client.tsx`) · protótipo ``#/prospeccao``
- [ ] Buscar empresas: Público/segmento, Cidade/região, Até quantas, Teto (US$), enriquecer e-mails/redes, avaliar site, gerar prévia — ``/app/prospecting`` (`app/app/prospecting/_client.tsx`) · protótipo ``#/prospeccao``
- [ ] Planilha: arquivo, Nome da campanha, origem da lista, Baixar modelo, Conferir lista, Importar planilha (linhas fora) — ``/app/prospecting`` (`app/app/prospecting/_client.tsx`) · protótipo ``#/prospeccao``
- [ ] Suas campanhas: métricas Encontrados, Na fila, Responderam, Pediram para parar, Qualificados, Score médio — ``/app/prospecting`` (`app/app/prospecting/_client.tsx`) · protótipo ``#/prospeccao``
- [ ] Ritmo: Pausar abordagens / Retomar fila / Editar ritmo (Máximo 24h, Intervalo mínimo) — ``/app/prospecting`` (`app/app/prospecting/_client.tsx`) · protótipo ``#/prospeccao``
- [ ] 2. Preparar a abordagem: Configurar por conversa / Usar agente existente; Agente, Conexão de saída, Funil/Etapa, oferta, qualificação, o que vende, entrada no funil, opt-out, LIA — ``/app/prospecting`` (`app/app/prospecting/_client.tsx`) · protótipo ``#/prospeccao``
- [ ] Iniciar abordagens com IA — ``/app/prospecting`` (`app/app/prospecting/_client.tsx`) · protótipo ``#/prospeccao``
- [ ] Criar agente por conversa (chat), resumo do agente, Publicar e usar agente, Recuperar rascunho, Configurar assistente de voz — ``/app/prospecting`` (`app/app/prospecting/_create-agent.tsx`) · protótipo ``#/prospeccao``
- [ ] Testar como cliente (simulação de resposta) — ``/app/prospecting`` (`app/app/prospecting/_agent-preview.tsx`) · protótipo ``#/prospeccao``
- [ ] 3. Acompanhar resultados: contadores sites/prévias/WhatsApp verificado; Ordenar Recentes/Score — ``/app/prospecting`` (`app/app/prospecting/_client.tsx`) · protótipo ``#/prospeccao``
- [ ] Marcar/Desmarcar todas, Verificar agora, Completar fichas, Esconder/Mostrar desmarcadas, Excluir desmarcadas — ``/app/prospecting`` (`app/app/prospecting/_client.tsx`) · protótipo ``#/prospeccao``
- [ ] Tabela: Abordar, Empresa, Informações, Progresso, Auditoria, Conversa (Abrir no Inbox) — ``/app/prospecting`` (`app/app/prospecting/_client.tsx`) · protótipo ``#/prospeccao``
- [ ] Auditoria do site: o que tem/falta, estratégia, objeções, próximo passo; Reanalisar site; Prévia da abordagem — ``/app/prospecting`` (`app/app/prospecting/_auditoria-site.tsx`) · protótipo ``#/prospeccao``

#### Campanhas (3)

- [ ] Situação (todas/status) — ``/app/campaigns`` (`app/app/campaigns/_client.tsx`) · protótipo ``#/campanhas``
- [ ] Nova campanha / Configuração — ``/app/campaigns`` (`app/app/campaigns/_client.tsx`) · protótipo ``#/campanhas``
- [ ] Cartão: nome, estado, contatos na lista/fora, datas; Carregar mais; vazio/erro — ``/app/campaigns`` (`app/app/campaigns/_client.tsx`) · protótipo ``#/campanhas``

#### Nova campanha (6)

- [ ] Informações: Nome, Enviar pelo número, Falar também por estes números, Base legal (Consentimento/LIA + referência) — ``/app/campaigns/new`` (`app/app/campaigns/new/_client.tsx`) · protótipo ``#/campanhas/nova``
- [ ] Público: com/sem etiquetas, sem falar há (dias), negócio no funil/etapa, máximo de contatos; Ver quantas pessoas — ``/app/campaigns/new`` (`app/app/campaigns/new/_client.tsx`) · protótipo ``#/campanhas/nova``
- [ ] Mensagem: texto com variáveis ou Modelo aprovado (origem de cada variável) — ``/app/campaigns/new`` (`app/app/campaigns/_components/ModeloDaCampanha.tsx`) · protótipo ``#/campanhas/nova``
- [ ] Quem responder: Vira card no funil/etapa, Quem atende a resposta — ``/app/campaigns/new`` (`app/app/campaigns/new/_client.tsx`) · protótipo ``#/campanhas/nova``
- [ ] Ritmo: intervalo, máx/dia, máx/hora, janela de horário; Velocidade Gradual/Rápido — ``/app/campaigns/new`` (`app/app/campaigns/_components/VelocidadeDaCampanha.tsx`) · protótipo ``#/campanhas/nova``
- [ ] Salvar rascunho; estado sem número conectado — ``/app/campaigns/new`` (`app/app/campaigns/new/_client.tsx`) · protótipo ``#/campanhas/nova``

#### Campanha (5)

- [ ] Ações por estado: Preparar, Enviar teste, Iniciar (confirmação), Pausar, Retomar, Cancelar (confirmação), Duplicar, Editar — ``/app/campaigns/[id]`` (`app/app/campaigns/[id]/_client.tsx`) · protótipo ``#/campanhas/c1``
- [ ] Métricas: Na lista, Enviadas, Entregues, Responderam; barra de progresso; falharam/pediram para parar; último problema — ``/app/campaigns/[id]`` (`app/app/campaigns/[id]/_client.tsx`) · protótipo ``#/campanhas/c1``
- [ ] Quem está na lista: Todos, Ainda não enviadas, Enviadas, Lidas, Responderam, Fora da lista, Falharam; Carregar mais — ``/app/campaigns/[id]`` (`app/app/campaigns/[id]/_client.tsx`) · protótipo ``#/campanhas/c1``
- [ ] Enviar teste: buscar contato, Enviar para este — ``/app/campaigns/[id]`` (`app/app/campaigns/[id]/_client.tsx`) · protótipo ``#/campanhas/c1``
- [ ] Mensagem/modelo, base legal, destino das respostas, números, Ritmo editável + dividir em balões; Salvar ritmo — ``/app/campaigns/[id]`` (`app/app/campaigns/[id]/_client.tsx`) · protótipo ``#/campanhas/c1``

#### Editar campanha (1)

- [ ] Mesmo formulário da criação (rascunho tudo; preparada só ritmo); Salvar alterações — ``/app/campaigns/[id]/edit`` (`app/app/campaigns/[id]/edit/_client.tsx`) · protótipo ``#/campanhas/c1``

#### Config. campanhas (3)

- [ ] Padrões da organização: janela de resposta (h), intervalo, máx/dia, máx/hora, horário; link Proteção de envio — ``/app/campaigns/settings`` (`app/app/campaigns/settings/_client.tsx`) · protótipo ``#/campanhas/configuracoes``
- [ ] Textos salvos: Nome, Texto, Salvar/Apagar — ``/app/campaigns/settings`` (`app/app/campaigns/settings/_client.tsx`) · protótipo ``#/campanhas/configuracoes``
- [ ] Lista de exclusão: Telefone, Motivo, Excluir das campanhas, Tirar da lista — ``/app/campaigns/settings`` (`app/app/campaigns/settings/_client.tsx`) · protótipo ``#/campanhas/configuracoes``

#### Meta Ads (3)

- [ ] Sem permissão (<manager → /403); sem conta "Conectar conta de anúncios" (admin) — ``/app/ads/meta`` (`app/app/ads/meta/page.tsx`) · protótipo ``#/meta-ads``
- [ ] Conta de anúncios; Período 7/14/30/90 dias/Personalizado (De/Até); Atualizar — ``/app/ads/meta`` (`app/app/ads/meta/_components/MetaAdsClient.tsx`) · protótipo ``#/meta-ads``
- [ ] Campanha, Status, Veiculação, Resultado, Custo/Resultado, Gasto, Impressões, Alcance, CPM, CTR, Connect rate, Frequência, CPC, Hook Rate, ThruPlays; Ordenar por — ``/app/ads/meta`` (`app/app/ads/meta/_components/TabelaDeCampanhas.tsx`) · protótipo ``#/meta-ads``

#### Desvios da 2ª passada (frente operação, 21/12/2026)

- ~~**Campanhas (lista):** cartões `.kitem` em grade, com os textos finais do protótipo (`completo-crm.js`). A data mostrada é a que o app já calcula pelo estado ("começou/terminou/criada …"), e não um intervalo "de a até": o app não guarda o fim previsto.~~ → resolvido na fidelidade
- ~~**Campanha:** "Enviar teste" e "Editar" ficam à vista. Preparar lista, Iniciar envio, Agendar, Pausar, Retomar, Duplicar e Cancelar foram para o menu "⋯" ("Ações da campanha"), mostrando só as que cabem no estado. Iniciar, Cancelar e Enviar teste viraram modais pequenos (antes eram cartões dentro da página). O filtro "Quem está na lista" virou chips, sem a contagem por chip (o app não tem contagem por situação de destinatário) e sem a coluna "Quando" (o destinatário não traz a hora na lista). "Quem responder" e "Números desta campanha" só aparecem quando a campanha declarou algo, como antes.~~ → resolvido na fidelidade
- **Nova / Editar / Configuração:** cabeçalho, volta e cartões nos tokens. Os formulários mantêm os campos e a ordem do app.
- **Prospecção:** só o cabeçalho (o rótulo "CRM" acima do título saiu). "Configurar busca" continua atrás do botão no cabeçalho, e não como cartão sempre aberto. O resto da tela (3.500 linhas) ficou só nos tokens nesta passada.
- **Meta Ads:** o subtítulo virou o do protótipo. O botão "Atualizar" continua na barra de filtros do cliente, e não no cabeçalho, porque o estado da busca mora ali.


### Etapa 15 — Integrações (18 funções)

**Estado: PR da branch `visual/etapa-15-integracoes`** (base `visual/integracao`), primeira passada: títulos de Nuvemshop, Dados externos, Extensões e do Guia da extensão no tamanho do `.page__title`. O resto herda os tokens e componentes da etapa 1. Nenhuma função mudou.

#### Nuvemshop (2)

- [ ] Conectar com Nuvemshop (OAuth) / Desconectar; só admin — ``/app/integrations/nuvemshop`` (`app/app/integrations/nuvemshop/page.tsx`) · protótipo ``#/integracoes/nuvemshop``
- [ ] Não configurada; Conectado (Loja, última sync, Escopos, Webhooks); toast de sucesso — ``/app/integrations/nuvemshop`` (`app/app/integrations/nuvemshop/page.tsx`) · protótipo ``#/integracoes/nuvemshop``

#### Dados externos (4)

- [ ] Nova conexão / Conectar banco de dados (admin) — ``/app/integracao-dados`` (`app/app/integracao-dados/_components/ListaDeConexoes.tsx`) · protótipo ``#/integracao-dados``
- [ ] Cartão: status (Conectada/Falha/Não testada/Desativada), tabelas liberadas; Explorar, Testar, Editar, Remover (confirmação) — ``/app/integracao-dados`` (`app/app/integracao-dados/_components/ListaDeConexoes.tsx`) · protótipo ``#/integracao-dados``
- [ ] Conexão: Tipo de banco, Nome, Host, Porta, Banco, Usuário, Senha, TLS, Conexão ativa, coluna do cliente, limites; guia de acesso só leitura — ``/app/integracao-dados`` (`app/app/integracao-dados/_components/FormularioDeConexao.tsx`) · protótipo ``#/integracao-dados``
- [ ] Vazio; 404 se módulo banco_externo desligado — ``/app/integracao-dados`` (`app/app/integracao-dados/layout.tsx`) · protótipo ``#/integracao-dados``

#### Conexão de dados (4)

- [ ] O que o assistente pode ver: modo, buscar tabela, Só views, marcar tabelas, colunas, descrição; Salvar/Descartar — ``/app/integracao-dados/[id]`` (`app/app/integracao-dados/[id]/_components/PainelDeFontes.tsx`) · protótipo ``#/integracao-dados``
- [ ] Receitas prontas: adicionar/editar (tabela ou WordPress), campos, filtros, Pré-visualizar, Ativa/Inativa — ``/app/integracao-dados/[id]`` (`app/app/integracao-dados/[id]/_components/ReceitasProntas.tsx`) · protótipo ``#/integracao-dados``
- [ ] Explorador: lista de tabelas, grade paginada, colunas redimensionáveis — ``/app/integracao-dados/[id]`` (`app/app/integracao-dados/[id]/_components/ExploradorDeDados.tsx`) · protótipo ``#/integracao-dados``
- [ ] Conexão desativada; nada liberado; erro de catálogo; 404 — ``/app/integracao-dados/[id]`` (`app/app/integracao-dados/[id]/page.tsx`) · protótipo ``#/integracao-dados``

#### Extensões (7)

- [ ] Instaladas / Catálogo, com busca e filtro por categoria — ``/app/extensions`` (`components/extensions/ExtensionsManager.tsx`) · protótipo ``#/extensoes``
- [ ] Admitir catálogo (arquivo JSON ≤512 KiB) — ``/app/extensions`` (`components/extensions/ExtensionCatalog.tsx`) · protótipo ``#/extensoes``
- [ ] Instalar / Atualizar / Trocar / Reinstalar versão (confirmação) — ``/app/extensions`` (`components/extensions/ExtensionCatalog.tsx`) · protótipo ``#/extensoes``
- [ ] Card instalada: Ativar/Desativar na organização, densidade, descrição, paleta; Salvar configuração; Abrir guia — ``/app/extensions`` (`components/extensions/InstalledExtensionCard.tsx`) · protótipo ``#/extensoes``
- [ ] Desfazer a última troca / Remover de todas as organizações (confirmação) — ``/app/extensions`` (`components/extensions/InstalledExtensionCard.tsx`) · protótipo ``#/extensoes``
- [ ] Atividade recente: recibos, Verificar, Cancelar preparação — ``/app/extensions`` (`components/extensions/ExtensionOperations.tsx`) · protótipo ``#/extensoes``
- [ ] Desatualizado/não confirmado (Tentar novamente), pedidos bloqueados, vazios, modo suporte — ``/app/extensions`` (`components/extensions/ExtensionsManager.tsx`) · protótipo ``#/extensoes``

#### Guia da extensão (1)

- [ ] Guia com cards (?card=), ações; indisponível/card inexistente; Voltar às extensões — ``/app/extensions/[id]`` (`components/extensions/ExtensionGuide.tsx`) · protótipo ``#/extensoes``

#### Desvios da 2ª passada (frente operação, 21/12/2026)

- **Extensões:** o cabeçalho decorado (cartão com ícone) virou o cabeçalho simples do protótipo, com o subtítulo "Jornadas de nicho que se encaixam no CRM.". O texto antigo, sobre os dados e a conferência do acesso, saiu do topo. Catálogo e cartões não foram mexidos.
- **Dados externos:** cabeçalho pelo kit na lista e na conexão. O aviso de conexão desativada usa o token de alerta no lugar do âmbar solto.
- ~~**Nuvemshop:** não mexida. O subtítulo tem um link dentro dele, e o cabeçalho já usa os tokens.~~ → resolvido na fidelidade


### Etapa 16 — IA (177 funções)

**Estado: PR da branch `visual/etapa-16-ia`** (base `visual/integracao`), primeira passada: os títulos de página das telas de IA (Fluxos de atendimento, Avisos de caso, Credenciais, Equipe pronta, Evolução, Follow-ups e o dossiê do follow-up, O que o agente sabe e a fonte, Memória, Provedores, Roteadores, Execuções, Roteamento, Traços do turno, Skills, Uso) no tamanho do `.page__title`. O resto herda os tokens e componentes da etapa 1; as telas dos agentes de comentários não foram tocadas. Nenhuma função mudou. Pendente: conferir cartão a cartão contra os prints `ia_*` do protótipo, em especial o editor de fluxo.

#### Fluxos de atendimento (5)

- [ ] Tela só existe com o módulo fluxos_atendimento (senão 404) — ``/app/ai/atendimento`` (`app/app/ai/atendimento/layout.tsx`) · protótipo ``#/ia/fluxos``
- [ ] "Como usar os fluxos de atendimento (guia rápido)" recolhível — ``/app/ai/atendimento`` (`app/app/ai/atendimento/_components/ComoUsar.tsx`) · protótipo ``#/ia/fluxos``
- [ ] Lista de fluxos (surface atendimento): "Novo fluxo de atendimento", Importar, Duplicar, Exportar, Renomear, Excluir — ``/app/ai/atendimento`` (`app/app/ai/followups/_components/FlowsList.tsx`) · protótipo ``#/ia/fluxos``
- [ ] Editor visual do roteiro (FlowBuilder); sem permissão abaixo de manager /403 — ``/app/ai/atendimento/[id]`` (`app/app/ai/atendimento/[id]/page.tsx`) · protótipo ``#/ia/fluxos``
- [ ] Etapas do fluxo (lista de perguntas e finalização) — ``/app/ai/atendimento/[id]`` (`app/app/ai/followups/[id]/_components/EtapasDoFluxo.tsx`) · protótipo ``#/ia/fluxos``

#### Casos (10)

- [ ] Abertos / Concluídos — ``/app/ai/cases`` (`app/app/ai/cases/_components/CaseList.tsx`) · protótipo ``#/ia/casos``
- [ ] Vazio "Nenhum caso aberto" / "Nenhum caso concluído"; abaixo de agent redireciona — ``/app/ai/cases`` (`app/app/ai/cases/_components/CaseList.tsx`) · protótipo ``#/ia/casos``
- [ ] Selecionar caso; "Voltar aos casos" no mobile — ``/app/ai/cases`` (`app/app/ai/cases/_components/CaseList.tsx`) · protótipo ``#/ia/casos``
- [ ] Detalhe: contato, telefone, "Aberto automaticamente", "O que o cliente precisa", "Por que a IA travou", "Linha do tempo" — ``/app/ai/cases`` (`app/app/ai/cases/_components/CaseDetail.tsx`) · protótipo ``#/ia/casos``
- [ ] "Ver conversa" do caso — ``/app/ai/cases`` (`app/app/ai/cases/_components/CaseDetail.tsx`) · protótipo ``#/ia/casos``
- [ ] "Selecione um caso à esquerda" — ``/app/ai/cases`` (`app/app/ai/cases/_components/CaseDetail.tsx`) · protótipo ``#/ia/casos``
- [ ] Responder: escolher entre responder à IA ou "Encerrar caso" com nota obrigatória; Enviar — ``/app/ai/cases`` (`app/app/ai/cases/_components/CaseReplyPanel.tsx`) · protótipo ``#/ia/casos``
- [ ] "Conversar sobre o caso": perguntar à IA (Ctrl+Enter envia), perguntas dos colegas em tempo real — ``/app/ai/cases`` (`app/app/ai/cases/_components/CaseChatPanel.tsx`) · protótipo ``#/ia/casos``
- [ ] Citações da resposta (CitationButton/CitationsPanel: trechos do acervo) — ``/app/ai/cases`` (`components/ai/CitationsPanel.tsx`) · protótipo ``#/ia/casos``
- [ ] Chat do caso: IA lendo, IA fora do ar, limite de perguntas, mensagem apagada, link "Abrir IA › Provedores" — ``/app/ai/cases`` (`app/app/ai/cases/_components/CaseChatPanel.tsx`) · protótipo ``#/ia/casos``

#### Aviso no WhatsApp (11)

- [ ] Só admin ou admin da plataforma (senão /403) — ``/app/ai/cases/avisos`` (`app/app/ai/cases/avisos/page.tsx`) · protótipo ``#/ia/casos``
- [ ] "Receber avisos no WhatsApp" (liga/desliga) — ``/app/ai/cases/avisos`` (`app/app/ai/cases/avisos/_components/AvisoNoWhatsApp.tsx`) · protótipo ``#/ia/casos``
- [ ] Conexão que envia os avisos e Modelo aprovado que leva o aviso — ``/app/ai/cases/avisos`` (`app/app/ai/cases/avisos/_components/AvisoNoWhatsApp.tsx`) · protótipo ``#/ia/casos``
- [ ] Número que recebe os avisos (com validação de DDI) e "Como chamar esse número" — ``/app/ai/cases/avisos`` (`app/app/ai/cases/avisos/_components/AvisoNoWhatsApp.tsx`) · protótipo ``#/ia/casos``
- [ ] Quem recebe: Sempre o número da empresa / Quem está com o atendimento / WhatsApp de cada pessoa da equipe — ``/app/ai/cases/avisos`` (`app/app/ai/cases/avisos/_components/AvisoNoWhatsApp.tsx`) · protótipo ``#/ia/casos``
- [ ] "Responder casos por este WhatsApp" (RESPONDER/PERGUNTAR) — ``/app/ai/cases/avisos`` (`app/app/ai/cases/avisos/_components/AvisoNoWhatsApp.tsx`) · protótipo ``#/ia/casos``
- [ ] Salvar; "Enviar aviso de teste"; "Usar mesmo assim" / "Escolher outro número" — ``/app/ai/cases/avisos`` (`app/app/ai/cases/avisos/_components/AvisoNoWhatsApp.tsx`) · protótipo ``#/ia/casos``
- [ ] "Remover o destinatário dos avisos?": Remover destinatário / Manter — ``/app/ai/cases/avisos`` (`app/app/ai/cases/avisos/_components/AvisoNoWhatsApp.tsx`) · protótipo ``#/ia/casos``
- [ ] Alertas do número: mensagens de hoje, aquecimento, mensagens ignoradas — ``/app/ai/cases/avisos`` (`app/app/ai/cases/avisos/_components/AlertasDoAviso.tsx`) · protótipo ``#/ia/casos``
- [ ] "Últimos avisos de casos" com "Abrir o atendimento" e métrica "O aviso está adiantando o atendimento?" — ``/app/ai/cases/avisos`` (`app/app/ai/cases/avisos/_components/EntregasDoAviso.tsx`) · protótipo ``#/ia/casos``
- [ ] "Avisar também nas transferências para atendimento humano" — ``/app/ai/cases/avisos`` (`app/app/ai/cases/avisos/_components/AvisoDeTransferencia.tsx`) · protótipo ``#/ia/casos``

#### Credenciais (9)

- [ ] Sem permissão abaixo de manager (/403); escrita só admin — ``/app/ai/credentials`` (`app/app/ai/credentials/page.tsx`) · protótipo ``#/ia/credenciais``
- [ ] Conectar a assinatura do ChatGPT (módulo login_codex): Link de acesso, Endereço em que o navegador parou, Conectar/Desconectar — ``/app/ai/credentials`` (`app/app/ai/credentials/_components/PainelDeLoginCodex.tsx`) · protótipo ``#/ia/credenciais``
- [ ] "Adicionar credencial" — ``/app/ai/credentials`` (`app/app/ai/credentials/_components/CredentialsList.tsx`) · protótipo ``#/ia/credenciais``
- [ ] Vazio "Nenhuma chave cadastrada ainda"; aviso de que o Jev está sem a chave da IA principal — ``/app/ai/credentials`` (`app/app/ai/credentials/_components/CredentialsList.tsx`) · protótipo ``#/ia/credenciais``
- [ ] Adicionar credencial: Provedor (inclui serviços de voz), Endereço (base URL), Nome, Chave, "Onde pegar a chave"; Salvar e validar — ``/app/ai/credentials`` (`app/app/ai/credentials/_components/AddCredentialDialog.tsx`) · protótipo ``#/ia/credenciais``
- [ ] Cartão: provedor, nome, últimos 4 dígitos, Validada/Falha na validação, modelos/vozes, "Em uso por/Usada em" N versões — ``/app/ai/credentials`` (`app/app/ai/credentials/_components/CredentialCard.tsx`) · protótipo ``#/ia/credenciais``
- [ ] Cartão: Revalidar credencial — ``/app/ai/credentials`` (`app/app/ai/credentials/_components/CredentialCard.tsx`) · protótipo ``#/ia/credenciais``
- [ ] Editar credencial: Nome, Nova chave (opcional; em branco mantém) — ``/app/ai/credentials`` (`app/app/ai/credentials/_components/RotateCredentialDialog.tsx`) · protótipo ``#/ia/credenciais``
- [ ] Remover credencial (travada se versões usam a chave) — ``/app/ai/credentials`` (`app/app/ai/credentials/_components/CredentialCard.tsx`) · protótipo ``#/ia/credenciais``

#### Equipe pronta (16)

- [ ] Bloqueado pelo plano (proxy manda para /app/fora-do-plano); abaixo de manager /403; erro de leitura do estado — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/page.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] Painel: estado Ativa/Em ensaio/Pausada — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Painel.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] Ativar para todos os contatos / Pausar a equipe / Retomar a equipe (só admin) — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Painel.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] "Editar respostas" e "Instalar de novo com estas respostas" — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Painel.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] "O que precisa estar pronto": checklist Pronto/Pendente com "Resolver"; aviso de gatilhos não instalados — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Painel.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] "Os agentes da equipe": Publicado/Não publicado, versão do papel, alterado fora, "Aplicar atualização", "Abrir o agente" — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Painel.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] Questionário em passos: Seu negócio, O atendente, Como você vende, Perguntas e regras, Recuperação e respostas, Onde instalar — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Questionario.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] Seu negócio: Nome da empresa, O que faz, Tipo de negócio (ramo com sugestões), Cidade, Fuso, Idioma — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Questionario.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] O atendente: Nome, Jeito de falar (Caloroso/Profissional/Direto), Como chama quem escreve — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Questionario.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] Como você vende: primeiro passo, agenda/tipo de atendimento, duração, pago, informar preço, proposta e validade — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Questionario.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] Perguntas e regras: perguntas para quem chega, desconto, formas de pagamento, quando chamar pessoa, palavras de handoff — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Questionario.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] Recuperação e respostas: dias até retorno, quantas vezes, intervalo, contato frio, FAQ e políticas, pode ligar — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Questionario.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] Onde instalar: WhatsApp, Funil, etapas qualificado/proposta/perdida, Telefones de teste — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Questionario.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] Voltar / Salvar e continuar / Salvar e revisar / Voltar à equipe — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Questionario.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] Revisar e instalar: texto de cada agente, respostas faltantes; "Instalar a equipe" (só admin) — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/Revisao.tsx`) · protótipo ``#/ia/equipe-pronta``
- [ ] "Confirmar o que a instalação substitui": agentes alterados, roteador existente, conversas 7 dias; Instalar mesmo assim / Substituir e instalar / Manter — ``/app/ai/equipe-pronta`` (`app/app/ai/equipe-pronta/_components/EquipeProntaClient.tsx`) · protótipo ``#/ia/equipe-pronta``

#### Evolução da IA (9)

- [ ] Período analisado: data inicial e Até (padrão 30 dias) — ``/app/ai/evolution`` (`app/app/ai/evolution/_client.tsx`) · protótipo ``#/ia/evolucao``
- [ ] O que seu agente aprendeu: Regras ensinadas, Melhorias aprovadas, Habilidades instaladas — ``/app/ai/evolution`` (`app/app/ai/evolution/_client.tsx`) · protótipo ``#/ia/evolucao``
- [ ] Linha do tempo do aprendizado — ``/app/ai/evolution`` (`components/ai/EvolutionTimeline.tsx`) · protótipo ``#/ia/evolucao``
- [ ] Publicar uma regra / Ver sugestões de melhoria / Instalar uma habilidade — ``/app/ai/evolution`` (`app/app/ai/evolution/_client.tsx`) · protótipo ``#/ia/evolucao``
- [ ] O que ele fez: Habilidades usadas, Conversas encaminhadas, Consultas aos materiais e da equipe ao acervo — ``/app/ai/evolution`` (`app/app/ai/evolution/_client.tsx`) · protótipo ``#/ia/evolucao``
- [ ] Habilidades mais usadas e Assuntos mais procurados ("Cadastrar assuntos") — ``/app/ai/evolution`` (`app/app/ai/evolution/_client.tsx`) · protótipo ``#/ia/evolucao``
- [ ] O que mudou no resultado: negócios fechados/perdidos, mudanças de passo, casos com pessoa, custo da IA — ``/app/ai/evolution`` (`app/app/ai/evolution/_client.tsx`) · protótipo ``#/ia/evolucao``
- [ ] "O que está travando": lacunas com ações (etapa de cada passo, base de conhecimento, roteadores, conexão de IA) — ``/app/ai/evolution`` (`components/ai/EvolutionGaps.tsx`) · protótipo ``#/ia/evolucao``
- [ ] Sem permissão abaixo de manager; vazios por seção — ``/app/ai/evolution`` (`app/app/ai/evolution/page.tsx`) · protótipo ``#/ia/evolucao``

#### Follow-ups (14)

- [ ] Fluxos / Fila — ``/app/ai/followups`` (`app/app/ai/followups/page.tsx`) · protótipo ``#/ia/followups``
- [ ] "Novo fluxo", "Começar de um modelo", "Importar fluxo" — ``/app/ai/followups`` (`app/app/ai/followups/_components/FlowsList.tsx`) · protótipo ``#/ia/followups``
- [ ] Lista: nome, status, Versão publicada, Handoff, Atualizado em — ``/app/ai/followups`` (`app/app/ai/followups/_components/FlowsList.tsx`) · protótipo ``#/ia/followups``
- [ ] Por fluxo: Renomear, Duplicar, Exportar (.json), Excluir — ``/app/ai/followups`` (`app/app/ai/followups/_components/FlowsList.tsx`) · protótipo ``#/ia/followups``
- [ ] Vazio "Nenhum fluxo de follow-up ainda" — ``/app/ai/followups`` (`app/app/ai/followups/_components/FlowsList.tsx`) · protótipo ``#/ia/followups``
- [ ] Novo fluxo: Nome (nasce rascunho) — ``/app/ai/followups`` (`app/app/ai/followups/_components/NewFlowDialog.tsx`) · protótipo ``#/ia/followups``
- [ ] Modelos prontos: mensagens, duração, dispara quando, etapa do funil; Instalar — ``/app/ai/followups`` (`app/app/ai/followups/_components/ModelosDialog.tsx`) · protótipo ``#/ia/followups``
- [ ] Importar fluxo: arquivo .json ou colar conteúdo, Nome; relatório de ajustes e pendências; Abrir o fluxo — ``/app/ai/followups`` (`app/app/ai/followups/_components/ImportFlowDialog.tsx`) · protótipo ``#/ia/followups``
- [ ] Renomear fluxo: Nome — ``/app/ai/followups`` (`app/app/ai/followups/_components/RenameFollowupFlowDialog.tsx`) · protótipo ``#/ia/followups``
- [ ] Excluir fluxo (apaga inscrições e versões) — ``/app/ai/followups`` (`app/app/ai/followups/_components/DeleteFollowupFlowButton.tsx`) · protótipo ``#/ia/followups``
- [ ] Fila: buscar contato, status, fluxo — ``/app/ai/followups`` (`app/app/ai/followups/_components/QueueTab.tsx`) · protótipo ``#/ia/followups``
- [ ] Fila: Contato, Fluxo/Promessa, Nó atual/Motivo, Próximo disparo, Status — ``/app/ai/followups`` (`app/app/ai/followups/_components/QueueTab.tsx`) · protótipo ``#/ia/followups``
- [ ] Fila: "Cancelar follow-up" / "Cancelar retorno" (com confirmação); "Carregar mais" — ``/app/ai/followups`` (`app/app/ai/followups/_components/QueueTab.tsx`) · protótipo ``#/ia/followups``
- [ ] Fila vazia "Nenhum item na fila" — ``/app/ai/followups`` (`app/app/ai/followups/_components/QueueTab.tsx`) · protótipo ``#/ia/followups``

#### Editor de fluxo (25)

- [ ] Canvas visual com nós e arestas, zoom/arrastar — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/FlowCanvas.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] "Adicionar nó": Gatilho, Aguardar, Condição, Classificar (IA), Resposta (texto), Repetir, Pergunta, Skill, Ação, Lembrete interno, Mover lead no funil, Editar tag do lead, Fim — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/NodePalette.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Barra: Salvar, Publicar, Desativar, Rollback, Organizar, Excluir nó/aresta — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/PublishBar.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Política de handoff: "Enviar mesmo com a conversa atribuída a uma pessoa" — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/PublishBar.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] "Alterações não salvas"; "Fluxo reprovado na validação" com nós destacados — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/PublishBar.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] "Excluir este nó?" / "Excluir esta aresta?" — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/PublishBar.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Painel do nó: Rótulo, Somente interno, Excluir nó — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/NodeConfigPanel.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Gatilho: tipo Silêncio, Cliente voltou, Etapa do funil, Falta confirmada, Pedido de ajuda do agente, Webhook, Lead criado, Manual — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/TriggerConfigControl.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Gatilho Silêncio: tempo mínimo/máximo, segmentos (tags), pausa antes de recomeçar, máximo por contato, só se a equipe respondeu, cancelar se o lead responder — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/TriggerConfigControl.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Gatilho Etapa/Falta: etapa que dispara, tipos de compromisso; "Salvar gatilho" — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/TriggerConfigControl.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Atendimento: palavras-gatilho, começar ao entrar na etapa, tentativas por pergunta, encerrar após horas, pode recomeçar — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/NodeConfigPanel.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Aguardar: duração fixa ou mín/máx escolhido pela IA, orientação, só terminar em horário comercial — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/forms/WaitForm.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Condição: regras juntas (sim/não) ou uma saída por regra; campo, operador, valor, etapa, prazo de data, nome da saída — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/forms/ConditionForm.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Classificar (IA): classes, o que ler, instrução — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/forms/ClassifyForm.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Resposta (texto): regras Contém/É igual a, adicionar regra, gravar resposta em campo — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/forms/MatchReplyForm.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Repetir: no máximo quantas voltas — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/forms/RepeatForm.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Pergunta: texto, chave do campo, onde guardar (contato/negócio), tipo, opções, obrigatória, permitir correção — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/forms/CollectForm.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Skill: skill a puxar neste passo — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/forms/SkillForm.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Ação: texto pronto, instrução para IA ou modelo aprovado; variáveis; mídia; modelo de reserva após 24h — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/forms/ActionForm.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Lembrete interno: título da tarefa, vence em (dias), prioridade, atribuir a — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/forms/InternalTaskForm.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Mover lead: etapa de destino, motivo da perda — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/forms/MoveLeadForm.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Editar tag: tags para gravar no lead — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/forms/EditLeadTagForm.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Fim: Resultado, Nota, ao concluir (skill ou próximo fluxo), orientação para a IA — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/forms/EndForm.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Aresta: "Quando seguir por esta aresta", Excluir aresta — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/EdgeConfigPanel.tsx`) · protótipo ``#/ia/followups/f1``
- [ ] Card do nó com alerta (etapa inativa, falta motivo da perda) — ``/app/ai/followups/[id]`` (`app/app/ai/followups/[id]/_components/nodes/NodeCard.tsx`) · protótipo ``#/ia/followups/f1``

#### Dossiê do follow-up (7)

- [ ] Resumo: Fluxo, Agente, Começou, Etapas executadas, Onde está agora, Desfecho, Motivo — ``/app/ai/followups/enrollments/[id]`` (`app/app/ai/followups/enrollments/[id]/_components/DossieDoFollowup.tsx`) · protótipo ``#/ia/followups/fila``
- [ ] Pausar, Retomar, Adiar, Pular este passo, Cancelar follow-up (manager+) — ``/app/ai/followups/enrollments/[id]`` (`app/app/ai/followups/enrollments/[id]/_components/DossieDoFollowup.tsx`) · protótipo ``#/ia/followups/fila``
- [ ] Adiar o próximo passo: Novo horário — ``/app/ai/followups/enrollments/[id]`` (`app/app/ai/followups/enrollments/[id]/_components/DossieDoFollowup.tsx`) · protótipo ``#/ia/followups/fila``
- [ ] "Cancelar este follow-up?" (irreversível) e "Por onde seguir?" ao pular — ``/app/ai/followups/enrollments/[id]`` (`app/app/ai/followups/enrollments/[id]/_components/DossieDoFollowup.tsx`) · protótipo ``#/ia/followups/fila``
- [ ] "O que já aconteceu": linha do tempo de passos, falhas e novas tentativas — ``/app/ai/followups/enrollments/[id]`` (`app/app/ai/followups/enrollments/[id]/_components/DossieDoFollowup.tsx`) · protótipo ``#/ia/followups/fila``
- [ ] "O tempo que o agente escolheu" (espera decidida pela IA vs. limite) — ``/app/ai/followups/enrollments/[id]`` (`app/app/ai/followups/enrollments/[id]/_components/PlanoDeTempo.tsx`) · protótipo ``#/ia/followups/fila``
- [ ] Carregando, erro/removido, sem passos, histórico truncado; "Voltar para a fila" — ``/app/ai/followups/enrollments/[id]`` (`app/app/ai/followups/enrollments/[id]/_components/DossieDoFollowup.tsx`) · protótipo ``#/ia/followups/fila``

#### Central de avisos (4)

- [ ] Lembrete de caso parado (admin): lembrar a equipe, lembrar a cada N horas/dias, avisos por espera; Salvar lembrete — ``/app/ai/inbox`` (`app/app/ai/inbox/_components/LembreteDeCasoParado.tsx`) · protótipo ``#/notificacoes``
- [ ] Abertos / Resolvidos (os mais graves primeiro) — ``/app/ai/inbox`` (`app/app/ai/inbox/_components/AgentInboxList.tsx`) · protótipo ``#/notificacoes``
- [ ] Marcar resolvido, Reabrir, "Marcar todos resolvidos", "Pagar agora" em aviso de cobrança — ``/app/ai/inbox`` (`app/app/ai/inbox/_components/AgentInboxList.tsx`) · protótipo ``#/notificacoes``
- [ ] Vazio "Nenhum aviso em aberto/resolvido"; erro com "Tentar novamente"; sem permissão para resolver — ``/app/ai/inbox`` (`app/app/ai/inbox/_components/AgentInboxList.tsx`) · protótipo ``#/notificacoes``

#### O que o agente sabe (10)

- [ ] Estado da base: materiais prontos, preparando, com erro — ``/app/ai/knowledge/sources`` (`components/ai/StatusDaBase.tsx`) · protótipo ``#/ia/conhecimento``
- [ ] Chave de embedding: provedor (OpenRouter/Google/OpenAI), nome, chave; "Trocar e refazer a base" — ``/app/ai/knowledge/sources`` (`components/ai/ChaveDeConhecimento.tsx`) · protótipo ``#/ia/conhecimento``
- [ ] "Adicionar material" e "Preparar tudo de novo" — ``/app/ai/knowledge/sources`` (`app/app/ai/knowledge/sources/_client.tsx`) · protótipo ``#/ia/conhecimento``
- [ ] Ensinar algo novo: tipo (Perguntas e respostas, Documento, Conversas anteriores, Catálogo), Nome, Arquivo ou texto — ``/app/ai/knowledge/sources`` (`components/ai/NovoMaterialDialog.tsx`) · protótipo ``#/ia/conhecimento``
- [ ] Cartão: status (O agente já sabe, Preparando, Não entrou, Esperando a chave…), trechos, Consultado por, Por que não entrou — ``/app/ai/knowledge/sources`` (`components/ai/KnowledgeSourceCard.tsx`) · protótipo ``#/ia/conhecimento``
- [ ] Cartão: Preparar de novo, Ler o material, Ver o que ele aprendeu, Editar conteúdo, Arquivar — ``/app/ai/knowledge/sources`` (`components/ai/KnowledgeSourceCard.tsx`) · protótipo ``#/ia/conhecimento``
- [ ] Editar FAQ: conteúdo Pergunta/Resposta — ``/app/ai/knowledge/sources`` (`components/ai/EditarFaqDialog.tsx`) · protótipo ``#/ia/conhecimento``
- [ ] "O que o agente aprendeu de": trechos com tokens — ``/app/ai/knowledge/sources`` (`components/ai/TrechosDoMaterialDialog.tsx`) · protótipo ``#/ia/conhecimento``
- [ ] Arquivados recolhível (N arquivados) — ``/app/ai/knowledge/sources`` (`app/app/ai/knowledge/sources/_client.tsx`) · protótipo ``#/ia/conhecimento``
- [ ] Vazio "O agente ainda não conhece o seu negócio"; abaixo de manager /403 — ``/app/ai/knowledge/sources`` (`app/app/ai/knowledge/sources/_client.tsx`) · protótipo ``#/ia/conhecimento``

#### Material (2)

- [ ] Leitura do material: Pergunta/Resposta ou primeiros trechos; "Voltar ao acervo" — ``/app/ai/knowledge/sources/[id]`` (`app/app/ai/knowledge/sources/[id]/page.tsx`) · protótipo ``#/ia/conhecimento``
- [ ] Erro de leitura; 404 se não existe — ``/app/ai/knowledge/sources/[id]`` (`app/app/ai/knowledge/sources/[id]/page.tsx`) · protótipo ``#/ia/conhecimento``

#### Memória da IA (8)

- [ ] Documento da organização: versão ativa, conteúdo, peso em caracteres/tokens — ``/app/ai/memory`` (`app/app/ai/memory/_client.tsx`) · protótipo ``#/ia/memoria``
- [ ] "Publicar versão" (só admin) — ``/app/ai/memory`` (`app/app/ai/memory/_client.tsx`) · protótipo ``#/ia/memoria``
- [ ] "Mostrar o aviso de peso acima de" N (só admin) — ``/app/ai/memory`` (`app/app/ai/memory/_client.tsx`) · protótipo ``#/ia/memoria``
- [ ] Histórico de versões com "Restaurar como nova versão" — ``/app/ai/memory`` (`app/app/ai/memory/_client.tsx`) · protótipo ``#/ia/memoria``
- [ ] Novo aprendizado: Título, O que o agente deve saber, Vale até (opcional) — ``/app/ai/memory`` (`app/app/ai/memory/_client.tsx`) · protótipo ``#/ia/memoria``
- [ ] Aprendizados: origem manual/aprendido/anotado, editar validade, Arquivar, Reativar — ``/app/ai/memory`` (`app/app/ai/memory/_client.tsx`) · protótipo ``#/ia/memoria``
- [ ] Ver aprendizados ativos / Ver aprendizados arquivados — ``/app/ai/memory`` (`app/app/ai/memory/_client.tsx`) · protótipo ``#/ia/memoria``
- [ ] Nenhuma versão publicada; nenhum aprendizado arquivado; só admin publica — ``/app/ai/memory`` (`app/app/ai/memory/_client.tsx`) · protótipo ``#/ia/memoria``

#### Propostas (3)

- [ ] Aguardando decisão / Já decididas — ``/app/ai/proposals`` (`app/app/ai/proposals/_components/ProposalsList.tsx`) · protótipo ``#/ia/propostas``
- [ ] Aprovar / Ignorar (agent+) — ``/app/ai/proposals`` (`app/app/ai/proposals/_components/ProposalsList.tsx`) · protótipo ``#/ia/propostas``
- [ ] Vazio "Nenhuma proposta esperando você" / "Nenhuma decisão registrada ainda"; decididas com Aprovada/Ignorada por — ``/app/ai/proposals`` (`app/app/ai/proposals/_components/ProposalsList.tsx`) · protótipo ``#/ia/propostas``

#### Provedores de IA (13)

- [ ] Abaixo de manager /403; carregando; erro com "Tentar de novo" — ``/app/ai/providers`` (`app/app/ai/providers/_components/PainelDeProvedores.tsx`) · protótipo ``#/ia/provedores``
- [ ] Aviso "ainda não cadastrou a chave da IA principal" com "Cadastrar uma chave" — ``/app/ai/providers`` (`app/app/ai/providers/_components/PainelDeProvedores.tsx`) · protótipo ``#/ia/provedores``
- [ ] Modelo padrão: Provedor, Modelo; Salvar padrão — ``/app/ai/providers`` (`app/app/ai/providers/_components/PainelDeProvedores.tsx`) · protótipo ``#/ia/provedores``
- [ ] Voz do agente: Voice ID, "Ouvir prévia", Salvar voz (exige ElevenLabs) — ``/app/ai/providers`` (`app/app/ai/providers/_components/PainelDeProvedores.tsx`) · protótipo ``#/ia/provedores``
- [ ] Configuração avançada: pontos por grupo com Serviço, Chave, Modelo, endereço próprio, reserva "Se falhar"; Salvar; "Configurar no agente" — ``/app/ai/providers`` (`app/app/ai/providers/_components/PainelDeProvedores.tsx`) · protótipo ``#/ia/provedores``
- [ ] Mapas (Google): chave da Geocoding API, Salvar, Testar, Remover — ``/app/ai/providers`` (`app/app/ai/providers/_components/CartaoDeMapas.tsx`) · protótipo ``#/ia/provedores``
- [ ] Cartão do Jev: estado Observando/Decidindo/Parado/Desligado — ``/app/ai/providers`` (`app/app/ai/providers/_components/CartaoDoJev.tsx`) · protótipo ``#/ia/provedores``
- [ ] Jev "De onde o Jev responde": TypeSafe AI ou OpenRouter; colar chave; Testar de novo — ``/app/ai/providers`` (`app/app/ai/providers/_components/CartaoDoJev.tsx`) · protótipo ``#/ia/provedores``
- [ ] Jev "O que o Jev vai fazer": por tarefa Avisar a equipe / Deixar o Jev decidir / Voltar a só observar / Pausar / Religar — ``/app/ai/providers`` (`app/app/ai/providers/_components/CartaoDoJev.tsx`) · protótipo ``#/ia/provedores``
- [ ] "Ligar o Jev" / "Desligar" (só admin) — ``/app/ai/providers`` (`app/app/ai/providers/_components/CartaoDoJev.tsx`) · protótipo ``#/ia/provedores``
- [ ] Jev "Como o roteador consulta as IAs": comparar / Jev com IA de sempre como reserva / Jev decide — ``/app/ai/providers`` (`app/app/ai/providers/_components/CartaoDoJev.tsx`) · protótipo ``#/ia/provedores``
- [ ] Jev métricas (últimos N dias): respostas, clientes irritados, custo, tempo médio, coberturas, última falha, comparação com conversas — ``/app/ai/providers`` (`app/app/ai/providers/_components/CartaoDoJev.tsx`) · protótipo ``#/ia/provedores``
- [ ] Confirmar "Avisar a equipe?" / "Deixar o Jev decidir?" — ``/app/ai/providers`` (`app/app/ai/providers/_components/CartaoDoJev.tsx`) · protótipo ``#/ia/provedores``

#### Roteadores (4)

- [ ] "Novo roteador" / "Criar meu primeiro roteador" — ``/app/ai/routers`` (`app/app/ai/routers/_client.tsx`) · protótipo ``#/ia/roteadores``
- [ ] Cartão: nome, ativo/inativo, número, nº de intenções — ``/app/ai/routers`` (`app/app/ai/routers/_client.tsx`) · protótipo ``#/ia/roteadores``
- [ ] Novo roteador: Nome, Número de WhatsApp (um ativo por número) — ``/app/ai/routers`` (`app/app/ai/routers/_client.tsx`) · protótipo ``#/ia/roteadores``
- [ ] Vazio; "Número removido"; abaixo de manager /403 — ``/app/ai/routers`` (`app/app/ai/routers/_client.tsx`) · protótipo ``#/ia/roteadores``

#### Roteador (8)

- [ ] Identificação: Nome, Número de WhatsApp, Ativo/Inativo — ``/app/ai/routers/[id]`` (`app/app/ai/routers/[id]/_client.tsx`) · protótipo ``#/ia/roteadores/r1``
- [ ] Agente por número do remetente: telefone com DDI, agente reservado, adicionar/remover — ``/app/ai/routers/[id]`` (`app/app/ai/routers/[id]/_client.tsx`) · protótipo ``#/ia/roteadores/r1``
- [ ] Modelo do classificador (Automático ou modelo/chave), mensagens anteriores para o roteamento — ``/app/ai/routers/[id]`` (`app/app/ai/routers/[id]/_client.tsx`) · protótipo ``#/ia/roteadores/r1``
- [ ] "Os agentes deste roteador passam a vez um para o outro"; Agente de fallback — ``/app/ai/routers/[id]`` (`app/app/ai/routers/[id]/_client.tsx`) · protótipo ``#/ia/roteadores/r1``
- [ ] Intenções: Nome, Agente que atende, Quando escolher, Funil/Etapa de destino, Fluxo de atendimento, Frases de exemplo; adicionar/remover — ``/app/ai/routers/[id]`` (`app/app/ai/routers/[id]/_client.tsx`) · protótipo ``#/ia/roteadores/r1``
- [ ] "Testar classificação": intenção, confiança, agente que atenderia, escolha da IA vs. Jev — ``/app/ai/routers/[id]`` (`app/app/ai/routers/[id]/_client.tsx`) · protótipo ``#/ia/roteadores/r1``
- [ ] Salvar / Excluir roteador (com confirmação) — ``/app/ai/routers/[id]`` (`app/app/ai/routers/[id]/_client.tsx`) · protótipo ``#/ia/roteadores/r1``
- [ ] Validação por campo; teste bloqueado com roteador inativo; 404 — ``/app/ai/routers/[id]`` (`app/app/ai/routers/[id]/_client.tsx`) · protótipo ``#/ia/roteadores/r1``

#### Execuções de IA (8)

- [ ] Execuções / Roteamento — ``/app/ai/runs`` (`app/app/ai/runs/_components/ExecucoesDeIa.tsx`) · protótipo ``#/ia/execucoes``
- [ ] "Ver só as falhas" / "Só o Jev" — ``/app/ai/runs`` (`app/app/ai/runs/_components/ExecucoesDeIa.tsx`) · protótipo ``#/ia/execucoes``
- [ ] Execução: status falhou, tokens, "O que aconteceu", "O que fazer", mensagem técnica e código — ``/app/ai/runs`` (`app/app/ai/runs/_components/ExecucoesDeIa.tsx`) · protótipo ``#/ia/execucoes``
- [ ] Contador de falhas; vazio; erro com "Tentar de novo"; abaixo de manager /403 — ``/app/ai/runs`` (`app/app/ai/runs/_components/ExecucoesDeIa.tsx`) · protótipo ``#/ia/execucoes``
- [ ] Roteamento: Período, Modo, Roteador, Modelo do Jev, Mensagens anteriores — ``/app/ai/runs`` (`app/app/ai/runs/_components/RoteamentoResultados.tsx`) · protótipo ``#/ia/execucoes``
- [ ] Roteamento métricas: decisões, Jev sem reserva, reserva acionada, custo, tempo, concordância, acerto revisado, motivos da reserva — ``/app/ai/runs`` (`app/app/ai/runs/_components/RoteamentoResultados.tsx`) · protótipo ``#/ia/execucoes``
- [ ] Decisões: escolha final, origem, janela, intenção do Jev vs. IA de sempre, custo, "Abrir conversa" — ``/app/ai/runs`` (`app/app/ai/runs/_components/RoteamentoResultados.tsx`) · protótipo ``#/ia/execucoes``
- [ ] Revisão: Correto/Incorreto, agente esperado — ``/app/ai/runs`` (`app/app/ai/runs/_components/RoteamentoResultados.tsx`) · protótipo ``#/ia/execucoes``

#### Skills da IA (5)

- [ ] "Enviar skill (.zip)" — ``/app/ai/skills`` (`app/app/ai/skills/_client.tsx`) · protótipo ``#/ia/skills``
- [ ] Skills instaladas: origem catálogo/manual, atualizada em — ``/app/ai/skills`` (`app/app/ai/skills/_client.tsx`) · protótipo ``#/ia/skills``
- [ ] "Adotar versão nova" com diff (Descrição, Palavras-chave, Etiquetas, Procedimento); Editar; Desinstalar — ``/app/ai/skills`` (`app/app/ai/skills/_client.tsx`) · protótipo ``#/ia/skills``
- [ ] Catálogo: skills da plataforma com "Instalar"; vazio quando tudo já foi instalado — ``/app/ai/skills`` (`app/app/ai/skills/_client.tsx`) · protótipo ``#/ia/skills``
- [ ] Editar skill: Descrição, Palavras-chave, Etiquetas, Corpo, arquivos do pacote (só leitura), histórico com Restaurar — ``/app/ai/skills`` (`app/app/ai/skills/_components/EditorDeSkill.tsx`) · protótipo ``#/ia/skills``

#### Uso de IA (6)

- [ ] IA do plano: franquia e aviso (bloco some sem plano) — ``/app/ai/usage`` (`app/app/ai/usage/page.tsx`) · protótipo ``#/ia/uso``
- [ ] Orçamento mensal de IA: gasto vs. limite em US$, estado (passou do limite, IA parada) — ``/app/ai/usage`` (`components/ai/BudgetCard.tsx`) · protótipo ``#/ia/uso``
- [ ] Editar limite (admin): Só acompanhar / Me avisar / Parar a IA; limite US$, % do aviso, começar agora sem esperar 72h — ``/app/ai/usage`` (`components/ai/BudgetCard.tsx`) · protótipo ``#/ia/uso``
- [ ] Agente, Tipo de uso, período De/Até (na URL) — ``/app/ai/usage`` (`components/ai/UsageFilters.tsx`) · protótipo ``#/ia/uso``
- [ ] Indicadores: custo, chamadas, turnos, custo médio, cache, passaram para pessoa, tempo de chamada — ``/app/ai/usage`` (`app/app/ai/usage/_client.tsx`) · protótipo ``#/ia/uso``
- [ ] Gráficos diários: custo, tokens, latência, handoff (%); "Sem dados no período" — ``/app/ai/usage`` (`components/ai/UsageChart.tsx`) · protótipo ``#/ia/uso``

#### Desvios da 2ª passada (Etapa 16, frente agentes-ia)

~~Hub `/app/ai`: variante local do NavHub (`app/app/ai/_components/HubDaIa.tsx`) com as seções Montar, Ensinar e Acompanhar na ordem do protótipo. A descrição do cartão saiu da vista e ficou no `title`. "Evolução" vem do grupo Análise do catálogo. "Aviso no WhatsApp" (não está no protótipo) entra no fim de Acompanhar. O NavHub compartilhado não mudou.~~ → resolvido na fidelidade
~~Follow-ups: abas Fluxos/Fila com `?aba=fila`; a aba Fila sem contador (o app não tem o número sem abrir a fila). O seletor de status continua ao lado da busca. A coluna "Versão publicada" mostra "publicada" ou "—": a lista não carrega o número da versão. As ações da linha (Renomear, Duplicar, Exportar, Excluir) continuam como botões, não menu "⋯".~~ → resolvido na fidelidade
~~Fluxos de atendimento: a tabela do protótipo tem a coluna "Etapas"; a lista não carrega a contagem, então usa a mesma tabela dos follow-ups. O guia "Como usar" fica entre a busca e a lista.~~ → resolvido na fidelidade
- O que o agente sabe: "Quem prepara a base" (chave de conhecimento) vem logo depois do estado da base; arquivados viram "Arquivados (N) no acervo.".
~~Uso de IA: o botão de editar o orçamento continua dentro do cartão de orçamento (o mesmo modal de antes), não no cabeçalho como "Editar limite"; a frase longa do cabeçalho saiu (o protótipo só tem o título).~~ → resolvido na fidelidade

### Etapa 17 — Assistente Vix (27 funções)

**Estado: sem mudança nesta passada.** O Vix (lançador, painel HUD, orbe, missão) já segue o desenho próprio mesclado no PR #35 e herda os tokens da etapa 1; nada foi refeito, para não desfazer o onboarding nem a chave do assistente no cartão do Vix. Pendente: conferir contra `#/inbox/c/v1?vix` e `#/ia/vix/missao`.

**Decisão do dono (21/12/2026, integração):** o lançador flutuante do Vix saiu. Fica só a entrada "Perguntar ao Vix" do pé do menu (`components/shell/PerguntarAoVix.tsx`); no celular ela está na gaveta do "Mais"/hambúrguer, que monta o mesmo menu e agora fecha antes de abrir o Vix. Continuam a paleta (⌘K) e o atalho Ctrl/⌘+J. Os balões (convite, aviso da conta, resumo do dia) e a faixa de passo feito ficaram, em `components/assistente/AvisosDoVix.tsx` (era `LancadorDoVix.tsx`), no canto de baixo sem o botão. Saíram com o botão: o anel "Implantação X/Y", o ponto âmbar de aviso e o rótulo "Pensando…"/"Resposta pronta"; o andamento continua no painel aberto. Não havia reserva de espaço para o lançador no rodapé do inbox no código integrado (procurado em `components/inbox`, `InboxLayout` e `lib/ui/rodape-ocupado.tsx`), então nada a desfazer ali.

#### Lançador do Vix (1)

- [x] ~~Botão "Abrir o assistente" com progresso "Implantação X/Y"~~ saiu (decisão acima); atalho Ctrl/Cmd+J continua — ``(global)`` (`components/shell/PerguntarAoVix.tsx`, `components/assistente/AvisosDoVix.tsx`) · protótipo ``#/estados``

#### Painel do Vix (17)

- [ ] Cabeçalho: Nova conversa, Conversas anteriores, Resumo do dia, Reduzir/Ampliar, Fechar — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Status: Pronto para ajudar, Ouvindo, Falando, Pensando, Atenção, Próximo passo — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Caixa "Pergunte ou peça algo...", Enviar, "Parar a resposta"; "Você está em:" mostra a tela atual — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/estados``
- [ ] Voz: Ditar mensagem / Parar de ouvir; ligar/desligar respostas em voz; Parar de falar — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Erros de voz: microfone bloqueado, não ouvi nada, navegador sem suporte — ``(global)`` (`components/assistente/voz.ts`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Orbe animado do Vix reagindo ao nível da voz — ``(global)`` (`components/assistente/OrbeDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Boas-vindas conforme contexto (primeira vez, retorno com passos, aviso para não colar chaves) — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Avisos proativos: canal desconectado, regra de automação falhou; "Ver com o Vix" / "Dispensar o aviso" — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Cartões de ação: Ação proposta/feita/cancelada/que pede atenção; prévia de etapas Ganho/Perdido — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Cartão de ação: Confirmar / Cancelar; digitar "confirmar" em ações sensíveis; pedir ajuste por texto — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Ação: executando (até 30 s), falha sem alteração, resposta perdida — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Avaliar resposta: Resposta boa / Resposta ruim — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Links "Abrir a tela" e "Credenciais de IA" nas respostas — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Conversas anteriores agrupadas Hoje/Ontem/Esta semana/Mais antigas; "Voltar para a conversa" — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Histórico vazio ou com erro; "Conversa sem título" — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Destaque na tela: realça o elemento da interface citado pelo Vix — ``(global)`` (`components/assistente/DestaqueNaTela.tsx`) · protótipo ``#/inbox/c/v1?vix``
- [ ] Convite de próximo passo: "Me leva até lá" / "Depois"; resumo do dia: "Ver o resumo" / "Mais tarde" — ``(global)`` (`components/assistente/PainelDoVix.tsx`) · protótipo ``#/inbox/c/v1?vix``

#### Missão do Vix (5)

- [ ] Andamento da implantação "Implantação X de Y", "Próximo:", Ver passos/Ocultar — ``(global)`` (`components/assistente/MissaoDoVix.tsx`) · protótipo ``#/ia/vix/missao``
- [ ] Mapa da implantação: passos FEITO/AGORA, opcionais — ``(global)`` (`components/assistente/MissaoDoVix.tsx`) · protótipo ``#/ia/vix/missao``
- [ ] Por passo: Me leva até lá / Faz comigo / Faz pra mim (campo "O que você quer que o Vix faça") — ``(global)`` (`components/assistente/MissaoDoVix.tsx`) · protótipo ``#/ia/vix/missao``
- [ ] Guia do Vix "Passo N de Y": Pronto / Travei aqui / Agora não / Fechar o guia — ``(global)`` (`components/assistente/MissaoDoVix.tsx`) · protótipo ``#/ia/vix/missao``
- [ ] Concluído: agentes publicados, WhatsApp, funil, primeira conversa, contatos, tempo levado; "Ver o funil hoje" — ``(global)`` (`components/assistente/MissaoDoVix.tsx`) · protótipo ``#/ia/vix/missao``

#### Resumo do Dia (4)

- [ ] Saudação e indicadores: em jogo, esperando resposta, negócios parados, fechado na semana, tarefas atrasadas, atendentes disponíveis — ``(global)`` (`components/assistente/ResumoDoDia.tsx`) · protótipo ``#/ia/vix/resumo``
- [ ] "Por onde começar": abrir conversa, conversa sem dono, negócio parado, tarefas; ou "Nada urgente agora" — ``(global)`` (`components/assistente/ResumoDoDia.tsx`) · protótipo ``#/ia/vix/resumo``
- [ ] Perguntas sugeridas: o que responder primeiro, retornos de hoje, desde ontem, semana vs. passada — ``(global)`` (`components/assistente/ResumoDoDia.tsx`) · protótipo ``#/ia/vix/resumo``
- [ ] Não mostrar / voltar a mostrar o resumo de manhã; Voltar para a conversa — ``(global)`` (`components/assistente/ResumoDoDia.tsx`) · protótipo ``#/ia/vix/resumo``

#### Desvios da 2ª passada (Etapa 17, visual do Vix "opção A", frente agentes-ia)

- O painel virou tela cheia (HUD): cabeçalho com as mesmas ações, orbe de partículas em canvas no centro, conversa embaixo dele, cartões da conta (implantação) à esquerda e avisos à direita. Esc volta ao CRM e o Tab fica preso no Vix.
~~Cartões do protótipo sem dado no app ficaram de fora: "Seu teste", "Saúde do sistema", "Agentes" (com gráfico), "Últimos pedidos ao Vix" (o histórico continua no botão do cabeçalho) e as categorias de "O que posso pedir" (os atalhos continuam nas boas-vindas).~~ → resolvido na fidelidade
- "Ampliar o painel" continua: em tela cheia alarga a coluna da conversa.
- O modo guia já existia com anel de 4 px e cartão no canto; o CRM continua livre. Só o cartão ganhou a largura e a borda do protótipo.
- Os estados "fechado com aviso" e "dica" do botão continuam os do lançador atual ("Perguntar ao Vix" não mudou).

#### Desvios da rodada de fidelidade (frente ia-vix, 21/12/2026)

Progresso: telas conferidas em 1440. **celular: aguarda protótipo mobile** (nada de layout de celular mudou nesta rodada).

| Antes | Agora |
|---|---|
| Cartão do agente com Tipo e Prioridade | Conversas, versão publicada, "atualizado há" e canais, lidos do banco (`lib/ai/agents/numeros-dos-agentes.ts`). "Conversas" = conversas que o agente está atendendo agora (`conversations.active_ai_agent_id`). Tipo e Prioridade continuam no editor do agente |
| Seletor "Tipo do agente" na barra da lista | Saiu da barra (o protótipo não tem); o filtro continua pela busca: "comentários" acha os agentes de comentários |
| Aviso de equipe pausada sem saída | Botão "Ver planos" → `/app/settings/billing` |
| Hub da IA com NavHub local (`HubDaIa`) | NavHub da casca com `estilo="eyebrow"`; "Sugestões da IA" virou "Propostas da IA" como no protótipo |
| Telas da IA sem as abas da área | Abas da área Agentes (Agentes · Conhecimento · Skills · Memória · Roteadores · Follow-ups · Credenciais · Provedores · Casos · Execuções) nas 9 telas, cada aba no endereço que já existia; aba que o papel ou os módulos escondem no menu não aparece. Como cada tela tem um endereço só, as abas aparecem também quando ela é aberta pelo hub (no protótipo, `#/ia/*` não tem abas) |
| Credenciais e Provedores só nas abas | Também no menu "Configurar" do topo de Agentes, como no protótipo |
| Follow-ups: abas Fluxos/Fila | Abas da área Automações (Automações · Webhooks · Leads recebidos · Atividade levam às abas de `/app/webhooks`; Follow-ups e Fila ficam nesta página, `?aba=fila`). A Fila mostra o contador da fila em andamento. "Configurar" leva a Configurações › Automações |
| Seletor de status dos follow-ups | Saiu da barra; o status entra na busca ("rascunho", "publicado", "pausado") |
| Coluna "Versão publicada" com "publicada" ou "—" | `vN`: a posição da versão ativa entre as versões do fluxo (`lib/followup/numeros-da-lista.ts`) |
| Status "Ativo" do fluxo | "Publicado", como no protótipo |
| Ações da linha como botões | Menu "⋯" (Renomear, Duplicar, Exportar (.json), Excluir) |
| Fluxos de atendimento com a tabela dos follow-ups | Tabela Fluxo · Etapas · ⋯; Etapas = perguntas e skills do grafo publicado (ou do rascunho). Abas Setores (`/app/team?aba=setores`, com o módulo ligado) · Distribuição de atendimento (`/app/settings/atendimento`, gerente em diante) · Fluxos de atendimento |
| "Editar limite" dentro do cartão do orçamento | No cabeçalho de Uso de IA (o mesmo diálogo); o cartão mostra "US$ X gastos este mês · limite US$ Y" e o percentual à direita; o mês do gasto ficou no `title` da frase |
| Indicadores de uso em cartões | Sem caixa, com fio em cima; filtros sem rótulo visível (o nome fica para o leitor de tela) e datas com "De"/"Até" |
| HUD do Vix sem os cartões da conta | "Seu teste" (assinatura em teste: dias restantes e fim, "Ver planos"), "O que posso pedir" (4 assuntos com perguntas ao Vix, de qualquer nicho), "Saúde do sistema", "Agentes" (com o gráfico das conversas que um agente assumiu nos 7 dias) e "Últimos pedidos ao Vix" (abre a conversa). Lidos de `GET /api/v1/assistente/painel`; cartão sem dado não aparece. Teste, saúde e agentes de gerente em diante |
| — | Saúde do sistema: o anel do protótipo "WhatsApp" virou "Canais" (conta todos os canais, não só WhatsApp). ~~o anel "Agenda" não entrou; a linha do agente mostra "Atualizado: dd/mm"~~ → resolvido na fidelidade (22/12): anel "Agenda" (tipos de agendamento ativos + contas do Google Agenda; conta com problema ou nenhum tipo ativo = aviso) e "Simulador: hoje, 14:32" (última prévia do agente, `ai_agent_runs.is_dry_run`) |
| Modo de operação em dois cartões de rádio | Seletor "Automático: responder com as regras do agente" / "Assistido: revisar antes de enviar" com "Pausar automático" à direita, como no protótipo; grava na hora (mesmo PATCH) |
| Papéis do agente em pílulas dentro de um cartão com título | Faixa de abas com fio embaixo da atual, sem cartão, como no protótipo |
| Aba "Melhorias sugeridas" no agente | "Propostas", como no protótipo; a seção dentro dela continua "Melhorias sugeridas", e no menu "Propostas" segue só o orçamento |
| Cabeçalhos de Skills, Memória, Roteadores, Credenciais, Casos, Propostas da IA, Central de avisos, Evolução e Equipe pronta com o texto antigo | Título e frase do protótipo (`CabecalhoDaPagina`); nas telas da área Agentes, "Configurar" no topo. A frase longa de Credenciais (provedores aceitos, chave nunca reaparece) saiu do cabeçalho: o protótipo só tem "Chaves das empresas de IA e de voz" |
| Abas e "Configurar" próprios da frente | Componentes da casca: `AbasDaArea` (áreas agentes e atendimento) e `BotaoConfigurarDaArea` (agentes e automações) |
| — | ~~Rodapé do HUD ("Mandar um print", "Diagnóstico completo", "Central de ajuda") não entrou~~ → resolvido na fidelidade (22/12): "Mandar um print" anexa uma imagem (escolhida ou colada com Ctrl+V) à próxima pergunta, que vai ao modelo só naquele turno e não é gravada; "Diagnóstico completo" pede ao Vix o diagnóstico da conta (as leituras de diagnóstico que ele já tem); "Central de ajuda" abre `/app/ajuda`; "Esc fecha" volta ao CRM |

### Etapa 18 — Configurações (165 funções)

**Estado: PR da branch `visual/etapa-18-configuracoes`** (base `visual/integracao`), primeira passada: título de página no tamanho do `.page__title` em todas as subtelas de Configurações (o padrão de `CabecalhoDaSubTela`, usado por elas, mais as que rendem o próprio título: Atualização, Cadências, Hotelaria, Materiais, Módulos, Organizações, Propostas e Modelos de proposta), em Equipe (e Convidar/Novo membro), em Conexões e nos hubs (`NavHub`). Financeiro deixou de pedir o título menor. O resto herda os tokens e componentes da etapa 1. Nenhuma função mudou.

#### Hub de configurações (3)

- [ ] Cards agrupados em "Sua conta" (Perfil, Segurança, Notificações, App no celular), "Sua empresa" (Equipe, Distribuição de atendimento, Automações, Tags, Recursos opcionais, Organização, Conversões, Meta Ads, Marca, Plano e cobrança, Meta de vendas) e "Dados e acesso" (LGPD, API Tokens, Trunk SIP, Servidor MCP externo, Extensões, Dados externos) — ``/app/settings`` (`app/app/settings/page.tsx`) · protótipo ``#/configuracoes``
- [ ] Cards filtrados por papel (minRole manager/admin), dono da plataforma, módulos ligados (banco_externo) e perfil de interface — ``/app/settings`` (`components/shell/NavHub.tsx`) · protótipo ``#/configuracoes``
- [ ] Aviso "Não foi possível conferir as orientações instaladas" e link "Gerenciar extensões" (hub CRM) — ``/app/settings`` (`components/shell/NavHub.tsx`) · protótipo ``#/configuracoes``

#### Perfil (6)

- [ ] Email somente leitura ("Trocar email — em breve") — ``/app/settings/profile`` (`app/app/settings/profile/_form.tsx`) · protótipo ``#/configuracoes/perfil``
- [ ] Nome completo — ``/app/settings/profile`` (`app/app/settings/profile/_form.tsx`) · protótipo ``#/configuracoes/perfil``
- [ ] Idioma (inclui "Seguir o idioma da empresa") — ``/app/settings/profile`` (`app/app/settings/profile/_form.tsx`) · protótipo ``#/configuracoes/perfil``
- [ ] Fuso horário — ``/app/settings/profile`` (`app/app/settings/profile/_form.tsx`) · protótipo ``#/configuracoes/perfil``
- [ ] Avatar URL (upload "em breve") — ``/app/settings/profile`` (`app/app/settings/profile/_form.tsx`) · protótipo ``#/configuracoes/perfil``
- [ ] Salvar perfil (toast "Perfil atualizado.") — ``/app/settings/profile`` (`app/app/settings/profile/_form.tsx`) · protótipo ``#/configuracoes/perfil``

#### Segurança (11)

- [ ] Verificação em duas etapas com selo Ativada/Desativada — ``/app/settings/security`` (`app/app/settings/security/_client.tsx`) · protótipo ``#/configuracoes/seguranca``
- [ ] Ativar MFA: Iniciar configuração, QR code, código manual, código de 6 dígitos, códigos de recuperação — ``/app/settings/security`` (`components/auth/MfaEnrollModal.tsx`) · protótipo ``#/configuracoes/seguranca``
- [ ] Desligar a verificação em duas etapas? (confirmação) — ``/app/settings/security`` (`app/app/settings/security/_client.tsx`) · protótipo ``#/configuracoes/seguranca``
- [ ] MFA obrigatória para o usuário: botão Desligar oculto com explicação — ``/app/settings/security`` (`app/app/settings/security/_client.tsx`) · protótipo ``#/configuracoes/seguranca``
- [ ] Exigir da equipe (só admin): Nível mínimo (Não exigir/admin/manager/agent/viewer) e Dias de carência + Salvar — ``/app/settings/security`` (`app/app/settings/security/_client.tsx`) · protótipo ``#/configuracoes/seguranca``
- [ ] Gerar/Regenerar códigos de recuperação — ``/app/settings/security`` (`app/app/settings/security/_client.tsx`) · protótipo ``#/configuracoes/seguranca``
- [ ] Gerar novos códigos de recuperação? (invalida atuais) — ``/app/settings/security`` (`app/app/settings/security/_client.tsx`) · protótipo ``#/configuracoes/seguranca``
- [ ] "Habilite MFA antes de gerar códigos." / mfa_required leva ao desafio de MFA / sessão expirada — ``/app/settings/security`` (`app/app/settings/security/_client.tsx`) · protótipo ``#/configuracoes/seguranca``
- [ ] Dispositivos confiáveis: lista com navegador e "Confiável até"; vazio "Nenhum dispositivo confiável." — ``/app/settings/security`` (`app/app/settings/security/_client.tsx`) · protótipo ``#/configuracoes/seguranca``
- [ ] Esquecer todos os dispositivos — ``/app/settings/security`` (`app/app/settings/security/_client.tsx`) · protótipo ``#/configuracoes/seguranca``
- [ ] Sair de todos os dispositivos (com confirmação); listagem de sessões "em breve" — ``/app/settings/security`` (`app/app/settings/security/_client.tsx`) · protótipo ``#/configuracoes/seguranca``

#### Notificações (6)

- [ ] Matriz Categoria x canal (Email desabilitado, In-app, Push): Nova mensagem, Lead atribuído a você, Lead ganho, Lead perdido, Você foi mencionado, Ligação recebida — ``/app/settings/notifications`` (`app/app/settings/notifications/_client.tsx`) · protótipo ``#/configuracoes/notificacoes``
- [ ] Permissão de push do navegador; aviso ao desligar push de mensagem; "Email ainda não está disponível." — ``/app/settings/notifications`` (`app/app/settings/notifications/_client.tsx`) · protótipo ``#/configuracoes/notificacoes``
- [ ] Sem chaves VAPID: instruções (update.sh, npx web-push generate-vapid-keys) e "Receber no celular: instalar o app" — ``/app/settings/notifications`` (`app/app/settings/notifications/page.tsx`) · protótipo ``#/configuracoes/notificacoes``
- [ ] Lembretes de tarefa: avisar perto do vencimento, antecedência, avisar no vencimento sem conclusão, receber também no WhatsApp (número) — ``/app/settings/notifications`` (`app/app/settings/notifications/_tarefas.tsx`) · protótipo ``#/configuracoes/notificacoes``
- [ ] Sons dos avisos: Ouvir, Trocar som (MP3/OGG/WAV até 1 MB), Usar o do sistema — ``/app/settings/notifications`` (`app/app/settings/notifications/_sons.tsx`) · protótipo ``#/configuracoes/notificacoes``
- [ ] O que os avisos mostram fora do app: Esconder tudo / Mostrar quem mandou (recomendado) / Mostrar quem mandou e a mensagem (só admin decide) — ``/app/settings/notifications`` (`app/app/settings/notifications/_tela-bloqueada-escolha.tsx`) · protótipo ``#/configuracoes/notificacoes``

#### App no celular (3)

- [ ] Instalar app (PWA) com instruções por plataforma (iPhone Safari, Android Chrome, navegador embutido) — ``/app/settings/aplicativo`` (`app/app/settings/aplicativo/_client.tsx`) · protótipo ``#/configuracoes/aplicativo``
- [ ] Já usando o app / instalação sem app / navegador não preparou / iOS < 16.4 — ``/app/settings/aplicativo`` (`app/app/settings/aplicativo/_client.tsx`) · protótipo ``#/configuracoes/aplicativo``
- [ ] Ligar os avisos em Notificações — ``/app/settings/aplicativo`` (`app/app/settings/aplicativo/_client.tsx`) · protótipo ``#/configuracoes/aplicativo``

#### Distribuição de atendimento (13)

- [ ] Quem recebe o cliente novo: Cada um pega o que quiser / Rodízio automático / Vai para quem tem menos conversas — ``/app/settings/atendimento`` (`app/app/settings/atendimento/_form.tsx`) · protótipo ``#/configuracoes/atendimento``
- [ ] Tentativas antes de desistir e Espera entre tentativas (segundos) — ``/app/settings/atendimento`` (`app/app/settings/atendimento/_form.tsx`) · protótipo ``#/configuracoes/atendimento``
- [ ] O que cada atendente enxerga: Todos veem tudo / Os seus mais sem dono / Só os seus / Os seus e os do seu setor — ``/app/settings/atendimento`` (`app/app/settings/atendimento/_form.tsx`) · protótipo ``#/configuracoes/atendimento``
- [ ] Devolver ao agente IA depois de X minutos sem resposta da equipe — ``/app/settings/atendimento`` (`app/app/settings/atendimento/_form.tsx`) · protótipo ``#/configuracoes/atendimento``
- [ ] Minutos de silêncio da IA depois de resposta pelo celular — ``/app/settings/atendimento`` (`app/app/settings/atendimento/_form.tsx`) · protótipo ``#/configuracoes/atendimento``
- [ ] A conversa fica com quem atendeu — ``/app/settings/atendimento`` (`app/app/settings/atendimento/_form.tsx`) · protótipo ``#/configuracoes/atendimento``
- [ ] "Há mudanças não salvas." + Salvar — ``/app/settings/atendimento`` (`app/app/settings/atendimento/_form.tsx`) · protótipo ``#/configuracoes/atendimento``
- [ ] Responsáveis por número: modo próprio por número, Atendente de destino padrão, Voltar ao padrão da organização — ``/app/settings/atendimento`` (`app/app/settings/atendimento/_channels-form.tsx`) · protótipo ``#/configuracoes/atendimento``
- [ ] "Conecte um número para escolher os responsáveis." / "Nenhum atendente ativo na equipe." — ``/app/settings/atendimento`` (`app/app/settings/atendimento/_channels-form.tsx`) · protótipo ``#/configuracoes/atendimento``
- [ ] Assinatura: Nome da IA e Assinar com o nome de cada agente + Salvar assinatura — ``/app/settings/atendimento`` (`app/app/settings/atendimento/_assinatura-form.tsx`) · protótipo ``#/configuracoes/atendimento``
- [ ] Preencher o nome que o cliente informa no atendimento (switch) — ``/app/settings/atendimento`` (`app/app/settings/atendimento/_nomeInformado.tsx`) · protótipo ``#/configuracoes/atendimento``
- [ ] Telefone informado pelo cliente entra sozinho na ficha sem número (switch, só admin) — ``/app/settings/atendimento`` (`app/app/settings/atendimento/_telefoneDeFichaVazia.tsx`) · protótipo ``#/configuracoes/atendimento``
- [ ] Quem já comprou volta pelo funil de clientes + Janela de pós-venda (dias) + Salvar janela — ``/app/settings/atendimento`` (`app/app/settings/atendimento/_clientePelaVenda.tsx`) · protótipo ``#/configuracoes/atendimento``

#### Automações (org) (1)

- [ ] Interruptor "A IA pode decidir entre as opções de uma regra" — ``/app/settings/automacoes`` (`app/app/settings/automacoes/_interruptor.tsx`) · protótipo ``#/configuracoes/automacoes``

#### Atualização do sistema (8)

- [ ] Só dono da plataforma (404 para demais) — ``/app/settings/atualizacao`` (`app/app/settings/atualizacao/page.tsx`) · protótipo ``#/configuracoes/atualizacao``
- [ ] Versão instalada, Última release oficial, Nova versão disponível, O que muda (changelog) — ``/app/settings/atualizacao`` (`app/app/settings/atualizacao/_components/UpdatePanel.tsx`) · protótipo ``#/configuracoes/atualizacao``
- [ ] Atualizar agora (aviso de ~2 min fora do ar) — ``/app/settings/atualizacao`` (`app/app/settings/atualizacao/_components/UpdatePanel.tsx`) · protótipo ``#/configuracoes/atualizacao``
- [ ] Forçar atualização — ``/app/settings/atualizacao`` (`app/app/settings/atualizacao/_components/UpdatePanel.tsx`) · protótipo ``#/configuracoes/atualizacao``
- [ ] Voltar para a versão anterior — ``/app/settings/atualizacao`` (`app/app/settings/atualizacao/_components/UpdatePanel.tsx`) · protótipo ``#/configuracoes/atualizacao``
- [ ] Pedido enviado/Atualizando/Reiniciando/Voltando, servidor sem contato, rollback automático, à frente da versão publicada, instalação personalizada, sem SMTP, não consegui checar — ``/app/settings/atualizacao`` (`app/app/settings/atualizacao/_components/UpdatePanel.tsx`) · protótipo ``#/configuracoes/atualizacao``
- [ ] Copiar comandos de servidor e Detalhes técnicos — ``/app/settings/atualizacao`` (`app/app/settings/atualizacao/_components/UpdatePanel.tsx`) · protótipo ``#/configuracoes/atualizacao``
- [ ] Histórico de atualizações (Da versão, Revisão, terminou/não deu certo) — ``/app/settings/atualizacao`` (`app/app/settings/atualizacao/_components/UpdatePanel.tsx`) · protótipo ``#/configuracoes/atualizacao``

#### Plano e cobrança (1)

- [ ] Placeholder "Em breve — Fase 2" com contato para pagamento — ``/app/settings/billing`` (`app/app/settings/billing/page.tsx`) · protótipo ``#/configuracoes/plano``

#### Canal oficial (atalho) (1)

- [ ] Redireciona para /app/connections?aba=oficial — ``/app/settings/canal-oficial`` (`app/app/settings/canal-oficial/page.tsx`) · protótipo ``#/configuracoes/canal-oficial``

#### Templates (atalho) (1)

- [ ] Redireciona para /app/connections?aba=oficial&sub=templates — ``/app/settings/templates`` (`app/app/settings/templates/page.tsx`) · protótipo ``#/configuracoes/modelos-whatsapp``

#### WhatsApp (atalho) (1)

- [ ] Redireciona para /app/connections — ``/app/settings/tenant/whatsapp`` (`app/app/settings/tenant/whatsapp/page.tsx`) · protótipo ``#/configuracoes/whatsapp``

#### API Tokens (5)

- [ ] Lista: Nome, Prefixo, Escopos, Status (Ativo/Revogado), Expira — ``/app/settings/api-tokens`` (`app/app/settings/api-tokens/_components/ApiTokensClient.tsx`) · protótipo ``#/configuracoes/api-tokens``
- [ ] Revogar token — ``/app/settings/api-tokens`` (`app/app/settings/api-tokens/_components/ApiTokensClient.tsx`) · protótipo ``#/configuracoes/api-tokens``
- [ ] Criar novo token: Nome, Escopos (MCP ler/agir, tratar como gerente, ler/editar contatos, ler/editar leads, ler/enviar mensagens, enviar em nome de atendente, ler auditoria), Expira em (dias) — ``/app/settings/api-tokens`` (`app/app/settings/api-tokens/_components/ApiTokensClient.tsx`) · protótipo ``#/configuracoes/api-tokens``
- [ ] Token criado: exibido uma vez + Copiar para clipboard — ``/app/settings/api-tokens`` (`app/app/settings/api-tokens/_components/ApiTokensClient.tsx`) · protótipo ``#/configuracoes/api-tokens``
- [ ] Carregando / "Nenhum token criado ainda." — ``/app/settings/api-tokens`` (`app/app/settings/api-tokens/_components/ApiTokensClient.tsx`) · protótipo ``#/configuracoes/api-tokens``

#### Conversões (23)

- [ ] Configuração / Histórico de envios / Diagnóstico / Links rastreáveis — ``/app/settings/conversoes`` (`app/app/settings/conversoes/page.tsx`) · protótipo ``#/configuracoes/conversoes/historico``
- [ ] Conexão Meta (CAPI): Identificador do destino, Token de acesso, Código de teste, Reportar vendas automaticamente, Salvar conexão — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_form.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Enviar vendas pelo canal da conversa (switch) — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_vendaPeloCanal.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Enviar LeadSubmitted por clique CTWA à Meta (switch) — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_leadSubmittedCausal.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Deduzir a origem do site pelo horário do clique (switch) — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_origemPorHorario.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Identidade da Meta: ID da Página e ID da conta do WhatsApp Business — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_identidadeDaMeta.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Regras Meta: o que cada etapa do funil informa (Enviar evento nesta etapa, Evento enviado, Usar o recomendado, Salvar regras) — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_regrasMeta.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Google Ads: Conectar com Google/Reconectar, Customer ID, Conta de gerente MCC, Ação de conversão da venda, Categoria, Valor do negócio, enviar telefone criptografado, Enviar conversões — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_formGoogle.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Regras Google por etapa: Enviar conversão, Nome, Ação de conversão (ID), Categoria, Canal de entrada, Usar o recomendado, Salvar regras — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_regrasGoogle.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Criar no Google (cria ação de conversão no Google Ads) — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_criarAcaoGoogle.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Endereço de captura (UTM): WhatsApp destino, Texto que a pessoa envia, ligado, Copiar endereço — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_formCapturaDeUtm.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Copiar script do site (após captura ativa) — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_scriptDoSite.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Quem chegou pelo site / Como montar o link do botão (exemplo e limite de caracteres) — ``/app/settings/conversoes`` (`app/app/settings/conversoes/page.tsx`) · protótipo ``#/configuracoes/conversoes/links``
- [ ] Conversões que não foram reportadas (Negócio, Evento, Origem, Valor, O que houve, Quando, Próximo passo) — ``/app/settings/conversoes`` (`app/app/settings/conversoes/page.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Reprocessar envio / reprocessar clique — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_reprocessar.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Histórico: Período, Status, Evento, Plataforma (Google/Meta), Buscar por negócio + Filtrar — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_historico.tsx`) · protótipo ``#/configuracoes/conversoes/historico``
- [ ] Histórico: ID do evento, Protocolo, Ação de conversão, Valor, Aconteceu em, Abrir negócio; paginação — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_historico.tsx`) · protótipo ``#/configuracoes/conversoes/historico``
- [ ] LeadSubmitted por clique CTWA (ID do evento, Primeira mensagem, Motivo) — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_historicoCliques.tsx`) · protótipo ``#/configuracoes/conversoes``
- [ ] Diagnóstico: Saúde da integração com o Google Ads — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_diagnostico.tsx`) · protótipo ``#/configuracoes/conversoes/diagnostico``
- [ ] Links rastreáveis: Nome, Cliques, Contatos, Negócios, Estado, Editar — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_linksRastreaveis.tsx`) · protótipo ``#/configuracoes/conversoes/links``
- [ ] Novo/Editar link: Nome, WhatsApp, Mensagem inicial, Onde (Site/Anúncio/Orgânico), UTM origem/meio/campanha, Link ativo, Prévia — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_linksRastreaveis.tsx`) · protótipo ``#/configuracoes/conversoes/links``
- [ ] Copiar link, Copiar script do site, Verificar instalação (URL do site), Copiar sufixo Google Ads — ``/app/settings/conversoes`` (`app/app/settings/conversoes/_linksRastreaveis.tsx`) · protótipo ``#/configuracoes/conversoes/links``
- [ ] Erros de leitura por aba; métricas indisponíveis; "Google Ads autorizado" após OAuth — ``/app/settings/conversoes`` (`app/app/settings/conversoes/page.tsx`) · protótipo ``#/configuracoes/conversoes``

#### Marca (4)

- [ ] Nome da sua empresa (menu lateral) — ``/app/settings/marca`` (`app/app/settings/marca/_form.tsx`) · protótipo ``#/configuracoes/marca``
- [ ] Cor da marca (seletor visual/hex) e cor no tema escuro, com prévia de botões claro/escuro — ``/app/settings/marca`` (`app/app/settings/marca/_form.tsx`) · protótipo ``#/configuracoes/marca``
- [ ] E-mails: Nome de exibição e Responder para — ``/app/settings/marca`` (`app/app/settings/marca/_form.tsx`) · protótipo ``#/configuracoes/marca``
- [ ] De onde vem cada coisa (Nome, Cor, Logo) e O que isto ainda não muda — ``/app/settings/marca`` (`app/app/settings/marca/_form.tsx`) · protótipo ``#/configuracoes/marca``

#### Meta Ads (2)

- [ ] Token de acesso (ads_read) e Conta padrão act_ — ``/app/settings/meta-ads`` (`app/app/settings/meta-ads/_form.tsx`) · protótipo ``#/configuracoes/meta-ads``
- [ ] Salvar / Desconectar — ``/app/settings/meta-ads`` (`app/app/settings/meta-ads/_form.tsx`) · protótipo ``#/configuracoes/meta-ads``

#### Meta de vendas (2)

- [ ] Mês e Vendas ganhas no mês + Salvar meta (regrava sem duplicar) — ``/app/settings/metas`` (`app/app/settings/metas/_form.tsx`) · protótipo ``#/configuracoes/metas``
- [ ] "Ainda não há meta para este mês." — ``/app/settings/metas`` (`app/app/settings/metas/_form.tsx`) · protótipo ``#/configuracoes/metas``

#### Recursos opcionais (2)

- [ ] Módulos desta instalação (disponível / desligado pelo servidor) — ``/app/settings/recursos`` (`app/app/settings/recursos/page.tsx`) · protótipo ``#/configuracoes/recursos``
- [ ] Da sua empresa e Em cada agente, cada linha com estado e botão Ajustar — ``/app/settings/recursos`` (`components/recursos-opcionais/LinhaDoRecurso.tsx`) · protótipo ``#/configuracoes/recursos``

#### Servidor MCP externo (4)

- [ ] Endereço do servidor MCP e Chave de acesso — ``/app/settings/servidor-mcp-externo`` (`app/app/settings/servidor-mcp-externo/_components/CadastroDoServidorMcpExterno.tsx`) · protótipo ``#/configuracoes/mcp``
- [ ] Salvar / Testar conexão / Remover — ``/app/settings/servidor-mcp-externo`` (`app/app/settings/servidor-mcp-externo/_components/CadastroDoServidorMcpExterno.tsx`) · protótipo ``#/configuracoes/mcp``
- [ ] O que o servidor oferece (lista de ferramentas) — ``/app/settings/servidor-mcp-externo`` (`app/app/settings/servidor-mcp-externo/_components/CadastroDoServidorMcpExterno.tsx`) · protótipo ``#/configuracoes/mcp``
- [ ] Só dono da plataforma (fora de suporte) — ``/app/settings/servidor-mcp-externo`` (`app/app/settings/servidor-mcp-externo/page.tsx`) · protótipo ``#/configuracoes/mcp``

#### Tags (8)

- [ ] Buscar etiquetas + paginação — ``/app/settings/tags`` (`app/app/settings/tags/page.tsx`) · protótipo ``#/configuracoes/tags``
- [ ] Etiqueta, Contatos, Leads, Conversas, Regras de agente, Ações; marca "em uso, fora do vocabulário" — ``/app/settings/tags`` (`app/app/settings/tags/_painel.tsx`) · protótipo ``#/configuracoes/tags``
- [ ] Renomear etiqueta (Novo nome) — ``/app/settings/tags`` (`app/app/settings/tags/_painel.tsx`) · protótipo ``#/configuracoes/tags``
- [ ] Juntar em outra etiqueta (Etiqueta de destino) — ``/app/settings/tags`` (`app/app/settings/tags/_painel.tsx`) · protótipo ``#/configuracoes/tags``
- [ ] Excluir etiqueta (confirma contagem por tipo) — ``/app/settings/tags`` (`app/app/settings/tags/_painel.tsx`) · protótipo ``#/configuracoes/tags``
- [ ] Cor da etiqueta (Sem cor + prévia) — ``/app/settings/tags`` (`app/app/settings/tags/_painel.tsx`) · protótipo ``#/configuracoes/tags``
- [ ] Etiquetas de contato interno e Etiquetas de contato da equipe (listas editáveis) — ``/app/settings/tags`` (`app/app/settings/tags/_tags-internas-form.tsx`) · protótipo ``#/configuracoes/tags``
- [ ] "Nenhuma etiqueta encontrada." / erro ao carregar — ``/app/settings/tags`` (`app/app/settings/tags/page.tsx`) · protótipo ``#/configuracoes/tags``

#### Organização (7)

- [ ] Nome de exibição, razão social, CNPJ, DPO email, Fuso, Idioma, Moeda, País, URL política de privacidade — ``/app/settings/tenant`` (`app/app/settings/tenant/_form.tsx`) · protótipo ``#/configuracoes/empresa``
- [ ] Retenção de mídia (dias) e Limpeza automática de mídia antiga — ``/app/settings/tenant`` (`app/app/settings/tenant/_form.tsx`) · protótipo ``#/configuracoes/empresa``
- [ ] Alíneas do art. 15.º do RGPD (finalidades, destinatários, prazo) — ``/app/settings/tenant`` (`app/app/settings/tenant/_art15.tsx`) · protótipo ``#/configuracoes/empresa``
- [ ] Menu lateral: Perfil de interface Completa/Simplificada, Personalizar áreas visíveis, Últimas compras — ``/app/settings/tenant`` (`app/app/settings/tenant/_interface.tsx`) · protótipo ``#/configuracoes/empresa``
- [ ] Inbox: Bloquear a caixa de mensagem até o atendente assumir — ``/app/settings/tenant`` (`app/app/settings/tenant/_inbox.tsx`) · protótipo ``#/configuracoes/empresa``
- [ ] Assistente: Ligar/Desligar para a empresa — ``/app/settings/tenant`` (`app/app/settings/tenant/_assistente.tsx`) · protótipo ``#/configuracoes/empresa``
- [ ] Zona de perigo: Apagar todos os dados de atendimento (digitar nome para confirmar) — ``/app/settings/tenant`` (`app/app/settings/tenant/_danger-zone.tsx`) · protótipo ``#/configuracoes/empresa``

#### Agendamentos (6)

- [ ] Lista de tipos de agendamento (rascunho/desativado, sem responsável) — ``/app/settings/tenant/agenda`` (`app/app/settings/tenant/agenda/_client.tsx`) · protótipo ``#/configuracoes/tipos-agendamento``
- [ ] Novo tipo: Nome, Categoria, Duração, Preço padrão, Quem atende, Onde acontece (Individual/Coletivo), Unidade — ``/app/settings/tenant/agenda`` (`app/app/settings/tenant/agenda/_client.tsx`) · protótipo ``#/configuracoes/tipos-agendamento``
- [ ] Editar / Configurar / Reativar tipo — ``/app/settings/tenant/agenda`` (`app/app/settings/tenant/agenda/_client.tsx`) · protótipo ``#/configuracoes/tipos-agendamento``
- [ ] Lembretes: avisar antes pelo WhatsApp, Adicionar lembrete (quanto antes, mensagem), canal, modelo aprovado fora de 24h — ``/app/settings/tenant/agenda`` (`app/app/settings/tenant/agenda/_client.tsx`) · protótipo ``#/configuracoes/tipos-agendamento``
- [ ] Regras gerais da agenda e link Contas e calendários Google — ``/app/settings/tenant/agenda`` (`app/app/settings/tenant/agenda/_client.tsx`) · protótipo ``#/configuracoes/tipos-agendamento``
- [ ] Carregando / vazio / "Não consegui carregar os tipos de agendamento." — ``/app/settings/tenant/agenda`` (`app/app/settings/tenant/agenda/_client.tsx`) · protótipo ``#/configuracoes/tipos-agendamento``

#### Financeiro (6)

- [ ] Contas: Adicionar conta (nome, tipo), Editar, Desativar — ``/app/settings/tenant/financeiro`` (`app/app/settings/tenant/financeiro/_client.tsx`) · protótipo ``#/configuracoes/financeiro``
- [ ] Formas de pagamento: Adicionar forma, Conta de destino — ``/app/settings/tenant/financeiro`` (`app/app/settings/tenant/financeiro/_client.tsx`) · protótipo ``#/configuracoes/financeiro``
- [ ] Plano de contas: Adicionar plano, Entrada ou saída — ``/app/settings/tenant/financeiro`` (`app/app/settings/tenant/financeiro/_client.tsx`) · protótipo ``#/configuracoes/financeiro``
- [ ] Comissão: regras por Pessoa/Serviço com Percentual — ``/app/settings/tenant/financeiro`` (`app/app/settings/tenant/financeiro/_comissao.tsx`) · protótipo ``#/configuracoes/financeiro``
- [ ] Lançamentos recorrentes: Nome, Valor, Entrada/Saída, Conta, Dia do mês — ``/app/settings/tenant/financeiro`` (`app/app/settings/tenant/financeiro/_recorrencias.tsx`) · protótipo ``#/configuracoes/financeiro``
- [ ] Vazios: Nenhuma conta/forma/plano/regra/recorrente — ``/app/settings/tenant/financeiro`` (`app/app/settings/tenant/financeiro/_client.tsx`) · protótipo ``#/configuracoes/financeiro``

#### Funis (21)

- [ ] Etapas deste funil: renomear, criar ("Acrescentar etapa ao fim") — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_stages.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Reordenar etapas: Mover uma coluna para frente/para trás — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_stages.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Papel da etapa: de fechamento (ganho) / de perda (exclusivo) — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_stages.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Chance de fechamento (0-100) com sugestão calibrada "Usar {chance}%?" — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_stages.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Janela de esfriando (horas/dias) — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_stages.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Avisar a equipe na Central quando um negócio entrar na etapa — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_stages.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Arquivar etapa: Para onde vão os negócios (Mover os negócios e arquivar) — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_stages.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Fluxos de follow-up armados nesta etapa — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_stages.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Para onde o card vai em cada passo (mapeamento do assistente, "Não mover o card") — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_mapping.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Vocabulário: como o funil chama o Negócio/Contato — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_client.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Motivos de ganho e de perda; Exigir motivo de ganho — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_client.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Etapa de entrada das conversas do Inbox — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_client.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Reabrir negócio perdido quando o contato volta (dias) / encerrado volta abre negócio novo — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_client.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Esconder do quadro encerrados há mais de N dias — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_client.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Abrir comanda ao ganhar um negócio neste funil — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_client.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Campos do lead: Adicionar campo (rótulo, chave, tipo, escopo, opções, várias escolhas, valor novo), arrastar para reordenar, remover — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_client.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Exigir em Ganho/Perdido e Mostrar só quando (condições todas/qualquer) — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_client.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Importar opções (CSV) / Exportar CSV / Buscar opções do campo — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_client.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Atalhos do card (até 6: rótulo, ícone, endereço tel/http com marcadores) — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_atalhos-do-card.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Salvar vocabulário e campos — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_client.tsx`) · protótipo ``#/configuracoes/etapas``
- [ ] Sem funil ("Crie o primeiro na tela Funis"), carregando etapas, erro, sem permissão — ``/app/settings/tenant/pipelines`` (`app/app/settings/tenant/pipelines/_client.tsx`) · protótipo ``#/configuracoes/etapas``

#### Trunk SIP (2)

- [ ] Provedor SIP, Host, Porta, Usuário, Senha, From-domain, IP público, Ativo — ``/app/settings/voip-trunk`` (`app/app/settings/voip-trunk/_client.tsx`) · protótipo ``#/configuracoes/voip``
- [ ] Salvar e copiar bloco para asterisk/pjsip.conf — ``/app/settings/voip-trunk`` (`app/app/settings/voip-trunk/_client.tsx`) · protótipo ``#/configuracoes/voip``

#### Equipe (16)

- [ ] Membros / Atendimento / Setores — ``/app/team`` (`app/app/team/page.tsx`) · protótipo ``#/equipe/atendimento``
- [ ] Convidar membros — ``/app/team`` (`app/app/team/page.tsx`) · protótipo ``#/equipe``
- [ ] Membros: Membro, Papel, Interface, Status, Última atividade, Ações — ``/app/team`` (`app/app/team/_components/TeamMembersClient.tsx`) · protótipo ``#/equipe``
- [ ] Trocar papel e interface (Completa/Simplificada/Personalizada) do membro — ``/app/team`` (`app/app/team/_components/TeamMembersClient.tsx`) · protótipo ``#/equipe``
- [ ] Revogar acesso (confirmação) / Devolver acesso — ``/app/team`` (`app/app/team/_components/TeamMembersClient.tsx`) · protótipo ``#/equipe``
- [ ] Convites: E-mail, Papel, Interface, Status, E-mail enviado, Convidado por, Enviado em, Expira em — ``/app/team`` (`app/app/team/_components/TeamInvitesClient.tsx`) · protótipo ``#/equipe``
- [ ] Convite: Copiar link, Reenviar, Revogar — ``/app/team`` (`app/app/team/_components/TeamInvitesClient.tsx`) · protótipo ``#/equipe``
- [ ] Modo de roteamento da org (modo, tentativas máx., backoff) — ``/app/team`` (`app/app/team/_components/AttendantsClient.tsx`) · protótipo ``#/equipe``
- [ ] Filtrar atendentes por setor — ``/app/team`` (`app/app/team/_components/AttendantsClient.tsx`) · protótipo ``#/equipe``
- [ ] Atendentes: Atendente, Setor, Status (Disponível/De plantão/Fora do horário/Desligado, sinal de tela), Capacidade, Carga, Horário — ``/app/team`` (`app/app/team/_components/AttendantsClient.tsx`) · protótipo ``#/equipe/setores``
- [ ] Horário do atendente: janelas por dia, fuso, copiar para dias úteis, publicar — ``/app/team`` (`app/app/team/_components/AttendantsClient.tsx`) · protótipo ``#/equipe``
- [ ] Editar capacidade e setores do atendente — ``/app/team`` (`app/app/team/_components/AttendantsClient.tsx`) · protótipo ``#/equipe``
- [ ] Novo/Editar setor: Nome, Descrição, Cor — ``/app/team`` (`app/app/team/_components/SectorsClient.tsx`) · protótipo ``#/equipe``
- [ ] Setor: Adicionar/Remover pessoa, Apagar setor — ``/app/team`` (`app/app/team/_components/SectorsClient.tsx`) · protótipo ``#/equipe/setores``
- [ ] Horário do setor: janelas, fuso, copiar dias úteis — ``/app/team`` (`app/app/team/_components/HorarioDoSetor.tsx`) · protótipo ``#/equipe``
- [ ] Vazios: nenhum membro/convite/atendente/setor; erros de carga — ``/app/team`` (`app/app/team/_components/SectorsClient.tsx`) · protótipo ``#/equipe``

#### Convidar membros (2)

- [ ] Emails (até 20, um por linha) e Papel — ``/app/team/invite`` (`app/app/team/invite/_components/InviteForm.tsx`) · protótipo ``#/equipe``
- [ ] Enviar convites + resultado Enviados/Falhas (link copiável sem Resend) — ``/app/team/invite`` (`app/app/team/invite/_components/InviteForm.tsx`) · protótipo ``#/equipe``

#### Desvios da 2ª passada (etapa 18)

- **Distribuição de atendimento** (`#/atendimento/distribuicao`, 2ª rodada): cartões na largura toda, títulos no tamanho do protótipo e a opção marcada com a borda escura e o fundo elevado. As legendas "Modo" e "Visão" em volta das opções e o "s" ao lado do campo de espera não foram criados (o rótulo "Espera entre tentativas (segundos)" já diz a unidade). A descrição embaixo de cada opção continua.

Feito: o índice `/app/settings` virou um cartão por grupo com a lista das telas (`#/configuracoes`), e toda subtela ganhou a moldura do protótipo (`#/configuracoes/<seção>`): "Configurações" com o nome da empresa, "Todas as configurações" à direita e o menu das seções à esquerda, com a atual marcada. No celular a moldura some e fica o caminho de volta, como no protótipo. Código em `app/app/settings/layout.tsx` e `components/settings/`.

- ~~**A lista é a do registro, não a do protótipo.** O protótipo (rodada 4) tirou de Configurações o que foi para o "Configurar" de cada área (Etapas, Tipos de agendamento, Propostas, Meta Ads, Trunk SIP etc.). Essa mudança de lugar é a etapa de navegação, fora desta passada; até lá essas telas continuam no grupo Empresa, depois das que o protótipo lista, na ordem dele.~~ → resolvido na fidelidade
- ~~**Nomes dos grupos:** "Sua conta" aparece como "Você" e "Sua empresa" como "Empresa" (mapeados na tela; o registro e os testes do menu seguem com os nomes antigos). "Dados e acesso" e "Ajuda" ficam com o nome de hoje: o protótipo só tem "Acesso por sistemas" (API Tokens e Servidor MCP), e LGPD, Ouvidoria, Trunk SIP e Dados externos não cabem nesse nome.~~ → resolvido na fidelidade
- **"Perfil" aparece como "Meu perfil"**, o texto do protótipo, só em Configurações.
- ~~**Busca "Buscar uma configuração…" não entrou:** o app não tem esse filtro (seria função nova); o Ctrl K acha qualquer tela de Configurações pelo nome.~~ → resolvido na fidelidade
- ~~**"Atualização do sistema" não está no menu:** no app ela não tem porta em Configurações: é do administrador da instalação, fica desligada por padrão (`ATUALIZACAO_PELA_TELA`) e se chega a ela pelo rodapé de versão do menu e pela Ajuda. Pôr a porta é decisão de navegação, não de visual.~~ → resolvido na fidelidade
- **Organizações clientes** saiu do cartão solto acima do índice e entrou no fim do grupo Empresa, como no protótipo. Continua só para a agência com o módulo ligado.
- ~~**As descrições das telas** (frase embaixo de cada cartão do hub antigo) viraram dica ao passar o mouse; o protótipo mostra só o nome.~~ → resolvido na fidelidade
- **Telas de outro grupo que moram em `/app/settings`** (ex.: Etapas do funil, do grupo CRM) também ganham a moldura, mas nenhum item do menu fica marcado nelas.

### Etapa 19 — Canais (43 funções)

**Estado: PR da branch `visual/etapa-17-19-vix-canais`** (base `visual/integracao`), primeira passada: título de Webhooks no tamanho do `.page__title` (o de Conexões entrou na etapa 18). O resto herda os tokens e componentes da etapa 1. Nenhuma função mudou.

#### Conexões (2)

- [ ] Números por QR / API Oficial (Meta) / Templates da Meta (Modelos) / Facebook-Instagram / Chamada de voz / Telefone — ``/app/connections`` (`components/connections/ConexoesShell.tsx`) · protótipo ``#/conexoes/social``
- [ ] Só admin; bloco do guia de onboarding — ``/app/connections`` (`app/app/connections/page.tsx`) · protótipo ``#/conexoes``

#### Números por QR (17)

- [ ] Conectar novo WhatsApp — ``/app/connections`` (`components/connections/ConnectionsClient.tsx`) · protótipo ``#/conexoes``
- [ ] Pareamento: QR Code ou Conectar por código (telefone com DDI), gerar novo QR/código, expiração — ``/app/connections`` (`components/connections/PairingOptions.tsx`) · protótipo ``#/conexoes/telefone``
- [ ] Lista de números com ponto de saúde (Verificado/Ainda não verificado) e status Pausado — ``/app/connections`` (`components/connections/ConnectionHealthDot.tsx`) · protótipo ``#/conexoes``
- [ ] Atualizar saúde — ``/app/connections`` (`components/connections/ConnectionsClient.tsx`) · protótipo ``#/conexoes``
- [ ] Pausar/Retomar número; Pausar todas/Retomar todas — ``/app/connections`` (`components/connections/ConnectionsClient.tsx`) · protótipo ``#/conexoes``
- [ ] Reconectar — ``/app/connections`` (`components/connections/ConnectionsClient.tsx`) · protótipo ``#/conexoes``
- [ ] Excluir/remover canal (verifica vínculos, arquiva se houver registros) — ``/app/connections`` (`components/connections/ConnectionsClient.tsx`) · protótipo ``#/conexoes``
- [ ] Renomear conexão: Nome interno — ``/app/connections`` (`components/connections/RenomearConexao.tsx`) · protótipo ``#/conexoes``
- [ ] Proteção de envio (anti-ban): ritmo entre envios, variação, teto diário, aquecimento automático, janela de disparo, dias, fuso, atraso humano, janela de resposta — ``/app/connections`` (`components/connections/AntiBanSheet.tsx`) · protótipo ``#/conexoes``
- [ ] Grupos: buscar, Permitir que a IA responda no grupo, Ligar/Desligar todos, Atualizar lista — ``/app/connections`` (`components/connections/GruposSheet.tsx`) · protótipo ``#/conexoes``
- [ ] Agendar pausa (janela de manutenção): início, fim, escopo (todas/uma), lista de janelas, Cancelar janela — ``/app/connections`` (`components/connections/AgendaDePausa.tsx`) · protótipo ``#/conexoes``
- [ ] Acesso da IA: pausada / modo de teste com números autorizados / aberta ao público (confirmação) — ``/app/connections`` (`components/connections/ChannelAiAccess.tsx`) · protótipo ``#/conexoes``
- [ ] Histórico: Trazer conversas antigas (período 30-365 dias, Só contatos do CRM, Ver prévia, Importar, progresso) — ``/app/connections`` (`components/connections/ChannelHistorico.tsx`) · protótipo ``#/conexoes``
- [ ] Guardar o histórico anterior à vinculação (acervo) — ``/app/connections`` (`components/connections/ChannelAcervo.tsx`) · protótipo ``#/conexoes``
- [ ] Configurar responsáveis por número — ``/app/connections`` (`components/connections/ConnectionsClient.tsx`) · protótipo ``#/conexoes``
- [ ] Detalhes para suporte + Copiar detalhes — ``/app/connections`` (`components/connections/ConnectionsClient.tsx`) · protótipo ``#/conexoes``
- [ ] Serviço WhatsApp não configurado, banco atrasado, vazio "Nenhum número conectado ainda", erro de carga — ``/app/connections`` (`components/connections/ConnectionsClient.tsx`) · protótipo ``#/conexoes``

#### API Oficial (4)

- [ ] Conectar canal oficial: ID do número, ID da conta WABA, Token de acesso — ``/app/connections?aba=oficial`` (`components/connections/CanalOficialClient.tsx`) · protótipo ``#/conexoes/oficial``
- [ ] Validar e conectar / Trocar credencial / Tentar de novo — ``/app/connections?aba=oficial`` (`components/connections/CanalOficialClient.tsx`) · protótipo ``#/conexoes/oficial``
- [ ] Cole isto no painel da Meta: URL de callback, Token de verificação, Campos a assinar (copiar) — ``/app/connections?aba=oficial`` (`components/connections/CanalOficialClient.tsx`) · protótipo ``#/conexoes/oficial``
- [ ] Webhook pendente / registrado / sem credencial — ``/app/connections?aba=oficial`` (`components/connections/CanalOficialClient.tsx`) · protótipo ``#/conexoes/oficial``

#### Canal parceiro (3)

- [ ] Conectar o WhatsApp com um clique (número novo ou já no app Business) / Reconectar — ``/app/connections?aba=oficial`` (`components/connections/CanalParceiroClient.tsx`) · protótipo ``#/conexoes/oficial``
- [ ] Usar a minha chave: Chave de API e id da conta — ``/app/connections?aba=oficial`` (`components/connections/CanalParceiroClient.tsx`) · protótipo ``#/conexoes/oficial``
- [ ] Webhook: URL e Segredo (mostrado uma vez); qualidade do número — ``/app/connections?aba=oficial`` (`components/connections/CanalParceiroClient.tsx`) · protótipo ``#/conexoes/oficial``

#### Canal Graph parceiro (1)

- [ ] Token de acesso e Segredo de assinatura; Receber as respostas — ``/app/connections?aba=oficial`` (`components/connections/CanalGraphParceiroClient.tsx`) · protótipo ``#/conexoes/oficial``

#### Para integrar (1)

- [ ] Copiar dados e Onde obter o token — ``/app/connections`` (`components/connections/ParaIntegrar.tsx`) · protótipo ``#/conexoes``

#### Templates da Meta (6)

- [ ] Sincronizar com a Meta — ``/app/connections?aba=oficial&sub=templates`` (`components/connections/TemplatesClient.tsx`) · protótipo ``#/conexoes/modelos``
- [ ] Lista de templates com status (Recusado), parâmetros, Espelho da conta — ``/app/connections?aba=oficial&sub=templates`` (`components/connections/TemplatesClient.tsx`) · protótipo ``#/conexoes/modelos``
- [ ] Criar/Editar modelo: Nome, Idioma, Categoria, Cabeçalho texto/imagem, Conteúdo, exemplos, Rodapé, Botões, prévia — ``/app/connections?aba=oficial&sub=templates`` (`components/connections/FormularioDaDefinicao.tsx`) · protótipo ``#/conexoes/modelos``
- [ ] Salvar/Remover link de mídia do modelo — ``/app/connections?aba=oficial&sub=templates`` (`components/connections/TemplatesClient.tsx`) · protótipo ``#/conexoes/modelos``
- [ ] Apagar o modelo (alerta se em uso) — ``/app/connections?aba=oficial&sub=templates`` (`components/connections/DialogoDeApagarModelo.tsx`) · protótipo ``#/conexoes/modelos``
- [ ] Canal oficial não conectado / Nenhum template ainda — ``/app/connections?aba=oficial&sub=templates`` (`components/connections/TemplatesClient.tsx`) · protótipo ``#/conexoes/modelos``

#### Templates parceiro (1)

- [ ] Sincronizar, Criar, Editar, Apagar modelos do provedor parceiro — ``/app/connections?aba=oficial&sub=templates`` (`components/connections/TemplatesParceiroClient.tsx`) · protótipo ``#/conexoes/modelos``

#### Facebook / Instagram (3)

- [ ] Conectar Instagram / Facebook (escolher página), Reconectar, Desconectar — ``/app/connections`` (`components/connections/ConexaoDiretaMeta.tsx`) · protótipo ``#/conexoes/social``
- [ ] Receber mensagens de (canal), Pausar/Retomar, Modo dos comentários, Reautorizar para comentários — ``/app/connections`` (`components/connections/ConexaoDiretaMeta.tsx`) · protótipo ``#/conexoes/social``
- [ ] Abrir atendimento / Ver comentários — ``/app/connections`` (`components/connections/ConexaoDiretaMeta.tsx`) · protótipo ``#/conexoes/social``

#### Redes sociais (parceiro) (1)

- [ ] Vincular provedor, Buscar perfis, Autorizar conta, Desvincular perfil, Receber/Remover do atendimento, Ressincronizar webhook, Excluir canal órfão — ``/app/connections`` (`components/connections/RedesSociaisClient.tsx`) · protótipo ``#/conexoes/social``

#### Chamada de voz (2)

- [ ] Parear chamada de voz por QR — ``/app/connections`` (`components/connections/CanalVozClient.tsx`) · protótipo ``#/conexoes/voz``
- [ ] Não configurado / desligado na empresa / Pareado — ``/app/connections`` (`components/connections/CanalVozClient.tsx`) · protótipo ``#/conexoes/voz``

#### Telefone (2)

- [ ] Novo número: E.164, Rótulo, Agente de voz, Modo de atendimento, Ativo — ``/app/connections`` (`components/connections/TelefoniaClient.tsx`) · protótipo ``#/conexoes/telefone``
- [ ] "Nenhum número cadastrado ainda." / sem agente de voz publicado — ``/app/connections`` (`components/connections/TelefoniaClient.tsx`) · protótipo ``#/conexoes/telefone``

#### Desvios da 2ª passada (frente operação, 21/12/2026)

- ~~**Conexões:** a ordem virou a do protótipo (cabeçalho, roteiro guiado, abas). O botão "Adicionar canal" do cabeçalho não entrou: o app não tem esse fluxo (a criação mora em cada aba). O protótipo leva boa parte do conteúdo dos cartões a um menu "⋯" e a painéis; isso fica para uma próxima passada (ver o item dos cartões abaixo).~~ → resolvido na fidelidade
- ~~**Cartões de número:** o topo virou o do `.kitem` (ícone do WhatsApp num quadrado, nome em fonte de título, telefone embaixo), e "Verificado …" virou etiqueta. Todo o resto do cartão segue à vista, como antes.~~ → resolvido na fidelidade


### Etapa 20 — Automação (24 funções)

**Estado: mesma branch da etapa 19**, primeira passada: título de Cadências no tamanho do `.page__title`. Nenhuma função mudou.

#### Webhooks (1)

- [ ] Receber dados / Automações / Leads recebidos / Atividade — ``/app/webhooks`` (`app/app/webhooks/_components/WebhooksClient.tsx`) · protótipo ``#/webhooks/automacoes``

#### Receber dados (9)

- [ ] Lista de fontes (Ativa/Pausada, último recebimento); onboarding em 3 passos — ``/app/webhooks`` (`app/app/webhooks/_components/SourcesTab.tsx`) · protótipo ``#/webhooks``
- [ ] Nova fonte de captação: Nome, Funil, Estágio de entrada, URL de obrigado — ``/app/webhooks`` (`app/app/webhooks/_components/CreateSourceDialog.tsx`) · protótipo ``#/webhooks``
- [ ] Fonte: copiar endereço, copiar formulário HTML, Enviar lead de teste — ``/app/webhooks`` (`app/app/webhooks/_components/SourceDetail.tsx`) · protótipo ``#/webhooks``
- [ ] Fonte: Editar nome, Ativar/Pausar, Excluir — ``/app/webhooks`` (`app/app/webhooks/_components/SourceDetail.tsx`) · protótipo ``#/webhooks``
- [ ] Reaproveitar o card aberto do contato / Autorizar IA para leads deste formulário — ``/app/webhooks`` (`app/app/webhooks/_components/SourceDetail.tsx`) · protótipo ``#/webhooks``
- [ ] Assinatura (HMAC): Gerar, Trocar, Remover segredo — ``/app/webhooks`` (`app/app/webhooks/_components/SourceDetail.tsx`) · protótipo ``#/webhooks``
- [ ] Personalizar perguntas do formulário (até 20: pergunta, chave, tipo, opções, obrigatória) — ``/app/webhooks`` (`app/app/webhooks/_components/WebhookFormFieldsEditor.tsx`) · protótipo ``#/webhooks``
- [ ] Como conectar no seu caso (WordPress, Elementor, JetFormBuilder, Zapier/n8n, próprio) — ``/app/webhooks`` (`app/app/webhooks/_components/SourceDetail.tsx`) · protótipo ``#/webhooks``
- [ ] Últimos recebimentos + Cadastrar como campo do lead — ``/app/webhooks`` (`app/app/webhooks/_components/CadastrarCampo.tsx`) · protótipo ``#/webhooks``

#### Automações (5)

- [ ] Lista de automações (Ativa/Pausada, nº ações) — ``/app/webhooks`` (`app/app/webhooks/_components/RulesTab.tsx`) · protótipo ``#/webhooks/automacoes``
- [ ] Nova automação / Montar no designer / Abrir no designer / Editar / Ligar-Pausar / Excluir — ``/app/webhooks`` (`app/app/webhooks/_components/RulesTab.tsx`) · protótipo ``#/webhooks/automacoes``
- [ ] Editor em lista: Nome, QUANDO (gatilho), SE (condições todas/qualquer), ENTÃO (ações ordenáveis), uma vez por contato — ``/app/webhooks`` (`app/app/webhooks/_components/RuleEditor.tsx`) · protótipo ``#/webhooks/automacoes``
- [ ] Gatilhos: contato novo, mudança de etapa, ganho/perdido, reaberto, responsável, mensagem, não entregue, tag, horário, aniversário, data do funil, silêncio, parado na etapa, nota, tarefa, documento, comentário Instagram — ``/app/webhooks`` (`app/app/webhooks/_components/labels.ts`) · protótipo ``#/webhooks/automacoes``
- [ ] Ações: criar/mover lead, WhatsApp, e-mail, mensagem IA, tag, atribuir/rodízio, webhook externo, fluxo, tarefa, plano de tarefas, gravar data, mensagem para equipe, setor — ``/app/webhooks`` (`app/app/webhooks/_components/ActionConfigForm.tsx`) · protótipo ``#/webhooks/automacoes``

#### Leads recebidos (3)

- [ ] Busca (nome, telefone, e-mail), Fonte, Resultado, De/Até — ``/app/webhooks`` (`app/app/webhooks/_components/CapturasTab.tsx`) · protótipo ``#/webhooks/leads``
- [ ] Quando, Quem, Contato, Fonte, Origem, Resultado + Carregar mais — ``/app/webhooks`` (`app/app/webhooks/_components/CapturasTab.tsx`) · protótipo ``#/webhooks/leads``
- [ ] Detalhe da captação: dados, origem, IP, navegador, campos extras, Ver o lead no funil — ``/app/webhooks`` (`app/app/webhooks/_components/CapturaDetail.tsx`) · protótipo ``#/webhooks/leads``

#### Atividade (1)

- [ ] Execuções (Sucesso/Parcial/Falhou/Aguardando), detalhe técnico, Reenviar, Atualizar — ``/app/webhooks`` (`app/app/webhooks/_components/ActivityTab.tsx`) · protótipo ``#/webhooks/atividade``

#### Designer de automação (5)

- [ ] Canvas com caixas Gatilho, Condições, Ações e ligações; Organizar; Adicionar caixa — ``/app/webhooks/automacoes/[id]`` (`app/app/webhooks/automacoes/[id]/_components/CanvasDaAutomacao.tsx`) · protótipo ``#/webhooks/designer``
- [ ] Paleta (Filtro, Ações) clique ou arraste — ``/app/webhooks/automacoes/[id]`` (`app/app/webhooks/automacoes/[id]/_components/PaletaDaAutomacao.tsx`) · protótipo ``#/webhooks/designer``
- [ ] Painel da caixa: gatilho, condições (até 10), instrução para IA, Editar pelo formulário — ``/app/webhooks/automacoes/[id]`` (`app/app/webhooks/automacoes/[id]/_components/PainelDaCaixa.tsx`) · protótipo ``#/webhooks/designer``
- [ ] Salvar alterações, Ligar/Pausar, Excluir caixa/ligação, Voltar para as automações — ``/app/webhooks/automacoes/[id]`` (`app/app/webhooks/automacoes/[id]/_components/CanvasDaAutomacao.tsx`) · protótipo ``#/webhooks/designer``
- [ ] Alterações não salvas, erros por caixa, automação inexistente — ``/app/webhooks/automacoes/[id]`` (`app/app/webhooks/automacoes/[id]/_components/DesignerDeAutomacao.tsx`) · protótipo ``#/webhooks/designer``

#### Desvios da 2ª passada (frente operação, 21/12/2026)

- ~~**Webhooks › Automações:** a grade de cartões virou a tabela do protótipo (Automação · Quando · Estado · Ações), com interruptor, "Abrir no designer", "Editar automação" e "Excluir automação" na linha. O selo de quem mexeu por último fica embaixo do nome (o protótipo não tem lugar para ele). No celular, a linha empilha.~~ → resolvido na fidelidade
- ~~**Webhooks › Receber dados:** fontes em `.kitem` (ícone de link, nome, último recebimento, estado e selo de autoria no rodapé). O vazio virou cartão alinhado à esquerda.~~ → resolvido na fidelidade
- ~~**Cadências (lista):** grade de `.kitem`, com estado e segmento como etiquetas, "Editada em" no rodapé e "Excluir cadência" no menu "⋯" ("Ações de <nome>"). O construtor (canvas) não foi mexido.~~ → resolvido na fidelidade
- **Leads recebidos e Atividade:** já seguem a ordem do protótipo (filtros em cartão e tabela; linha do tempo). Nada mudou.
- **Designer de automação:** não mexido, porque exigiria reescrever o canvas.


### Etapa 21 — Privacidade (13 funções)

**Estado: mesma branch da etapa 19**, primeira passada: títulos de Pedidos LGPD, Ouvidoria (lista e detalhe) e Auditoria no tamanho do `.page__title`. Nenhuma função mudou.

#### Solicitações LGPD (3)

- [ ] Status, Tipo, SLA + Limpar filtros — ``/app/lgpd/requests`` (`app/app/lgpd/requests/RequestsTable.tsx`) · protótipo ``#/lgpd``
- [ ] Sujeito, Tipo, Status, Recebido, Vence, SLA, Ver; paginação — ``/app/lgpd/requests`` (`app/app/lgpd/requests/RequestsTable.tsx`) · protótipo ``#/lgpd``
- [ ] Banner SLA vencido/crítico; vazio; erro com Tentar novamente — ``/app/lgpd/requests`` (`app/app/lgpd/requests/SlaBanner.tsx`) · protótipo ``#/lgpd``

#### Solicitação LGPD (6)

- [ ] Detalhes: tipo, status, escopo, origem, IDs, tentativas, datas — ``/app/lgpd/requests/[id]`` (`app/app/lgpd/requests/[id]/_client.tsx`) · protótipo ``#/lgpd/418``
- [ ] Linha do tempo SLA (Recebido a Entrega) — ``/app/lgpd/requests/[id]`` (`app/app/lgpd/requests/[id]/SlaTimeline.tsx`) · protótipo ``#/lgpd/418``
- [ ] Pré-visualizar dados do titular (expandir amostra) — ``/app/lgpd/requests/[id]`` (`app/app/lgpd/requests/[id]/PreviewPanel.tsx`) · protótipo ``#/lgpd/418``
- [ ] Aprovar exportação/anonimização: Justificativa (mín. 10) — ``/app/lgpd/requests/[id]`` (`app/app/lgpd/requests/[id]/ApproveButton.tsx`) · protótipo ``#/lgpd/418``
- [ ] Baixar PDF / Baixar data.json (72h) — ``/app/lgpd/requests/[id]`` (`app/app/lgpd/requests/[id]/_client.tsx`) · protótipo ``#/lgpd/418``
- [ ] Trilha de auditoria — ``/app/lgpd/requests/[id]`` (`app/app/lgpd/requests/[id]/AuditTrail.tsx`) · protótipo ``#/lgpd/418``

#### Auditoria (4)

- [ ] De, Até, Ação contém, Tipo de recurso — ``/app/audit`` (`app/app/audit/_client.tsx`) · protótipo ``#/auditoria``
- [ ] Quando, Ator, Ação, Recurso, ID da requisição, Detalhes — ``/app/audit`` (`app/app/audit/_client.tsx`) · protótipo ``#/auditoria``
- [ ] Exportar CSV / Carregar mais — ``/app/audit`` (`app/app/audit/_client.tsx`) · protótipo ``#/auditoria``
- [ ] "Nenhum log no período." / carregando — ``/app/audit`` (`app/app/audit/_client.tsx`) · protótipo ``#/auditoria``

### Etapa 22 — Análise (11 funções)

**Estado: mesma branch da etapa 19**, primeira passada: títulos de Análise de conversas, Análise de leads e Métricas no tamanho do `.page__title`. Nenhuma função mudou.

#### Hub Análise (1)

- [ ] Cards "Os números do período" e "O histórico que se consulta" — ``/app/analise`` (`app/app/analise/page.tsx`) · protótipo ``#/analise``

#### Desempenho (10)

- [ ] Atendente (Todos os atendentes) — ``/app/metrics`` (`app/app/metrics/_components/MetricsClient.tsx`) · protótipo ``#/desempenho``
- [ ] Sua performance / Performance por atendente (conversas, 1ª resposta, ganhos, perdidos) — ``/app/metrics`` (`app/app/metrics/_components/MetricsClient.tsx`) · protótipo ``#/desempenho``
- [ ] Funil por etapa — ``/app/metrics`` (`app/app/metrics/_components/MetricsClient.tsx`) · protótipo ``#/desempenho``
- [ ] Atrito com ajuste de horas de silêncio (1-2160) + Salvar — ``/app/metrics`` (`app/app/metrics/_components/AtritoPanel.tsx`) · protótipo ``#/desempenho``
- [ ] Por canal (conversas, 1ª resposta, sem resposta) — ``/app/metrics`` (`app/app/metrics/_components/CanaisPanel.tsx`) · protótipo ``#/desempenho``
- [ ] Meta do mês (empresa/funil, faltam, recorrência) + Definir a meta — ``/app/metrics`` (`app/app/metrics/_components/MetaDoMesPanel.tsx`) · protótipo ``#/desempenho``
- [ ] Perdas por motivo/categoria/etapa e moeda — ``/app/metrics`` (`app/app/metrics/_components/PerdasPanel.tsx`) · protótipo ``#/desempenho``
- [ ] Previsão bruto/ponderado por mês — ``/app/metrics`` (`app/app/metrics/_components/PrevisaoPanel.tsx`) · protótipo ``#/desempenho``
- [ ] Ganhos por período: Granularidade Dia/Semana/Mês — ``/app/metrics`` (`app/app/metrics/_components/SeriePanel.tsx`) · protótipo ``#/desempenho``
- [ ] Carregando, erro com Tentar de novo, sem atividade, leitura parcial — ``/app/metrics`` (`app/app/metrics/_components/MetricsClient.tsx`) · protótipo ``#/desempenho``

### Etapa 23 — Ajuda (5 funções)

**Estado: mesma branch da etapa 19**, primeira passada: títulos de Ajuda e do Treinamento (nicho e módulo) no tamanho do `.page__title`. Nenhuma função mudou. Na mesma branch, fora das etapas numeradas: Lista de espera da Agenda, Hotelaria (painel, hotéis, novo, detalhe), Serviços, Vendas, Operação e relatórios, Amigo e o detalhe de Integração de dados. A tela de erro (`SegmentError`) fica com o título menor porque mora dentro de um cartão (etapa 29).

#### Ajuda (1)

- [ ] Card Guia de uso + blocos Começar a usar, Agente de IA, Sua empresa, Para quem instala (filtrados pelo menu) — ``/app/ajuda`` (`app/app/ajuda/_client.tsx`) · protótipo ``#/ajuda``

#### Guia de uso (2)

- [ ] Buscar no guia de uso + Limpar busca — ``/app/ajuda/treinamento`` (`app/app/ajuda/treinamento/_componentes/Inicio.tsx`) · protótipo ``#/ajuda/treinamento``
- [ ] Lateral: Início e busca, Módulos, Histórias por nicho — ``/app/ajuda/treinamento`` (`app/app/ajuda/treinamento/_componentes/Casca.tsx`) · protótipo ``#/ajuda/treinamento``

#### Módulo do guia (1)

- [ ] Lições com passos e dicas; aviso fora do menu — ``/app/ajuda/treinamento/[modulo]`` (`app/app/ajuda/treinamento/_componentes/Modulo.tsx`) · protótipo ``#/ajuda/treinamento/comecar``

#### História por nicho (1)

- [ ] Contexto, operação, ganho, resultado, Para montar isso no seu CRM — ``/app/ajuda/treinamento/historias/[nicho]`` (`app/app/ajuda/treinamento/_componentes/Nicho.tsx`) · protótipo ``#/ajuda/treinamento/historias/moveis``

### Etapa 24 — Casca (18 funções)

#### Sidebar (4)

> Feito na etapa 1 (fundação); conferir de novo ao fim de cada etapa.

- [ ] Grupos recolhíveis e Ver tudo em hub — ``/app/*`` (`components/shell/Sidebar.tsx`) · protótipo ``#/estados``
- [ ] Recolher/Expandir sidebar — ``/app/*`` (`components/shell/Sidebar.tsx`) · protótipo ``#/estados``
- [ ] Contadores de fila, casos e tarefas — ``/app/*`` (`components/shell/ContadorDaFila.tsx`) · protótipo ``#/estados``
- [ ] Rodapé de versão (Nova versão disponível, Personalizada) — ``/app/*`` (`components/shell/VersionFooter.tsx`) · protótipo ``#/estados``

#### Navegação celular (1)

> Feito na etapa 1 (fundação); conferir de novo ao fim de cada etapa.

- [ ] Drawer e Barra inferior com Mais — ``/app/*`` (`components/shell/BarraInferior.tsx`) · protótipo ``#/estados``

#### Topbar (6)

> Feito na etapa 1 (fundação); conferir de novo ao fim de cada etapa.

- [ ] Seletor de organização e Gerenciar organizações — ``/app/*`` (`components/shell/TenantSwitcher.tsx`) · protótipo ``#/estados``
- [ ] Busca e paleta de telas (⌘K) — ``/app/*`` (`components/shell/PaletaDeDestinos.tsx`) · protótipo ``#/estados``
- [ ] Perguntar ao assistente pela paleta — ``/app/*`` (`components/shell/CommandPalette.tsx`) · protótipo ``#/estados``
- [ ] Central de avisos com total em aberto — ``/app/*`` (`components/shell/AlertsBell.tsx`) · protótipo ``#/estados``
- [ ] Aviso de proposta da IA: Abrir/Dispensar — ``/app/*`` (`components/shell/AvisoDePropostaEmDestaque.tsx`) · protótipo ``#/estados``
- [ ] Usuário: idioma, tema, Modo administrador, Sair — ``/app/*`` (`components/shell/UserMenu.tsx`) · protótipo ``#/estados``

#### Faixas superiores (3)

> Feito na etapa 1 (fundação); conferir de novo ao fim de cada etapa.

- [ ] Suporte à organização: leitura/edição, Sair do acompanhamento — ``/app/*`` (`components/app/ImpersonateBanner.tsx`) · protótipo ``#/estados``
- [ ] WhatsApp desconectado: Escanear o QR/Ver conexões — ``/app/*`` (`components/app/ConexaoCaidaBanner.tsx`) · protótipo ``#/estados``
- [ ] Cobrança/teste/assinatura com Pagar agora — ``/app/*`` (`components/cobranca/FaixaDaCobranca.tsx`) · protótipo ``#/estados``

#### Feedback (2)

> Feito na etapa 1 (fundação); conferir de novo ao fim de cada etapa.

- [ ] Toast de erro de API — ``/app/*`` (`components/feedback/ApiErrorToast.tsx`) · protótipo ``#/estados``
- [ ] Algo deu errado: Tentar de novo/Copiar ID — ``/app/*`` (`components/feedback/SegmentError.tsx`) · protótipo ``#/estados``

#### Estados vazios (1)

> Feito na etapa 1 (fundação); conferir de novo ao fim de cada etapa.

- [ ] Variantes vazias (contatos, funil, quadro, token, membros, agenda) — ``/app/*`` (`components/empty/variants.tsx`) · protótipo ``#/estados``

#### Transição (1)

> Feito na etapa 1 (fundação); conferir de novo ao fim de cada etapa.

- [ ] Troca de organização e barra de progresso — ``/app/*`` (`components/shell/OrganizationTransitionProvider.tsx`) · protótipo ``#/estados``

#### Desvios da 2ª passada (etapa 24)

Feito: as faixas do topo (WhatsApp desconectado, suporte à organização, saldo da IA) deixaram as cores soltas (`red-*`, `amber-*`) e passaram aos tokens de estado: erro, informação e aviso, claro e escuro. O plugue da faixa de conexão virou o ícone de alerta do protótipo, e o botão dela é o secundário. Novas peças compartilhadas em `components/ui`: `aviso.tsx` (`.notice`), `chip.tsx` (`.chip`) e `cabecalho-da-pagina.tsx` (`.page__title`); o `NavHub` aceita `secoes` prontas para o hub cujo protótipo tem seções próprias.

- ~~**Os textos das faixas ficam os do app** ("WhatsApp X está desconectado — nenhuma mensagem entra nem sai."). O "Clientes não estão recebendo respostas" do `#/estados` é texto de exemplo; o do app diz também quando são várias conexões.~~ → resolvido na fidelidade (textos do `#/estados`: "WhatsApp X desconectado", "Clientes não estão recebendo respostas.", "Escanear o QR", "Ver conexões").
- ~~**A faixa de suporte usa o azul claro de informação** (o protótipo mostra uma tarja azul cheia com texto branco): não há token de tarja cheia, e criar um mexeria na régua de contraste da marca própria.~~ → resolvido na fidelidade (tarja azul cheia, mono maiúsculo, texto branco).
- ~~**Menu lateral, cabeçalho do celular e barra inferior** seguem como a etapa 1b os deixou (desvios anotados lá: plano embaixo da organização, itens a mais do menu da conta, botão de recolher na linha da logo).~~ → resolvido na fidelidade
- **Conferência contra o protótipo (2ª rodada).** O grupo Módulos (gerado, só com módulo conectado) passou para antes de Análise, como no protótipo. "Perguntar ao Vix · Seu assistente" entrou no pé do menu (`components/shell/PerguntarAoVix.tsx`): é a mesma ação da entrada "Perguntar ao assistente" da paleta (`abrirOVix`), só aparece quando o painel do Vix está montado, e o lançador flutuante do Vix continua onde está até a integração com a frente de IA decidir. A barra inferior do celular já era Conversas, Funil, Agenda, Contatos e Mais; a busca (Buscar ⌘K) já ficava no alto do menu.
- ~~**O grupo "Automações" do protótipo não existe no menu**: Automações, Webhooks e Follow-ups continuam nos grupos de hoje. Criar o grupo é mudança do registro de navegação (com testes de completude e de interface por vínculo), não de visual; fica como pedido.~~ → resolvido na fidelidade
- **Tokens de cor do avatar** (`--color-avatar-1` a `--color-avatar-12` e `--color-avatar-fg`, em `:root`): as doze cores do `.avatar` do protótipo, iguais nos dois temas (o branco passa AA em todas). Para a frente da Inbox trocar o hex fixo de `lib/ui/cor-do-avatar.ts` por `var(--color-avatar-N)`.

#### Desvios da 2ª passada (etapas 11, 12, 21, 22, 23 e 25)

- ~~**Faturamento**: cinco números (Faturado, Entrou, Saiu, Saldo, Ticket médio) e os quatro rankings em grade de 2, na ordem do protótipo, com barra proporcional. A quantidade e a fatia continuam no fim de cada linha (o protótipo não as mostra; tirar seria perder função). O resumo de comandas e o aviso "os dois não precisam bater" ficam. "Comissão por pessoa" virou "Comissão" e "Serviços/Clientes que mais..." viraram "Serviços" e "Clientes", como no protótipo. O botão "Lançar" segue no bloco de Lançamentos, onde já estava (o protótipo o põe no cabeçalho).~~ → resolvido na fidelidade ("Lançar" no cabeçalho abre o modal "Novo lançamento"; títulos "Por forma de pagamento", "Comissão por pessoa", "Serviços que mais faturaram", "Clientes que mais gastaram", como a camada final do protótipo; lançamentos em tabela; bloco "Leads ganhos" em cartão com as duas frases).
- **Comandas e Honorários**: subtítulo do protótipo e cartões em superfície. A lista em tabela com colunas Contrato/Modelo/Fixo/Êxito/Parcelas e as abas com contagem de Comandas não foram feitas: o contrato não tem nome nem contagem de parcelas pagas no dado de hoje (não inventar dado), e as abas pedem reescrever o mestre-detalhe da tela.
- ~~**Fora do plano**: título acima do cartão, cartão centralizado com ícone. O nome do plano no título do cartão ("Cold Call não está no plano Essencial") e o botão "Pedir ao administrador" não existem no app e não foram criados; fica o texto de hoje.~~ → resolvido na fidelidade (a camada final do protótipo, `completo-operacao.js`, não tem nome do plano nem "Pedir ao administrador": coluna de 560px, título, cartão com o texto e os botões, sem ícone).
- **Plano e cobrança**: sem mudança além da moldura das Configurações; o painel da assinatura já usa os componentes do sistema.
- ~~**LGPD e Ouvidoria**: cores soltas (vermelho, amarelo, verde) das faixas de prazo, da linha do tempo do SLA e da prévia passaram aos tokens de estado; subtítulo do protótipo ("Pedidos de titulares: exportar ou anonimizar dados").~~ → resolvido na fidelidade (subtítulo "Anonimizações e solicitações de dados de titulares. Apenas admins.", colunas Sujeito/Tipo/Status/Recebido/Vence/SLA, selos "N d restantes", as duas faixas de prazo, paginação sempre visível, detalhe com cartões Detalhes e Prazo).
- ~~**Análise**: o `NavHub` (Análise e CRM) passou ao desenho do protótipo: cada seção num cartão com o título dentro, destinos em até 4 colunas com ícone ao lado. Subtítulo do protótipo. Análise de leads e de conversas: cores soltas das origens e das barras passaram aos tokens (a origem "Outras", que era violeta, usa o ouro).~~ → resolvido na fidelidade (seções na ordem do protótipo, subtítulo "Como o negócio foi no período — e o histórico para quando alguém perguntar por quê."; Desempenho com o período, "Período exibido", atendente e "Exportar vendas" na linha do protótipo e o custo de cada par num painel cinza).
- ~~**Ajuda**: treinamento num cartão largo com ícone, blocos em cartões de até 4 colunas com a seta em quadrado; subtítulo do protótipo. O título fica "Ajuda" (nome do item de menu; o protótipo diz "Ajuda e treinamento"). O detalhe de cada atalho continua embaixo do nome.~~ → resolvido na fidelidade (título "Ajuda e treinamento", ordem treinamento, blocos, nota, papel em dois cartões).
- ~~**Admin**: só as cores soltas (faixas de suspensão, risco LGPD, aviso de DBA, saúde do tenant, cartões de KPI, cadastro, planos) passaram aos tokens de estado. A tarja "Modo plataforma" listrada do protótipo e o resto do desenho do admin não foram refeitos nesta rodada.~~ → resolvido na fidelidade (tarja listrada "Modo plataforma" com o botão de tema e "Sair pra app pessoal"; o desenho das telas do admin espera as fotos do app com admin aal2).

#### Desvios da rodada de fidelidade (frente analise-admin, 21/12/2026)

| Antes | Agora |
|---|---|
| Faturamento: quantidade e fatia no fim de cada linha dos rankings | Na dica da linha (`title`); a linha mostra nome, barra e valor como o protótipo |
| Faturamento: data de cada lançamento na linha | Na dica da linha; o campo Conta continua no modal "Novo lançamento" |
| LGPD: coluna ID na lista | ID no `title` da linha e no cartão Detalhes ("ID completo") |
| LGPD: uma aprovação e prévia em diálogo | Ficam: aprovar depende do tipo do pedido e a prévia lê dados do titular sob demanda |
| Faixa de suporte: nome da organização visível | Só para leitor de tela; a tarja diz o texto do protótipo |
| Auditoria: tipo de recurso em texto livre | Seletor Todos/Lead/Contato/Agente/Conexão; o filtro por ação segue livre |
| Ajuda: detalhe de cada atalho embaixo do nome | Na dica do atalho |
| Desempenho: fuso ao lado do período exibido | Na dica do "Período exibido" |
| Desempenho: régua do silêncio no cabeçalho do Atrito | Abaixo dos cartões, com "Salvar" sempre visível |
| Login, MFA, esqueci e trocar senha | Ficam como estão: decisão de 14/12 ("tela de entrada só muda as cores") |
| Admin › Inbox: contagem de não lidas na linha | Na dica da linha ("N não lidas") |
| Desempenho: nota com `visibility_mode='own'` | Texto simples: "Quem vê só as próprias conversas tem aqui só os números delas." |
| Desempenho: cartão "Contenção" (vetos, envios por integração e por automação) | Fica como 4º par do Atrito, depois de "Custo humano" |
| Admin › LGPD: contagem do prazo ("vence em 3 dias") na coluna "Vence em" | Na dica da data de vencimento; a célula mostra a data, como no protótipo |
| Admin › LGPD: nome do tenant | Na dica do slug |
| Comandas: faturar atendimentos em lote (marcar vários e escolher a forma) | Fica no cartão "Atendimentos sem comanda", no lugar do "Faturar" por linha |
| Comandas: estornar a comanda finalizada | Dentro da gaveta da comanda ("Abrir"), não no menu ⋯ da linha |
| Conta suspensa: nome da empresa que parou (quem participa de várias) | No subtítulo, embaixo de "Conta suspensa" |
| Conta suspensa: painel completo da assinatura (Pagar agora, trocar forma, escolher plano, histórico) | Fica na seção Pagamento da caixa larga, com as ações que já existiam |
| Contratação: contato do suporte quando a leitura falha | Linha pequena acima de "Precisa de ajuda?" / "Sair" |
| Contratação: o protótipo junta CPF/CNPJ, "Retomar pagamento" e "Já paguei" numa tela só | O app mostra o que vale para o estado: sem cliente no provedor, CPF/CNPJ e "Continuar para pagamento"; com fatura já gerada, "Retomar pagamento" (link da fatura) e "Já paguei". Os botões ocupam a largura toda, como no protótipo |
| Onboarding, telefone: o protótipo mostra a pergunta e o QR ao mesmo tempo | A pergunta "Como você já usa esse número?" fica sempre em cima; o cartão do caminho só abre depois da escolha (nada é criado antes de a pessoa responder). "Escolher outra forma" fica no cartão do caminho. A nota de canais em modo de teste fica acima, em letra pequena |
| Onboarding, loja: o protótipo tem "Continuar" na linha de baixo | "Continuar" segue sem marcar a loja como conectada (o mesmo efeito de pular); a conexão é marcada por "Já conectei" ou pela volta da autorização |
| Onboarding, treinar: com a chave já guardada | O cartão "Ele ainda não tem cérebro" (provedor + chave) só aparece sem chave; com chave aparece o aviso verde "O cérebro dele: … · final …" com o resultado do teste de crédito |
| Onboarding, funil: os avisos de origem do quadro | A frase "Seu funcionário montou este quadro…" (ou a do plano sem IA) é a 1ª linha do cartão; o aviso de quando a IA não respondeu fica acima do cartão. "O que veio na instalação" só aparece quando a instalação trouxe um quadro |
| Onboarding, ensaio: a conversa de exemplo do protótipo | Os balões só aparecem depois de mandar uma mensagem (a do cliente e a resposta de verdade); sem agente ou em rascunho, o cartão de aviso fica no lugar do ensaio |
| Onboarding, equipe: o aviso "Esta instalação ainda não envia e-mail" | Fica acima do cartão quando a instalação não envia e-mail; os links para copiar aparecem num aviso depois do envio |
| Onboarding, "Tudo pronto!": um "Como funciona" no fim do cartão | Cada peça de "O que mais tem aqui" tem o seu "Como funciona" (os passos de cada uma); o ícone de cada peça é o do menu. A linha de plano sem IA fica abaixo da frase |
| Onboarding: "Voltar" | Construído: fantasma à esquerda da linha de baixo, a partir do 2º passo, levando ao passo visível anterior (pula o que a instalação não oferece) |

### Etapa 25 — Admin da plataforma (168 funções)

**Estado: PR da branch `visual/etapa-25-admin`** (base `visual/integracao`), primeira passada: títulos de página do painel da instalação (`/admin`) no tamanho do `.page__title`. Os títulos em fonte mono (identificadores de tenant e de recurso) ficaram como estão. O resto herda os tokens e componentes da etapa 1. Nenhuma função mudou.

#### Shell do admin (13)

- [ ] Tarja fixa "MODO PLATAFORMA — operação cross-tenant" — ``/admin/*`` (`components/admin/PlatformModeBanner.tsx`) · protótipo ``#/admin``
- [ ] Alternar tema claro/escuro (ThemeToggle) na tarja — ``/admin/*`` (`components/admin/PlatformModeBanner.tsx`) · protótipo ``#/admin``
- [ ] Link "Sair pra app pessoal" (/app) — ``/admin/*`` (`components/admin/PlatformModeBanner.tsx`) · protótipo ``#/admin``
- [ ] Aviso "Sem SMTP configurado" com link "Configurar em /admin/email" — ``/admin/*`` (`components/admin/AvisoSemSmtp.tsx`) · protótipo ``#/admin``
- [ ] Sidebar "Admin Plataforma" com nome da marca e símbolo do produto — ``/admin/*`` (`components/admin/AdminSidebar.tsx`) · protótipo ``#/admin``
- [ ] Grupo Operação: Dashboard, Inbox, Incidents, Chamados, Audit, LGPD — ``/admin/*`` (`lib/admin/navegacao.ts`) · protótipo ``#/admin``
- [ ] Grupo Clientes: Tenants, Users, Platform Admins, Usage — ``/admin/*`` (`lib/admin/navegacao.ts`) · protótipo ``#/admin``
- [ ] Grupo Canais: Google Agenda, API Oficial (Meta), E-mail, Destinos internos — ``/admin/*`` (`lib/admin/navegacao.ts`) · protótipo ``#/admin``
- [ ] Grupo Plataforma: Marca, Cadastro, Credenciais, Recursos opcionais, Extensões, Módulos, Cobrança (só se módulo cobrança ligado) — ``/admin/*`` (`lib/admin/navegacao.ts`) · protótipo ``#/admin``
- [ ] Rodapé da sidebar: "Voltar pra app" e e-mail do usuário logado — ``/admin/*`` (`components/admin/AdminSidebar.tsx`) · protótipo ``#/admin``
- [ ] Botão hambúrguer "Abrir menu de navegação" (gaveta mobile <lg) — ``/admin/*`` (`components/admin/AdminShell.tsx`) · protótipo ``#/admin``
- [ ] Busca "Buscar..." / ⌘K abre paleta "Buscar telas da instalação" (ex: credenciais, smtp, módulos, lgpd) — ``/admin/*`` (`components/admin/BuscaDoAdmin.tsx`) · protótipo ``#/admin``
- [ ] Raiz /admin redireciona para /admin/dashboard — ``/admin`` (`app/admin/(protected)/page.tsx`) · protótipo ``#/admin``

#### Acesso negado (2)

- [ ] "Acesso negado": área restrita a platform admins com MFA ativo — ``/admin/forbidden`` (`app/admin/forbidden/page.tsx`) · protótipo ``#/admin/forbidden``
- [ ] Botões "Início" e "Voltar para /app" — ``/admin/forbidden`` (`app/admin/forbidden/page.tsx`) · protótipo ``#/admin/forbidden``

#### Dashboard (9)

- [ ] Visão cross-tenant que atualiza a cada 30 segundos + alertas em tempo real — ``/admin/dashboard`` (`app/admin/(protected)/dashboard/_client.tsx`) · protótipo ``#/admin``
- [ ] KPI "Tenants Ativos" (organizações ativas) — ``/admin/dashboard`` (`components/admin/dashboard/KPICards.tsx`) · protótipo ``#/admin``
- [ ] KPI "Pendentes >10min" (conversas sem resposta) — ``/admin/dashboard`` (`components/admin/dashboard/KPICards.tsx`) · protótipo ``#/admin``
- [ ] KPI "Alertas WAHA" (sessões com problema) — ``/admin/dashboard`` (`components/admin/dashboard/KPICards.tsx`) · protótipo ``#/admin``
- [ ] KPI "LGPD em Risco" (requisições próximas do prazo) — ``/admin/dashboard`` (`components/admin/dashboard/KPICards.tsx`) · protótipo ``#/admin``
- [ ] KPI "Budgets IA" (tenants com gasto acumulado ≥80% do teto) — ``/admin/dashboard`` (`components/admin/dashboard/KPICards.tsx`) · protótipo ``#/admin``
- [ ] "Alertas ativos" com contador; até 10 itens + "+N alertas adicionais" — ``/admin/dashboard`` (`components/admin/dashboard/AlertsBanner.tsx`) · protótipo ``#/admin``
- [ ] Clicar no alerta navega para o link (badge severidade Crítico/Atenção/Info + tipo WAHA/LGPD/IA Budget/Overflow) — ``/admin/dashboard`` (`components/admin/dashboard/AlertItem.tsx`) · protótipo ``#/admin``
- [ ] Vazio "Nenhum alerta crítico no momento. Tudo certo!"; skeletons de KPI e alertas no carregamento — ``/admin/dashboard`` (`components/admin/dashboard/AlertsBanner.tsx`) · protótipo ``#/admin``

#### Tenants (9)

- [ ] Cabeçalho "Tenants" com contagem (N tenants, "+" se há mais) — ``/admin/tenants`` (`app/admin/(protected)/tenants/_client.tsx`) · protótipo ``#/admin/tenants``
- [ ] Botão "Novo tenant" — ``/admin/tenants`` (`app/admin/(protected)/tenants/_client.tsx`) · protótipo ``#/admin/tenants``
- [ ] Busca "Buscar por nome, slug ou CNPJ..." — ``/admin/tenants`` (`components/admin/tenants/TenantsFilters.tsx`) · protótipo ``#/admin/tenants``
- [ ] Status: Todos os status, Ativo, Onboarding, Suspenso, Redigido — ``/admin/tenants`` (`components/admin/tenants/TenantsFilters.tsx`) · protótipo ``#/admin/tenants``
- [ ] Slug, Nome, CNPJ, Status (badge), Users, Conversas, Criado em, Ações — ``/admin/tenants`` (`components/admin/tenants/TenantsTable.tsx`) · protótipo ``#/admin/tenants``
- [ ] Ações por linha: Ver, Acompanhar saúde (/health), Editar dados, Suspender/Reativar — ``/admin/tenants`` (`components/admin/tenants/TenantRowActions.tsx`) · protótipo ``#/admin/tenants``
- [ ] Ícone "Suspensa por falta de pagamento" na linha (leva ao painel) — ``/admin/tenants`` (`components/admin/tenants/TenantRowActions.tsx`) · protótipo ``#/admin/tenants``
- [ ] "Carregar mais" (paginação infinita) — ``/admin/tenants`` (`components/admin/tenants/TenantsTable.tsx`) · protótipo ``#/admin/tenants``
- [ ] Vazio "Nenhum tenant encontrado — Ajuste os filtros ou crie um novo tenant"; skeleton ao carregar — ``/admin/tenants`` (`components/admin/tenants/TenantsTable.tsx`) · protótipo ``#/admin/tenants``

#### Novo tenant (6)

- [ ] "Dados da organização": Nome de exibição, Slug (auto, letras minúsculas/números/hífens), Razão social, CNPJ, E-mail do responsável — ``/admin/tenants/new`` (`app/admin/(protected)/tenants/new/_form.tsx`) · protótipo ``#/admin/tenants/novo``
- [ ] "Plano de cobrança": plano (dias de teste, por mês/ano) ou "Sem cobrança (isenta)" — ``/admin/tenants/new`` (`app/admin/(protected)/tenants/new/_form.tsx`) · protótipo ``#/admin/tenants/novo``
- [ ] Sem planos: "Nenhum plano criado ainda: a empresa nasce isenta" — ``/admin/tenants/new`` (`app/admin/(protected)/tenants/new/_form.tsx`) · protótipo ``#/admin/tenants/novo``
- [ ] "Criar organização" / "Cancelar"; erro "Este slug já está em uso" — ``/admin/tenants/new`` (`app/admin/(protected)/tenants/new/_form.tsx`) · protótipo ``#/admin/tenants/novo``
- [ ] Sucesso "Organização criada": convite enviado por e-mail ou "Link do convite" + "Copiar convite" com validade — ``/admin/tenants/new`` (`app/admin/(protected)/tenants/new/_form.tsx`) · protótipo ``#/admin/tenants/novo``
- [ ] Após criar: "Ver organização" ou "Voltar ao aplicativo" (quando você já é admin) — ``/admin/tenants/new`` (`app/admin/(protected)/tenants/new/_form.tsx`) · protótipo ``#/admin/tenants/novo``

#### Detalhe do tenant (21)

- [ ] Cabeçalho com voltar "Tenants", nome, slug e badge de status — ``/admin/tenants/[id]`` (`app/admin/(protected)/tenants/[id]/layout.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] Abas: Visão Geral, Saúde, Agente; Equipe e Uso desabilitadas "em breve" — ``/admin/tenants/[id]`` (`app/admin/(protected)/tenants/[id]/layout.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] Banner "Tenant suspenso" com tempo relativo e motivo — ``/admin/tenants/[id]`` (`components/admin/tenants/SuspendedBanner.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] "Informações": Razão social, CNPJ, Plano, Criado em, Onboarding concluído, Suspenso em — ``/admin/tenants/[id]`` (`components/admin/tenants/TenantOverview.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] "Volumes": Usuários, Conversas, Mensagens, Leads, Pedidos — ``/admin/tenants/[id]`` (`components/admin/tenants/TenantOverview.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] "Integrações": Nuvemshop (Conectado em / Não integrado), WAHA sessions — ``/admin/tenants/[id]`` (`components/admin/tenants/TenantOverview.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] "Compliance & IA": Pendências LGPD, Invocações IA (30d), alerta de LGPD pendentes — ``/admin/tenants/[id]`` (`components/admin/tenants/TenantOverview.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] "Membros e e-mails de acesso": lista com badges Dono, Admin da plataforma, Acesso revogado — ``/admin/tenants/[id]`` (`components/admin/tenants/TenantMembers.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] "Alterar e-mail de acesso": E-mail atual, Novo e-mail, Salvar e-mail — ``/admin/tenants/[id]`` (`components/admin/tenants/TenantMembers.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] Membros vazio "Nenhum membro neste tenant"; erro ao carregar membros — ``/admin/tenants/[id]`` (`components/admin/tenants/TenantMembers.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] "Acompanhar organização" (impersonate): checkbox Somente leitura, dura até 1h, "Confirmar e entrar" — ``/admin/tenants/[id]`` (`components/admin/ImpersonateButton.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] "Editar dados": Nome de exibição, Razão social, CNPJ, País, Idioma, Fuso horário, Moeda, DPO email, URL política de privacidade, Retenção de mídia (dias), Limpeza automática de mídia antiga — ``/admin/tenants/[id]`` (`components/admin/tenants/EditTenantDialog.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] "Suspender tenant": Motivo da suspensão (mín. 10 caracteres), Confirmar suspensão — ``/admin/tenants/[id]`` (`components/admin/tenants/SuspendDialog.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] "Reativar tenant": Motivo da reativação (mín. 10), Confirmar reativação — ``/admin/tenants/[id]`` (`components/admin/tenants/ReactivateDialog.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] "Excluir tenant definitivamente": Motivo da exclusão, digitar identificador; mostra o que será apagado e relatório final (arquivos/logins removidos, integrações sem resposta) — ``/admin/tenants/[id]`` (`components/admin/tenants/DeleteTenantDialog.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] Regras: excluir só se suspenso; suspensão por pagamento não exclui/reativa por aqui; tenant redigido sem ações — ``/admin/tenants/[id]`` (`components/admin/tenants/TenantActions.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] Card "IA copiada do molde": empresa de origem, modelo padrão, N funções de IA copiadas — ``/admin/tenants/[id]`` (`components/admin/tenants/CartaoDaIaDoMolde.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] Card "Cobrança": Situação, Plano, Teste grátis até, Prazo extra até — ``/admin/tenants/[id]`` (`components/admin/tenants/CardDeCobranca.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] Cobrança: "Atribuir plano"/"Trocar plano" (bloqueia se uso não cabe), "Dar prazo até", "Tornar isenta" — ``/admin/tenants/[id]`` (`components/admin/tenants/CardDeCobranca.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] Cobrança: "Gerar link de pagamento" com campo CPF ou CNPJ de quem paga (Asaas) — ``/admin/tenants/[id]`` (`components/admin/tenants/CardDeCobranca.tsx`) · protótipo ``#/admin/tenants/casa-lume``
- [ ] Erro "Não foi possível carregar os dados do tenant"; skeleton ao carregar — ``/admin/tenants/[id]`` (`app/admin/(protected)/tenants/[id]/_client.tsx`) · protótipo ``#/admin/tenants/casa-lume``

#### Saúde do tenant (3)

- [ ] "Status de Saúde" com "Atualizado às" — ``/admin/tenants/[id]/health`` (`app/admin/(protected)/tenants/[id]/health/_client.tsx`) · protótipo ``#/admin/tenants/casa-lume/saude``
- [ ] Cards WAHA (sessões conectadas), Nuvemshop (Conectado, Última sync, Token expira), Orçamento IA (Consumido/Limite/Ilimitado), Audit Lag (Último evento) — ``/admin/tenants/[id]/health`` (`components/admin/tenants/HealthGrid.tsx`) · protótipo ``#/admin/tenants/casa-lume/saude``
- [ ] Erro ao carregar status; estados Sem sessões / Não conectado / Sem orçamento — ``/admin/tenants/[id]/health`` (`app/admin/(protected)/tenants/[id]/health/_client.tsx`) · protótipo ``#/admin/tenants/casa-lume/saude``

#### Agente do tenant (2)

- [ ] "Agente": Tipo, Ativo/Inativo, Versão publicada, Publicado em, Atualizado às — ``/admin/tenants/[id]/agent`` (`app/admin/(protected)/tenants/[id]/agent/_client.tsx`) · protótipo ``#/admin/tenants/casa-lume/agente``
- [ ] Vazio "Nenhum agente publicado"; erro ao carregar — ``/admin/tenants/[id]/agent`` (`app/admin/(protected)/tenants/[id]/agent/_client.tsx`) · protótipo ``#/admin/tenants/casa-lume/agente``

#### Usuários (6)

- [ ] Busca "Buscar por email ou nome..." — ``/admin/users`` (`app/admin/(protected)/users/_client.tsx`) · protótipo ``#/admin/usuarios``
- [ ] Role: Todos os roles, Admin, Manager, Agente, Viewer — ``/admin/users`` (`app/admin/(protected)/users/_client.tsx`) · protótipo ``#/admin/usuarios``
- [ ] Tenant: Todos os tenants / tenant específico — ``/admin/users`` (`app/admin/(protected)/users/_client.tsx`) · protótipo ``#/admin/usuarios``
- [ ] Nome, Email, Tenant, Role, Status (Ativo/Revogado), Último acesso, Ver — ``/admin/users`` (`components/admin/users/UsersTableAdmin.tsx`) · protótipo ``#/admin/usuarios``
- [ ] "Carregar mais"; contador de usuários — ``/admin/users`` (`components/admin/users/UsersTableAdmin.tsx`) · protótipo ``#/admin/usuarios``
- [ ] Vazio "Nenhum usuário encontrado — Ajuste os filtros" — ``/admin/users`` (`components/admin/users/UsersTableAdmin.tsx`) · protótipo ``#/admin/usuarios``

#### Detalhe do usuário (4)

- [ ] "Informações do usuário": Telefone, Email confirmado, MFA, Criado em, Último acesso — ``/admin/users/[id]`` (`app/admin/(protected)/users/[id]/_client.tsx`) · protótipo ``#/admin/usuarios/u1``
- [ ] Memberships: Tenant (link p/ tenant), Role, Status (Ativo/Pendente/Revogado), Aceito em — ``/admin/users/[id]`` (`app/admin/(protected)/users/[id]/_client.tsx`) · protótipo ``#/admin/usuarios/u1``
- [ ] "Audit recente" do usuário — ``/admin/users/[id]`` (`app/admin/(protected)/users/[id]/_client.tsx`) · protótipo ``#/admin/usuarios/u1``
- [ ] "Usuário não encontrado", "Sem memberships registrados", "Nenhuma entrada de auditoria"; botão Voltar — ``/admin/users/[id]`` (`app/admin/(protected)/users/[id]/_client.tsx`) · protótipo ``#/admin/usuarios/u1``

#### Platform Admins (3)

- [ ] Usuário, Scope, MFA (Sim/Não), Status (Ativo/Revogado), Concedido em, Concedido por, Motivo — ``/admin/platform-admins`` (`components/admin/platform-admins/PlatformAdminsTable.tsx`) · protótipo ``#/admin/admins``
- [ ] Aviso "Gerenciamento de Platform Admins é restrito ao DBA" + link "Ver runbook →" (só leitura) — ``/admin/platform-admins`` (`components/admin/platform-admins/DBAOnlyNotice.tsx`) · protótipo ``#/admin/admins``
- [ ] Vazio "Nenhum platform admin encontrado"; erro ao carregar — ``/admin/platform-admins`` (`app/admin/(protected)/platform-admins/_client.tsx`) · protótipo ``#/admin/admins``

#### Audit Log (5)

- [ ] Cabeçalho "Audit Log" com contagem de eventos — ``/admin/audit`` (`app/admin/(protected)/audit/_client.tsx`) · protótipo ``#/admin/auditoria``
- [ ] Multiseleção Actions e Tenants (busca, Limpar seleção) — ``/admin/audit`` (`components/admin/audit/AuditFiltersAdmin.tsx`) · protótipo ``#/admin/auditoria``
- [ ] Actor (user ID), período De/Até, botão Limpar — ``/admin/audit`` (`components/admin/audit/AuditFiltersAdmin.tsx`) · protótipo ``#/admin/auditoria``
- [ ] Quando, Actor, Tenant, Action, Recurso, Ver — ``/admin/audit`` (`components/admin/audit/AuditTable.tsx`) · protótipo ``#/admin/auditoria``
- [ ] Vazio "Nenhum evento encontrado"; "Carregar mais" — ``/admin/audit`` (`components/admin/audit/AuditTable.tsx`) · protótipo ``#/admin/auditoria``

#### Detalhe do audit (2)

- [ ] Actor (User ID, Email, Actor IP, User Agent), Tenant (Nome, Slug, Ver tenant), Recurso (Resource Type/ID, Abrir recurso), Request ID, Bypassed RLS, Metadata JSON — ``/admin/audit/[entryId]`` (`app/admin/(protected)/audit/[entryId]/_client.tsx`) · protótipo ``#/admin/auditoria/e1``
- [ ] "Entrada de audit não encontrada", "Sem actor registrado"; voltar Audit Log — ``/admin/audit/[entryId]`` (`app/admin/(protected)/audit/[entryId]/_client.tsx`) · protótipo ``#/admin/auditoria/e1``

#### Inbox cross-tenant (3)

- [ ] Busca "Buscar mensagem..." e status Todos/Pendente/Aberto/Resolvido — ``/admin/inbox`` (`app/admin/(protected)/inbox/_components/InboxList.tsx`) · protótipo ``#/admin/inbox``
- [ ] Item: contato, badge do tenant, última mensagem, tempo relativo — ``/admin/inbox`` (`app/admin/(protected)/inbox/_components/InboxList.tsx`) · protótipo ``#/admin/inbox``
- [ ] "Selecione uma conversa para visualizar"; vazio "Nenhuma conversa encontrada"; erro; Carregar mais — ``/admin/inbox`` (`app/admin/(protected)/inbox/page.tsx`) · protótipo ``#/admin/inbox``

#### Conversa (admin) (3)

- [ ] Thread em "Modo somente-leitura" (responder só via acompanhamento) — ``/admin/inbox/[conversationId]`` (`app/admin/(protected)/inbox/_components/AdminThread.tsx`) · protótipo ``#/admin/inbox/v1``
- [ ] Painel lateral: contato (ou "Contato anonimizado") e organização com link p/ tenant — ``/admin/inbox/[conversationId]`` (`app/admin/(protected)/inbox/_components/AdminSidePanel.tsx`) · protótipo ``#/admin/inbox/v1``
- [ ] "Sem mensagens nesta conversa", "Falha ao carregar conversa", carregando — ``/admin/inbox/[conversationId]`` (`app/admin/(protected)/inbox/_components/AdminThread.tsx`) · protótipo ``#/admin/inbox/v1``

#### Incidentes (4)

- [ ] Status: Abertos (padrão), Reconhecidos, Resolvidos — ``/admin/incidents`` (`app/admin/(protected)/incidents/_client.tsx`) · protótipo ``#/admin/incidentes``
- [ ] Severidade: Todas, Crítico, Atenção, Info; "Limpar filtros" — ``/admin/incidents`` (`app/admin/(protected)/incidents/_client.tsx`) · protótipo ``#/admin/incidentes``
- [ ] Quando, Tenant, Tipo, Severidade, Status, Ver — ``/admin/incidents`` (`components/admin/incidents/IncidentsTable.tsx`) · protótipo ``#/admin/incidentes``
- [ ] Vazio "Nenhum incidente encontrado"; Carregar mais — ``/admin/incidents`` (`components/admin/incidents/IncidentsTable.tsx`) · protótipo ``#/admin/incidentes``

#### Detalhe do incidente (3)

- [ ] Dados do incidente, Payload JSON, Resolução (Resolvido em, nota), Audit Trail — ``/admin/incidents/[id]`` (`app/admin/(protected)/incidents/[id]/_client.tsx`) · protótipo ``#/admin/incidentes/91``
- [ ] "Resolver incidente": Nota de resolução (mín. 10 caracteres), Confirmar resolução — ``/admin/incidents/[id]`` (`components/admin/incidents/ResolveIncidentDialog.tsx`) · protótipo ``#/admin/incidentes/91``
- [ ] "Incidente não encontrado"; voltar — ``/admin/incidents/[id]`` (`app/admin/(protected)/incidents/[id]/_client.tsx`) · protótipo ``#/admin/incidentes/91``

#### Chamados (6)

- [ ] Filtrar chamados: Abertos, Em andamento, Resolvidos, Todos — ``/admin/chamados`` (`app/admin/(protected)/chamados/_client.tsx`) · protótipo ``#/admin/chamados``
- [ ] "Chamados do assistente": pedidos de ajuda das empresas com "Diagnóstico anexado" — ``/admin/chamados`` (`app/admin/(protected)/chamados/_client.tsx`) · protótipo ``#/admin/chamados``
- [ ] "Marcar como visto" e "Marcar como resolvido" por chamado — ``/admin/chamados`` (`app/admin/(protected)/chamados/_client.tsx`) · protótipo ``#/admin/chamados``
- [ ] "Nenhum chamado neste filtro", erro ao carregar/salvar — ``/admin/chamados`` (`app/admin/(protected)/chamados/_client.tsx`) · protótipo ``#/admin/chamados``
- [ ] "Uso do assistente neste mês": Empresa, Pessoas, Mensagens, Falhas, Tokens de entrada/saída, destaque Atenção (acima do alerta / muito acima das outras) — ``/admin/chamados`` (`app/admin/(protected)/chamados/_uso.tsx`) · protótipo ``#/admin/chamados``
- [ ] Uso vazio "Nenhuma empresa usou o assistente neste mês"; erro — ``/admin/chamados`` (`app/admin/(protected)/chamados/_uso.tsx`) · protótipo ``#/admin/chamados``

#### LGPD (6)

- [ ] Banner de risco: solicitações vencendo <24h ou vencidas + "Ver detalhes" — ``/admin/lgpd`` (`components/admin/lgpd/LgpdRiskBanner.tsx`) · protótipo ``#/admin/lgpd``
- [ ] Tipo: Solicitação de dados, Anonimização cliente, Anonimização tenant — ``/admin/lgpd`` (`app/admin/(protected)/lgpd/_client.tsx`) · protótipo ``#/admin/lgpd``
- [ ] Status: Recebido, Revisão, Processando, Concluído, Falhou — ``/admin/lgpd`` (`app/admin/(protected)/lgpd/_client.tsx`) · protótipo ``#/admin/lgpd``
- [ ] Risco: OK, Alerta (>50%), Crítico (<24h), Vencido; "Limpar filtros" — ``/admin/lgpd`` (`app/admin/(protected)/lgpd/_client.tsx`) · protótipo ``#/admin/lgpd``
- [ ] Tenant, Tipo, Status, Risco, Recebido em, Vence em, Ver — ``/admin/lgpd`` (`components/admin/lgpd/LgpdRequestsTable.tsx`) · protótipo ``#/admin/lgpd``
- [ ] Vazio "Nenhuma solicitação encontrada"; Carregar mais — ``/admin/lgpd`` (`components/admin/lgpd/LgpdRequestsTable.tsx`) · protótipo ``#/admin/lgpd``

#### Detalhe LGPD (4)

- [ ] Detalhes: Tipo, Status, Origem, Escopo, Tentativas, Erro, ID completo, Tenant/Slug, Contact ID, External customer ID — ``/admin/lgpd/requests/[id]`` (`app/admin/(protected)/lgpd/requests/[id]/_client.tsx`) · protótipo ``#/admin/lgpd/1``
- [ ] "Linha do tempo SLA": Recebido, Revisão intermediária, Processamento, Entrega ao titular/Anonimização concluída, Vence em (Urgente/em atraso) — ``/admin/lgpd/requests/[id]`` (`app/admin/(protected)/lgpd/requests/[id]/_client.tsx`) · protótipo ``#/admin/lgpd/1``
- [ ] "Trilha de auditoria" da solicitação — ``/admin/lgpd/requests/[id]`` (`app/admin/(protected)/lgpd/requests/[id]/_client.tsx`) · protótipo ``#/admin/lgpd/1``
- [ ] "Somente leitura — aprovação é feita pelo operador no contexto do tenant"; falha ao carregar — ``/admin/lgpd/requests/[id]`` (`app/admin/(protected)/lgpd/requests/[id]/_client.tsx`) · protótipo ``#/admin/lgpd/1``

#### Uso & Custo (5)

- [ ] Período: Últimos 7, 30, 90 dias — ``/admin/usage`` (`app/admin/(protected)/usage/_client.tsx`) · protótipo ``#/admin/uso``
- [ ] Gráficos Mensagens/dia, AI Tokens/dia, Custo AI/dia (US$) — ``/admin/usage`` (`components/admin/usage/UsageCharts.tsx`) · protótipo ``#/admin/uso``
- [ ] "Uso por tenant": Tenant, Agente, Mensagens, Conversas, Invoc. AI, Tokens, Custo AI (chamadas sem preço) — ``/admin/usage`` (`components/admin/usage/UsageTable.tsx`) · protótipo ``#/admin/uso``
- [ ] "Exportar CSV" — ``/admin/usage`` (`components/admin/usage/UsageTable.tsx`) · protótipo ``#/admin/uso``
- [ ] "Sem dados no período", "Não há dados de uso no período selecionado", erro ao carregar — ``/admin/usage`` (`components/admin/usage/UsageTable.tsx`) · protótipo ``#/admin/uso``

#### Cadastro (4)

- [ ] "Quem pode criar conta": Cadastro apenas por convite / Cadastro com aprovação — ``/admin/cadastro`` (`app/admin/(protected)/cadastro/_form.tsx`) · protótipo ``#/admin/cadastro``
- [ ] Aviso "A troca de modo ainda não chegou ao servidor" com comando para rodar na VPS (e chave GoTrue) — ``/admin/cadastro`` (`app/admin/(protected)/cadastro/page.tsx`) · protótipo ``#/admin/cadastro``
- [ ] "Pedidos aguardando aprovação" com Aprovar (cria empresa e torna admin) e Recusar — ``/admin/cadastro`` (`app/admin/(protected)/cadastro/_pedidos.tsx`) · protótipo ``#/admin/cadastro``
- [ ] "Nenhum pedido aguardando" — ``/admin/cadastro`` (`app/admin/(protected)/cadastro/_pedidos.tsx`) · protótipo ``#/admin/cadastro``

#### Credenciais (3)

- [ ] Grupos: E-mail, Segurança e privacidade, WhatsApp, Banco de dados, Fila de tarefas, Inteligência artificial (com links p/ /admin/email e /admin/sistema#molde-de-ia) — ``/admin/configuracao`` (`app/admin/(protected)/configuracao/page.tsx`) · protótipo ``#/admin/credenciais``
- [ ] Cada chave: origem (arquivo do servidor / definido aqui), "Guardado, terminando em", Salvar, "Voltar ao padrão", "Não se troca por aqui — por quê?" — ``/admin/configuracao`` (`components/admin/CampoDaInstalacao.tsx`) · protótipo ``#/admin/credenciais``
- [ ] Exemplos: E-mail de suporte, DPO, Senha das tarefas automáticas, Chave que tranca as credenciais, senhas WAHA, Assistente (Hermes, limites, alerta), Modo de distribuição da IA — ``/admin/configuracao`` (`lib/instalacao/catalogo.ts`) · protótipo ``#/admin/credenciais``

#### Destinos internos (1)

- [ ] "Endereços liberados" (um endereço por linha) + Salvar; erro "Não entendi estas linhas" — ``/admin/destinos-internos`` (`app/admin/(protected)/destinos-internos/_form.tsx`) · protótipo ``#/admin/destinos``

#### E-mail (3)

- [ ] "Servidor de e-mail desta instalação": Endereço do servidor, Porta, Segurança (STARTTLS / TLS/SSL / Sem criptografia), Usuário, Senha, Nome e E-mail do remetente — ``/admin/email`` (`app/admin/(protected)/email/_form.tsx`) · protótipo ``#/admin/email``
- [ ] "Salvar" e "Testar conexão" (conectado / falha de conexão / autenticação recusada) — ``/admin/email`` (`app/admin/(protected)/email/_form.tsx`) · protótipo ``#/admin/email``
- [ ] Estados: Em uso, Serviço externo de envio ativo, Nenhum caminho de e-mail configurado (convites viram link) — ``/admin/email`` (`app/admin/(protected)/email/_form.tsx`) · protótipo ``#/admin/email``

#### Extensões (4)

- [ ] "Instaladas neste servidor": nome, publisher, versão, instalada em, nº de empresas com ela ligada — ``/admin/extensoes`` (`app/admin/(protected)/extensoes/page.tsx`) · protótipo ``#/admin/extensoes``
- [ ] "De onde vêm as extensões": catálogo admitido (origem, revisão, impressão digital, admitido em) — ``/admin/extensoes`` (`app/admin/(protected)/extensoes/page.tsx`) · protótipo ``#/admin/extensoes``
- [ ] Link "Extensões da empresa →" (/app/extensions) para instalar/configurar — ``/admin/extensoes`` (`app/admin/(protected)/extensoes/page.tsx`) · protótipo ``#/admin/extensoes``
- [ ] "Nenhuma extensão instalada ainda"; "Nenhuma empresa usa esta extensão" — ``/admin/extensoes`` (`app/admin/(protected)/extensoes/page.tsx`) · protótipo ``#/admin/extensoes``

#### Google Agenda (2)

- [ ] "Google Agenda desta instalação": ID do cliente, Chave secreta do cliente (cifrada), Endereço de retorno (copiável) — ``/admin/google`` (`app/admin/(protected)/google/_form.tsx`) · protótipo ``#/admin/google``
- [ ] Avisos: credenciais vindas do arquivo, troca invalida conexões, chave colada com lixo, "Nunca configurado por aqui" — ``/admin/google`` (`app/admin/(protected)/google/_form.tsx`) · protótipo ``#/admin/google``

#### API Oficial (Meta) (6)

- [ ] App ID (só números) + Salvar; Chave secreta do aplicativo (32 caracteres) + Salvar — ``/admin/meta`` (`app/admin/(protected)/meta/_form.tsx`) · protótipo ``#/admin/meta``
- [ ] "Gerar token"/"Gerar novo token" de verificação + Copiar (mostrado uma vez) — ``/admin/meta`` (`app/admin/(protected)/meta/_form.tsx`) · protótipo ``#/admin/meta``
- [ ] "Gerar um novo token de verificação?" confirmação (token atual deixa de valer) — ``/admin/meta`` (`app/admin/(protected)/meta/_form.tsx`) · protótipo ``#/admin/meta``
- [ ] URLs para o painel da Meta: OAuth redirect, Webhook Messenger/Instagram, exclusão de dados, Política de Privacidade, Termos, cada um com Copiar — ``/admin/meta`` (`app/admin/(protected)/meta/_form.tsx`) · protótipo ``#/admin/meta``
- [ ] "Instagram e Facebook Messenger" (mesmo app) + link "Abrir Conexões em outra aba" — ``/admin/meta`` (`app/admin/(protected)/meta/_form.tsx`) · protótipo ``#/admin/meta``
- [ ] Erros: falha ao ler config, NEXT_PUBLIC_APP_URL ausente, "Nada mudou", "Última alteração em" — ``/admin/meta`` (`app/admin/(protected)/meta/_form.tsx`) · protótipo ``#/admin/meta``

#### Marca (5)

- [ ] Nome do sistema, Logo (claro/escuro), Cor da marca, Cor no tema escuro (opcional), seletor visual de cor — ``/admin/marca`` (`app/admin/(protected)/marca/_form.tsx`) · protótipo ``#/admin/marca``
- [ ] Prévia "Botões no modo claro/escuro" e escala de cor (fora da escala fica só no logo) — ``/admin/marca`` (`app/admin/(protected)/marca/_form.tsx`) · protótipo ``#/admin/marca``
- [ ] "Como está agora": origem de cada item, contraste AA, o que o sistema ajustou; alerta "A sua marca não está sendo aplicada" — ``/admin/marca`` (`app/admin/(protected)/marca/_estado.tsx`) · protótipo ``#/admin/marca``
- [ ] "Tema da plataforma": Tema (ou Nenhum) + Salvar tema — ``/admin/marca`` (`app/admin/(protected)/marca/_tema-da-plataforma.tsx`) · protótipo ``#/admin/marca``
- [ ] "CSS personalizado": Regras CSS, Ver exemplo, Salvar CSS; erro de regra inválida — ``/admin/marca`` (`app/admin/(protected)/marca/_css-personalizado.tsx`) · protótipo ``#/admin/marca``

#### Recursos opcionais (5)

- [ ] Módulos (liga/desliga): Avisos para a equipe, Ações do assistente, Banco de dados externo, Cobrança, Cold Call, Conferir WhatsApp na prospecção, Empresas e pessoas, Ferramentas externas por agente, Fluxos de atendimento, Login do Codex, Propostas comerciais, Setores de atendimento — ``/admin/sistema`` (`app/admin/(protected)/sistema/_form.tsx`) · protótipo ``#/admin/sistema``
- [ ] Desligar Cobrança: lista empresas suspensas por pagamento que serão liberadas — ``/admin/sistema`` (`app/admin/(protected)/sistema/_form.tsx`) · protótipo ``#/admin/sistema``
- [ ] Comportamento: Conferência de promessa (Desligada/Injetar/Vetar), Divulgação de pagamento, Proteção de gasto de IA (Respeita teto/Só avisa), Exigir assinatura nas entregas do canal — ``/admin/sistema`` (`app/admin/(protected)/sistema/_form.tsx`) · protótipo ``#/admin/sistema``
- [ ] "IA das empresas novas": "Copiar a IA de" empresa ou Nenhuma; resumo das funções/modelo — ``/admin/sistema`` (`app/admin/(protected)/sistema/_molde-de-ia.tsx`) · protótipo ``#/admin/sistema``
- [ ] "Depende do servidor" (só leitura): Configurado / Não configurado / Não dá para ver daqui; itens com "Veja na tela dele" — ``/admin/sistema`` (`app/admin/(protected)/sistema/page.tsx`) · protótipo ``#/admin/sistema``

#### Módulos (1)

- [ ] Lista de módulos opcionais com "Instalar" e estado Instalado/Instalando…/Suspenso — ``/admin/modulos`` (`components/modulos/ModulosManager.tsx`) · protótipo ``#/admin/modulos``

#### Cobrança (15)

- [ ] Faixa MODO DE TESTE / PRODUÇÃO — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/_visao-geral.tsx`) · protótipo ``#/admin/cobranca``
- [ ] "Equipe Completa aguardando contato" + "Marcar como contatado" — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/_equipe-completa.tsx`) · protótipo ``#/admin/cobranca``
- [ ] Abas: Visão geral, Conexão, Régua, Planos, Clientes — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/_abas.tsx`) · protótipo ``#/admin/cobranca``
- [ ] Visão geral: "Situação da cobrança", último aviso, última leitura, "Primeira cobrança: o que falta" (Fazer agora), "Problemas para resolver" — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/_visao-geral.tsx`) · protótipo ``#/admin/cobranca``
- [ ] Conexão: Provedor (Asaas/Stripe), Chave de API/Chave secreta, "Testar e conectar" — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/_conexao.tsx`) · protótipo ``#/admin/cobranca``
- [ ] Conexão Asaas manual: URL do aviso e Token (Copiar), "Pronto, já cadastrei"; "Publicar mesmo assim" (sai do modo teste) — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/_conexao.tsx`) · protótipo ``#/admin/cobranca``
- [ ] Régua: Dias de tolerância (5 a 30), Imposto (IVA), linha do tempo Dia 0 / aviso final / suspensão, "Salvar régua" — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/_regua.tsx`) · protótipo ``#/admin/cobranca``
- [ ] Planos (form Novo/Editar): Nome, Preço, Moeda, Intervalo (Mensal/Anual), Dias de teste grátis, Máx. pessoas, Máx. números, Agentes sob medida, Fora do Managed Payments — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/_planos.tsx`) · protótipo ``#/admin/cobranca``
- [ ] Planos: "Telas liberadas no plano" (Simplificada/Completa/Personalizada) e "Textos do plano" (Descrição, Para quem é, O que tem/não tem, Como funciona) — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/_planos.tsx`) · protótipo ``#/admin/cobranca``
- [ ] Por plano: Editar, Arquivar/Desarquivar, Mostrar/Esconder das empresas, Usar no cadastro/Tirar do cadastro — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/_planos.tsx`) · protótipo ``#/admin/cobranca``
- [ ] "Sincronizar produtos na Stripe" (resultado por plano) — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/_planos.tsx`) · protótipo ``#/admin/cobranca``
- [ ] "Nenhum plano ainda"; alerta "Nenhum plano está marcado para o cadastro" — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/_planos.tsx`) · protótipo ``#/admin/cobranca``
- [ ] Clientes: Empresa, Plano, Situação, Próximo vencimento, Em atraso desde, Última leitura, Problema — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/page.tsx`) · protótipo ``#/admin/cobranca``
- [ ] Clientes: "Copiar link de pagamento" e "Abrir" empresa — ``/admin/cobranca`` (`components/admin/cobranca/CopiarLinkDePagamento.tsx`) · protótipo ``#/admin/cobranca``
- [ ] Clientes vazio "Nenhuma empresa paga ainda" — ``/admin/cobranca`` (`app/admin/(protected)/cobranca/page.tsx`) · protótipo ``#/admin/cobranca``

### Etapa 26 — Entrada e conta (26 funções)

#### Layout público (1)

- [ ] Painel de marca "O WhatsApp chega. A IA atende e vende." com demo de conversa e destaques — ``/login, /signup`` (`app/(public)/layout.tsx`) · protótipo ``#/estados``

#### Login (4)

- [ ] Email, Senha (mostrar/ocultar) — ``/login`` (`components/auth/LoginForm.tsx`) · protótipo ``#/entrar``
- [ ] "Entrar"; link "Esqueci minha senha" — ``/login`` (`app/(public)/login/page.tsx`) · protótipo ``#/entrar``
- [ ] "Entrar com Google" (só se provedor ligado) — ``/login`` (`components/auth/EntrarComGoogle.tsx`) · protótipo ``#/entrar``
- [ ] Avisos: senha redefinida, link inválido/expirado, Google cancelado/falhou, credenciais incorretas, muitas tentativas — ``/login`` (`app/(public)/login/page.tsx`) · protótipo ``#/entrar``

#### Confirmar acesso (2)

- [ ] "Confirmar acesso": botão Continuar (anti-prefetch do link) — ``/login/continuar`` (`app/(public)/login/continuar/page.tsx`) · protótipo ``#/continuar``
- [ ] "Link inválido ou incompleto" com link Recuperar senha — ``/login/continuar`` (`app/(public)/login/continuar/page.tsx`) · protótipo ``#/continuar``

#### Recuperar senha (2)

- [ ] Email + "Enviar link de redefinição" — ``/login/forgot`` (`components/auth/ForgotPasswordForm.tsx`) · protótipo ``#/esqueci``
- [ ] "Verifique seu e-mail"; erros; link "Lembrou a senha? Entrar" — ``/login/forgot`` (`components/auth/ForgotPasswordForm.tsx`) · protótipo ``#/esqueci``

#### Verificação MFA (2)

- [ ] Código de 6 dígitos + "Confiar neste dispositivo por 30 dias" — ``/login/mfa`` (`components/auth/MfaForm.tsx`) · protótipo ``#/mfa``
- [ ] "Verificar"; link "Perdi acesso ao autenticador"; bloqueio por tentativas — ``/login/mfa`` (`components/auth/MfaForm.tsx`) · protótipo ``#/mfa``

#### Recuperar acesso (2)

- [ ] Email, Código de recuperação + "Recuperar acesso"; "Voltar ao login" — ``/login/recovery`` (`components/auth/RecoveryForm.tsx`) · protótipo ``#/recuperacao``
- [ ] "Código inválido ou já utilizado"; serviço indisponível — ``/login/recovery`` (`components/auth/RecoveryForm.tsx`) · protótipo ``#/recuperacao``

#### Nova senha (2)

- [ ] Nova senha, Confirmar nova senha, Código de verificação (2 etapas, se MFA) — ``/login/reset`` (`components/auth/ResetPasswordForm.tsx`) · protótipo ``#/redefinir``
- [ ] Erros: senha igual à atual, código inválido, sessão expirada — ``/login/reset`` (`components/auth/ResetPasswordForm.tsx`) · protótipo ``#/redefinir``

#### Cadastro (6)

- [ ] Passo 1 "Qual plano se encaixa no seu caso?": cards de plano, Recomendado, "Comparar os planos" (tabela) — ``/signup`` (`components/auth/EscolhaDoPlano.tsx`) · protótipo ``#/cadastro``
- [ ] "Testar o {plano} por {n} dias" / "Escolher o {plano}"; "Trocar" plano — ``/signup`` (`components/auth/EscolhaDoPlano.tsx`) · protótipo ``#/cadastro``
- [ ] Seu nome, Nome da empresa, Email, Senha (força), Confirmar senha, aceite Termos e Política — ``/signup`` (`components/auth/SignupForm.tsx`) · protótipo ``#/cadastro``
- [ ] "Criar conta e testar o {plano}"; Entrar com Google; "Já tem conta? Entrar" — ``/signup`` (`components/auth/SignupForm.tsx`) · protótipo ``#/cadastro``
- [ ] "Confirme seu e-mail"; "Você já tem uma conta com este e-mail"; modo com aprovação; modo só por convite — ``/signup`` (`app/(public)/signup/page.tsx`) · protótipo ``#/cadastro``
- [ ] Convite: "Crie sua senha para entrar na empresa que te convidou" — ``/signup?invite=`` (`app/(public)/signup/page.tsx`) · protótipo ``#/cadastro/dados``

#### Aceitar convite (3)

- [ ] "Você foi convidado como {papel}": "Aceitar convite" — ``/team/accept-invite/[token]`` (`app/team/accept-invite/[token]/page.tsx`) · protótipo ``#/convite``
- [ ] Deslogado: "Criar minha conta" ou "Já tenho conta? Entrar" — ``/team/accept-invite/[token]`` (`app/team/accept-invite/[token]/page.tsx`) · protótipo ``#/convite``
- [ ] "Email não corresponde" + Sair; inválido/expirado; limite de pessoas do plano; muitas tentativas — ``/team/accept-invite/[token]`` (`app/team/accept-invite/[token]/page.tsx`) · protótipo ``#/convite``

#### Configurar organização (2)

- [ ] Nome da empresa, Plano + "Continuar para o onboarding"/"Enviar pedido" — ``/get-started`` (`components/auth/RecoverOrganizationForm.tsx`) · protótipo ``#/get-started``
- [ ] "Pedido enviado", "Pedido não aprovado", confirmar e-mail antes — ``/get-started`` (`app/get-started/page.tsx`) · protótipo ``#/get-started``

### Etapa 27 — Onboarding (28 funções)

#### Shell do onboarding (4)

- [ ] Stepper: Seu negócio, O telefone dele, Sua loja, Treinar, Onde ele organiza, Ver ele atender, Quem trabalha com ele — ``/onboarding/*`` (`lib/onboarding/passos.ts`) · protótipo ``#/onboarding/boas-vindas``
- [ ] "Ir para outra organização" — ``/onboarding/*`` (`app/onboarding/_components/OutrasOrganizacoes.tsx`) · protótipo ``#/onboarding/boas-vindas``
- [ ] "Você já instalou o sistema. Isto aqui já está de pé" (servidor, WhatsApp, IA, funil) — ``/onboarding/*`` (`app/onboarding/_components/JaEstaPronto.tsx`) · protótipo ``#/onboarding/boas-vindas``
- [ ] "Pular tudo (DEV)" — ``/onboarding/*`` (`app/onboarding/_components/SkipToEnd.tsx`) · protótipo ``#/onboarding/boas-vindas``

#### Boas-vindas (2)

- [ ] Como se chama o seu negócio?, O que vocês fazem?, Onde você atende, aceite Termos — ``/onboarding/welcome`` (`app/onboarding/welcome/_form.tsx`) · protótipo ``#/onboarding/boas-vindas``
- [ ] "Continuar" — ``/onboarding/welcome`` (`app/onboarding/welcome/_form.tsx`) · protótipo ``#/onboarding/boas-vindas``

#### Conectar WhatsApp (4)

- [ ] Escolha: "Uso o WhatsApp no celular" ou "Tenho conta oficial na Meta"; "Escolher outra forma" — ``/onboarding/connect-whatsapp`` (`app/onboarding/connect-whatsapp/_client.tsx`) · protótipo ``#/onboarding/whatsapp``
- [ ] QR Code ou código de pareamento; "Gerar novo QR Code" — ``/onboarding/connect-whatsapp`` (`app/onboarding/connect-whatsapp/_client.tsx`) · protótipo ``#/onboarding/whatsapp``
- [ ] "Conectei em outro lugar", "Pular por enquanto", "Tentar de novo" — ``/onboarding/connect-whatsapp`` (`app/onboarding/connect-whatsapp/_client.tsx`) · protótipo ``#/onboarding/whatsapp``
- [ ] Preparando código, código expirou, "Conectado! Avançando…", WhatsApp da instalação não subiu — ``/onboarding/connect-whatsapp`` (`app/onboarding/connect-whatsapp/_client.tsx`) · protótipo ``#/onboarding/whatsapp``

#### Conectar Nuvemshop (2)

- [ ] "Conectar" (OAuth), "Já conectei", "Pular por enquanto" — ``/onboarding/connect-nuvemshop`` (`app/onboarding/connect-nuvemshop/_client.tsx`) · protótipo ``#/onboarding/nuvemshop``
- [ ] "Nuvemshop ainda não configurado neste ambiente" — ``/onboarding/connect-nuvemshop`` (`app/onboarding/connect-nuvemshop/_client.tsx`) · protótipo ``#/onboarding/nuvemshop``

#### Funil (3)

- [ ] Nome do quadro, colunas editáveis (nome, quando a IA move, só vocês movem), "Adicionar coluna", "Remover" — ``/onboarding/funil`` (`app/onboarding/funil/_client.tsx`) · protótipo ``#/onboarding/funil``
- [ ] "Usar este quadro", "Prefiro começar de um modelo pronto", "Pular por enquanto" — ``/onboarding/funil`` (`app/onboarding/funil/_client.tsx`) · protótipo ``#/onboarding/funil``
- [ ] Quadro sugerido pela IA; falha da sugestão; limite máximo de colunas — ``/onboarding/funil`` (`app/onboarding/funil/_client.tsx`) · protótipo ``#/onboarding/funil``

#### Treinar IA (4)

- [ ] "O cérebro dele": provedor e chave de API + "Guardar a chave" (teste de crédito) — ``/onboarding/setup-ai`` (`app/onboarding/setup-ai/_inteligencia.tsx`) · protótipo ``#/onboarding/treinar``
- [ ] Como ele vai se chamar, O jeito dele falar, Ele já vem sabendo, E nunca vai fazer, regras da casa (opcional) — ``/onboarding/setup-ai`` (`app/onboarding/setup-ai/_form.tsx`) · protótipo ``#/onboarding/treinar``
- [ ] "Criar e continuar", "Continuar sem publicar", "Pular" — ``/onboarding/setup-ai`` (`app/onboarding/setup-ai/_form.tsx`) · protótipo ``#/onboarding/treinar``
- [ ] Agente criado em rascunho; chave não confirmada; sem lista de modelos — ``/onboarding/setup-ai`` (`app/onboarding/setup-ai/_form.tsx`) · protótipo ``#/onboarding/treinar``

#### Testar (3)

- [ ] Chat de ensaio "Escreva como se fosse um cliente" + "Mandar mensagem" — ``/onboarding/testar`` (`app/onboarding/testar/_client.tsx`) · protótipo ``#/onboarding/testar``
- [ ] "Continuar", "Pular" — ``/onboarding/testar`` (`app/onboarding/testar/_client.tsx`) · protótipo ``#/onboarding/testar``
- [ ] "Ele está pensando...", ensaio falhou, sem texto, agente não montado/rascunho — ``/onboarding/testar`` (`app/onboarding/testar/_client.tsx`) · protótipo ``#/onboarding/testar``

#### Convidar equipe (3)

- [ ] E-mails (um por linha, máx. 20) e papel "O que essas pessoas podem fazer" — ``/onboarding/invite-team`` (`app/onboarding/invite-team/_form.tsx`) · protótipo ``#/onboarding/equipe``
- [ ] "Enviar convites", "Pular por enquanto", "Copiar link" dos não entregues — ``/onboarding/invite-team`` (`app/onboarding/invite-team/_form.tsx`) · protótipo ``#/onboarding/equipe``
- [ ] "Esta instalação ainda não envia e-mail" — ``/onboarding/invite-team`` (`app/onboarding/invite-team/page.tsx`) · protótipo ``#/onboarding/equipe``

#### Concluído (3)

- [ ] "Tudo pronto!"/"Quase lá!" com resumo (você pulou / ainda não) — ``/onboarding/done`` (`app/onboarding/done/_client.tsx`) · protótipo ``#/onboarding/pronto``
- [ ] "O que mais tem aqui"; aviso de plano sem agentes de IA (link Plano e cobrança) — ``/onboarding/done`` (`app/onboarding/done/_client.tsx`) · protótipo ``#/onboarding/pronto``
- [ ] "Começar a usar" — ``/onboarding/done`` (`app/onboarding/done/_client.tsx`) · protótipo ``#/onboarding/pronto``

### Etapa 28 — Páginas públicas (11 funções)

#### Agendar reunião (3)

- [ ] Explica Agentes Arvisx (serviço sob medida), "Esta reunião é para / Não é para", "O que trazer" — ``/agendar`` (`app/agendar/page.tsx`) · protótipo ``#/agendar``
- [ ] Checkbox de confirmação libera o calendário embutido (30 min, Google Meet) — ``/agendar`` (`components/landing/CartaoDaAgenda.tsx`) · protótipo ``#/agendar``
- [ ] "Voltar ao site"; rodapé Termos, Privacidade, Exclusão de Dados — ``/agendar`` (`app/agendar/page.tsx`) · protótipo ``#/agendar``

#### Vitrine da Agenda (2)

- [ ] "Kit visual da Agenda": grade, trilhas de cor, painel de marcar, estados — ``/vitrine-agenda`` (`app/vitrine-agenda/_client.tsx`) · protótipo ``#/vitrine-agenda``
- [ ] "Novo agendamento", "Período anterior/Próximo período" (demonstração) — ``/vitrine-agenda`` (`app/vitrine-agenda/_client.tsx`) · protótipo ``#/vitrine-agenda``

#### Exclusão de dados (2)

- [ ] Seções: O que cobre, Como pedir, O que acontece, Contato (mailto) — ``/exclusao-de-dados`` (`app/exclusao-de-dados/page.tsx`) · protótipo ``#/exclusao-de-dados``
- [ ] Com código: "Pedido de exclusão concluído", código não reconhecido, sem autorização do Facebook — ``/exclusao-de-dados`` (`app/exclusao-de-dados/page.tsx`) · protótipo ``#/exclusao-de-dados``

#### Termos (produto) (1)

- [ ] Termos de Uso em 9 seções; link para Privacidade — ``/legal/terms`` (`app/legal/terms/page.tsx`) · protótipo ``#/termos``

#### Privacidade (produto) (1)

- [ ] Política de Privacidade (dados, uso, retenção, direitos, Dados do Google); pode redirecionar para política própria — ``/legal/privacy`` (`app/legal/privacy/page.tsx`) · protótipo ``#/privacidade``

#### Termos (site) (1)

- [ ] Termos de uso do Arvisx CRM em 14 seções — ``/termos-de-uso`` (`app/termos-de-uso/page.tsx`) · protótipo ``#/termos-de-uso``

#### Privacidade e cookies (1)

- [ ] Política de privacidade e cookies em 13 seções — ``/privacidade-e-cookies`` (`app/privacidade-e-cookies/page.tsx`) · protótipo ``#/privacidade-e-cookies``

### Etapa 29 — Erros e bloqueios (10 funções)

#### Sem permissão (1)

- [ ] "403 — Sem permissão" + Voltar / Voltar pra Inbox — ``/403`` (`app/403/page.tsx`) · protótipo ``#/403``

#### Erro interno (1)

- [ ] "500 — Erro interno" + Voltar — ``/500`` (`app/500/page.tsx`) · protótipo ``#/500``

#### Manutenção (1)

- [ ] "503 — Em manutenção. Voltamos em alguns minutos" + Voltar — ``/503`` (`app/503/page.tsx`) · protótipo ``#/503``

#### Erro público (1)

- [ ] Boundary de erro das telas públicas — ``(public)/*`` (`app/(public)/error.tsx`) · protótipo ``#/500``

#### Conta suspensa (4)

- [ ] "Conta suspensa": falta de pagamento, administrativo ou motivo; contato de suporte (mailto) — ``/account-suspended`` (`app/account-suspended/page.tsx`) · protótipo ``#/conta-suspensa``
- [ ] "Pagamento": painel da assinatura, link de pagamento, trocar forma de pagamento, escolher plano — ``/account-suspended`` (`app/account-suspended/page.tsx`) · protótipo ``#/conta-suspensa``
- [ ] "Solicitações LGPD": lista e detalhe dos pedidos (continuam com prazo) — ``/account-suspended`` (`app/account-suspended/page.tsx`) · protótipo ``#/conta-suspensa``
- [ ] "Sair" — ``/account-suspended`` (`app/account-suspended/page.tsx`) · protótipo ``#/conta-suspensa``

#### Acesso revogado (1)

- [ ] "Acesso revogado" + botão Sair — ``/acesso-revogado`` (`app/acesso-revogado/page.tsx`) · protótipo ``#/acesso-revogado``

#### Acompanhamento encerrado (1)

- [ ] "Encerre o acompanhamento para continuar"; banner "Sair do acompanhamento" — ``/support-ended`` (`app/support-ended/page.tsx`) · protótipo ``#/acompanhamento-encerrado``

## Progresso da fidelidade — 21/12 (ia-vix)

Branch `fidelidade/ia-vix`. Só o desktop (1440) foi conferido. **celular: aguarda protótipo mobile.**

| Tela (app ↔ protótipo) | Situação |
|---|---|
| `/app/ai` ↔ `#/ia` | em andamento: NavHub eyebrow da casca, seções Montar/Ensinar/Acompanhar; falta conferir a foto depois do respiro novo e o cartão do Vix (`#/ia/vix`, sem tela no app) |
| `/app/ai/agents` ↔ `#/agentes` | em andamento: estrutura igual na foto do run 50891654855 (Configurar, abas, cartão com conversas, versão, "há X"); falta o retoque fino de espaçamento |
| Editor do agente ↔ `#/agentes/lia`, `#/agentes/a2` | em andamento: seletor de operação, papéis em abas e aba "Propostas" feitos; falta a foto depois da correção |
| Novo agente ↔ `#/agentes/novo` | não começado |
| Agente de voz ↔ `#/agentes/voz` | não começado |
| Conhecimento ↔ `#/agentes/conhecimento`, `#/ia/conhecimento` | em andamento: abas e Configurar feitos; falta conferir com material (estado com dados) |
| Follow-ups e Fila ↔ `#/ia/followups` | em andamento: estrutura igual na foto do run 50882052354 (abas de Automações, Fila com contador, menu ⋯, vN); falta a foto com o banco completo |
| Fluxos de atendimento ↔ `#/atendimento/fluxos` | em andamento: coluna Etapas, menu ⋯ e abas Setores/Distribuição/Fluxos feitos; falta a foto |
| Uso de IA ↔ `#/ia/uso` | em andamento: quase igual no run 50882052354 (Editar limite no cabeçalho, indicadores sem caixa); falta a largura dos seletores |
| Skills, Memória, Roteadores, Credenciais, Provedores, Casos, Execuções ↔ `#/agentes/*` | em andamento: título e frase do protótipo, Configurar e abas da área feitos; falta a foto |
| Propostas da IA, Central de avisos, Evolução, Equipe pronta ↔ `#/ia/*` | em andamento: título e frase do protótipo feitos; falta a foto |
| Vix aberto e modo guia ↔ `vix-hud` | em andamento: cartões Saúde do sistema e Agentes com dado real no run 50891654855 (claro e escuro); "O que posso pedir" fica abaixo da implantação, fora da área visível; falta "Seu teste" com assinatura em teste e o cabeçalho/rodapé do desenho |

## Progresso da fidelidade — 22/12 (ia-vix)

Construído o que a 2ª rodada tinha deixado de fora (regra "construir o que falta"):

| Elemento do protótipo | Agora no app | Função ligada |
|---|---|---|
| Anel "Agenda" da Saúde do sistema (HUD) | terceiro anel, valor em %, legenda "Em ordem" / "N aviso(s)" / "Nenhum ainda" | `saudeDaAgenda` em `lib/assistente/painel-do-hud.ts`: tipos de agendamento ativos + contas do Google Agenda (`calendar_connections.status`) |
| "Simulador: hoje, 14:32" na linha do agente (HUD) | hora da última prévia do agente; "sem teste" sem prévia | `ai_agent_runs` com `is_dry_run = true` (o teste do editor) |
| Rodapé do HUD: Mandar um print · Diagnóstico completo · Central de ajuda · Esc fecha | linha de atalhos abaixo do campo (tela larga) | print: campo `imagem` em `POST /api/v1/assistente/mensagens` (PNG/JPEG/WebP, ~2 MB, reduzido no navegador a 1600 px), junto da última fala, sem gravar; diagnóstico: pergunta ao Vix; ajuda: `/app/ajuda` |
| Página `#/ia/vix` | `/app/ai/vix`, cartão "Vix" no hub de IA logo depois de Equipe pronta, com o subtítulo | abas Conversas anteriores (abre a conversa no HUD), Implantação (a trilha do Vix; Me leva até lá / Faz comigo / Faz pra mim abrem o HUD no passo) e Resumo do dia (números, por onde começar, perguntas, "Mostrar o resumo de manhã"). "Abrir o Vix" abre o HUD. `abrirOVix(pedido)` em `components/assistente/presenca.ts` |

Desvios desta rodada:

| Antes (protótipo) | Agora |
|---|---|
| Aba "Estados e ações" em `#/ia/vix` | Não entrou: é a vitrine dos estados do painel (botões de demonstração, sem função); os mesmos estados aparecem no próprio HUD. **Desvio aprovado pelo dono em 22/12** |
| "Ver na tela (protótipo)" e o cartão "Fechamento" na aba Implantação | Não entraram: são cenas do protótipo; o fechamento real aparece no HUD quando a implantação termina |
| Página do Vix nos planos | **Decisão do dono (22/12): vale em todo plano.** `/app/ai/vix` é página livre (`PAGINAS_LIVRES`) e entra na lista de todo plano (`TELAS_LIVRES_DO_CATALOGO` em `destinosDoPlano`), como as essenciais: o cartão aparece no hub de IA de todo plano, inclusive os de lista fixa, e o editor de /admin/cobranca não a mostra para marcar. Não conta como "o plano tem IA" (`planoIncluiGrupo`), então o motor de IA não liga por causa dela. Efeito: no Essencial o hub de IA abre só com o cartão do Vix, e o grupo Agente de IA do menu mostra só o Vix |
| Selo do modelo no cartão do agente com o nível ("Equilibrado") | O modelo real ("anthropic · claude-sonnet-4-6"): o app não tem nível de modelo |
| Editor do agente abre no modo simples com o aviso de ajustes avançados | Abre no avançado quando o agente já tem ajuste avançado (doc 434); sem ajuste, simples como no protótipo. O aviso usa o `Aviso` da casca |
| Novo agente com chave sempre à vista, bases, passagem e follow-up no formulário | "Quem é este agente" (Nome, Descrição, Empresa de IA, Modelo) e "As instruções dele" (Instruções, Número conectado), como no protótipo; "Chave de acesso" só quando a empresa de IA pede; bases, passagem para pessoa e follow-up ficam no editor depois de criar |
| Agente de voz com aba RAG | Campos numéricos do RAG dentro de "Modelo" (o protótipo não tem a aba) |
| Hub da IA sem "Aviso no WhatsApp" | O cartão continua (função que existe no app, no bloco Acompanhar) |
| Telas com dados de exemplo (agentes, follow-ups, fluxos, uso) | O banco das fotos é neutro: listas vazias mostram o aviso do vazio; nada de exemplo do protótipo no app |

Conferência por foto (1440, claro e escuro), run 51060053339 (HEAD 071ae0398) e 51062764998 (HEAD 1fb091795, hub e voz):

| Tela (app ↔ protótipo) | Estado |
|---|---|
| `/app/ai` ↔ `#/ia` (NavHub novo da casca, `eyebrow`) | IGUAL: blocos Montar / Ensinar / Acompanhar, ordem e nomes; ícones do protótipo passam ao NavHub (`icon` do cartão) |
| `/app/ai/agents` ↔ `#/agentes` | IGUAL: avatar colorido com a órbita quando publicado, busca em `surface-2`, filtros, cartão |
| `/app/ai/agents/:id` ↔ `#/agentes/lia` | IGUAL: barra Publicado · editando a vN · rascunho sem publicar, operação, abas de papel; desvio do modo avançado acima |
| `/app/ai/agents/new` ↔ `#/agentes/novo` | IGUAL (desvio da chave acima) |
| `/app/ai/agents/<agente de voz>` ↔ `#/agentes/voz` | IGUAL: abas Geral · Modelo · Voz · Guardrails, "Agent ativo" à direita, subtítulo "Liga e atende por telefone" |
| `/app/ai/followups` e `?aba=fila` ↔ `#/ia/followups` | IGUAL: abas no peso do protótipo, contador da Fila, vazio só com o título |
| `/app/ai/usage` ↔ `#/ia/uso` | IGUAL: cartão do orçamento do kit com a régua de 6px em ouro |
| `/app/ai/atendimento` ↔ `#/atendimento/fluxos` | IGUAL: "Importar", guia rápido |
| HUD `vix-aberto` claro | Tema certo na foto com a espera de 1500 ms; o conteúdo segue o estado do banco das fotos (implantação em andamento) |

Celular: aguarda o protótipo mobile (sem mudança de celular).
## Progresso da fidelidade — 21/12 (inbox)

Branch `fidelidade/inbox`. As fotos são do workflow `fotos-visual`, tiradas com o banco completo da infra-fotos.

| Tela (app ↔ protótipo) | Estado | Run conferido / o que falta |
| `/app/inbox` ↔ `#/inbox` (lista, 1440) | IGUAL | run 50889658288. Fica de diferente só o rodapé F1 do cartão (responsável + chip do canal), que foi aprovado, no lugar de "Entrou por…". |
| `/app/inbox/<id>` ↔ `#/inbox/c/v1` (cabeçalho, faixas, composer, 1440) | IGUAL | run 50889658288. As faixas, a sugestão com "Usar", os chips de respostas rápidas (com grupos) e a nota com a lixeira foram conferidos. |
| Conversa: cartão de passagem, imagem e áudio no meio do fio | em andamento | As fotos com o fio rolado (`inbox-rolagem`, run disparado em 63f67eb9cc) ainda não foram conferidas. |
| Painel do contato (topo até o Lead em destaque, 1440) | IGUAL | run 50889658288. |
| Painel do contato (Demandas para baixo: Agenda, Ofertas, Atividade…) | em andamento | Falta conferir as fotos do painel rolado (`inbox-rolagem`). |
| `/app/inbox/comentarios` ↔ `#/comentarios` (1440) | em andamento | Cabeçalho, "Atualizar" e filtros estão iguais (run 50882742463). Falta conferir o cartão de comentário: o banco das fotos não tem comentários. |
| Estados: sem conversa, vazia, carregando | não começado | — |
| Celular (390) | aguarda protótipo mobile | O que já mudou no celular nesta rodada fica. A troca md→lg foi desfeita e espera o protótipo. |
## Progresso da fidelidade — 21/12 (funil-contatos)

Branch `fidelidade/funil-contatos`. Último run de fotos conferido: 50889719466 (antes do cartão novo). Nenhuma tela está IGUAL com foto conferida ainda.

| Funil, cabeçalho/barra/chips/resumo (`/app/pipelines/:id` ↔ `#/funil`) | Em andamento: feito; falta conferir no escuro pela foto |
| Funil, cartão | Em andamento: corpo novo (tarefas · arquivo · sem ler, próximo passo, Mover; "+" de venda no ⋯) sem foto do app conferida; testes de cartão antigos ainda a atualizar (ConversaSlot, ContatoNoCard, fechamento no cartão) |
| Funil, total da coluna sem centavos / ponderado embaixo | Em andamento: código feito; testes de total (`total-da-coluna-respeita-a-moeda`, `previsao-respeita-a-moeda`) a atualizar |
| Funil, Status começa em "Abertos" | Em andamento: código feito; testes de filtro a conferir |
| Gaveta do lead (`?lead=` ↔ `#/funil/n`) | Não começado (título "Lead", Próximo passo/Feito, Conversar/Marcar/Proposta, Editar/Responsável/Outro funil) |
| Página do lead (`/app/leads/:id` ↔ `#/funil/dossie`) | Não começado (Perdido/Ganho no cabeçalho, cartão com avatar/valor, seções) |
| Lista (`?visao=lista`) | Não começado (conferência foto a foto) |
| Calendário (`?visao=calendario`) | Não começado |
| Funis (`/app/kanban?lista=1` ↔ `#/funil/funis`) | Não começado |
| Configurar etapas (`#/configuracoes/etapas`, `#/funil/configurar`) | Não começado |
| Arquivado, Duplicados | Não começado |
| Contatos (`/app/contacts` ↔ `#/contatos`) | Em andamento: quase igual; falta nome sem quebrar, telefone formatado, etiqueta com BolinhaDaEtiqueta |
| Ficha do contato (`/app/contacts/:id` ↔ `#/contatos/c1`) | Não começado (sem abas, "‹ Contatos", avatar grande, selos, Conversar/Chamar/Editar/⋯) |
| Empresas, Pessoas e detalhes | Em andamento: sem conferir com dado |
| Celular (390) | celular: aguarda protótipo mobile (abas de etapa e botão "Novo" do funil não feitos) |
## Progresso da fidelidade — 22/12 (funil-contatos)

Branch `fidelidade/funil-contatos`, casca mesclada até `ee4f19cb1`. Fotos conferidas: runs `51058312653`, `51061022372` e `51067916354`. Empresas, Pessoas, Duplicados e Arquivado passaram para a frente funil-contatos-b em 22/12.

| Funil (`/app/pipelines/:id` ↔ `#/funil`) | Quase igual: cartão sem faixa vazia, ícone Mover, filtros com seta e bolinha da etapa só com "Cor na coluna". Falta conferir a foto nova |
| Gaveta do lead (`?lead=` ↔ `#/funil/n/d1`) | Quase igual na foto clara; o telefone legível entrou depois dela |
| Dossiê do lead (`/app/leads/:id/pagina` ↔ `#/funil/dossie/d1`) | Estrutura igual; o subtítulo com o nome do contato e a coluna à esquerda entraram depois da foto. O corpo das seções ainda é o do app |
| Funis (`/app/kanban?lista=1` ↔ `#/funil/funis`) | Quase igual, claro e escuro: "N leads abertos" no ar. A faixa do Roteiro guiado depende do estado do guia |
| Contatos (`/app/contacts` ↔ `#/contatos`) | Quase igual; nome e telefone sem quebra entraram depois da foto |
| Ficha do contato (`/app/contacts/:id` ↔ `#/contatos/c1`) | Sem abas, com a barra do protótipo; a foto não foi comparada célula por célula |
| Meta de vendas (`/app/settings/metas` ↔ `#/funil/configurar/metas`) | Quase igual na foto clara: dois números, indicador em rádios, Descartar/Salvar no rodapé, tabela "Metas deste mês" (vazia no banco das fotos) |
| Conversões (`/app/settings/conversoes` ↔ `#/funil/configurar/conversoes`) | Abas Meta/Google Ads/Quem chegou pelo site/Pendências feitas, falta foto. O corpo de cada cartão (Descartar/Salvar em rodapé, "Outros envios à Meta") ainda é o do app |
| Etapas do funil (`/app/settings/tenant/pipelines` ↔ `#/funil/configurar/etapas`) | Pendente. O protótipo é outra tela: seletor de funil, lista de etapas com dias, Ganho/Perdido, "Etapa selecionada". Um rascunho do seletor quebrou 19 testes da sanfona (#4083) e da busca (#4593) e foi guardado fora do branch |
| Lista (`?visao=lista`) | Colunas do protótipo, falta foto |
| Calendário (`?visao=calendario` ↔ `#/funil/calendario`) | Pendente. O protótipo é uma página própria ("Funil — calendário", "Fechamento previsto" como campo padrão, Mês/Semana); o app pede campo de data personalizado |
| Celular (390) | Aguarda o protótipo mobile |

## Desvios da rodada de fidelidade — frente agenda-propostas (21/12/2026)

Só o que o protótipo não mostra no mesmo lugar; nenhuma função saiu.

| Tela | Antes | Agora |
| Agenda | "Quadro" (uma linha por pessoa) no alternador Dia/Semana/Mês | Botão "Ver em quadro" no cartão Pessoas da coluna (o alternador fica Dia/Semana/Mês, como no protótipo) |
| Agenda | Histórico abaixo da grade, na mesma tela | Página própria `/app/agenda/historico` (mesmos painéis de remarcar/cancelar/confirmar, sem a grade) |
| Agenda | "Lista de espera" só com o módulo instalado (404 sem ele) | Botão sempre à vista; sem o módulo a página explica como ligá-lo |
| Agenda | Turmas e reservas coletivas abaixo do cabeçalho da Agenda | Na página do Histórico, como no protótipo |
| Agenda | Filtro de pessoas em avatares | Seletor "Todos" / pessoa no cartão Pessoas |
| Propostas | Sem link público da proposta | "Copiar link" copia o endereço interno da proposta (o app não tem link público) |
| Propostas | PDF só pela prévia | "PDF" baixa a mesma prévia (`/previa`) |
| Configurar › Propostas / Modelos | Telas em Configurações | Mesmas URLs, com o topo do protótipo ("Propostas › Configurar", Voltar, abas); o menu Configurar da área leva a elas |
| Tarefas | Visões escondidas no celular | Continuam escondidas abaixo de `md` (calendário e quadro não cabem em 390px); o celular mostra a lista |
| Planos de tarefa | Passos por extenso no cartão; editor no meio da página | Cartão com o resumo do protótipo ("N passos · de D+a a D+b"); editor na gaveta "Plano de tarefa"; descrição e passos no Editar |
| Agenda (22/12) | Novo agendamento em gaveta | Modal pequeno (560px) sobre a Agenda, "Marcar horário"; o formulário fica numa coluna |
| Agenda (22/12) | Escolha "Horários livres de" (tipo) numa barra acima da grade | Cartão "Horários livres de" na coluna da esquerda, abaixo de Pessoas (o protótipo não tem a barra) |
| Agenda (22/12) | Detalhe do compromisso em gaveta | Modal sobre a grade (como o `e3`); o conteúdo é o mesmo |
| Agenda (22/12) | Cancelar compromisso em gaveta | Modal "Cancelar agendamento" com "Motivo do cancelamento" |
| Tarefas (22/12) | Descrição da tarefa visível na linha; Editar e Apagar como ícones | Descrição no título (dica ao passar o mouse); Concluir/Reabrir, Editar e Apagar no menu "⋯" (Apagar pede confirmação) |
| Tipos de agendamento (22/12) | Configurar, Editar e Desativar como botões na linha; categoria e local na linha | Menu "⋯" da linha (Reativar segue à vista, como no protótipo); categoria e local no Editar |
| Tipos de agendamento (22/12) | Título da tela = título da agenda ("Agendamentos") | "Tipos de agendamento · Agenda › Configurar" com as abas Tipos / Aviso; o título da agenda continua em Regras gerais |
| Aviso de agendamento (22/12) | "Usar o mesmo número" como interruptor; frase da noite solta abaixo do cartão | Caixa de marcar em "Quem recebe"; a frase da noite entra no aviso azul do topo, junto da frase do que chega |
| Nova proposta (22/12) | Quadro "Como funciona" no topo | Saiu (o protótipo não tem); a dica "A proposta será vinculada ao lead e ao contato correspondente." diz a quem ela fica ligada |
| Agenda, grade (22/12) | Semana sempre com 7 dias | Só os dias em que a empresa atende: a união das jornadas da equipe (`attendant_availability`); sem jornada nenhuma, seg–sex como o protótipo. Hoje e dia com compromisso aparecem mesmo fora da lista (nada some). O app não tem "horário de funcionamento" da organização; a jornada é a fonte |
| Marcar horário (22/12) | Protótipo: "O cliente recebe a confirmação e um lembrete no dia anterior." e "Marcar e avisar" sempre | O app não manda confirmação ao marcar; manda o LEMBRETE do tipo. A frase diz o lembrete com a antecedência real do tipo e o botão vira "Marcar e avisar" só com lembrete ligado, cliente vinculado e cliente que aceita mensagem; senão, sem frase e "Confirmar". O botão segue ao lado do horário escolhido (ele só existe depois de escolher o horário) |
| Detalhe do compromisso (22/12) | Protótipo: faixa "Confirmação enviada ontem. Fulano confirmou…" | A faixa diz "Lembrete enviado ao cliente em …" e só aparece com a mensagem do lembrete gravada como enviada/entregue/lida (não o carimbo `reminder_sent_at`, que é gravado antes do envio). Atalhos da equipe ao lado do contato: ligar (`tel:`), abrir a conversa (só com conversa vinculada) e e-mail (só com e-mail) |
| Tipos de agendamento, cartão Lembretes (22/12) | Protótipo: um cartão com a lista de lembretes e "Adicionar lembrete" | No app o lembrete é por tipo. O cartão lista cada tipo com o resumo do que está gravado (antecedências, texto próprio/padrão, modelo fora das 24 h) e o botão leva ao Editar daquele tipo ("Ligar lembrete" quando está desligado) |
| Detalhe do compromisso, cancelar (22/12) | Motivo e "Cancelar agendamento" no meio do corpo | No rodapé do modal, como o protótipo: "Cancelar horário" abre o motivo; cancelar continua exigindo o motivo e a mesma revisão |
| Tarefas, frase do topo (22/12) | — | Sem mudança: a frase só aparece para quem a RLS recorta (`escopoDaTelaDeTarefas`, espelho de `crm_tasks_select`), e o texto segue o modo: "as suas e as que você criou" (own) ou "…e as que ainda não têm responsável" (own_and_unassigned). Conferido no código |

Progresso da frente agenda-propostas (21/12/2026, 17:45): celular: aguarda protótipo mobile. Os itens de celular da Agenda (fileira de dias + lista do dia) e o Novo agendamento em modal seguem PENDENTES.

## Progresso da fidelidade — 21/12 (agenda-propostas)

Branch `fidelidade/agenda-propostas`. Fotos do app conferidas no run 50891638767 (banco completo), só desktop 1440 claro. O run 50895265375 (HEAD aa41e86854) não foi conferido.

**celular: aguarda protótipo mobile.** Nada de celular foi ajustado depois do aviso de 21/12.

| `/app/agenda/historico` ↔ `#/agenda/historico` | IGUAL no desktop (run 50891638767) |
| `/app/proposals` ↔ `#/propostas` | Em andamento. Números, busca, chips, cliente e "Atualizada" prontos. Falta a altura do cartão dos números (componente `Contadores`, da casca) e conferir a largura de 172px no run novo |
| `/app/agenda` ↔ `#/agenda` | Em andamento. Cabeçalho, barra e coluna prontos. Falta o cabeçalho da grade (`AgendaInterativa`) e o Novo agendamento em modal (ainda gaveta) |
| `/app/tasks` ↔ `#/tarefas` | Em andamento. Chips, seletor, abas e frase prontos. Falta a linha da tarefa (etiquetas à direita, menu ⋯) |
| `/app/proposals/:id` ↔ p2 / p6 | Em andamento. PDF, Copiar link, cliente e número feitos; foto não conferida |
| `/app/proposals/novo` ↔ `#/propostas/nova` | Em andamento. Feito; foto não conferida |
| Configurar › Propostas e Modelos de proposta | Em andamento. Feito; foto não conferida |
| `/app/agenda/lista-de-espera` | Em andamento. Feito (aviso sem o módulo); foto não conferida |
| `/app/tasks/planos` ↔ `#/tarefas/planos` | Em andamento. Resumo e gaveta feitos; foto não conferida |
| `/app/agenda/avisos`, detalhe `#/agenda/e/e3`, `#/agendar`, tipos (`#/configuracoes/tipos-agendamento`) | Não começado nesta rodada |
| Escuro e 390 de todas as telas | Não conferido; celular aguarda protótipo mobile |

## Progresso da fidelidade — 22/12 (agenda-propostas)

Branch `fidelidade/agenda-propostas`. Casca mesclada (96319ba7b2): `Contadores` da casca no lugar da variante local, Dialog 520px. Fotos: run 51045946753 conferido (claro, 1440); o run do HEAD do fim do dia está no relatório. Celular: aguarda protótipo mobile.

| `/app/agenda/historico` ↔ `#/agenda/historico` | IGUAL (run 50891638767) |
| `/app/agenda` ↔ `#/agenda` | Grade como o protótipo (hora 56px, cabeçalho do dia com número grande, hoje em ouro, cartão do evento com a barra e "início–fim · nome"). Novo agendamento em modal (run 51045946753) |
| Detalhe `#/agenda/e/e3` | Modal sobre a grade; falta conferir a foto |
| `/app/agenda/lista-de-espera` | Coluna de 880px, formulário com Descartar, inscrição em duas colunas, fila em tabela |
| `/app/agenda/avisos` ↔ `#/agenda/configurar/avisos` | Topo de Configurar com abas, aviso azul, seções Quem recebe / Opções, teste e últimos avisos em cartões |
| `/app/settings/tenant/agenda` ↔ `#/agenda/configurar/tipos` | Topo de Configurar, tabela com situação e menu ⋯. Pendente: a moldura de Configurações em volta (pedido à casca); o cartão "Lembretes" do protótipo é por tipo no app (fica no Editar) |
| `/app/proposals` | Contadores da casca (~102px), valores sem centavos |
| `/app/proposals/:id`, `/novo`, Configurar | Itens sem centavos, tabela como o protótipo; Nova proposta com os textos "Lead" |
| `/app/tasks`, `/app/tasks/planos` | Linha da tarefa como o protótipo, menu ⋯; cartão do plano no tamanho certo |
| `#/agendar` | O protótipo não desenha a rota (fica em branco); o Novo agendamento é o modal |
| Escuro e 390 | Escuro: conferir no run final; celular aguarda protótipo mobile |

## Progresso da fidelidade — 22/12, fim do dia (agenda-propostas)

Fotos conferidas lado a lado com o protótipo (paleta "Cinza claro"), 1440, claro e escuro: runs 51076080270 (9eac8c38a) e 51080224226 (41b874648). Celular: aguarda protótipo mobile.

| `/app/agenda/historico` ↔ `#/agenda/historico` | IGUAL |
| `/app/proposals` ↔ `#/propostas` | IGUAL (claro e escuro) |
| `/app/proposals/:id`, `/app/proposals/novo` | IGUAL (claro e escuro) |
| Configurar › Propostas e Modelos | IGUAL (dicas em 13px a partir de 745ddbeb5) |
| `/app/tasks` ↔ `#/tarefas` | IGUAL a partir de 745ddbeb5 (subtítulo 16px, contagem do grupo 12px). "Todos os setores" e a frase do topo dependem do dado, como no protótipo |
| `/app/tasks/planos` | IGUAL (subtítulo 16px a partir de 745ddbeb5) |
| `/app/agenda/lista-de-espera` | IGUAL |
| `/app/agenda/avisos` ↔ `#/agenda/configurar/avisos` | IGUAL (rótulos e dicas 13px a partir de 745ddbeb5). Abas 7px mais altas no protótipo: peça da casca (`CabecalhoDeConfigurar`) |
| `/app/settings/tenant/agenda` ↔ tipos | IGUAL, com o cartão Lembretes por tipo (desvio registrado) |
| `/app/agenda` ↔ `#/agenda` | IGUAL; a semana mostra os dias de atendimento (seg–sex sem jornada; sábado aparece porque há compromisso nele). " · hoje" cabe a partir do commit seguinte |
| Detalhe `#/agenda/e/e3` | IGUAL na ordem do protótipo (contato com atalhos, presença, quem conduz, Meet e sincronização, cancelar no rodapé); faixa só com lembrete enviado de verdade |
| Novo agendamento (modal) | IGUAL; "Marcar e avisar" e a frase só quando o tipo avisa (desvio registrado) |
| `#/agendar` | O protótipo não desenha a rota |

## Progresso da fidelidade — 21/12 (operacao)

Branch `fidelidade/operacao`. Fotos do app com o banco completo: run 50885360053 (antes dos últimos ajustes). Nenhuma tela foi dada como IGUAL: os ajustes depois desse run ainda não têm foto conferida.

| --- | --- |
| `/app/radar` ↔ `#/radar` | em andamento: contadores 150px, nome de quem atende e linha 14px feitos; falta conferir a foto nova |
| `/app/templates` ↔ `#/respostas` | em andamento: busca, confirmação de Excluir grupo e atalho sem "//" feitos; falta o ícone do vazio e a foto nova |
| `/app/connections` (+`/nova`) ↔ `#/conexoes`, `#/conexoes/nova` | em andamento: Adicionar canal, Novo canal, Configurar da área e seções do cartão (títulos, ícones, interruptor à direita) feitos; falta conferir a foto; oficial, social, voz e modelos não começados |
| `/app/campaigns` (+`:id`) ↔ `#/campanhas`, `#/campanhas/c3` | em andamento: etiquetas com bolinha, datas dd/mm, select, contadores 150px, "Progresso do envio", chips do kit feitos; nova e configuração não começados |
| `/app/cadencias` ↔ `#/cadencias` | em andamento: etiquetas, aviso e "Desativada" conferidos no run 50885360053; título do `.kitem` 18px (é do `ItemDaGrade` da casca, o protótipo usa 16px); construtor `c1` não começado |
| `/app/automacoes`, `/automacoes/webhooks`, `/automacoes/followups` ↔ `#/automacoes…` | em andamento: rotas, redirects, abas e Configurar da área feitos; falta a foto; designer não começado |
| `/app/cold-call` ↔ `#/cold-call` | em andamento: fila e estados sem funil/erro no kit; o banco das fotos não tem funil de cold call, então a fila não tem foto; ligar e concluída não começados |
| `/app/integrations/nuvemshop` ↔ `#/integracoes/nuvemshop` | em andamento: cabeçalho e ícone feitos; falta a foto |
| `/app/activities` ↔ `#/atividades` | em andamento: contadores `.stat` e cartões do kit feitos; falta a foto |
| `/app/calls` ↔ `#/chamadas` | em andamento: ícone em Nova ligação e etiquetas coloridas feitos; o banco das fotos não tem chamadas; `k1` não começado |
| `/app/imports` ↔ `#/importacoes` | em andamento: Importar arquivo em gaveta, etiquetas e números à direita feitos; detalhe `i1` não começado |
| `/app/products` ↔ `#/produtos` | em andamento: tabela com ⋯, busca, janela de importar e cartão do feed feitos; falta a foto |
| `/app/prospecting` ↔ `#/prospeccao` | não começado (só a foto) |
| `/app/ads/meta`, `/app/integracao-dados`, `/app/extensions`, `/app/comandas`, `/app/honorarios`, `/app/operacao` | não começados |

Celular: aguarda protótipo mobile.
## Progresso da fidelidade — 21/12 (analise-admin)

Branch `fidelidade/analise-admin`. Fotos do app: run 50891251355 (HEAD 52791bed3c); o run do HEAD com a casca nova do admin (50895364165) ainda não foi conferido. Nenhuma tela está IGUAL com foto conferida.

**celular: aguarda protótipo mobile** (nada de layout de celular mexido de propósito; a casca nova do admin tirou a busca da barra do hambúrguer no celular, ela segue dentro da gaveta).

| Tela (app ↔ protótipo) | Status |
| /admin (Dashboard) ↔ #/admin | em andamento: casca (menu OPERAÇÃO/CLIENTES/CANAIS/PLATAFORMA em mono, tarja, aviso sem SMTP no conteúdo), KPIs e "Alertas ativos" refeitos pelo protótipo (2db0b8ca1a); falta conferir a foto do run 50895364165 |
| /app/audit ↔ #/auditoria | em andamento: coluna Ator mostra o nome (2db0b8ca1a); falta conferir a foto |
| /app/metrics ↔ #/desempenho | em andamento: estrutura igual no run 50891251355; sobra o texto técnico `visibility_mode="own"` na nota de "Clientes que repetiram depois da passagem" |
| /app/ajuda ↔ #/ajuda | em andamento: perto de igual, falta conferir com dado |
| /app/faturamento ↔ #/faturamento | em andamento: dado da infra chegou (ccdfd15d7b), falta conferir |
| /app/crm ↔ #/crm | casca `164bc375a` mesclada (51070301198): contagens e ícones batem; pendente da casca: "Funis"/"Negócios por etapa" no lugar de "Funil"/"Leads por etapa" e a ordem dos atalhos depois da 2ª linha |
| /app/analise ↔ #/analise | em andamento: falta conferir com dado |
| /app/analise/leads ↔ #/analise/leads | em andamento: falta conferir com dado |
| /app/fora-do-plano ↔ #/fora-do-plano | em andamento: falta conferir com dado |
| /app/lgpd/requests ↔ #/lgpd | em andamento: falta conferir com dado |
| /admin/tenants, users, sistema, modulos, cobranca, incidents, audit, inbox, email, meta, google, microsoft, destinos-internos, cadastro, lgpd ↔ #/admin/* | não começado (só herdam a casca nova; falta o conteúdo do completo-admin.js e o aviso SMTP abaixo do título via `CabecalhoDoAdmin`) |
| /app/analise/conversas ↔ #/analise/conversas | não começado |
| /app/painel ↔ #/painel e #/inicio | não começado |
| /app/settings/billing ↔ #/cobranca/contratar | não começado |
| /onboarding ↔ #/onboarding/* | não começado |
| notificações ↔ #/notificacoes | não começado |
| /account-suspended ↔ #/conta-suspensa | não começado (linha `suspensa` já no filtro das fotos) |
| login, MFA, esqueci e trocar senha | fora do escopo (decisão do dono em 14/12: só as cores) |

## Progresso da fidelidade — 21/12 (casca)

Fotos do app pelo CI `fotos-visual` (banco neutro do infra-fotos), comparadas com o protótipo na paleta "Cinza claro".

| Tela (app ↔ protótipo) | Estado |
| --- | --- |
| Menu lateral (todas as telas, 1440) ↔ `nav` do protótipo | IGUAL — run 50892589682: grupos, ordem, nomes, ícones de 24px, busca, sino, recolher, "Perguntar ao Vix", cartão da conta. Itens a mais vêm do dado (módulos ligados) |
| `/app/settings` ↔ `#/configuracoes` | IGUAL — run 50892589682: título, respiro, busca que filtra, grade de 3 colunas (Você, Empresa, Acesso por sistemas). "Outras configurações" é desvio registrado |
| Moldura das subtelas `/app/settings/*` ↔ `#/configuracoes/<seção>` | IGUAL — run 50892589682: cabeçalho, "Todas as configurações", menu das seções com a atual marcada |
| `/app/settings/profile` ↔ `#/configuracoes/perfil` | em andamento: a moldura está igual; o conteúdo ainda é o do app. Falta a foto com "Trocar foto" (envio de arquivo), Nome e E-mail lado a lado, WhatsApp pessoal para avisos, Assinatura nas mensagens, Status de atendimento, Aparência e o rodapé Descartar / Salvar alterações |
| `/app/settings/tenant`, `billing`, `notifications`, `atendimento` | em andamento: moldura igual (run 50892589682); conteúdo de cada uma não conferido item a item |
| `/app/crm` (NavHub `estilo="grade"`) ↔ `#/crm` | em andamento: a peça está pronta na casca; a página ainda passa as seções antigas (troca é da frente analise-admin) |
| Respiro da página (`respiro-da-pagina` / `tela-cheia`) ↔ `.page` | IGUAL — run 50892589682 (32/40px de 1024px para cima) |
| Peças de área: `BotaoConfigurarDaArea`, `AbasDaArea`, `lib/navigation/areas.ts` ↔ `reorg.js` | prontas e testadas; o encaixe em cada tela é das frentes donas |
| `components/ui` (botão, menu suspenso, campo, área de texto, cartão) ↔ `ds.css` | em andamento: botão, menu suspenso, campo, área de texto e cartão ajustados; chips, abas internas, selos, tabelas e modal não começados |
| celular | aguarda protótipo mobile (o corte em 1024px, o cabeçalho `.mhead` e a tela "Mais" ficam no branch como estão) |


## Progresso da fidelidade — 22/12 (casca)

Fotos do app: run 51047567108 (`fotos-visual`), comparadas com o protótipo na paleta "Cinza claro".

| Item | Estado |
| --- | --- |
| Testes da casca (`dialog-base-roda-e-tem-teto`, `branding-contraste`, `branding-regua-do-produto`) | verdes. O do diálogo só falhava no Windows (globals.css com CRLF na árvore). Os de marca falhavam porque o `::selection` tinha virado `ouro-fundo`: volta para a rampa do accent (mesmo verde), que é o par que a marca do cliente recalcula |
| i18n `t(rotulo)` em `AbasDaArea` | já resolvido na casca (`t(daArea.rotulo)`, d88eed5ba2); o ia-vix acusava porque mesclou uma casca anterior: basta `git merge origin/fidelidade/casca` lá |
| `Contadores` (`.stat`) | 22/28px, rótulo e nota 12px/1.5: ~102px com nota, como o protótipo |
| `AbasDaArea` | aceita `contadores` (por `href`) e mostra o número como o `.chip__count` ("Fila 42") |
| `ItemDaGrade` (`.kitem`) | título 650 16px/1.25; subtítulo e meta 13px. IGUAL em `/app/campaigns` (run 51047567108) no que é da peça |
| Abas internas (`components/ui/tabs.tsx`, `.tabs__tab`) | 44px em qualquer tela, 600 14px, `ink-3` fora da vez, fio verde de 2px a 12px das bordas. Foto: `/app/team`, `/app/ai/proposals` |
| Tabela (`.table`) | th 600 12px sem quebra, td 14px, selecionada em `ouro-fundo`. Foto: `/app/team` |
| Modal (`.modal`) | até 520px, 20px de respiro, sem borda, título 650 18px na fonte de título, descrição em `text-muted` |
| Chip (`.chip__count`) | número em mono 600 11px, 3px 6px |
| Aviso (`.notice`) e fundos de status | `--color-{success,warning,error,info}-bg` opacos = `--c-*-soft` da b-cinza-verde (claro e escuro); corpo do aviso 13px. Foto: faixa "Sem SMTP configurado" em `/admin/dashboard` |
| `CabecalhoDaPagina` | subtítulo 16px de 1024px para cima (`.page__sub`) |
| Configurações | `/app/settings` segue IGUAL (os itens espaçados na coluna "Você" também estão assim no protótipo) |

Observado nas fotos e fora da casca: `/app/campaigns`, `/app/team` e `/app/ai/proposals` somam 24px de respiro próprio por cima do da casca (título em x=300 em vez de 276): é a página que ainda tem `p-6`.

Fotos (22/12): run 51051484254 (antes: 51049377843). Conferidas a 1440: `/app/ai/vix` e as abas Implantação e Resumo do dia (claro e escuro), o HUD aberto no escuro (3 anéis, "Simulador: …", rodapé de atalhos) e `/app/ai/proposals` e `/app/team` sem o respiro de 24px a mais (título em x=276). A foto "vix-aberto" no CLARO sai com os cartões ainda escuros e o texto apagado: a página abre no escuro guardado da foto anterior e a troca de tema tem só 250 ms antes da foto, no meio da transição e da entrada do HUD (pedido à infra das fotos: esperar mais na troca de tema do HUD). A página Vix no CI não tem conversas com o Vix (estado vazio).

Mudança na infra das fotos (22/12, ia-vix): `tests/fotos/passada-2.spec.ts` espera 1500 ms (em vez de 250) depois de trocar o tema nas fotos `vix-aberto` e `vix-modo-guia`; as outras fotos seguem com 250 ms.
Decisão aberta do dono: borda de botão/campo/chip em `border-control` (3:1, WCAG 1.4.11) em vez do `line-strong` do protótipo.

## Progresso da fidelidade — 22/12 (operacao)

Branch `fidelidade/operacao`. Casca mesclada até `e099d7943` (abas de 44px, `ItemDaGrade`, avisos opacos, tabela 14px, seta do select, interruptor 40x24): as variantes locais de abas, `ItemDaGrade`, tabela e seta saíram. Banco das fotos ganhou automações, fontes de webhook e um funil de Cold Call com 4 leads (`scripts/seed-fotos.ts`). Runs de foto conferidos: 51044311066, 51047439854, 51052307640, 51054274676 e 51056903086 (o último sem falhas).

| Tela (app ↔ protótipo) | Estado |
| --- | --- |
| `/app/radar` ↔ `#/radar` | igual na forma (run 51052307640, claro e escuro); coluna do próximo passo ajustada depois, sem foto nova |
| `/app/templates` ↔ `#/respostas` | igual na forma (run 51044311066); diferenças só de dado |
| `/app/connections` ↔ `#/conexoes` | quase: abas, aviso, detalhes e cartões conferidos (run 51052307640); respiro de 24px e ícone de funil sem foto nova. Oficial, social, voz e modelos não começados |
| `/app/connections/nova` ↔ `#/conexoes/novo` | logotipos oficiais, Configurar da área e 780px; sem foto conferida |
| `/app/campaigns` (+`:id`) ↔ `#/campanhas`, `#/campanhas/c3` | lista igual (run 51047439854); detalhe com voltar e contador "Entregues" |
| `/app/cadencias` ↔ `#/cadencias` | igual na forma (run 51052307640); o ⋯ de 32px veio depois |
| `/app/automacoes` ↔ `#/webhooks/automacoes` | igual na forma (run 51056903086): colunas, botões `sm`, linhas de 69px; contador da aba "Fila" vindo da fila de follow-ups (run 51066343622) |
| `/app/automacoes/webhooks` ↔ `#/webhooks` | igual na forma (run 51056903086): botão a 32px das abas, bolinha na etiqueta; a linha "alterado por" depende de dado |
| `/app/activities` ↔ `#/atividades` | igual na forma (run 51056903086, claro e escuro) |
| `/app/products` ↔ `#/produtos` | colunas medidas no protótipo (run 51052307640); diferenças de dado (sem foto do produto no banco das fotos) |
| `/app/imports` ↔ `#/importacoes` | igual na forma (run 51052307640) |
| `/app/cold-call` ↔ `#/cold-call` | quase (run 51066343622, claro e escuro): nome do contato na coluna "Contatos" e busca por nome do contato ou título do negócio. O ícone de upload em "Importar planilha" é do botão do Kanban: pedido à frente funil-contatos (decisão do coordenador 22/12) |
| `/app/extensions` ↔ `#/extensoes` | refeita (run 51054274676): abas da casca, busca e select do kit, Atividade recente em cartão |
| `/app/operacao` ↔ `#/operacao` | quase (run 51061326700): cabeçalho, linha do dia, botões, contadores e tabelas na medida do protótipo; "Esperando" em 14px veio depois |
| `/app/settings/meta-ads`, `/voip-trunk`, `/automacoes` ↔ `#/conexoes/configurar/*`, `#/automacoes/configurar/geral` | Configurar da área (run 51061326700): `CabecalhoDeConfigurar` da casca, fora da moldura, abas do registro. O conteúdo de cada uma não foi comparado item a item |
| `/app/integrations/nuvemshop` | só o estado "não configurada" (depende de env) |
| `/app/calls` ↔ `#/chamadas` | igual (run 51070616505, claro e escuro): "Quem é" com o nome do contato (a rota agora manda o contato). `k1` do protótipo antigo virou o modal `ec-chamada-*`, que o app já tem |
| `/app/integracao-dados` ↔ `#/integracao-dados` | igual na forma (run 51070616505, claro e escuro): motor antes do estado com bolinha, endereço em mono, aviso do teste em largura toda com ícone, Testar em contorno, guia rápido embaixo (sem o ícone de info desde o run 51073041684). A linha laranja "Nas conversas…" aparece no ERP porque o seed não tem coluna do cliente |
| `/app/ads/meta` ↔ `#/ads/meta` | conferido no estado vazio; números dependem da API da Meta |
| `/app/team` | sem `md:p-6` (achado da casca) |
| `/app/honorarios` ↔ `#/honorarios` | igual na forma (run 51073041684, claro e escuro): "Criar contrato" em modal, tabela com nome do contrato e "x de y pagas" (calculados na rota), "R$ 6.000", cartão "Parcelas — <contrato>" com "Pagar com conta" e "Adicionar parcela" em modal. A lista inteira fica em "Ver todas as parcelas" (desvio abaixo) |
| `/app/comandas` ↔ `#/comandas` | da frente analise-admin (decisão do coordenador): não mexida aqui |
| `/app/prospecting` | topo como o protótipo (run 51066343622); o resto passou para a frente operacao-prospeccao (dd922c0b4) |
| `/app/imports/:id` ↔ `#/importacoes/i1` | igual na forma (run 51070616505, claro e escuro): "Importação de <data>", contadores Certas/Conflitos/Falhas, "Só conflitos", tabela Linha · Empresa · Status · Erro · De quem é (o dono passa a ser gravado na linha em conflito), "Baixar linhas com erro (.csv)" |
| `/app/cadencias/:id` ↔ `#/cadencias/c1` | igual na forma (run 51084436281, claro e escuro; o texto do "Fim da cadência" segue as paradas ligadas no seed): construtor refeito como o protótipo: voltar, título com Pausar e "Revisar e ativar", "Nome da cadência" e "A cadência está" em duas colunas, aviso azul, abas sublinhadas, fluxo numa coluna de 760px com cartões (ícone de 40px, "n. Tipo", resumo, ⋯), "Adicionar passo aqui", Sim/Não lado a lado, "Fim deste caminho", "Fim da cadência" tracejado e "Adicionar passo". Desvios abaixo |

A régua `volta-das-subtelas-de-configuracoes` aceita o `CabecalhoDeConfigurar` nas rotas de `ROTAS_DE_CONFIGURAR_DA_AREA`.

Celular: aguarda protótipo mobile.

Desvios desta passada (operacao):

| Antes (protótipo) | Agora (app) | Por quê |
|---|---|---|
| Integração de dados: o protótipo não mostra o usuário do banco na linha do endereço | o usuário saiu da linha e continua em Editar | o protótipo mostra só host:porta/banco |
| Importação `i1`: "Mostrando 3 de 12 — baixe a lista completa." | "Mostrando N de M." | o CSV baixa só as linhas carregadas (até 500): prometer a lista completa seria falso |
| Honorários: o cartão de parcelas mostra só a próxima | igual ao protótipo; a lista inteira (pagas e futuras) mudou de lugar para "Ver todas as parcelas (N)", que expande no próprio cartão | decisão do coordenador 22/12: protótipo vence, nenhuma função some |
| Meta Ads (`/app/ads/meta`) | conferido no estado vazio | os números dependem da API da Meta (sem conta ligada no banco das fotos) |
| Cadência: zoom do canvas à esquerda (+, −, ajustar, "100%") | "Aproximar" (+), "Afastar" (⌄) e "Tamanho original" na fileira acima do fluxo, como o protótipo; o percentual mudou de lugar para a dica do "Tamanho original" | função mudou de lugar |
| Cadência: "Ações ▾" no cabeçalho colorido do cartão | ⋯ à direita do cartão com Editar, Duplicar, Excluir e, novos no menu, "Adicionar passo antes/depois" | o protótipo não tem "+" antes do primeiro passo de cada lado do ramo nem depois do último; inserir ali mudou de lugar para o ⋯ |
| Cadência: editar o passo | painel lateral do construtor, agora em cartão fixo ao lado do fluxo | o protótipo abre um modal por tipo; o painel tem validação e prévia que não cabem no modal, então ficou ao lado (só aparece ao editar) |
| Cadência: numeração única (o lado "Não" do ramo virava 5 e 6) | cada lado do ramo continua a partir do ramo (Sim: 4; Não: 4, 5), como o protótipo | só a exibição; a ordem interna não muda |
| Cadência: Pausar só aparece com a cadência ativa | Pausar e "Revisar e ativar" sempre à vista; o que não vale no estado atual fica desabilitado | o protótipo mostra os dois |
| Cadência ativa: botões de inserir somem | "Adicionar passo aqui" aparece como no protótipo; clicar com a cadência no ar avisa "pause primeiro" e não muda nada | a regra de não editar cadência no ar continua |

## Progresso da fidelidade — 22/12 (analise-admin)

Branch `fidelidade/analise-admin`, casca `e099d7943` mesclada (NavHub e Switch). Fotos: run 51056821259 (HEAD 5fa53f974) e 51061242942 (HEAD 8600b9e3f), claro e escuro, 1440. **Celular: aguarda protótipo mobile.**

| Tela (app ↔ protótipo) | Status |
|---|---|
| /admin/destinos-internos ↔ #/admin/destinos | IGUAL (51056821259); a caixa "vem do arquivo" e "Lista salva." são estados |
| /admin/cadastro ↔ #/admin/cadastro | IGUAL (51056821259); aviso de troca de modo e pedidos são estados que o seed não tem |
| /admin/lgpd ↔ #/admin/lgpd | IGUAL (51056821259) no estado vazio; seed sem pedidos |
| /admin/cobranca ↔ #/admin/cobranca | IGUAL (51061242942): aviso SMTP abaixo do título; faixa de teste e Equipe Completa são estados |
| /admin/sistema ↔ #/admin/sistema | IGUAL (51061242942) com o Switch 40x24 da casca |
| /app/analise ↔ #/analise | IGUAL na estrutura e medidas (51061242942); Meta Ads e Conversas já com o ícone do protótipo; o de Google Ads ainda não (casca) |
| /app/crm ↔ #/crm | casca `164bc375a` mesclada (51070301198): contagens e ícones batem; pendente da casca: "Funis"/"Negócios por etapa" no lugar de "Funil"/"Leads por etapa" e a ordem dos atalhos depois da 2ª linha |
| /app/painel ↔ #/painel | IGUAL (51061242942) |
| /app/analise/conversas, leads, metrics, comandas, fora-do-plano, lgpd/requests | IGUAL (51056821259); ajustes finos de leads e comandas conferidos no 51061242942 |
| /app/audit, faturamento, ajuda | IGUAL (51061242942): espaço de 24px, KPI 24px, coluna de ação sem alinhar à direita, itens da Ajuda com recuo |
| /account-suspended ↔ #/conta-suspensa | IGUAL na estrutura (51061242942): moldura pública larga, motivo em cartão, Pagamento, LGPD, saídas; o seed mostra o estado "sem pagamento pendente" |
| /cobranca/contratar ↔ #/cobranca/contratar | IGUAL na estrutura (51072344117, conta `fotos_contratar` com provedor asaas e cliente criado): moldura, plano, textos, botões e saídas; a combinação de botões segue o estado (ver desvio) |
| /onboarding ↔ #/onboarding | IGUAL (51070301198, conta `fotos_onboarding`): moldura pública, empresa, etapas em linha (`.ksteps`), boas-vindas 28px, "já está de pé" em lista com ícone, formulário em cartão e "Continuar" fora dele. "Ir para outra organização" só aparece para quem tem outra; "Pular tudo (DEV)" só fora de produção. Passos seguintes (telefone, treinar, funil, ensaio, equipe, Tudo pronto) IGUAL na run 51081140369 + ajustes (botão "Guardar a chave" largo, opções de forma em 220px, balões do ensaio, quadro do "jeito dele falar"); loja e ensaio com balões IGUAL na run 51087015790 (loja ligada com dados fictícios no job das fotos; ensaio já gravado no banco, a tela mostra o último ensaio gravado). "Mandar mensagem" fica desabilitado com o campo vazio. Diferenças de estado e de lugar no quadro de desvios |
| Notificações (#/notificacoes) | é /app/ai/inbox, da frente ia-vix |

Desvio aprovado pelo dono em 22/12 ("Deixa assim, ficou bom"):

| Antes (protótipo) | Agora (app) | Por quê |
| --- | --- | --- |
| Borda de botão, campo, chip e interruptor em `line-strong` | `border-control` (3:1 contra os fundos) | WCAG 1.4.11: controle precisa de 3:1 para ser visto; aprovado pelo Lucas |

## Progresso da fidelidade — 22/12 (inbox)

Branch `fidelidade/inbox`. As fotos vêm do workflow `fotos-visual`, com o banco completo da infra-fotos, a 1440, no claro e no escuro. Cada uma foi conferida lado a lado com a foto do protótipo (`app-cores.html?p=b-cinza-verde`).

| Tela (app ↔ protótipo) | Estado | Run conferido / o que falta |
|---|---|---|
| `/app/inbox` ↔ `#/inbox` (lista) | IGUAL | run 50889658288 (21/12). O rodapé F1 do cartão é um desvio aprovado. |
| `/app/inbox/<id>` ↔ `#/inbox/c/v1` (cabeçalho, faixas, composer) | IGUAL | run 50889658288. |
| Fio rolado (passagem, imagem, áudio, notas) | IGUAL | run 51055895426, claro e escuro. O cartão de passagem segue a ordem do protótipo. A linha do motivo continua, porque o e2e `passagem-com-contexto` a exige. O selo fixo do dia ("HOJE") passa por cima do topo do cartão enquanto se rola, que é o comportamento do selo fixo. |
| Painel do contato (topo até o Lead em destaque) | IGUAL | run 50889658288. |
| Painel rolado (Demandas → Acervo) | IGUAL | run 51067278257, claro e escuro: o interruptor de Ofertas aparece (casca 164bc375a) e o Perguntar fica aceso. O checklist mostra o vazio porque o lead fotografado não tem plano aplicado. Antes: em andamento. run 51055895426: Demandas, Agenda, Memória, Atividade, Ofertas e Acervo batem nos dois temas. Este push corrige quatro pontos que o run mostrou: a fonte dos títulos "Campos do lead" e "Pedidos recentes", a contagem dos campos à direita, o "Adicionar anotação" aceso como no protótipo, e as seções novas "Tags do lead" e "Checklist do card". "Leads recentes" foi para dentro de compras. Falta a foto do próximo run. |
| Lista vazia (Arquivadas, Pessoal) ↔ `empty()` do protótipo | em andamento | run 51055895426: arte, título, frase e botão iguais. O bloco estava centrado na altura; agora fica no alto, com a largura de texto do protótipo. Falta a foto do próximo run. |
| `/app/inbox/comentarios` ↔ `#/comentarios` | IGUAL (cartão) | run 51067278257, claro e escuro. O selo "Novo" passou a ser azul (info), como no protótipo; a foto dessa mudança vem no próximo run. Antes: em andamento. Cabeçalho e filtros iguais. O seed das fotos ganhou conexões do Instagram e do Facebook, com 5 comentários, e o run 51060845086 já mostra os cartões. O cartão foi refeito como no protótipo: avatar, nome, "Ao vivo", a linha "Publicação · há X" e os botões com ícone. A conexão continua na mesma linha, e o id da publicação fica na dica do "Só desta publicação". Falta a foto do próximo run. |
| Estado "carregando" ↔ `skeleton("inbox")` | conferido por medidas do código contra o skeleton("inbox"), sem foto do app (motivo registrado) | `app/app/inbox/loading.tsx` segue o esqueleto do protótipo: título, barra de 40px e 7 linhas (círculo de 40px e linhas de 60% e 77%), com o espaçamento do `.sk-page`. O `fotos-visual` não fotografa o estado de carregamento, então a comparação com foto do app ainda não foi feita. | Captura nova em `tests/fotos/passada-2.spec.ts` (`carregando:/app/inbox`, commit fidel(infra-fotos)). Run 51071113563: segurar o pedido de navegação não mostra o esqueleto. O roteador fica na tela anterior (a Agenda), com a barra de progresso no alto. Motivo provável: o layout `/app` é dinâmico, então a pré-carga para no segmento `/` e não traz o `loading.tsx` da inbox. A foto da falha está no artefato (`carregando-falhou_app_inbox-*`). A captura continua no spec, mas a linha saiu de `rotas-inbox.txt` para a run não ficar com uma falha permanente. Decisão: não deixar o app lento de propósito.
| Celular (390) | aguarda protótipo mobile | — |

Pendências com outras frentes:

- Título do diálogo "Novo lead" (`NewLeadDialog`): com a funil-contatos.
- Interruptor desligado: a casca resolveu na e099d7943, mesclada aqui.
## Progresso da fidelidade — 22/12 (funil-calendario)

Branch `fidelidade/funil-calendario` (a partir de `fidelidade/funil-contatos` 34891bac1, com `fidelidade/casca` mesclada). Fotos do app: runs `51074906269`, `51076891318` e `51078637337` (`fotos-visual`, filtro `tests/fotos/rotas-funil-calendario.txt`), comparadas com `#/funil/calendario` na paleta "Cinza claro", claro e escuro, 1440.

| Tela (app ↔ protótipo) | Situação |
|---|---|
| Funil — calendário (`/app/pipelines/:id/calendario` ↔ `#/funil/calendario`) | IGUAL na foto clara e escura do run 51078637337: "‹ Quadro" (botão fantasma de 32px), título e subtítulo, "Configurar", barra com "Fechamento previsto" / "Sem intervalo" / Mês·Semana à esquerda e setas de 32px com "Dezembro de 2026" à direita, grade de semanas inteiras com dias do mês vizinho em cinza, hoje no círculo da ação principal, lead na etiqueta verde com "nome · valor curto", "+N mais", aviso "Funil sem campo de data?". Posições medidas iguais (24px entre blocos). O rótulo do período é `<b>` na fonte do texto, como o protótipo. A largura do seletor "Sem intervalo" depende das opções (o `<select>` do protótipo mede a opção mais longa) |
| Entrada pelo quadro (botão "Calendário" da barra) | Vira link para a página, levando os filtros da URL (sem `?lead=`). `?visao=calendario` antigo redireciona para a página com os mesmos filtros |
| Semana | Sem desenho próprio no protótipo (os botões são estáticos): mesma grade com uma linha alta e todos os leads do dia |
| Celular (390) | Aguarda o protótipo mobile |

Função mantida e lugar novo:

| Antes | Agora |
|---|---|
| Calendário como visão `?visao=calendario` dentro do quadro | Página própria `/app/pipelines/:id/calendario`; o endereço antigo redireciona |
| Só campos de data personalizados ("Este funil não tem campo de data…" sem eles) | "Fechamento previsto" (`expected_close_date`) é o campo padrão; os campos de data personalizados seguem na mesma lista, e o campo final ainda monta o intervalo |
| Três leads por dia e "+N mais" em texto | Dois por dia (como o protótipo); "+N mais" abre a semana daquele dia, que mostra todos |
| Filtros da barra do quadro valendo no calendário | Continuam valendo: chegam pela URL e voltam pelo "‹ Quadro" (a página não tem a barra, como o protótipo) |
| Funil arquivado: calendário escondido | A página volta ao quadro em leitura |
## Progresso da fidelidade — 22/12 (funil-contatos-b)

Branch `fidelidade/funil-contatos-b` (a partir de `fidelidade/funil-contatos`, com a casca até `ca5430d15`). Telas: Empresas, Pessoas, Contatos duplicados e Funil arquivado. Fotos: run `51074654461` (e o run do último push). Peças novas do kit em `components/crm-b2b/kit-da-ficha.tsx` (`VoltarPara`, `ItemDaLista`, `ParesDoKit`, `MaisAcoesDoKit`, `VazioDoKit`, `useDataCurta`).

| Empresas (`/app/companies` ↔ `#/empresas`) | IGUAL (foto claro e escuro 1440): cabeçalho, busca do kit, tabela (linha 49px como o protótipo), selo Ativa/Baixada, "hoje/ontem/dd/mm"; vazio = arte da órbita com "Nova empresa". Diálogo Nova empresa com CNPJ primeiro |
| Ficha da empresa (`/app/companies/:id` ↔ `#/empresas/e1`) | IGUAL (claro e escuro): "‹ Empresas", Enriquecer CNPJ/Editar/Excluir, Dados cadastrais, Enriquecimento (Atividade, Abertura, Capital social do banco), Pessoas/decisores com ⋯, Telefones e e-mails |
| Pessoas (`/app/people` ↔ `#/pessoas`) | IGUAL: mesma estrutura da lista de Empresas |
| Ficha da pessoa (`/app/people/:id` ↔ `#/pessoas/p1`) | IGUAL (claro e escuro): Empresas com ⋯ e "Adicionar a uma empresa"; Telefones e e-mails com Desvincular, Vincular contato, Criar contato, Juntar ao contato |
| Contatos duplicados (`/app/contacts/duplicados` ↔ `#/contatos/duplicados`) | Página nova (antes diálogo). Foto conferida: grupos por motivo com cartões de rádio, Juntar; "Parecidos — confira" com a comparação lado a lado. Ajustado depois da foto: telefone legível e colunas iguais |
| Funil arquivado (`/app/pipelines/:id` arquivado ↔ `#/funil/arquivado`) | Página nova de leitura. Foto conferida: "‹ Funis", título, "Funil arquivado · somente leitura", aviso, tabela Lead/Etapa/Valor/Última atividade (linha de texto simples 46px). Ajustado depois da foto: botão Configurar |
| Celular (390) | Aguarda protótipo mobile |

#### Desvios da rodada de fidelidade (frente funil-contatos-b, 22/12/2026)

| Duplicados num diálogo sobre Contatos | Página própria `/app/contacts/duplicados`; o botão "Duplicados (N)" de Contatos é link. Função inteira mantida: escolher quem fica, Juntar com confirmação, "Não são a mesma empresa", teto da varredura, aviso da sugestão por nome desligada |
| Parágrafo "não há como desfazer" no cartão do grupo | Só na confirmação do Juntar (que nomeia quem fica e quem é absorvido) — o cartão do protótipo não tem o parágrafo |
| Comparação de fichas em lista | Tabela do protótipo (também no "Juntar com outra ficha" da ficha). O rádio "quem fica" vai no cabeçalho da coluna (o protótipo não tem escolha ali; a função existe no app) |
| Funil arquivado abria o quadro em leitura | Abre a página de leitura do protótipo (mesma leitura do quadro; nada grava). Tirar do arquivo continua em Funis |
| Editar vínculo / Remover como botões na linha | No "⋯" da linha (Empresa e Pessoa) |
| Telefones da empresa agrupados por pessoa | Lista plana como o protótipo; ícone de telefone/e-mail em todos (o app não sabe qual número é WhatsApp) |
| Estado do enriquecimento (consultando/falhou) em bloco separado | Linha dentro do cartão Enriquecimento; CEP no fim do Endereço |
| "Juntar ao contato" ao lado do e-mail | Na fileira de botões do cartão Telefones e e-mails (só aparece quando há e-mail da ficha e contato para recebê-lo) |
| Menu lateral "Funis" aceso no funil arquivado | Não acende (regra do menu é da casca) — pendente |

Banco das fotos (`scripts/seed-fotos.ts`, commit `fidel(infra-fotos)`): empresas com situação, porte, CNAE, endereço, abertura e capital; pessoas com e-mail, decisor e contato; par de duplicados (mesmo celular sem o nono dígito) e par de nome parecido (liga `settings.crm.duplicados_por_nome`); funil "Funil antigo" arquivado com 2 leads. A passada 2 ganhou a linha `funil-arquivado`.
## Progresso da fidelidade — 22/12 (funil-etapas)

Branch `fidelidade/funil-etapas`. Run de fotos conferido: 51086869619 (commit b93368d48), claro e escuro a 1440, ao lado de `#/funil/configurar/etapas`.

| Tela | Estado |
| Etapas do funil (`/app/settings/tenant/pipelines` ↔ `#/funil/configurar/etapas`) | IGUAL, claro e escuro: seletor + Novo funil/Vocabulário/Campos do lead, lista com dias e linha Ganho/Perdido, busca entre a lista e "Etapas deste funil", "Etapa selecionada" em 2 colunas (cor com quadradinho + hex, o quadradinho abre a paleta), mapeamento com o subtítulo do protótipo e a explicação do «não mover» na dica ⓘ, editor em seções com "Recolher" embaixo do subtítulo, "Editar vocabulário e campos deste funil" + "Novo campo" em Campos do lead, cartão Exportar e importar no fim. O que difere é só dado (o banco das fotos não tem fluxos, motivos nem atalhos) |
| Celular (390) | Não mexido nesta frente (aguarda o protótipo mobile) |

Desvios confirmados pelo dono em 22/12: "Esconder encerrados" com campo vazio = desligado; "lead" no lugar de "negócio"; editor de vocabulário nasce aberto.

Testes: 17 arquivos, 328 testes verdes (pasta `pipelines` + os 8 de `tests/unit` que tocam a tela); tsc limpo.

## Progresso da fidelidade — 22/12 (funil-contatos-ficha)

Branch `fidelidade/funil-contatos-ficha` (a partir de `fidelidade/funil-contatos`, com a casca e a `funil-contatos-b` mescladas). Tela: ficha do contato (`/app/contacts/:id` ↔ `#/contatos/c1`). Peças locais em `app/app/contacts/[id]/` (`EtiquetasDaFicha`, `LinksDaFicha`, `UltimasComprasDaFicha`).

| Parte (app ↔ protótipo) | Situação |
|---|---|
| Cabeçalho (`.detail-hero`) | "‹ Contatos", avatar de 72px na cor do contato, nome, "cidade — bairro · cliente desde", selos, etiquetas com "×" e "+ Etiqueta"; Conversar, Chamar, Editar, ⋯ |
| Coluna esquerda | Visão geral (pares do `K.kv`), "O assistente ouviu", Campos personalizados, Roteiros, Linha do tempo |
| Coluna direita | Carteira, Empresa da prospecção, Pessoa, Origem, Últimas compras, Acessos a sistemas externos, painéis de módulo |
| Segunda fileira (`.ct-extra`) | Telefones, Links e Diagnóstico à esquerda; Foto do contato e LGPD à direita |

#### Desvios da rodada de fidelidade (frente funil-contatos-ficha, 22/12/2026)

| Antes | Agora |
|---|---|
| Faixa "Abrir conversa no Inbox" no topo da ficha, com a última mensagem e o número de sem-ler | Saiu (o protótipo não a tem). O "Conversar" do cabeçalho abre a mesma conversa e leva o número de sem-ler no botão e a última mensagem como dica (`title`). Sem conversa, o "Conversar" inicia uma, como antes |
| Subtítulo "e-mail • telefone" | "Cidade — Bairro · cliente desde dd/mm/aaaa" (só o que o cadastro tem; "cliente desde" segue a regra "Clientes pela agenda"). E-mail e telefone continuam na Visão geral |
| "Nome · WhatsApp" sempre na Visão geral | Linha a mais que o protótipo não tem, só quando o nome do WhatsApp difere do nome |
| Origem, níveis do anúncio, Última atividade, Criado em e Cliente desde na Visão geral | Cartão "Origem" na coluna da direita; a linha "Origem" virou "Veio por". O nome na agenda também aparece ali ("Salvo como …"), como no protótipo |
| Telefones editáveis dentro da Visão geral (botões na linha e formulário aberto) | Visão geral só resume os números; o cartão "Telefones" tem o ⋯ de cada número (Editar, Tornar principal, Remover — no principal, desabilitado com a dica quando há extra) e "Adicionar telefone", em modal pequeno. "Principal" aparece sempre no número principal |
| Diagnóstico como formulário aberto | Cartão em leitura (selo "Escrito pela IA", data, pares) com "Editar", que abre o MESMO formulário num modal (o protótipo usa gaveta; a regra é modal). A releitura antes do PATCH continua |
| Links só dentro do formulário do Diagnóstico | Cartão "Links" do protótipo: um campo por tipo QUE TEM VALOR, "Abrir" (link direto ou menu quando há vários), "Salvar links" e a linha "Adicionar link", que abre um modal pequeno com os 9 tipos (decisão do dono, 22/12). Mesma gravação segura (relê e toca só o link mudado). O formulário do Diagnóstico continua com os links, como a gaveta do protótipo |
| Etiquetas só pelo "Editar contato" | "×" em cada etiqueta do cabeçalho e "+ Etiqueta" (modal com o mesmo campo do Editar: vocabulário, busca no servidor, cor para gerente). Mesmo PATCH e mesma normalização |
| Últimas compras: a seção do painel do Inbox, sumia sem compra | Cartão "Últimas compras" do protótipo (troféu, título, "Ganho em · valor", seta para o negócio); sem compra diz "Nenhuma compra ainda.". Os campos escolhidos pela organização vão na linha de baixo |
| Acessos a sistemas externos dentro do bloco LGPD | Na coluna da direita, depois de Últimas compras (continua só para administrador) |
| Pessoa antes de Empresa da prospecção | Empresa da prospecção antes de Pessoa (ordem do protótipo) |
| Etiquetas cinza do protótipo | Continuam com a cor que a organização escolheu (dado real de Configurações › Tags; decisão do dono, 22/12) |
| Selo "Enviada pela equipe" e rótulo "Foto do contato" ao lado da foto | Linha pequena "Enviada pela equipe" acima dos botões; avatar de 48px na cor do contato |
| Campos personalizados só em leitura (editáveis pelo "Editar contato") | Editáveis no próprio cartão, como no protótipo (decisão do dono, 22/12), com o mesmo editor, o mesmo portão do padrão e o mesmo PATCH do "Editar contato" (que continua); salvar relê a ficha e toca só as chaves mudadas. O protótipo não desenha botão de salvar: "Salvar" e "Cancelar" aparecem só quando algo mudou. Quem só lê vê a leitura de antes. "Como criar campos do contato" fica dentro do cartão, para administrador |
| Carteira com ícone, "Escolha o vendedor dono" e botão ao lado | Na ficha, o desenho do protótipo (prop `doKit`, só a ficha usa): frase, "Dono da carteira:" com o dono selecionado no campo e "Salvar carteira" na largura do cartão. O painel do Inbox não mudou. Dono fora da lista de membros continua no campo, com o aviso "Não conta" |
| Pessoa e Empresa da prospecção com título `font-medium` e botão no cabeçalho | Cartões do kit, como `cardsB2b` do protótipo: frase e ação embaixo ("Ligar a uma pessoa" com ícone de link; "Transformar em empresa" com ícone de prédio). Com pessoa ligada: nome, Trocar, Desvincular, e as empresas com o selo Decisor na linha da empresa |
| Telefone cru (`+5531955554444`) na ficha | `telefoneLegivel` (`+55 31 95555-4444`), o mesmo formato do protótipo |
| Rótulo "Documento" do protótipo | Rótulo do país da organização (`CPF` no Brasil), como já era |
| Links da Visão geral como siglas (IG, Site) | O endereço por extenso (`instagram.com/…`), como o protótipo: prop `porExtenso` de `ListaDeLinks`, só na ficha; o card do funil segue com as siglas; o Diagnóstico (só na ficha) também escreve o endereço |
| Data do campo personalizado no `<input type="date">` (idioma do navegador: `01/20/2027`) | Na ficha, `CampoDeDataNoIdioma` (prop `dataNoIdioma` do `CustomFieldsEditor`, só a ficha passa): escreve e lê `dd/mm/aaaa` pela etiqueta do idioma da organização (`diaMesAno`/`lerDiaMesAno`); grava o mesmo `AAAA-MM-DD`. Sem o calendário nativo |
| Botão de salvar dos Campos personalizados (o protótipo não desenha) | "Salvar" e "Cancelar" só quando algo mudou (aceito pelo dono, 22/12) |

Banco das fotos (`scripts/seed-fotos.ts`, commit `fidel(infra-fotos)`): o 1º contato da lista ganha cidade e bairro, nome na agenda, nascimento, origem de anúncio (campanha, conjunto, anúncio, posicionamento), links, diagnóstico, um telefone fixo extra vindo de junção e uma compra ganha.

Comparação foto a foto (1440, claro e escuro), o que ainda difere e por quê:
- "Chamar" só aparece com telefonia ligada; "Escrito pela IA" e "cliente desde" só com o dado real (o banco das fotos não tem).
- Fundo da barra lateral termina na altura da tela (~840px) em página longa: é da casca.
## Progresso da fidelidade — 22/12 (operacao-prospeccao)

Frente própria para o miolo de `/app/prospecting`, a partir de `origin/fidelidade/operacao` (dd922c0b4). As subtelas `c1` (cadências) e `i1` (importações) são da operação; `k1` virou a janela `ec-chamada-*` (fora desta frente).

- Banco das fotos (`scripts/seed-fotos.ts`, commit c95b75d35): chave da Apify, voz e vocabulário, uma campanha pausada com id fixo (`0b5e55ed-0000-4000-8000-00000000a001`, 3 empresas, janela seg a sex) e um rascunho com a busca pronta (3 empresas, a mais recente, abre por padrão).
- Link direto `?campanha=<id>` abre a campanha (8387f77bf); filtro das fotos em `tests/fotos/rotas-operacao-prospeccao.txt`.
- Miolo (6201f32d1): "Suas campanhas" com seletor, linha do ritmo, menu ⋯, seis contadores pela largura do cartão (2/3/6) e a fileira de botões; janelas Editar ritmo, Editar instrução e critérios, Adicionar empresas, Usar lista em outra campanha, Baixar lista (opções em rádio) e Excluir desmarcadas; "2. Preparar" com abas, chips, rádios em caixa e recolhíveis; "3. Acompanhar" com Filtrar/Ordenar, progresso colorido e gaveta "Detalhes da empresa"; "1. Encontrar" com rótulos 13px/600, caixas de 44px, mapa no recolhível, fileira Baixar modelo · Conferir · Importar e linhas de fora em tabela.
- Peças locais da tela em `app/app/prospecting/_pecas.tsx` (rótulo, dica, caixa, recolhível, grupo de rádios, rádio em caixa, abas). Nada em `components/ui`.
- Construtor da conversa (`_create-agent.tsx`, `_agent-summary.tsx`) como o protótipo: "Modo do assistente" em segmento, resumo em cartão, botões embaixo.
- "3. Acompanhar": Filtrar e Ordenar à esquerda e a fileira de botões na mesma linha (quebra para a linha de baixo só quando não cabe).
- Fotos das janelas: passo `::abrir=<seletor>` no spec das fotos (clica, fotografa, fecha com Esc), usado em `rotas-operacao-prospeccao.txt` para o menu ⋯, Baixar lista, Adicionar empresas, Editar ritmo, a gaveta da empresa, o menu do Filtrar, Editar instrução, Usar lista em outra campanha e Excluir desmarcadas.

- Fotos: run 51153311422 (1440 e 390, claro e escuro), sem falhas; nove janelas fotografadas abertas. Comparadas lado a lado com `#/prospeccao` do protótipo em 1440: etapas 1, 2 e 3, o construtor e o cartão da campanha batem, com os desvios da tabela acima. Seletores no fundo do cartão (`bg-card`), como o protótipo.

Decisões do dono (respondidas em 22/12):
1. "Motivo do primeiro contato": construir como o protótipo, com efeito real. Feito: `motivo_do_contato` na `config` (sem migration), editável também com a campanha pausada (`edit_briefing`, "nenhum" tira o motivo), e lido pela instrução da primeira mensagem (`entradasDaAbordagem`) e pelo contexto das respostas (`prospectingConversationContext`).
2. Filtro: manter a cara do protótipo sem perder a soma. Feito: menu com marcas, várias escolhas, contagem no botão.

