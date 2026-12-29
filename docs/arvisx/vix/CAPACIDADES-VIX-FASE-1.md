# Vix, Fase 1: tabela de capacidades

Capacidade × nível × papel × plano × teste × tem inverso, como está no código em `lib/assistente/capacidades/`. Regra do catálogo: sem teste, não entra. Quem cobra é `tests/unit/assistente-catalogo-cerca.test.ts`.

Esta tabela diz o que os testes provam. Ela não declara o assistente seguro.

Como ler as colunas:

- **Papel**: o mínimo para a capacidade. É o mais restrito entre a tela e o MCP.
- **Plano**: a rota da tela equivalente. O plano da empresa é perguntado com ela, pela mesma classificação que a tela usa (`lib/cobranca/rotas-do-plano.ts`). "Livre" quer dizer que hoje o plano não decide aquela rota para ninguém, não que a capacidade ignora o plano.
- **Teste**: o arquivo que prova a capacidade. Os de `tests/invariants/` rodam contra Postgres de verdade, com PostgREST real, RLS e o JWT de uma pessoa (`tests/db/postgrest-efemero.ts`).

## 1. Capacidades próprias (8)

| Capacidade | Nível | Papel | Plano (rota) | Teste | Inverso |
|---|---|---|---|---|---|
| `ajuda_buscar` | ler | viewer | não decide | `lib/assistente/capacidades/proprias.test.ts` | não se aplica |
| `telas_apontar` | ler | viewer | a própria tela apontada | `lib/assistente/capacidades/proprias.test.ts` | não se aplica |
| `configuracao_plano` | ler | viewer | não decide | `lib/assistente/capacidades/proprias.test.ts` | não se aplica |
| `diagnostico_canais` | ler | viewer | `/api/v1/channel-sessions` (livre) | `tests/invariants/assistente-proprias-isolamento.test.ts` | não se aplica |
| `metricas_atendentes` | ler | agent | `/api/v1/metrics/attendants` (livre) | `tests/invariants/assistente-proprias-isolamento.test.ts` | não se aplica |
| `metricas_canais` | ler | agent | `/api/v1/metrics/channels` (livre) | `tests/invariants/assistente-proprias-isolamento.test.ts` | não se aplica |
| `diagnostico_turno` | ler | manager | `/api/v1/ai/turn-traces` (tela Execuções) | `tests/invariants/assistente-proprias-isolamento.test.ts` | não se aplica |
| `configuracao_credencial_de_ia` | ler | manager | `/api/v1/ai/credentials` | `tests/invariants/assistente-proprias-isolamento.test.ts` | não se aplica |
| `configuracao_agentes` | ler | manager | `/api/v1/ai/agents` | `tests/invariants/assistente-proprias-isolamento.test.ts` | não se aplica |
| `suporte_abrir_chamado` | escrever (cartão) | viewer | não decide | `tests/invariants/assistente-proprias-isolamento.test.ts` | não: o chamado não é apagado |

`configuracao_credencial_de_ia` lê a view `ai_provider_credentials_safe` e devolve só estado (provedor, nome, ativa, validada). O teste confere que a resposta não traz o fim da chave, o envelope cifrado nem o nome das colunas dele.

`suporte_abrir_chamado` grava só na tabela do próprio assistente e por isso fica disponível mesmo com as ações do assistente desligadas. Continua sendo cartão: só abre no clique.

## 2. Leituras reaproveitadas do MCP que ENTRARAM (25 de 49)

Todas são nível ler, inverso não se aplica, e o teste é `tests/invariants/assistente-leituras-isolamento.test.ts`. Cada uma tem três casos próprios: controle positivo (a pessoa da empresa A lê o dado marcado da empresa A), ataque por id, lista e texto da empresa B, e todo campo de id da entrada apontado para a empresa B.

