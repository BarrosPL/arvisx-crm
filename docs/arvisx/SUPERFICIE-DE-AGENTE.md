# Superfície de agente

O que um agente consegue ler e fazer no CRM. Vale para os dois tipos:

- **agente externo**: fala com o CRM por token de API (`Authorization: Bearer dsk_...`) no MCP, em `/api/mcp`;
- **agente nativo**: os agentes criados no próprio CRM (a Equipe de IA pronta, por exemplo).

Os dois usam as mesmas ferramentas. Não existe versão paralela para um ou para outro.

**Por que só o MCP.** As rotas REST de tarefa, anexo e próxima ação (`app/api/v1/tasks`,
`app/api/v1/leads/[id]/attachments`, `app/api/v1/leads/[id]/next-action`) autenticam por sessão de usuário e
servem a tela. Um token de API não entra nelas. A regra é uma só: ela foi extraída das rotas para `lib/` e é
chamada pelos dois lados (`lib/tarefas/servico.ts`, `lib/leads/anexos-do-negocio.ts`,
`lib/leads/proposta-de-proxima-acao.ts`).

Este documento cobre a parte 1 (tarefas, notas, anexos e próxima ação), a parte 2 (eventos para sistemas externos,
consulta de proposta, fechar e atribuir, passagem entre colegas), a parte 3 (convivência entre pessoa e IA, e o
filtro de entrada) e os ajustes que o uso real dos agentes externos pediu (linha do tempo por MCP, filtros de
negócio, autoria no histórico, contatos duplicados e a autoria do que o agente externo faz por token).

## Regras que valem para todas