| Capacidade | Papel no Vix | Papel no MCP | Plano (rota) |
|---|---|---|---|
| `crm_list_leads` | agent | agent | `/api/v1/leads` (livre) |
| `crm_get_lead` | agent | agent | `/api/v1/leads` (livre) |
| `crm_list_at_risk_leads` | agent | agent | `/api/v1/leads` (livre) |
| `crm_list_lead_notes` | agent | agent | `/api/v1/leads` (livre) |
| `crm_list_pipelines` | manager | agent | `/api/v1/pipelines` (livre) |
| `crm_get_pipeline_forecast` | manager | agent | `/api/v1/pipelines` (livre) |
| `crm_list_stages` | manager | agent | `/api/v1/pipelines` (livre) |
| `crm_search_contacts` | agent | agent | `/api/v1/contacts` (livre) |
| `crm_get_contact` | agent | agent | `/api/v1/contacts` (livre) |
| `crm_list_conversations` | agent | agent | `/api/v1/conversations` (livre) |
| `crm_get_conversation` | agent | agent | `/api/v1/conversations` (livre) |
| `crm_get_conversation_history` | agent | agent | `/api/v1/conversations` (livre) |
| `crm_get_queue_status` | agent | agent | `/api/v1/conversations` (livre) |
| `crm_list_tasks` | agent | agent | `/api/v1/tasks` (livre) |
| `crm_list_appointments` | agent | agent | `/api/v1/agenda` (livre) |
| `crm_list_event_types` | agent | agent | `/api/v1/agenda` (livre) |
| `crm_list_human_cases` | agent | agent | `/api/v1/ai/cases` (livre) |
| `crm_get_human_case` | agent | agent | `/api/v1/ai/cases` (livre) |
| `crm_list_followups` | agent | agent | `/api/v1/ai/followups` (livre) |
| `crm_search_products` | agent | agent | `/api/v1/products` (tela Produtos) |
| `crm_list_tags` | agent | agent | `/api/v1/tags` (livre) |
| `crm_list_message_templates` | agent | agent | `/api/v1/message-templates` (livre) |
| `crm_list_team_members` | agent | agent | `/api/v1/team` (livre; só a leitura) |
| `crm_get_honorarios_contrato` | **manager** | agent | `/api/v1/honorarios` (tela Honorários) |
| `crm_list_honorarios_parcelas` | **manager** | agent | `/api/v1/honorarios` (tela Honorários) |
| `crm_find_duplicate_contacts` | **manager** | agent | `/api/v1/contacts` (a varredura lê `merge_queue`, só do gerente) |
| `crm_find_free_slots` | agent | agent | `/api/v1/agenda` (livre) |
| `crm_list_automation_rules` | **manager** | agent | `/api/v1/automation-rules` (tela Webhooks e automações) |
| `crm_list_automation_runs` | **manager** | agent | `/api/v1/automation-rules` (idem) |
| `crm_list_knowledge_sources` | **manager** | agent | `/api/v1/ai/knowledge` (acervo dos agentes) |

Notas sobre a prova:

- `crm_list_at_risk_leads`, `crm_list_lead_notes` e `crm_list_followups` tinham controle positivo fraco. Agora a semente cria, nas duas empresas, um negócio parado há 60 dias, uma nota e um retorno agendado, todos com a marca, e o controle positivo exige a marca da própria empresa na resposta.
- As duas de honorários são dado restrito e entram como `manager`: atendente e leitor são recusados com `papel_insuficiente` (caso "leituras de gerente recusam o atendente e o leitor"). O contrato não tem campo de texto, então a marca é o valor: a resposta de A traz o valor de A e nunca o de B. As tabelas são do módulo de honorários; o teste as cria pela função provisionadora, como numa instância que instalou o módulo. Onde o módulo não está instalado, a leitura devolve a recusa do próprio handler, sem dado (isto **não** tem teste próprio pelo Vix).
- O papel dos funis (`manager`) vem da tela (`app/api/v1/pipelines/route.ts`), que é mais restrita que o MCP.
- Nenhuma leitura é oferecida a `viewer`. Onde a tela aceita viewer (contatos, tarefas) e o MCP pede `agent`, ficou `agent`.

## 3. Leituras do MCP que ficaram FORA (19 de 49), e por quê

| Ferramenta MCP | Por que ficou fora |
|---|---|
| `crm_get_proposal` | **Depende da chave de serviço, medido.** Pergunta se o módulo "propostas" está ligado com o cliente que recebeu; o módulo mora em `platform_config`, que a sessão não lê. Em `tests/invariants/assistente-leituras-que-dependem-da-chave-de-servico.test.ts`, com o módulo LIGADO no banco: a chave de serviço lê "ligado" e a sessão de um gerente lê "desligado" |
| `crm_preparar_proposta` | **Depende da chave de serviço**, pelo mesmo módulo e pela mesma medida |
| `crm_query_external_data` | **Depende da chave de serviço, medido.** Dado restrito (só gerente). `abrirAcesso` pergunta pelo módulo "banco_externo" com o cliente que recebeu. No mesmo teste, com o módulo ligado: com a sessão a recusa é `modulo_desligado` antes de olhar a conexão; com a chave de serviço passa dessa porta |
| `crm_describe_external_data` | **Depende da chave de serviço**, pela mesma porta (`abrirAcesso`) e pela mesma medida |
| `crm_consultar_receita` | **Depende da chave de serviço**, pela mesma porta (`abrirAcesso`) e pela mesma medida |
| `crm_list_privacy_requests` | Decisão: LGPD é só pela tela |
| `crm_get_prospecting_site_audit` | É do turno de atendimento: só responde com o contato da conversa |
| `crm_list_comments` | Onda 2. Papel `manager`. Sem prova escrita |
| `crm_get_comment` | Onda 2, mesmo motivo |
| `crm_search_knowledge` | Embute a pergunta com a credencial de IA da empresa, que o cliente de sessão não lê. Ficou fora de propósito |
| `crm_get_org_memory` | Onda 2. Sem prova escrita |
| `crm_list_improvement_proposals` | Onda 2. Tabela do ciclo de aprendizado, sem prova de RLS por empresa |
| `crm_list_lead_attachments` | Onda 2. Sem prova escrita |
| `crm_list_lead_events` | Onda 2. Sem prova escrita; é uma das duas leituras que usam o id do token |
| `crm_list_contact_orders` | Onda 2. Sem prova escrita |
| `crm_render_message_template` | Onda 2. Sem prova escrita |
| `crm_list_available_attendants` | Onda 2. Sem prova escrita |
| `crm_list_webhook_sources` | Onda 2. Sem prova escrita |
| `crm_list_webhook_source_events` | Onda 2. Sem prova escrita |

`crm_find_free_slots` entrou com controle positivo fraco: a semente não publica jornada de atendente, então a prova é a consulta rodar e não alcançar o tipo de atendimento da outra empresa. "Sem prova escrita" quer dizer só isso: o teste de isolamento daquela ferramenta não foi escrito. Numa sonda exploratória (não commitada), as 49 leituras responderam com o cliente de sessão sem erro de permissão, mas responder não é prova de isolamento, e por isso não entraram.

Das seis leituras de dado restrito, as duas de honorários entraram (como `manager`) e as três de banco externo e receitas ficaram fora porque não funcionam com o cliente de sessão. Para entrarem, a pergunta do módulo precisaria ser feita pelo servidor antes de chamar a ferramenta, o que é mudança no núcleo e não foi feita aqui. A de LGPD está fora por decisão.

## 4. Escritas de exemplo (2), atrás de chave desligada

Só são oferecidas com o módulo "Ações do assistente" ligado na instalação (`MODULO_ASSISTENTE_ESCRITAS`, desligado por padrão). O modelo só propõe; a execução é no clique, pelo código da tela.

| Capacidade | Nível | Papel | Plano (rota) | Teste | Inverso | Executa por |
|---|---|---|---|---|---|---|
| `etiquetas_adicionar` | escrever | agent | `/api/v1/leads` (livre) | `tests/invariants/assistente-escritas-so-no-clique.test.ts` | parcial: a etiqueta é removida pela tela do negócio; não há capacidade de remover | `updateLeadHandler` (`app/api/v1/leads/_handler.ts`), que audita e grava atividade |
| `tarefas_criar` | escrever | agent | `/api/v1/tasks` (livre) | `tests/invariants/assistente-escritas-so-no-clique.test.ts` | parcial: a tarefa é concluída ou editada pela tela; não é apagada | `criarTarefa` (`lib/tarefas/servico.ts`), que audita |

Do construtor (aprovadas depois, mesmas travas do cartão): `etapa_criar` e `modelo_de_mensagem_criar` (gerente), e `agente_testar` (só administrador): roda o teste do agente com uma mensagem de exemplo, o mesmo código da aba Teste (`lib/ai/agents/executar-teste-da-versao.ts`), sem WhatsApp, gastando o crédito de IA da empresa; o cartão mostra a versão testada (rascunho antes da publicada) e a resposta volta só como texto e conferência de texto. Teste: `tests/invariants/assistente-escritas-so-no-clique.test.ts` e `tests/unit/assistente-agente-testar.test.ts`.