- **A organização vem do token**, nunca de um argumento. Nenhuma ferramenta aceita `organization_id`.
- **Nenhuma fala com o cliente.** Tudo o que elas escrevem é lido pela equipe, dentro do CRM.
- **Papel mínimo `agent`**, que é o papel de um token de API sem escopo `role:`. Leitura pede o escopo `mcp:read`;
  escrita pede `mcp:write`. Nenhuma ferramenta desta página pede papel maior: juntar contatos não é feito por
  agente (ver [Contatos duplicados](#contatos-duplicados)).
- **Toda escrita fica na auditoria com o agente como autor**: `actor_api_token_id` é o token, e `metadata` leva
  `via: "mcp"`, o tipo do ator e, no agente nativo, o `agent_id`.
- **O que o agente externo faz fica com a autoria dele também fora da auditoria**: a mensagem que ele envia e a linha
  que ele deixa na linha do tempo do negócio guardam o token. Ver [Autoria do agente externo](#autoria-do-agente-externo).
- **Recusa tem código.** A resposta vem com `permitido: false`, `motivo` (o código) e `mensagem` (o que fazer).
- **Num turno de atendimento**, o agente nativo só alcança o que é do cliente da conversa. Registro de outro
  cliente e registro inexistente recebem a mesma recusa (`fora_da_conversa`).
- **Repetição segura.** O cabeçalho `Idempotency-Key` (UUID) da requisição MCP vale para `crm_create_task`,
  `crm_add_lead_note` e `crm_attach_to_lead`: a mesma chave não grava duas vezes, por 24 horas. A mesma chave
  com outros dados é recusada (`chave_de_idempotencia_em_conflito`). Recusa não vira recibo.
- **Sem o cabeçalho, a chave sai do conteúdo.** Nessas três ferramentas, o mesmo pedido (mesmos argumentos), do
  mesmo autor (token, agente e, no turno, o contato atendido), repetido em até **10 minutos**, devolve o resultado
  do primeiro com `idempotent_replay: true` e `idempotent_replay_reason`, e nada é criado de novo. É o que cobre
  o agente que repete depois de um timeout e o replay do mesmo turno do agente nativo, que não manda cabeçalho.
  Passada a janela, o mesmo pedido cria de novo. Para criar dois iguais em seguida de propósito, mande uma
  `Idempotency-Key` nova em cada pedido.
- **A descrição da tarefa, o resultado, o texto da nota e o nome do arquivo não vão para a auditoria.** A linha
  de auditoria guarda o tamanho (`[123 caracteres]`, e a extensão no caso do arquivo). O conteúdo fica no próprio
  registro, onde vale a proteção do resto do cadastro.

## Tarefas

Tarefa é um combinado de trabalho interno com prazo. Aparece na tela de Tarefas e, quando presa a um negócio, na
linha do tempo dele.

| Ferramenta | O que faz |
|---|---|
| `crm_create_task` | Cria. `title` obrigatório; `description`, `due_date`, `priority`, `kind` (tipo, texto livre), `assigned_to`, `lead_id`, `contact_id` opcionais. |
| `crm_list_tasks` | Lista, da mais antiga para a mais nova. Filtros: `lead_id`, `contact_id`, `assigned_to`, `state` (`open`, `completed`, `all`), `overdue`, `since`. Paginada por `cursor`. |
| `crm_complete_task` | Conclui, com `result` em texto. Concluir de novo não muda nada e responde `already_completed: true`. Tarefa cancelada não é concluída. |
| `crm_update_task` | Muda `title`, `description` (substitui o texto; `null` apaga), `due_date` e/ou `assigned_to`. |

- `assigned_to` aceita o `user_id` de um atendente ou a palavra `equipe` (sem responsável). O atendente tem de ser
  da equipe da organização e não pode ser só leitor: é a mesma conferência da tela.
- Datas são ISO-8601 com fuso (`2026-01-31T15:00:00-03:00`).
- `kind` e `result` são colunas novas de `crm_tasks` (migration 9809). A tela de Tarefas ainda não as mostra.
- `lead_id` e `contact_id` juntos têm de ser da mesma pessoa. Negócio de um contato com o `contact_id` de outro é
  recusado (`negocio_de_outro_contato`); só com `lead_id`, a tarefa herda o contato do negócio.
- `crm_complete_task` decide no banco: a gravação só acontece se a tarefa ainda estiver aberta. Duas conclusões
  ao mesmo tempo gravam uma vez (um `result`, uma linha de auditoria, uma linha na linha do tempo), e a que chega
  junto com um cancelamento não conclui por cima dele (`tarefa_cancelada`).
- Num turno de atendimento, `crm_complete_task` e `crm_update_task` só alcançam tarefa do cliente da conversa (pelo
  contato dela ou por um negócio dele); a conferência é feita na ponte do turno e de novo no handler.

## Notas do negócio

| Ferramenta | O que faz |
|---|---|
| `crm_add_lead_note` | Escreve uma nota no negócio: `lead_id`, `text` e, opcional, `recipient`. |
| `crm_list_lead_notes` | Lê as notas do negócio em ordem cronológica. Filtros: `since`, `author` (id ou nome), `recipient`. Paginada por `cursor`. |

- O texto é gravado e devolvido inteiro, até 20 mil caracteres.
- O autor não é argumento: sai do cadastro. É o nome do agente (`ai_agents.name`) quando o turno sabe qual agente
  é, senão o nome do token (`api_tokens.name`).
- A nota aparece na linha do tempo do negócio como "Anotação", com o nome de quem escreveu no começo do texto.
- `recipient` é um marcador de texto livre ("financeiro") para um agente deixar recado a outro. O CRM só grava e
  filtra: não avisa ninguém, não roteia e não restringe quem lê. O filtro ignora maiúsculas e espaços nas pontas.
- A nota não é editada nem apagada.

### Nota do negócio e ficha do agente são coisas diferentes

O produto tem duas coisas chamadas "nota". Elas não foram unificadas, de propósito:

| | Nota do negócio | Ficha do agente |
|---|---|---|
| Onde mora | `crm_lead_activities`, tipo `note` | `lead_notes` |
| É de quem | do **negócio** | do **contato** (vale para todos os negócios dele) |
| Quem escreve | qualquer agente, por `crm_add_lead_note` | só o agente nativo, por `save_lead_note` (ferramenta do motor) |
| Autor e data | sim | não |
| Tamanho | texto inteiro | orçamento fixo: o índice inteiro entra no prompt de cada turno |
| Muda depois | não | sim: o agente consolida, e uma nota substitui e apaga as anteriores |
| Para que serve | registro para a equipe e recado entre agentes | memória do agente sobre a pessoa |

Unificar quebraria a ficha ou a nota: um registro com autoria não pode ser podado para caber no prompt, e uma
memória por contato não pode ser lida como se fosse de um negócio só.

As duas podem ser lidas por MCP. `crm_list_lead_notes` com `include_agent_memory: true` devolve também
`agent_memory`, a ficha do contato daquele negócio. A ficha não é escrita por MCP: quem escreve nela é o motor, que
controla o orçamento.

## Anexos

| Ferramenta | O que faz |
|---|---|
| `crm_attach_to_lead` | Anexa ao negócio um arquivo que já está no CRM. |
| `crm_list_lead_attachments` | Lista os anexos: nome, tipo, tamanho, campo e um link assinado que vence em 60 segundos. |

- O arquivo vem de um de dois lugares: a mídia de uma mensagem da conversa (`message_id`) ou uma URL assinada que
  este CRM devolveu (`signed_url`). Informe exatamente um.
- **Endereço de fora não é aceito.** A URL assinada é só lida para saber qual objeto ela aponta: host do Storage
  desta instalação, bucket do CRM e caminho que começa pela organização do token. O servidor nunca busca a URL.
- Num turno de atendimento só vale `message_id`: a mensagem tem dono conferível (o cliente da conversa), a URL não.
- Formatos e tamanho são os da tela: PDF, PNG, JPG e WebP, até 50 MB.
- **O tamanho é conferido antes de baixar.** Para a mídia de uma mensagem ele vem da linha dela; para a URL
  assinada (e quando a linha não diz) o CRM pergunta só os metadados ao Storage. Sem resposta, a chamada é
  recusada (`arquivo_indisponivel`) e nada é baixado. O que chega é medido de novo antes de ser gravado.
- **A extensão do nome também é conferida**, na ferramenta e na tela: só `.pdf`, `.png`, `.jpg`, `.jpeg`, `.jfif`
  e `.webp`. `foo.exe` declarado como PDF é recusado (`extensao_de_arquivo_nao_aceita`). Nome sem extensão segue
  aceito.
- O anexo entra num campo de arquivo que o funil do negócio declara (`field_key`). Com um campo só, o argumento é
  dispensável; com mais de um, a recusa lista os campos; sem nenhum, não há onde anexar.

## Próxima ação

`crm_set_next_action` grava a proposta de próxima ação do negócio (`lead_id`, `next_action`). Ela aparece no card
para uma pessoa aprovar ou descartar. Nada é executado sozinho. `next_action: null` retira a proposta.

- A proposta é guardada por **contato**. Se o contato tem mais de um negócio aberto, ela pode aparecer em outro card
  ou ficar com a equipe para escolher: a resposta diz qual dos casos foi (`shown`).
- Frase sem ação concreta ("responder o cliente") não é gravada, e a resposta avisa (`recorded: false`).

## Fechar conversa

`crm_close_conversation` fecha uma conversa (`conversation_id`; `reason` opcional, até 300 caracteres) para ela sair
da caixa de entrada. O uso previsto: o agente falou por último e o cliente não respondeu há dias.

- **Nada é enviado ao cliente.** Se ele escrever de novo, a conversa reabre, como sempre.
- **Não fecha chamado nem negócio** (`crm_close_human_case` e `crm_close_demand` continuam sendo as ferramentas
  disso) e não solta a trava de atendimento humano do contato: devolver ao automático segue sendo escolha da tela.
- **Não fecha conversa que uma pessoa assumiu.** Com atendente humano responsável (`assigned_to_user_id`
  preenchido), a ferramenta recusa com `conversa_com_humano`, diz ao agente que uma pessoa está com a conversa, e
  não escreve nem audita nada. Vale para todo ator desta porta, de qualquer papel: token comum, de gerente, de
  administrador e agente nativo. Quem chama a ferramenta é um agente, e o papel do token não o torna a pessoa que
  assumiu. Conversa assumida é fechada por uma pessoa, pela tela, onde vale a régua `exigirControleDaConversa`.
  Conversa sem responsável humano continua podendo ser fechada. Decisão do dono em 23/11/2026, que troca a de
  20/11 registrada no PR #14. Limite conhecido: a conferência é feita na leitura, e assumir a conversa não muda a
  revisão do atendimento; se uma pessoa assumir no instante entre a leitura e o fechamento, ele ainda passa.
- **Idempotente.** Conversa já encerrada (fechada, resolvida ou arquivada) responde `already_closed: true`, sem
  escrever nada e sem nova linha de auditoria. Conversa arquivada continua arquivada.
- **Auditoria** `conversation.closed`, a mesma ação da tela, com o token como ator e, no `metadata`, `via: "mcp"`,
  o estado anterior e o `reason`.
- Se o atendimento mudou entre a leitura e o fechamento, a recusa é `conversa_mudou`: leia de novo e decida.
- A regra é a da rota `POST /api/v1/conversations/[id]/close` (`lib/inbox/fechar-conversa.ts`, chamada pelos dois
  lados, e também pelo `PATCH /api/v1/conversations/[id]` com `status: "closed"` e pelo marcar contato como pessoal).
- Aparece no pacote "Não perder o cliente". "Organizar a operação" não tinha vaga: com as ferramentas que só a
  pessoa liga, ele já exige 26 das 27 vagas por agente.

## Em que pacote cada uma aparece

Em "O que o agente pode fazer", na tela do agente:

| Pacote | Ferramentas |
|---|---|
| Organizar a operação | as quatro de tarefa |
| Passar para um humano | as duas de nota |
| Não perder o cliente | as duas de anexo, a de próxima ação, a consulta de proposta, a linha do tempo e as três de contatos duplicados |

Elas não couberam num pacote só: um pacote sozinho não pode passar do teto de ferramentas por agente
(`TETO_TOOLS_POR_AGENTE`), e "Organizar a operação" já ocupava 22 das 27 vagas. Nenhuma entra em "Vender e mover o
funil", que é o pacote com que todo agente nasce.

## Consulta de proposta

`crm_get_proposal` lê uma proposta comercial. Só leitura (`mcp:read`, papel `agent`).

- Entrada: `proposal_id` ou `lead_id`, exatamente um. Com `lead_id` vêm as propostas daquele negócio, da mais recente
  para a mais antiga (até 10).
- Cada proposta traz número, versão, título, `status`, `valid_until`, `total_cents` e `currency`, condições, prazo,
  datas de envio e de decisão, e os itens (descrição, quantidade, preço unitário, desconto).
- `status` é o do banco: `rascunho`, `enviando`, `enviada`, `aceita`, `recusada`, `vencida`, `cancelada`,
  `substituida`.
- **O link.** Não existe página pública de proposta: o cliente a recebe como PDF, na conversa. `pdf_url` é um link
  assinado desse PDF, que vence em 60 segundos, e só existe para proposta que já saiu (nunca para rascunho).
- Num turno de atendimento, proposta de outro cliente e proposta inexistente recebem a mesma recusa.
- Some para a organização que desligou propostas.

## Linha do tempo do negócio

`crm_list_lead_events` lê o que aconteceu num negócio, ou em todos os negócios de um funil, do mais antigo para o mais
novo. Só leitura (`mcp:read`, papel `agent`). Serve ao resumo do dia ou da semana e a "quem mexeu neste negócio".

| Argumento | O que faz |
|---|---|
| `lead_id` ou `pipeline_id` | Exatamente um. Com `pipeline_id` vêm os negócios do funil, cada linha com `lead_id` e `lead_title`. |
| `since`, `until` | ISO-8601 com fuso. `since` inclui o instante, `until` não. |
| `type` | Lista: `etapa`, `responsavel`, `tag`, `campo`, `nota`, `tarefa`, `outro`. Sem ele, vem tudo. |
| `author` | Lista: `pessoa`, `agente`, `sistema`, `cliente`. Linha com autor `nao_registrado` (a troca de responsável) nunca casa: ver abaixo. |
| `limit`, `cursor` | Até 100 por página. Repita com o `cursor` enquanto `has_more` for `true`. |

Cada linha traz `kind` (a categoria), `type` (o tipo cru), `label`, `happened_at`, `text` (inteiro, sem corte),
`author` (`kind`, `id`, `name` e, em `agente`, `is_self`), `details` e `source`.

**Quem é `agente`.** O agente do CRM (`id` e `name` do cadastro do agente) e o agente externo, que age por token de API
(`id` e `name` do token, só para quem pode vê-los: ver [Autoria do agente externo](#autoria-do-agente-externo)).
`is_self: true` quer dizer que a linha foi feita por quem está lendo: o mesmo token ou, no
agente do CRM, o mesmo agente. O filtro `author: ["agente"]` traz os dois. Mover etapa, editar o negócio, fechar,
criar e concluir tarefa, anexar e pôr ou tirar tag por token saem todos assim.

**De onde vem cada categoria.** Nada novo é gravado: a ferramenta lê duas fontes que já existiam e as devolve numa
ordem só.

| Categoria | Fonte (`source`) | O que traz |
|---|---|---|
| `etapa` | linha do tempo do card (`timeline`) | Entrada no funil, mudança de etapa, correção de movimento da IA, troca de funil, reabertura e encerramento. `details` leva `from_stage_id` e `to_stage_id`. |
| `campo` | `timeline` | Edição do negócio. `details.fields` são os **nomes** dos campos alterados. |
| `nota` | `timeline` | A nota inteira, com o autor e, em `details.recipient`, o destinatário. |
| `tarefa` | `timeline` | Tarefa criada, concluída ou plano aplicado. `details` leva `task_id`, `due_date` e `priority`. |
| `outro` | `timeline` | O resto da linha do tempo: agenda, retorno, proposta, passagem para humano, ligação. |
| `tag` | fila de eventos (`event_log`) | `lead.tag_added` e `lead.tag_removed`, com as tags em `details`. |
| `responsavel` | `event_log` | `lead.assigned`, com de quem para quem (`from_name`, `to_name`: só o nome). |

As tags e o responsável saem da fila de eventos porque a linha do tempo não sustenta os dois: ela registra "Alterou as
tags" sem dizer qual (de propósito), e a tag posta por `crm_manage_tags`, em massa ou por automação não gera linha no
card. Por isso uma edição pela tela que mexe em tag aparece duas vezes, com informações diferentes: uma linha `campo`
(quem editou, quais campos) e uma linha `tag` (qual tag).

**O que não entra, e por quê.**

- **Mensagem.** Mensagem é da conversa, que é do contato: um contato com dois negócios teria as mesmas mensagens nos
  dois. Leia a conversa com `crm_get_conversation_history`.
- **Quem trocou o responsável, na linha `responsavel`.** `lead.assigned` nasce de um gatilho do banco, dentro da
  gravação do negócio, e o gatilho não sabe quem chamou: sai `author.kind: "nao_registrado"`, também quando foi o
  agente por token. Quem trocou está na linha `campo` vizinha (`details.fields` com `owner_user_id`), que tem o autor,
  inclusive o agente externo.
- **Qual pessoa pôs ou tirou a tag.** A fila de eventos guarda que foi uma pessoa, não qual (`id` e `name` nulos). O
  agente por token sai com o id e o nome do token, e o agente do CRM, com o id e o nome do agente.
- **Remoção de tag antiga.** `lead.tag_removed` existe desde a parte 2; remoção anterior só aparece como "Alterou as
  tags".
- **O valor anterior de um campo.** O produto não guarda o antes de título, descrição, tags e campos do funil
  (`lib/leads/valores-audit.ts`). A linha diz o campo, não o valor.
- **O autor das linhas antigas feitas por token.** Até esta entrega a linha do tempo não guardava o token: a mudança
  de etapa, a edição e a tarefa feitas por agente externo antes dela continuam `sistema`. Nada foi reescrito. A nota
  sempre levou o autor.

**Custo.** A consulta por funil exige `since` e aceita janela de até 31 dias. Ela sempre filtra por tipo e por data,
que são os índices que já existem, e confere por lote quais negócios são do funil. Cada chamada faz no máximo quatro
idas ao banco por fonte: com filtro que descarta muita linha, a página pode vir menor que o limite (até vazia) com
`has_more: true`, e o cursor continua de onde a varredura parou. Negócio de contato marcado como pessoal fica de fora.

**O filtro `author` e o autor `nao_registrado`.** `author` aceita só `pessoa`, `agente`, `sistema` e `cliente`. A
troca de responsável (`lead.assigned`) sai com `author.kind: "nao_registrado"`, que não é um valor do filtro: qualquer
chamada com `author` deixa essas linhas de fora, e não há como pedir só elas por autor. Quem quer as trocas de
responsável pede `type: ["responsavel"]` **sem** `author`. O filtro de autor (como o de funil) é aplicado depois da
busca, dentro do teto de quatro idas ao banco: é o caso em que a página curta ou vazia com `has_more: true` mais
aparece (por exemplo `type: ["responsavel"]` com `author`, que nunca devolve nada). `has_more: true` com página vazia
não é fim: repita com o `cursor` até `has_more: false`. O teto de idas ao banco é o que limita o custo da consulta por
funil e não foi mexido.

## Filtros de `crm_list_leads`

Além de funil, etapa, status, responsável e motivo de perda:

| Filtro | O que faz |
|---|---|
| `created_since` | Criados a partir do instante. |
| `moved_since` | Entraram na etapa **atual** a partir do instante. O negócio recém-criado conta: ele entrou na primeira etapa ao nascer. |
| `last_activity_before` | Sem movimento desde o instante: a última atividade é anterior a ele, ou o negócio nunca teve atividade e foi criado antes dele. |
| `tag` | Só os que têm a tag. |
| `sem_tag` | Só os que não têm a tag. |

- Os instantes são ISO-8601 com fuso.
- "Atividade" é o que o banco carimba em `last_activity_at` do negócio: turno da IA, nota, edição, mudança de etapa,
  próxima ação aprovada, ligação atendida (`fn_update_last_activity_at`) e mensagem enviada por uma pessoa da equipe
  (`fn_mensagem_do_vendedor_e_atividade`). Ligação que ninguém atendeu não conta, e mensagem do cliente que ninguém
  respondeu também não: o negócio continua "parado".
- `tag` e `sem_tag` não diferenciam caixa nas grafias em que uma pessoa escreve o mesmo nome: a pedida, minúsculas,
  MAIÚSCULAS, Inicial maiúscula e Iniciais Maiúsculas. `vip`, `VIP` e `Vip` acham os mesmos negócios, e
  `sem_tag: "vip"` deixa de fora quem tem `VIP`. A tela grava a tag do negócio como foi digitada, e `crm_manage_tags`
  grava em minúsculas. **Limite:** a coluna é uma lista de textos e a consulta compara cada grafia inteira; caixa
  misturada fora dessas formas (`viP`) só casa se pedida exatamente assim. Fechar esse resto pede uma função no banco
  (migration), que este PR não tem.
- Os filtros entram na consulta, antes do limite. O cursor e `has_more` descrevem o conjunto filtrado.
- O responsável continua saindo só pelo nome (`owner_user_name`), sem e-mail nem telefone.

## Quem escreveu cada mensagem do histórico

`crm_get_conversation_history` devolve, em cada mensagem, `author` e `channel` (o canal da conversa: `whatsapp`,
`instagram`...). `direction` e `sent_via` continuam na resposta.

| `author.kind` | Quando | `id` e `name` |
|---|---|---|
| `cliente` | Mensagem recebida. | `id` é o contato. Em grupo, `name` é o participante que falou (`detail: "participante_de_grupo"`). |
| `ia` | Escrita por um agente de IA do CRM. | O nome gravado na mensagem ou, sem ele, o do cadastro. `id` só sai quando é de um agente desta organização. |
| `agente` | Enviada por um agente externo, por token de API. | `id` é o id do token e `name` o nome que o administrador deu a ele, para quem pode vê-los (ver [Autoria do agente externo](#autoria-do-agente-externo)); senão `null`. `is_self` diz se o token é o de quem está lendo. |
| `equipe` | Escrita por uma pessoa. | `id` e o nome da pessoa (nunca e-mail nem telefone). |
| `sistema` | Ninguém escreveu na hora. | `detail: "automacao"` (texto fixo de regra, follow-up ou lembrete) ou `detail: "integracao"` (mensagem antiga enviada por token, de antes de o envio guardar o token). |

Dois casos de `equipe` têm `detail`: `celular` (saiu do aparelho ligado ao número, fora do CRM, e a mensagem não diz
quem digitou) e `em_nome_de` (um sistema enviou por decisão daquela pessoa; `via_token` diz qual).

A autoria é lida da própria mensagem, como o balão da caixa de entrada lê. O agente externo separa a própria fala
(`author.kind: "agente"` com `is_self: true`) da de outra integração (`is_self: false`), da equipe, do cliente e da IA
do CRM. A mensagem que um token envia **em nome de uma pessoa** continua sendo da pessoa (`equipe`, `em_nome_de`).

## Autoria do agente externo

Um agente externo é um token de API. O que ele faz fica com o token em três lugares:

| Onde | O que é gravado | Quem lê |
|---|---|---|
| Auditoria (`api_audit_log`) | `actor_api_token_id`. Já existia. | A tela de auditoria. |
| Mensagem enviada (`messages.metadata.sent_by_token`) | `token_id` e `token_name`. | `crm_get_conversation_history`. |
| Linha do tempo do negócio (`crm_lead_activities.payload.autor`) | `{ tipo: "token", id }`, o formato que a nota já usava. | `crm_list_lead_events`. |

- **Quem recebe o id e o nome do token** (revisão de 20/11, item 2.32). O nome do token é texto livre que o
  administrador digitou na tela de tokens, e o id identifica uma credencial: os dois são dado de administração. A
  regra é a mesma em `crm_get_conversation_history` e em `crm_list_lead_events` (`lib/mcp/identidade-do-token.ts`):

  | Quem lê | O que recebe de uma mensagem ou linha feita por token |
  |---|---|
  | Token com papel `manager` ou `admin`, fora de um turno de atendimento | `id` e `name` de todo token. |
  | Token comum (papel `agent`), fora de um turno de atendimento | `id` e `name` só do **próprio** token (`is_self: true`). De outro token: `kind: "agente"`, `is_self: false`, `id: null`, `name: null`. |
  | Qualquer leitor **num turno de atendimento** (contato do turno posto), e o agente do CRM sempre | `kind: "agente"` e `is_self`, com `id: null` e `name: null`, inclusive do próprio token. |

  No turno o modelo está respondendo ao cliente e poderia repetir o nome do token na mensagem; por isso ali não sai de
  ninguém, nem para papel de gerente. `is_self` sai sempre: o agente externo continua separando a própria fala da de
  outra integração. O `via_token` de uma mensagem `em_nome_de` (o nome do token que enviou em nome de uma pessoa) segue
  a regra mais estreita: só para `manager` ou `admin` fora do turno, porque a linha não guarda o id do token e não há
  como reconhecer "o próprio". O nome de pessoas da equipe e de agentes do CRM não mudou. **O que esta regra não cobre:**
  o texto livre de uma nota ou de um motivo, se alguém escreveu o nome do token nele.
- **Só o id e o nome.** O valor do token não é gravado em lugar nenhum (o banco guarda só o hash dele, e o hash não
  sai em resposta alguma).
- **O servidor grava, o chamador não.** O token vem da autenticação. A chave `sent_by_token` que chegar no `metadata`
  de um envio é descartada, e a leitura só a considera em mensagem que saiu por token.
- **Vale para todo envio por token**, não só pelo MCP: `crm_send_whatsapp_message`, `crm_start_conversation_and_send`
  e `POST /api/v1/messages` com `Authorization: Bearer` passam pelo mesmo ponto de envio.
- **O nome é o do cadastro de hoje.** Token renomeado sai com o nome novo. Token apagado sai com o nome gravado no
  envio (mensagem) ou sem nome (linha do tempo); o id continua.
- **O agente do CRM não mudou.** Ele já saía como `ia` no histórico e como `agente` na linha do tempo, com o agente. O
  token dele é o efêmero da rodada, que não identifica ninguém e não é gravado.
- **A tela não mudou.** A caixa de entrada segue mostrando "Sistema" no balão dessas mensagens, e o card do negócio
  segue mostrando a linha como do sistema. As colunas de ator da linha do tempo não foram alteradas.
- **Nada antigo foi reescrito.** Mensagem e linha gravadas antes desta entrega não têm o token: a mensagem continua
  `sistema` / `integracao` (ou `ia` sem id, no token com escopo `actor:ai_agent`) e a linha continua `sistema`.
- **Sem coluna nova.** Os dois campos são `jsonb` que já existiam; não houve migration.

## Contatos duplicados

| Ferramenta | O que faz | Papel |
|---|---|---|
| `crm_find_duplicate_contacts` | Lista os grupos de contatos que parecem a mesma pessoa. Só leitura. | `agent` |

O agente **acha** duplicados; **juntar é da tela**. A detecção é a da tela de Duplicados
(`lib/contacts/varredura-de-duplicados.ts`). Não existe ferramenta de agente para juntar contatos nem para desfazer
uma junção (ver [Juntar e desfazer](#juntar-e-desfazer-não-são-do-agente)).

### Achar

`crm_find_duplicate_contacts` varre os contatos vivos da organização do token. Contato não pertence a um funil: a
varredura é da base inteira, e cada contato vem com `leads_count`, a soma dos negócios dele em todos os funis.

| Motivo (`reasons`) | Quando |
|---|---|
| `telefone` | O mesmo número, com ou sem o nono dígito. |
| `email` | O mesmo e-mail, sem diferenciar maiúsculas. |
| `telefone_em_conflito` | A entrada de mensagens achou, para um contato, um número que já era de outro. |
| `nome_parecido` | Duas palavras raras em comum, ou um nome inteiro dentro do outro. **É sugestão, não prova.** |

- Argumentos: `reason` (lista, para filtrar), `limit` (até 50) e `offset`. A resposta traz `total_groups` e `has_more`.
- Cada grupo traz `suggested_primary_id`: o contato com atividade mais recente. É sugestão.
- Cada contato traz `id`, `name`, `phone`, `email`, `leads_count`, `created_at` e `last_activity_at`: os campos de
  `crm_search_contacts`. CPF, endereço e o que a entrada de mensagens guardou não saem.
- A varredura alcança os 2.000 contatos mais antigos. Com base maior, `scanned_all` vem `false`.
- Contato marcado como pessoal, contato de grupo de WhatsApp, contato anonimizado e contato já juntado ficam de fora.
  O par que alguém dispensou na tela ("não são a mesma empresa") também.
- Contato de outra organização nunca entra, nem quando o telefone e o e-mail são os mesmos.
- **Num turno de atendimento a ferramenta recusa** (`fora_do_atendimento`): a lista traz telefone e e-mail de outras
  pessoas, e a conversa é com uma só. Ela serve ao agente externo e à limpeza da base.

### Juntar e desfazer não são do agente

`crm_merge_contacts` e `crm_undo_contact_merge` existiram no PR AJ-3 e **foram retiradas** do servidor MCP, do
catálogo e dos pacotes antes do merge (revisão de 20/11, item 1.2, Opção A, decidida pelo dono em 23/11). A tarefa só
previa a junção por agente com autorização do dono, e o servidor MCP não aplica a marca "operada por pessoa" do
catálogo: bastava um token de API marcado como "tratado como gerente" com escopo de escrita para unir contatos.

Juntar contatos continua sendo um gesto da tela de Duplicados (`POST /api/v1/contacts/merge`, papel `manager`, sessão
de usuário), auditado como `contact.merged`. **A junção pela tela não guarda registro e não tem desfazer.**

**O que ficou no banco, sem porta.** A migration 9813 não foi revertida: a tabela `fusoes_de_contatos` e as funções
`fn_colunas_que_apontam_para_contato`, `fn_mesclar_contatos_com_registro` e `fn_desfazer_fusao_de_contatos` continuam
instaladas, executáveis só por `service_role`. Nenhum caminho do produto as chama hoje. Os envoltórios em
`lib/contacts/fusao-de-contatos.ts` (`mesclarContatosComRegistro`, `desfazerFusaoDeContatos`, `registroAbertoDaFusao`)
ficaram para a tela poder passar a gravar registro. A ação de auditoria `contact.merge_undone` existe no vocabulário e
não tem emissor.

**As duas funções de junção não recusam as mesmas coisas.** Vale conhecer a diferença antes de ligar a função com
registro a qualquer porta:

| Caso | `fn_mesclar_contatos` (a tela, hoje) | `fn_mesclar_contatos_com_registro` (sem porta) |
|---|---|---|
| Contato anonimizado, nas duas posições | recusa (`contato_principal_indisponivel` / `contato_secundario_indisponivel`) | recusa (as mesmas) |
| Contato já juntado em outro | recusa (as mesmas) | recusa (as mesmas) |
| Contato marcado como **pessoal** | **não recusa** | recusa (`fusao_de_contato_pessoal`) |
| Contato de **grupo** de WhatsApp (`kind` diferente de `person`) | **não recusa** | recusa (`fusao_de_contato_de_grupo`) |
| Papel de quem chama | confere gerente dentro da função (`insufficient_role`), com a sessão do usuário | não confere papel: é só de `service_role`, e quem chama responde por isso |
| Pares por chamada | um principal e vários secundários | um par |

A tela de Duplicados também não esconde contato pessoal nem contato de grupo da lista (o recorte `soDaOperacao` da
varredura é só da leitura por agente). Então um gerente consegue, pela tela, juntar um contato pessoal ou um contato
de grupo com outro. A regra não foi unificada no banco neste PR (a migration 9822, reservada para isso, não foi
usada): a porta que recusava saiu, e mudar o que a tela aceita é decisão de produto fora do item.

O desfazer (`fn_desfazer_fusao_de_contatos`) só desfaz junção que tem registro em `fusoes_de_contatos`, recusa quando
um dos dois contatos foi anonimizado depois (`fusao_de_contato_anonimizado`) e quando outro contato passou a usar o
telefone, o e-mail ou a identidade de canal do absorvido (`conflito_ao_desfazer_fusao`). As etiquetas não voltam: o
registro guarda ids e nomes de campo, nunca telefone, e-mail ou etiqueta.

## Fechar o negócio e atribuir a conversa

As duas já existiam e um token de agente (papel `agent`, escopo `mcp:write`) as alcança:

| Ferramenta | O que faz | Pacote |
|---|---|---|
| `crm_close_demand` | Fecha como ganho (`won`) ou perdido (`lost`); na perda o motivo é obrigatório. | Não perder o cliente. É de risco crítico: aparece no pacote para ser marcada à mão, e o botão do pacote não a liga. |
| `crm_assign_conversation` | Atribui a conversa a um atendente. | Passar para um humano e Atender. |

## Eventos para sistemas externos

Um sistema de fora recebe o que acontece no CRM pela ação "Avisar outro sistema (webhook)" das automações: uma regra
por evento que ele quer ouvir. O guia de quem recebe, com o corpo, os cabeçalhos e a lista dos eventos, é
[`docs/integracao/webhooks-de-saida.md`](../integracao/webhooks-de-saida.md).

Gatilhos desta entrega: `lead.tag_removed`, `lead.field_changed`, `lead.note_added`, `lead.task_created`,
`lead.attachment_added` e `task.completed`. Eles nascem no ponto único de cada escrita
(`lib/tarefas/servico.ts`, `lib/leads/notas-do-negocio.ts`, `lib/leads/anexos-do-negocio.ts`, o PATCH do negócio e
`crm_manage_tags`), então valem igual para a tela e para o agente.

Dois nomes pedidos não foram criados porque o fato já tinha gatilho: trocar o responsável é `lead.assigned` e perder o
negócio é `lead.lost` (com `lost_reason`).

O que a entrega garante, e de onde vem:

| Garantia | Como |
|---|---|
| Assinatura | HMAC-SHA256 no cabeçalho `X-Webhook-Signature`, cobrindo a hora, o id da entrega e o corpo. Já existia. |
| Retentativa | 3 tentativas por entrega, esperando 1 s e 5 s; depois, o botão Reenviar da atividade. Já existia. |
| Id único | `delivery_id` / `X-Webhook-Delivery`, o mesmo em toda tentativa e no Reenviar. Já existia. |
| Texto inteiro | Mensagem, nota e tarefa saem completas, lidas da linha na hora do envio. Novo. |
| Ordem | `happened_at` é a hora do fato. A entrega não garante ordem de chegada. |
| Organização suspensa | Não envia nada. Já existia; agora tem teste para os eventos novos. |

- **O texto não é copiado para a fila de eventos.** O evento guarda os ids, e a entrega lê o texto da tabela de
  origem. Assim a anonimização de um contato alcança o que ainda não foi entregue.
- **`lead.field_changed` leva antes-e-depois só dos campos de valor e de data.** Título, descrição e campos do funil
  saem pelo nome: o produto não guarda o valor anterior deles em lugar nenhum, de propósito
  (`lib/leads/valores-audit.ts`).
- **Ação que fala com o cliente** (enviar WhatsApp, por exemplo) numa regra destes gatilhos não tem a origem do
  atendimento carimbada pelo banco, como já acontece com `lead.won`, `lead.lost` e `lead.assigned`. Estes gatilhos
  servem ao webhook e às ações internas.

## Passagem entre colegas (agentes nativos)

`passar_para_colega(papel, motivo, resumo)` é ferramenta interna do motor, não do catálogo MCP. Um agente de um número
com roteador passa a vez a outro agente do mesmo roteador.

- **Quem é colega.** Os outros agentes do roteador do número. O `papel` é o nome da intenção do membro
  (`ai_router_members.intent_name`). O motor não conhece papel nenhum pelo nome.
- **Como se liga.** No roteador: `ai_routers.config.passagem_entre_colegas = true`. Nasce desligada num roteador
  criado à mão, e liga-se na tela do roteador (IA › Roteadores, "Passagem entre colegas"). O roteador que a Equipe de
  IA pronta cria nasce com ela ligada. A ferramenta não usa a lista de ferramentas do agente (que é validada contra o
  catálogo MCP) nem conta no teto de 27.
- **O que ela faz.** Atualiza a nota "Resumo do atendimento" da ficha do contato (substitui a anterior, não duplica),
  fixa o colega como o agente da conversa e registra a passagem no traço do turno.
- **O colega responde na mesma rodada**, no mesmo job, com o motivo e o resumo na abertura. O cliente não é avisado da
  troca. Quem passou a vez não envia mais nada naquele turno.
- **Até o assunto mudar.** O colega fica na conversa enquanto o roteador classificar o assunto dele ou o assunto de
  quem passou a vez. Uma terceira intenção, com confiança, troca o agente. Vale mesmo com a aderência do roteador
  desligada.
- **Limites.** Uma passagem por rodada (o colega não devolve a vez no mesmo job). Se quem passou já tinha enviado
  mensagem naquele turno, o colega assume na mensagem seguinte. Colega pausado, em modo assistido ou sem versão
  publicada: a ferramenta recusa e nada muda.
- **A passagem vale inteira ou não vale.** O colega é conferido antes de qualquer gravação; o resumo e a troca do
  agente da conversa são gravados na mesma transação.
- **Se o colega deixar de atender entre a passagem e a resposta** (foi pausado, mudou para o modo assistido ou perdeu
  a versão publicada nesse intervalo), a passagem é desfeita: a conversa volta para quem passou, que responde ao
  cliente na mesma rodada, avisado do que houve e sem poder passar a vez de novo. Ele responde com o que souber ou
  chama a equipe (`request_human_handoff`). O cliente não fica sem resposta e a conversa não fica presa num agente
  parado.
- **Agente externo não tem colega no CRM.** A passagem equivalente é `crm_request_human_handoff` mais uma nota com
  `recipient`.

Os papéis da Equipe de IA pronta usam a passagem e as ferramentas deste documento desde a versão 2 dos papéis
([`EQUIPE-PRONTA.md`](EQUIPE-PRONTA.md)).

## Convivência entre pessoa e IA

Quando uma pessoa da equipe assume ou responde uma conversa, a IA não responde por cima. Isto já valia para o agente
nativo antes desta entrega. O que a parte 3 acrescenta é o agente **externo** ficar sabendo, e um prazo que faltava
ser da empresa.

### O que já existia

| O quê | Onde |
|---|---|
| Assumir a conversa pausa a IA sem prazo | `fn_conversation_assign` grava `bot_silenced_until = 'infinity'` |
| Pausar pela tela, sem trocar o dono | `POST /api/v1/conversations/[id]/pause-ai` |
| Responder pela tela pausa por um prazo curto, renovado a cada resposta | `app/api/v1/messages/_handler.ts` |
| Responder pelo celular pausa por um prazo da empresa (padrão 60 min) | `lib/escalacao/atendimento-manual.ts`, `routing.manual_reply_silence_minutes` |
| "A conversa fica com quem atendeu": responder pela tela assume a conversa | `routing.conversation_stays_with_attendant` |
| O motor não responde conversa pausada nem conversa com dono humano | `lib/ai/elegibilidade/gate.ts`, lido no drain e no começo de todo turno |
| Assumir no meio de um turno interrompe o turno | gatilho `trg_interromper_turnos_ao_assumir` |
| A IA só volta por comando: "Devolver ao automático" ou `#on` pelo celular | `lib/escalacao/retomada.ts` |
| Ou depois de um prazo da empresa sem sinal de pessoa (padrão: nunca) | `routing.handoff_return_after_minutes`, cron `handoff-devolucao` |

Os prazos ficam em Configurações › Atendimento. O padrão do produto é conservador: depois que alguém assume, a IA não
volta sozinha.

### O que esta entrega acrescenta

- **O estado por MCP.** `crm_get_conversation` devolve o bloco `ai`.
- **Dois eventos** para o agente externo obedecer: `conversation.ai_paused` e `conversation.ai_resumed`.
- **O prazo da resposta pela tela passa a ser da empresa** (`routing.screen_reply_silence_minutes`). Era fixo em
  5 minutos no código. O padrão continua 5; a faixa é de 5 minutos a 24 horas.
- **A trava vale para o colega.** Na passagem entre colegas, se uma pessoa assume entre o turno de quem passou a vez e
  a resposta do colega, o colega não responde.

### O bloco `ai` de `crm_get_conversation`

| Campo | O que diz |
|---|---|
| `paused` | A IA não responde esta conversa agora, por causa de uma pessoa ou de uma trava. |
| `human_in_command` | Uma pessoa é a dona da conversa. |
| `reason` | Por quê (lista abaixo). `null` quando não está pausada. |
| `since` | Desde quando. `null` quando o banco não guardou a hora. |
| `by` | Quem assumiu: `user_id` e `name`. Só em `human_assigned`. |
| `until` | Quando a pausa acaba sozinha. `null` = não tem prazo. |
| `resumes_automatically` | `true` = volta sozinha em `until`. `false` = só por comando, ou pelo prazo de devolução da empresa. |
| `detail` | O motivo escrito na conversa, quando há. |

`reason`:

| Valor | Quando |
|---|---|
| `human_assigned` | uma pessoa assumiu a conversa |
| `human_replied` | uma pessoa respondeu sem assumir; a pausa tem prazo |
| `human_replied_outside_crm` | uma pessoa respondeu pelo celular e a pausa não tem prazo |
| `handed_to_team` | pausada sem dono: o agente passou o caso para a equipe |
| `contact_locked` | a passagem para humano travou o contato inteiro e ninguém assumiu ainda |
| `contact_always_human` | o contato é marcado como sempre atendimento humano |
| `contact_opted_out` | o contato pediu para não receber mensagens |

Um agente externo que vai responder um cliente lê `ai.paused` antes. Com `true`, não responde.

Conversa de grupo e conversa encerrada vêm com `paused: false`: ali a IA não atende por outra razão, e devolver ao
automático não mudaria nada.

### Os eventos `conversation.ai_paused` e `conversation.ai_resumed`

São gatilhos de automação como os outros: uma regra com a ação "Avisar outro sistema (webhook)". O corpo está em
[`docs/integracao/webhooks-de-saida.md`](../integracao/webhooks-de-saida.md).

- **Nascem no banco**, de um gatilho em `conversations` (migration 9811), e não na aplicação. A pausa tem mais de uma
  dúzia de caminhos (assumir, pausar, responder, o agente passar o caso, o rodízio entregar), e um deles é o próprio
  banco. O gatilho olha o estado da linha, então vale para todos.
- **`ai_paused` sai de novo quando o prazo ou o dono muda**, com `renewed: true`. Cada resposta de uma pessoa renova o
  prazo, e o prazo anterior deixa de valer.
- **Pausa com prazo que vence não gera `ai_resumed`**: ninguém escreve na conversa quando o tempo passa. O
  `paused_until` do último `ai_paused` é a hora da volta. `ai_resumed` sai quando alguém devolve a conversa.
- **Como o agente externo calcula se pode falar** (revisão de 20/11, item 2.30). Os dois pontos acima querem dizer
  que contar eventos não funciona: chegam vários `ai_paused` para uma pausa só, e a volta por prazo não tem evento.
  A conta certa, por conversa:
  1. guarde só o `ai_paused` mais recente (o de maior `happened_at`). Um `ai_paused` com `renewed: true` não é
     pausa nova: ele SUBSTITUI o prazo anterior;
  2. o agente externo fica calado enquanto esse evento valer. Ele deixa de valer quando chega um `ai_resumed`
     posterior, ou quando `paused_until` não é nulo e já passou;
  3. `paused_until: null` (`durable: true`) não vence: só um `ai_resumed` libera;
  4. não espere um `ai_resumed` para liberar uma pausa com prazo: ele não vem. Compare o relógio com `paused_until`;
  5. na dúvida (evento perdido, reinício do agente), pergunte: `crm_get_conversation` devolve o bloco `ai`, com
     `paused`, `until` e `resumes_automatically`, que é sempre o estado do momento.
- **O evento reflete a conversa.** As travas do contato (`contact_locked`, `contact_always_human`,
  `contact_opted_out`) aparecem no bloco `ai`, lido na hora da entrega, e não geram evento próprio.
- **Regra destes gatilhos não pode atribuir responsável nem definir setor**: a troca de dono gravaria outro
  `ai_paused`, e duas regras se realimentariam.

## Filtro de entrada

Ofensa, spam e assunto claramente fora do que a empresa atende podem ser tratados por regra, antes de qualquer modelo.
A mensagem barrada não gasta token: nem o roteador, que escolhe o agente, é consultado.

- **As listas são da empresa.** O produto não traz palavra nenhuma. Sem lista configurada, o filtro não existe.
- **Três categorias**, só para organizar as listas e nomear o bloqueio: `offense`, `spam` e `out_of_scope`.
- **Cada categoria escolhe a ação**: `reply` envia uma resposta curta escrita pela empresa; `silence` não envia nada.
  Nos dois casos, `tag` grava um marcador na conversa.
- **A resposta curta passa pelas mesmas travas de todo envio** (opt-out, LGPD, janela de envio, ritmo do número) e
  não se repete: se a última mensagem que saiu na conversa já é esse texto, o filtro fica em silêncio.
- **Só barra quando todas as mensagens pendentes do cliente casam uma regra.** Uma mensagem legítima no meio basta
  para o agente responder. Mensagem sem texto (áudio, imagem) nunca é barrada.
- **Pedido de pessoa e pedido para parar passam direto**, mesmo com um termo da lista: quem os trata são as regras
  fixas do produto, que chamam a equipe.
- **Conversa assumida por uma pessoa nem chega ao filtro.**
- **A conversa não muda de dono nem de estado.** A mensagem continua na caixa de entrada.
- **Fica no traço do turno** (`agent_turn_traces`): `abort_reason = filtro_de_entrada` e uma entrada
  `filtro_de_entrada` com a categoria, a ação, se a resposta saiu, o marcador e o termo da lista que casou. A fala do
  cliente não entra no traço.

Como casa: sem diferença de maiúsculas. `match: "contains"` (o padrão) casa o termo como palavra ou expressão inteira
dentro da mensagem: o termo "sala" não casa "salada". `match: "whole_message"` exige que a mensagem inteira seja o
termo.

### Onde uma lista de palavras erra, e o que o filtro faz

Uma lista não entende contexto. A regra é a palavra inteira, e nos casos abaixo ela erra para o lado de RESPONDER
(barrar de menos custa uma chamada de modelo; barrar de mais cala um cliente). Decisões da revisão de 20/11, item 2.29:

- **O acento distingue.** "para" e "Pará", "coco" e "cocô" são palavras diferentes: o termo casa como a empresa o
  escreveu, e não a palavra que só se parece com ele. O custo é conhecido: o cliente que digita sem acento não casa
  um termo escrito com acento. Quem quer barrar as duas grafias põe as duas na lista.
- **Nome próprio não casa.** Palavra com inicial maiúscula no meio da frase ("falei com a Dra. Pinto", "sou o João
  Pinto") é nome de gente ou de lugar. Em começo de frase, ou em caixa alta, a caixa não diz nada e o termo casa.
  Limite conhecido: nome escrito todo em minúsculas não tem como ser reconhecido.
- **Termo dentro de outra palavra não casa** ("pinto" não casa "pintor"). Plural também é outra palavra: se quiser
  barrar os dois, liste os dois.
- **Ofensa junto de um pedido legítimo vai para o agente.** Em `contains`, a regra só barra a mensagem que é pouco
  mais que o termo: até `max_extra_words` palavras além dos termos da lista (padrão 3). "Vocês são uma porcaria" é
  barrada; "o atendimento foi uma porcaria, preciso do pedido 123" tem um pedido dentro e segue para o agente
  responder. A empresa pode mudar o teto por categoria: `0` barra só o termo sozinho, `null` tira o limite (barra a
  mensagem de qualquer tamanho que contenha o termo — serve para frase de spam, que costuma vir no meio de um texto
  longo, e traz de volta o risco de calar uma reclamação).
- **A resposta automática respeita o modo assistido.** Num número que tem agente publicado em modo assistido (a mesma
  pergunta que o motor faz antes de enfileirar o turno), regra com `action: "reply"` não decide: nada é enviado
  sozinho, a conversa não é marcada, e o turno segue para o agente assistido propor a resposta que uma pessoa aprova.
  Regra `silence` barra igual nos dois modos. Se o modo do número não puder ser lido, a resposta automática não sai.
- **A rota avisa.** `GET` e `PATCH /api/v1/settings/routing` devolvem `entry_filter_warnings`, uma lista de
  `{ code, message }` no idioma de quem está logado: `falso_positivo` (sempre que o filtro está ligado e tem termo),
  `termo_curto` (há termo de uma palavra só, com até 5 letras), `sem_limite_de_palavras` (há regra `contains` com
  `max_extra_words: null`) e `resposta_e_modo_assistido` (há regra que responde sozinha).

### Como configurar

Ainda não há tela. A configuração mora em `organizations.settings.ai_entry_filter` e é lida e gravada pela rota de
atendimento, com sessão de gerente ou administrador:

```
PATCH /api/v1/settings/routing
{
  "mode": "manual",
  "entry_filter": {
    "enabled": true,
    "rules": {
      "offense":      { "terms": ["..."], "action": "reply", "reply": "Vamos manter o respeito.", "tag": "ofensa" },
      "spam":         { "terms": ["..."], "action": "silence", "tag": "spam" },
      "out_of_scope": { "terms": ["..."], "match": "whole_message", "action": "silence" }
    }
  }
}
```

- `mode` é obrigatório na rota (é o modo de distribuição que já vale; `GET` na mesma rota o devolve).
- `entry_filter` omitido preserva o filtro que já valia. Quando vem, substitui o filtro inteiro.
- Tetos: 200 termos por categoria, 2 a 80 caracteres por termo, 500 caracteres na resposta, 40 no marcador.
- `max_extra_words` (por categoria, opcional): inteiro de 0 a 200, ou `null`. Padrão 3. Só vale para `contains`.
- A resposta traz `entry_filter_warnings`: leia antes de ligar o filtro em produção.
- O prazo da resposta pela tela vai na mesma rota: `"screen_reply_silence_minutes": 30` (`null` volta ao padrão de 5).

O filtro vale para todo agente nativo da empresa, automático ou assistido, e só para mensagem recebida — com a
exceção acima: em número com agente assistido, a regra que responde sozinha não decide. Agente externo não passa por
ele: quem decide o que o agente externo responde é o sistema dele.

## Gravar no cadastro do contato

`crm_update_contact` grava direto no cadastro o que a pessoa informou: `name`, `email`, `secondary_phone`, `cpf`,
`birthdate`, o endereço (`zip_code`, `street`, `number`, `complement`, `district`, `city`, `state`) e `custom_fields`.

- Envie só os campos a gravar. `custom_fields` é mesclado no banco (`fn_contato_preencher_campos_personalizados`,
  migration 9820), com a linha do contato travada: a chave que não veio continua como está, e a escrita de quem gravou
  ao mesmo tempo não é perdida.
- **Só preenche o que está vazio.** Campo que já tem valor (coluna, documento ou chave de `custom_fields`) não é
  trocado pelo que veio na conversa: ele volta em `campos_ja_preenchidos`, e o agente deixa uma tarefa para a equipe
  conferir. Só campos já preenchidos na chamada: recusa `campo_ja_preenchido`. Valor igual ao que já está não é
  escrita. A resposta nunca devolve o valor que estava no cadastro.
- Valor inválido é recusado com o código do campo: `email_invalido`, `data_invalida`, `telefone_invalido`,
  `documento_invalido`. A chamada inteira é recusada; nada entra pela metade.
- O documento é validado pela régua do país da organização (no Brasil, o dígito verificador do CPF), guardado cifrado
  e nunca devolvido: a resposta só traz `cpf_available`. Ele também não entra na auditoria.
- `secondary_phone` entra como telefone extra da ficha. O telefone principal não muda por esta ferramenta. Quando o
  número não entra, a recusa é uma só (`telefone_nao_gravado`), seja porque ele já é de outro contato, seja por outra
  falha: a ferramenta não diz se um número existe em outro cadastro.
- A auditoria (`contact.updated_by_agent`) leva o agente como autor e só os nomes dos campos preenchidos, para todos os
  tipos de campo. Nenhum valor entra: o novo é dado de titular (a auditoria não é alcançada pela anonimização) e o
  anterior era vazio, porque a ferramenta só preenche o que não tinha valor. Desfazer é limpar o campo.
- É a irmã que grava de `crm_propose_contact_field`, que continua existindo e só propõe.
- Pacote: Não perder o cliente.

## Criar contato por token

O escopo `contacts:write` da tela API Tokens ("Criar e editar contatos") cria contato de verdade, sem enviar mensagem,
por duas portas que chamam a mesma regra (`createContactHandler`):

- **REST:** `POST /api/v1/contacts` com `Authorization: Bearer dsk_…`. Sem `contacts:write` no token: 403
  `forbidden_role`. Papel mínimo `agent`. A organização vem do token, nunca do corpo. Conta no teto de escrita por token e
  por organização. `Idempotency-Key: <uuid>` opcional (recibo de 24 h).
- **MCP:** `crm_create_contact`, com os mesmos campos (`name`, `display_name`, `phone_number`, `email`, `cpf`,
  `birthdate`, `contact_type`, endereço, `tags`, `custom_fields`, `source`). Sem `contacts:write` no token: erro de
  escopo. Dentro de um turno de atendimento recusa (`contato_ja_existe_na_conversa`): o cliente da conversa já tem
  cadastro, e dado dele se grava com `crm_update_contact`.

Nas duas: telefone e documento validados pela régua do país da organização; telefone, documento ou e-mail que já são
de um contato vivo não criam nada (REST 409 `contact_exists`, MCP `motivo: "contact_exists"`, os dois com o
`contact_id` do existente); a auditoria `contact.created` leva o token como autor; o documento nunca volta em claro.
A ficha criada abre a conversa como o cadastro manual da tela (sem mensagem).

```http
POST /api/v1/contacts
Authorization: Bearer dsk_...
Content-Type: application/json
Idempotency-Key: 6f1c0d7e-2b7a-4c1e-9a55-1d2f3e4a5b6c

{ "name": "Maria Souza", "phone_number": "+5511988887777", "email": "maria@exemplo.com",
  "cpf": "529.982.247-25", "tags": ["indicacao"], "custom_fields": { "cidade_destino": "Lisboa" },
  "source": "sophia" }
```

Resposta 201: `{ "data": { "contact": { "id": "…", … , "cpf_available": true }, "action": "created", "conversa": { … } } }`.

## Enviar proposta

`crm_send_proposal` envia ao cliente, na conversa, a proposta em rascunho (`proposal_id`). **É a única ferramenta deste
documento que fala com o cliente**: é de risco crítico, aparece no pacote Não perder o cliente para ser marcada à mão, e
o botão do pacote não a liga.

- Quem autoriza é o modo de envio da empresa, não um papel humano. No padrão (`apos_aprovacao`) só sai a proposta que a
  equipe aprovou. A regra completa, as recusas e as travas estão em
  [`EQUIPE-PRONTA.md`](EQUIPE-PRONTA.md#envio-de-proposta).
- Empresa sem perfil de Equipe pronta segue o padrão: sem aprovação, não envia.
- A aprovação é dada na tela da proposta, pelo botão "Aprovar e deixar o agente enviar"
  (`POST /api/v1/proposals/[id]/approve`, papel `manager`). Com a Equipe pronta instalada, o agente de Propostas
  envia na mesma chamada; sem ela, a proposta fica aprovada para um agente com esta ferramenta enviar.
- **Alcance.** Num turno de atendimento, só a proposta do cliente da conversa (outra recebe `fora_da_conversa`). Fora
  de um atendimento (agente externo por token, rotina sem conversa) o alcance é o de toda ferramenta do MCP: qualquer
  proposta da organização. É de propósito, e por isso tem um limite a mais: **fora de um atendimento só sai a proposta
  aprovada pela equipe**. O envio direto (`envio_de_proposta: direto`) vale só na conversa com o próprio cliente; sem
  ela, a resposta é `precisa_aprovacao` com `porque: "fora_de_atendimento"`. As travas de falar com o cliente (ensaio,
  pessoa que assumiu, opt-out, pausa, plano) valem nos dois casos.
- **Uma vez só.** O envio só sai da revisão que a ferramenta conferiu. Proposta editada no meio do caminho, ou dois
  pedidos ao mesmo tempo, terminam em `proposta_mudou` para quem perdeu: consulte a proposta antes de repetir.
- Falha ao ler a pausa do agente, a pausa da equipe ou o plano é recusa (`indisponivel`), nunca envio.
- Resposta: `enviada: true` quando saiu; `em_fila: true` quando a mensagem ficou na fila do canal.