`conhecimento_criar_perguntas` (gerente): cria um material de perguntas e respostas (de 1 a 8 pares) pelo mesmo código da tela Conhecimento (`lib/ai/knowledge/gravar-fonte.ts`, que a rota `POST /api/v1/ai/knowledge/sources` também usa). O cartão mostra todas as respostas; o texto vem do que a pessoa disse, nunca de leituras. Documento, arquivo e catálogo seguem só pela tela. Teste: `tests/unit/assistente-conhecimento-criar.test.ts`.

**Vix implantador, PR-A (27/12/2026): o material chega a quem atende.** Até aqui o material nascia sem vínculo e nenhum agente o lia (o motor só consulta os materiais listados na versão do agente). Agora (`lib/assistente/capacidades/conhecimento.ts`):

- `conhecimento_criar_perguntas` pede o **destino**: `equipe` (o material ganha `source_metadata.vinculo = "equipe"` e o instalador da Equipe pronta o junta à lista dos quatro agentes; a equipe fica desatualizada até `equipe_atualizar`), `agentes` (só administrador, só agente avulso: o id entra num RASCUNHO e vale depois de publicar; **exceção à decisão de 17/11/2026, aprovada pelo dono em 27/12/2026 (D1)**, em `lib/ai/agents/material-no-rascunho.ts`) ou `nenhum`;
- `equipe_atualizar` (administrador; **D3 decidida em 27/12/2026**: cartão SIMPLES com a equipe em ensaio, REFORÇADO com a equipe ativa; a capacidade declara `sensivel` e o rascunho pede `nivel: "escrever"` só em ensaio, conferido de novo no clique): reinstala a equipe sem `forcar` pelo mesmo instalador da tela; agente editado à mão impede o cartão;
- PR-B (a ficha nos agentes): `ficha_atualizar` grava por `gravarPerfil` (uma transação, histórico em `assistente_fichas_historico`, migration 9902, origem `vix`, e os espelhos no questionário da Equipe pronta); a ficha entra no texto dos quatro agentes na seção "O que o dono definiu" e só chega aos clientes por `equipe_atualizar` (D2). Leitura nova `perfil_ler` (a ficha e o que a Equipe pronta sabe); `ficha_ler` fica como apelido;
- `conhecimento_desativar` (gerente): arquiva o material pelo mesmo código do botão da tela (`lib/ai/knowledge/arquivar-material.ts`);
- `conhecimento_modo` (administrador): busca por assunto ou leitura direta, o seletor da aba Conhecimento do agente;
- sem chave de embedding, o instalador põe os agentes da equipe em `leitura_direta` (o agente que já tem modo escolhido não muda), e o Vix não pede nem oferece chave.

Prova no banco: `tests/invariants/vix-material-chega-ao-agente.test.ts`.

**Avisos do painel** (`lib/assistente/avisos.ts`, campo `avisos` de `GET /api/v1/assistente/estado`, só gerente e administrador): contagem de canais desconectados e de regras de automação cuja última execução em 24 h falhou. Uma linha discreta no painel, dispensável; não abre o painel nem entra na conversa sozinha.

Nenhuma capacidade de nível sensível existia na Fase 1. A primeira é `agente_publicar` (onda 1, abaixo).

## 4b. Onda 1 (21/12/2026): o Vix configura o CRM

Mesmas travas das escritas acima: só com o módulo de escritas ligado, o modelo só propõe, o cartão mostra o que muda (antes e depois quando altera) e a execução é no clique, pelo MESMO código da tela (a regra que morava na rota foi para uma função compartilhada, que a rota e o Vix chamam).

| Capacidade | Nível | Papel | Plano (rota) | Teste | Executa por |
|---|---|---|---|---|---|
| `agenda_tipo_criar` | escrever | manager | `/api/v1/agenda/tipos` POST | `tests/unit/assistente-agenda.test.ts` | `criarTipoDeAgendamento` (`lib/agenda/tipos-de-agendamento.ts`) |
| `agenda_tipo_editar` | escrever | manager | `/api/v1/agenda/tipos` PATCH | idem | `alterarTipoDeAgendamento` (mesmo arquivo) |
| `agenda_horarios_definir` | escrever | agent (outra pessoa: manager) | `/api/v1/attendants/availability` PATCH | idem | `gravarDisponibilidade` (`lib/routing/gravar-disponibilidade.ts`) |
| `agenda_dia_fechar` | escrever | agent (outra pessoa: manager) | `/api/v1/agenda/excecoes` POST | idem | `criarExcecaoDaAgenda` (`lib/agenda/excecoes.ts`) |
| `agenda_prazos_alterar` | escrever | manager | `/api/v1/agenda/configuracao` PATCH | idem | `gravarPrazosDaAgenda` (`lib/agenda/prazos.ts`) |
| `funil_criar` | escrever | manager | `/api/v1/pipelines` POST | `tests/unit/assistente-configuracao.test.ts` | `criarFunil` (`lib/pipelines/operacoes-do-funil.ts`) |
| `funil_alterar` | escrever | manager | `/api/v1/pipelines/[id]` PATCH | idem | `alterarFunil` (mesmo arquivo); só nome e ordem |
| `etapa_alterar` | escrever | manager | `/api/v1/pipelines/[id]/stages/[stage_id]` PATCH | idem | `atualizarEtapa` (`lib/leads/stage-operations.ts`); só nome e ordem |
| `resposta_rapida_editar` | escrever | agent (a da equipe: manager) | `/api/v1/message-templates/[id]` PATCH | idem | `alterarTemplate` (`lib/templates/alterar-template.ts`); sem mídia |
| `etiqueta_criar` | escrever | manager | `/api/v1/tags/vocabulario` POST | idem | `operarVocabularioDeTags` (`lib/tags/operar-vocabulario.ts`), ação `definir_cor` |
| `etiqueta_renomear` | escrever | manager | `/api/v1/tags/vocabulario` POST | idem | mesmo, ação `renomear` (troca nas linhas e nas regras numa transação, sem disparar automação) |
| `agente_publicar` | **sensível** | admin | `/api/v1/ai/agents/[id]/publish` POST | `tests/unit/assistente-agente-publicar.test.ts` | `publicarVersaoDoAgente` (`lib/ai/agents/publicar-pela-tela.ts`) |

Fora de propósito: nenhuma marca, remarca ou cancela compromisso; o lembrete ao cliente de um tipo de agendamento não é tocado (ligar lembrete é ligar mensagem ao cliente); arquivar funil, etapa ou etiqueta, juntar etiquetas e trocar o funil padrão seguem só pela tela.

`agente_publicar` é a única exceção à regra da seção 5: o cartão diz que o agente vai responder clientes reais nos canais ligados, mostra o canal e exige a palavra digitada.

**Custo (onda 1).** O prompt vai em duas partes: a fixa (regras, tom, o que é só pela tela) com ponto de cache de 1 h, e a variável (nome, tela, implantação, cadastro, cartões) depois dela, com o ponto da cauda de 5 min. Cada passo tem teto de 500 tokens de saída; a capacidade que precisa de mais declara `saidaMaxima` (`conhecimento_criar_perguntas`, `modelo_de_mensagem_criar`, `resposta_rapida_editar`, `equipe_pronta_instalar`). A voz já era sob demanda (chave do painel, desligada por padrão). O modelo não mudou.

## 5. O que o Vix nunca faz

**Nada cujo efeito chegue ao cliente final** (decisão do dono, 21/12/2026): mandar ou responder mensagem, responder lead ou comentário, marcar, remarcar, confirmar ou cancelar agendamento, enviar proposta, disparar campanha, cadência ou follow-up. A trava é de código (`lib/assistente/cliente-final.ts`, aplicada no executor antes de qualquer cartão, por nome de ferramenta, por rota da tela e por declaração), e a cerca `tests/unit/assistente-cliente-final.test.ts` confere o catálogo inteiro. A recusa volta ao modelo com a orientação de configurar um agente de IA do plano. Única exceção, pelo nome e só com cartão reforçado: `agente_publicar`.

Lista em `lib/assistente/proibidas.ts`, aplicada em código pelo executor e conferida pela cerca: nenhuma capacidade pode apontar para `/api/v1/admin`, `/api/v1/tenants`, `/api/v1/cobranca`, `/api/v1/lgpd`, `/api/v1/modulos`, `/api/v1/voip`, `/api/v1/channels/official`, `/api/v1/settings/security`, `/api/v1/mcp`, nem escrever em `/api/v1/ai/credentials` ou `/api/v1/team`. As ferramentas MCP de envio a cliente final, de passagem para humano e de LGPD são recusadas pelo nome, mesmo que alguém as declare.
