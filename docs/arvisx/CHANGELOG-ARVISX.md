# Changelog do ArvisX (detalhado)

As entradas do ArvisX que ainda não saíram numa versão cortada, com o texto inteiro. O `CHANGELOG.md`
da raiz guarda só os títulos, porque a seção que o agente da VPS mostra tem teto de 30.000 bytes
(`tests/unit/changelog-cabe-na-tela-da-vps.test.ts`) e a 1.145 do Deskcomm já ocupa 23 mil deles.

## [Não lançado]

<!-- ArvisX: as entradas abaixo saíram como 1.109.0 e 1.110.0 do ArvisX (10 e 11/12/2026), numeração que colidia com a do Deskcomm; com a atualização para o Deskcomm 1.141 elas voltam a "Não lançado" e entram na próxima versão cortada. -->

### Alterado

- **Nenhum nome de plano escrito no código, e a empresa nova nasce sem o rótulo antigo de plano** Os textos que citavam Essencial, Standard ou Premium (fim do onboarding, Guia de uso, tela "Isso não está no seu plano", /agendar e a recusa das ações de IA do onboarding) passam a falar do plano da empresa sem nomeá-lo; o nome vem do cadastro de planos. A cerca `tests/unit/cerca-nome-de-plano-no-codigo.test.ts` reprova nome de plano no código do produto. A criação de empresa no painel da plataforma não pede nem grava mais o rótulo `settings.plan` (standard/pro/enterprise), que nada lia além de duas telas que o mostram; o que já está gravado fica. Em IA › Provedores, sem chave própria e com a IA que vem com o sistema, a tela diz que a chave própria é opcional em vez de mostrar aviso de pendência. Sem migration.

- **Qualquer pessoa da equipe devolve a conversa ao automático, mesmo a de um colega** O botão "Devolver ao automático" e a opção de devolver ao fechar a conversa passam a funcionar para qualquer pessoa da equipe com papel de atendente ou acima, também em conversa assumida por um colega. Antes, só gerente ou administrador devolvia a conversa de outra pessoa. Quem só tem acesso de leitura continua sem poder devolver. Se alguém assumir a conversa no mesmo instante, a devolução é recusada e a tela avisa. Nas empresas que mostram ao atendente as conversas do próprio setor, o banco agora aceita a devolução das conversas do setor, inclusive a da própria pessoa, que antes não voltava ao automático. A atualização aplica uma migration no banco.



- **Os guias escolhem a região do Supabase pela distância até a VPS** Os quatro guias de instalação mandavam criar o Supabase em São Paulo sem explicar, e quem hospeda a VPS nos EUA ou na Europa ficava com cada consulta atravessando o continente (a região não muda depois). Agora pedem a região mais próxima da VPS, avisam que é definitiva e mostram como (`SUPABASE_REGION` ou `bash supabase-provision.sh "Nome" us-east-1`). Só documentação.

- **Todo fechamento de conversa passa pela mesma regra** Os quatro caminhos que fecham conversa (botão da tela, `crm_close_conversation`, `PATCH /api/v1/conversations/[id]` com `status: "closed"` e marcar contato como pessoal) passam pelo mesmo módulo, com as mesmas respostas, recusas e auditoria. Exceção pedida pelo dono em 23/11/2026: agente de IA não fecha conversa que uma pessoa assumiu; a ferramenta e a API (quando o pedido não vem de pessoa) recusam. Pela tela e ao marcar como pessoal nada muda. Sem migration.

- **A tela de conta suspensa mostra o motivo, e a LGPD só aparece com pedido em aberto** A tela de conta suspensa mostra o motivo escrito por quem suspendeu, para todos da empresa. "Solicitações LGPD" só aparece para quem administra e com pedido em aberto; o link do e-mail de prazo continua abrindo o pedido ali. O cadastro ganha o cabeçalho do login, o botão do Google só aparece com o provedor ligado e a recusa do cadastro só por convite foi reescrita sem jargão.

- **Cadastro em dois passos, com o plano escolhido antes dos dados** Com planos oferecidos no cadastro, a pessoa escolhe o plano antes de preencher os dados, em cartões com o texto de cada um e nenhum marcado. O plano mais barato com agentes de IA leva o selo "Recomendado", o plano sem IA diz que não tem, e há uma comparação abaixo. Os botões dos planos da página inicial levam a escolha ao cadastro, que pula o primeiro passo; a seção "A dor" virou "A solução". Sem plano oferecido, por convite ou com plano de entrada, nada muda.

- **Conectar o WhatsApp diz onde escanear e nunca fica sem saída** A tela do QR passa a dizer o caminho no celular (WhatsApp › Aparelhos conectados › Conectar um aparelho) e lembra do pareamento por código quando o celular recusa. Num número novo, o código que venceu antes de ser escaneado é explicado como código vencido (antes dizia "número desvinculado") e oferece outro. Se o código demora mais de 45 segundos para aparecer, a tela avisa e oferece gerar outro, em vez de girar para sempre.

  Nada a fazer na VPS.

- **Conexões sem a aba do provedor parceiro, e a aba Facebook / Instagram** Conexões deixa de mostrar a aba "Provedor parceiro". Ficam Números por QR, API Oficial (Meta), Telefone, Facebook / Instagram (antes "Redes sociais", só com a conexão direta pela Meta) e Chamada de voz. No primeiro acesso, a pergunta oferece duas formas de conectar o WhatsApp: o celular ou a conta oficial na Meta. Nada foi removido do servidor: endereços antigos abrem Conexões na aba padrão e canais conectados não mudam.

- **Visual novo do ArvisX CRM (design "Folha suave")** O sistema inteiro ganha o visual "Folha suave": cor petróleo, fonte Hanken Grotesk, conteúdo numa folha branca recuada com o menu solto ao lado e cantos mais arredondados. Vale para tema claro, escuro, celular e painel da plataforma. Só a aparência mudou.

- **Equipe pronta nasce no Claude Haiku 5.5 quando a IA é a da instalação** Com a chave de IA da plataforma configurada (`ANTHROPIC_API_KEY` no app e no worker), os agentes novos da Equipe pronta nascem no Claude Haiku 5.5 em vez do modelo padrão do catálogo. Quem cadastrou chave própria e os agentes já instalados não mudam; sem a chave da plataforma, nada muda.

- **IA incluída no plano com franquia de conversas, e plano sem teto deixa de usar a IA da instalação** O plano ganha franquia de conversas com IA por ciclo, ao lado do teto em dólar, contando só o que a chave da instalação pagou (quem usa chave própria não gasta). Aos 80% a Central avisa uma vez por ciclo; ao estourar, a IA para, a conversa vai para a equipe e a Central oferece pacote extra ou chave própria. As telas Uso de IA e Plano e cobrança mostram o uso. Sem assinatura ou com cobrança desligada, sem limite.

- **Imagem com o logo ao compartilhar qualquer link público** A prévia de link no WhatsApp ou em redes sociais passa a trazer a imagem com o logo também em /login, /signup, /agendar e nas páginas legais (antes só a inicial). Só aparece com a marca do produto; quem tem nome ou logo próprios segue sem ela.

- **A página inicial diz que a IA vem incluída nos planos** A página inicial (em português e espanhol) passa a dizer que a IA vem incluída em todos os planos, com franquia mensal de conversas, e que usar a própria chave é opcional. Mudam o destaque do topo, a seção da IA, "Como funciona a IA?" e o aviso "Quem cuida dos agentes de IA" (também no comparativo de planos do CRM), que deixa de citar planos pelo nome. Suba junto com a vitrine dos planos novos: com os antigos na vitrine, o texto não vale.

- **Página inicial pública volta com a landing nova e ganha a página /agendar** A raiz `/` mostra a landing do Arvisx CRM (plano único com 7 dias grátis, carrossel de telas, voz e vídeo, Agentes Arvisx, perguntas frequentes, aviso de cookies); quem tem sessão vai para `/app`. "Começar o teste grátis" leva a `/signup` (com cadastro só por convite, troque em `lib/landing/links.ts`). A página pública `/agendar` marca reunião de 30 minutos com o time e mostra a agenda do Google após confirmar interesse em solução personalizada. Sem passo de deploy.

- **Onboarding de acordo com o plano** A configuração inicial segue o plano. No Essencial (sem agentes de IA), somem os passos "Treinar" e "Ver ele atender", o funil é sugerido a partir do negócio e os textos falam de empresa e equipe. Guardar chave de IA e criar agente pelo onboarding são recusados ali ("Os agentes de IA estão no Standard e no Premium."). Planos com IA, empresas sem assinatura e quem já concluiu não mudam.

- **A instalação ArvisX não consulta nem envia nada ao projeto de origem por padrão** A instalação ArvisX deixa de consultar ou enviar dados ao projeto de origem (DeskcommCRM): imagens padrão do compose, do kit e do Easypanel são as do fork (`ghcr.io/barrospl/...`), o kit consulta versões em `BarrosPL/arvisx-crm`, sem `SENTRY_DSN` nada vai ao Sentry e "Atualizar pela tela" fica desligado. Webhooks de entrada aceitam `x-arvisx-signature` além do antigo, e os de saída enviam `X-Arvisx-*` ao lado dos antigos.

- **Página inicial com três planos e os Agentes Arvisx como serviço à parte** A página inicial, a de agendamento e o aviso "Quem cuida dos agentes de IA" deixam de falar do plano Equipe Completa, que saiu da oferta: ficam Essencial, Standard e Premium. Os agentes sob medida viram os Agentes Arvisx, serviço à parte contratado após reunião (em /agendar), sem preço público nem número fixo de agentes. Só textos e links; sem mudança em planos, cobrança ou banco.

- **O painel do Vix mostra onde a conta está e o próximo passo** O Vix abre conforme a conta (começo, retomada ou uso comum), com a barra "Implantação X de 6", a tela atual e atalhos. Dá para ampliar o painel, rever conversas anteriores e parar uma resposta.

- **Vix com visual novo, botão que avisa e implantação que termina para quem trabalha sozinho** O painel do Vix ganha o visual de painel de comando nas cores do CRM (petróleo e dourado da marca, acompanhando o tema claro ou escuro). O botão fechado passa a mostrar o andamento da implantação num anel, um ponto âmbar quando há canal fora do ar ou regra com falha, e "Pensando…" / "Resposta pronta" quando a resposta corre com o painel fechado.

  Nada a fazer na VPS: não há migration, variável nova nem mudança de configuração.

### ⚠️ Requer atenção

- **IA incluída no plano com franquia de conversas, e plano sem teto deixa de usar a IA da instalação** Com a cobrança ligada, assinante de plano sem teto de IA que usa a chave da instalação perde a IA (conversas vão para a equipe). Dê um teto ao plano ou cadastre chave própria em IA › Credenciais.

- **Planos com textos que vendem, comparativo por benefício e o plano Equipe Completa** Aplicar as migrations 9803 e 9804 (o `init.sh` já as lista), preencher os textos e marcar as telas por `docs/arvisx/PLANOS.md`. Para IVA, ative o Stripe Tax na Stripe antes.

- **A instalação ArvisX não consulta nem envia nada ao projeto de origem por padrão** Atualização pela tela: `ATUALIZACAO_PELA_TELA=on`. Relatório de erros: `SENTRY_DSN`. Catálogo de extensões: `EXTENSOES_ORIGEM`. Quem fixa `APP_IMAGE`, `WORKER_IMAGE` e `SCHEDULER_IMAGE` no `.env` não muda.

- **Cobrança por Stripe Managed Payments e imposto em três modos** Aplicar a migration 9807 antes da imagem (o `init.sh` já a lista). Depois, seguir `docs/arvisx/STRIPE-MANAGED-PAYMENTS.md`: sincronizar, ativar o Managed Payments na Stripe e só então escolher o modo. Mantenha o Stripe Tax ativo para o plano fora dele.

### Adicionado

- **A IA e as automações escolhem o setor da conversa** O agente de IA ganha `crm_set_conversation_sector` e a automação ganha a ação "Definir o setor da conversa", pela porta da tela e com as mesmas recusas, auditados em `conversation.sector_changed`. **A escolha de uma pessoa vence a IA**: setor manual só é sobrescrito com a opção explícita (desligada por padrão), e a IA nunca deixa a conversa sem setor.

- **Editor do funil reordena os campos personalizados: arraste ou use as setas** No editor do funil, cada campo personalizado ganha uma alça de arrasto e botões de subir e descer. A ordem salva vale para o card, o dossiê e o formulário de novo negócio, e campo novo entra no fim. O valor é lido pela chave do campo, então reordenar não mexe no que está gravado. Seções recolhíveis ficam para depois.

- **O negócio perdido de minutos atrás pode voltar a ser o mesmo card** Em Funis, cada funil pode reabrir o negócio perdido quando o contato volta a escrever, dentro de uma janela em dias: o mesmo card volta a aberto, com campos e motivo da perda intactos, registrado na timeline. Desligado (padrão) ou fora da janela, abre negócio novo. "Nova tentativa" na retomada de encerrados vence a janela.

- **O agente reescreve o título e o texto de uma tarefa, em vez de abrir outra** `crm_update_task` passa a aceitar `title` e `description` (além de `due_date` e `assigned_to`). `description` substitui o texto atual e `null` apaga. O serviço e a rota da tela já faziam isso; só a ferramenta do agente escondia os campos.

- **Os agentes registram quem pede para não receber mais mensagens** Quando alguém pede claramente para parar, o agente se despede, bloqueia o contato e avisa a equipe, sem fechar o negócio. "Agora não" continua sendo só uma pausa. Quem já tem a Equipe pronta precisa **instalar de novo** (IA › Equipe pronta) para valer.

- **O que o agente externo faz por token passa a ficar com a autoria dele** Ação de agente externo por token passa a registrar quem foi: `crm_get_conversation_history` devolve a mensagem com `author.kind: "agente"`, id e nome do token e `is_self`; `crm_list_lead_events` mostra etapa, edição, fechamento, tarefa, anexo e tag como autor `agente` (filtro `author: ["agente"]`). Só id e nome do token são guardados, nunca o valor; token de gerente ou admin vê o de todos, token comum só o próprio, e em atendimento ninguém vê. A tela não muda e o histórico anterior fica como estava. Sem migration.

- **Contatos duplicados por agente — achar os cadastros repetidos** `crm_find_duplicate_contacts` devolve grupos de contatos que parecem a mesma pessoa (telefone com ou sem nono dígito, e-mail, telefone em conflito, nome parecido), pela detecção da tela de Duplicados. Só leitura; não vale dentro de atendimento nem para contato pessoal. **O agente não junta contatos**: continua sendo de gerente, na tela. Migration 9813: tabela `fusoes_de_contatos` (só identificadores) e funções de junção e desfazer, ainda sem uso. Nenhuma linha muda.

- **Linha do tempo do negócio por agente, filtros novos na lista de negócios e autoria no histórico da conversa** - **`crm_list_lead_events`:** o que aconteceu num negócio, ou nos de um funil num período (etapa, responsável, tag, campo, notas, tarefas), com quem fez. Filtra por período, tipo e autor e pagina por cursor. A troca de responsável sai com autor `nao_registrado`.
  - **Filtros novos em `crm_list_leads`:** `created_since`, `moved_since`, `last_activity_before`, `tag`, `sem_tag`.
  - **`crm_get_conversation_history`** traz `author` (cliente, IA e qual agente, pessoa, sistema) e `channel`.

- **Agentes fecham a conversa que ficou sem resposta** Ferramenta nova `crm_close_conversation` (agente externo e nativos): fecha a conversa em que o agente falou por último e o cliente não respondeu, com motivo opcional. Não envia nada; se o cliente escrever, reabre. Fica na auditoria (`conversation.closed`). **Não fecha conversa que uma pessoa assumiu**, nem com token de gerente. Sem migration.

- **Comentários do Instagram chegam ao CRM e avisam um sistema externo** A conexão direta do Instagram passa a receber os comentários das publicações da empresa: cada um é guardado e dispara o gatilho "Quando chegar um comentário no Instagram" (webhook). Não vira contato nem negócio, e comentário da própria conta é ignorado.

  **Requer atenção:** na Meta, assinar `comments` e `live_comments` do objeto Instagram e pedir acesso avançado a `instagram_manage_comments` e `pages_read_engagement` (`docs/integracao/comentarios-do-instagram.md`); sem isso, só não chegam.

  Tabela nova `social_comments`: o kit aplica sozinho; à mão, migrations `9810` e `9819` antes da versão. Comentários com mais de 365 dias são apagados.

- **Comentários do Instagram podem ser lidos e respondidos pela API e pelo MCP** Sistemas externos podem ler e responder comentários da conexão direta do Instagram: rotas `/api/v1/social-comments` e seis ferramentas MCP (listar, ver, responder em público, responder em privado, marcar sem ação, criar contato; ocultar só pela API). Só gerente, administrador ou token de gerente.

  Três colunas novas em `social_comments`: o kit aplica sozinho; à mão, aplique as migrations `9812` e `9816` antes da versão. Contrato em `docs/integracao/comentarios-do-instagram.md`.

- **Comentários do Instagram ganham tela, estado em Conexões e reautorização** Em Conexões › Facebook / Instagram, o cartão de cada conta mostra o modo dos comentários (Desligado, Registrando ou Ativo) e o administrador troca; Ativo pede confirmação, pois passa a publicar de verdade. Sem a permissão, o cartão oferece "Reautorizar para comentários" (login próprio na Meta, sem apagar a conexão); Conectar continua pedindo só mensagens.

- **Agente de IA de comentários no Instagram e na página do Facebook** Tipo novo de agente em IA › Agentes › Criar novo › Comentários. Ele lê cada comentário novo das conexões em que atende e decide: responder em público, chamar no privado, criar contato e negócio, ocultar ofensivo ou passar para a equipe, cada ação com interruptor. Nasce em "Só sugerir": as sugestões esperam gerente ou administrador em Comentários › Para aprovar (aprovar, editar, descartar), e o item "Comentários" do menu mostra quantas esperam (só na empresa com conexão direta com a Meta). Em "Responder sozinho", com confirmação, ele publica sem aprovação, com 20 s entre públicas, aviso na Central do que passou para a equipe ou ocultou e o selo "Pelo agente" na resposta. A página do Facebook passa a receber e responder comentários como o Instagram. Preço só sai se estiver no conhecimento ou no catálogo; dado pessoal em público, vocabulário interno, palavrão e resposta repetida são barrados. Vários agentes por conta, por publicação, anúncio ou palavra. A privada do agente não pausa a IA da conversa. Comentário respondido de verdade conta como uma conversa da franquia do plano. Guia: `docs/arvisx/AGENTE-DE-COMENTARIOS.md`; técnica: `docs/integracao/comentarios-sociais.md`.

  **Requer atenção:** na Meta, assinar `feed` no objeto Page e pedir acesso avançado a `pages_manage_engagement`, `pages_read_user_content` e `pages_read_engagement` (roteiro em `docs/arvisx/META-INSTAGRAM-MESSENGER.md` §1.5). Sem isso, só os comentários do Facebook não chegam. Nada testado ainda com conta real da Meta.

  Migrations `9841` a `9845`: o kit aplica sozinho; à mão, aplique-as em ordem antes da versão. Sem agente de comentários criado, nada muda na operação.

- **Equipe de IA pronta — questionário, instalação e ativação pela tela** IA › Equipe pronta (Premium) faz tudo pela tela: questionário em seis passos, revisão do texto dos quatro agentes, botão de instalar e painel com o modo (ensaio ou ativo), o que falta para ativar (com link) e a situação de cada agente. Ativar abre para todos os contatos e só fica disponível com tudo pronto; Pausar e Retomar afetam só os quatro agentes. Agente alterado aparece como "editado à mão" e instalar por cima pede confirmação, assim como WhatsApp que já tem roteador. Atalho no fim do onboarding e em IA › Agentes. Sem mudança de banco.

- **Equipe de IA pronta no plano Premium (instalação por questionário)** O Premium ganha, em IA › Equipe pronta, quatro agentes: Atendimento, Agendamento, Propostas e Recuperação. A empresa responde um questionário e o CRM instala os agentes, o roteador, a base de conhecimento, a agenda e o follow-up de recuperação, tudo em ensaio (só telefones de teste) até ativar. Preço e horário vêm do catálogo e da agenda. Instalar de novo não duplica nem substitui agente editado sem confirmação. Essencial e Standard não têm a tela; quem sai do Premium tem os agentes pausados. Tabela `equipe_pronta_perfis`: à mão, aplique a migration `9808` antes da versão.

- **Equipe pronta pergunta o tipo de negócio e traz um pacote para advocacia** O questionário da Equipe pronta pergunta o tipo de negócio no passo "Seu negócio". Quem escolhe "Advocacia" recebe perguntas de qualificação, situações de chamar uma pessoa e um modelo de perguntas frequentes sugeridos, para revisar. Os agentes desse ramo não prometem resultado, não opinam sobre o caso, não dão orientação jurídica, não falam de honorários além do cadastrado, passam prazo e urgência para a equipe e não pedem documentos sensíveis pela conversa. É um rascunho ainda não validado com cliente real. "Outro (genérico)", o padrão, não muda.

- **Equipe de IA pronta, versão 2 dos papéis — os agentes gravam direto, trabalham o mesmo negócio e passam a vez** Os quatro agentes da Equipe de IA pronta ganham a versão 2. Quem já instalou vê "atualização disponível" em IA › Equipe pronta; só entra quando alguém instala de novo, e nunca por cima de agente editado à mão sem confirmação.

  Migrations 9814, 9815 e 9820: nenhuma linha existente muda.

- **Equipe de IA pronta age sem o cliente escrever, e a proposta ganha o botão de aprovar** A Equipe de IA pronta (Premium) passa a agir em cinco momentos em que o cliente não escreveu. Quem já tem a equipe precisa **instalar de novo** (IA › Equipe pronta) para criar os gatilhos; isso substitui o que foi editado fora dela (agente editado à mão e roteador pedem confirmação).

  Migration 9817: tarefa de negócio ganho única por negócio.

- **Guia de uso no menu, com lições passo a passo e histórias por nicho** O menu lateral ganha "Guia de uso", abaixo de Configurações (também no ⌘K e na Ajuda): 58 módulos de lições passo a passo, com a foto da tela e os pontos de clique destacados, 26 histórias por nicho e busca por título e texto. Cada pessoa vê só os módulos das telas do seu menu; passos que dependem de WhatsApp ou de conta de anúncios mostram um aviso no lugar da foto.

- **Instagram e Facebook Messenger conectam direto na Meta, sem parceiro** Cada empresa conecta Instagram e Facebook Messenger sozinha em **Conexões › Redes sociais**: entra com o Facebook, escolhe a página e as mensagens chegam na caixa de entrada, com resposta, IA por canal, pausa e desconectar. Quem conectou por parceiro continua funcionando. Usa o mesmo app da Meta do WhatsApp API Oficial; sem ele o botão aparece desligado.

  **Requer atenção:** cadastrar o **App ID** em **Administração › API Oficial da Meta** e colar no painel da Meta os endereços que a tela mostra. Passo a passo em `docs/arvisx/META-INSTAGRAM-MESSENGER.md`.

- **A implantação conduzida pelo Vix volta a ter o funil e o "ver o agente atender"** A implantação passa a ter cinco passos obrigatórios: criar o agente, montar o funil, conectar o WhatsApp, publicar e ver o agente atender. O funil só conta quando a empresa monta ou confirma as etapas (o funil de exemplo com que toda conta nasce não vale), e o Vix ganha um cartão para montar o funil pela conversa, com a mesma gravação e as mesmas recusas do passo do assistente de configuração. "Ver o agente atender" só fica pronto com uma resposta da IA que saiu de verdade pelo WhatsApp. Empresas que já concluíram o onboarding não mudam. Sem migration.

- **Onboarding guiado dentro do CRM** A empresa nova termina de se montar dentro do CRM: um guia fixo no canto mostra o que falta e o próximo clique, e cada passo é feito na tela onde mora (WhatsApp em Conexões, agente em Agentes, funil em Funis, convites em Equipe), com o ensaio do agente no próprio guia. Roteiro e regras são os do wizard; quem não administra a empresa não vê o guia. Liga com `ONBOARDING_GUIADO=on`; sem a variável, o wizard de `/onboarding` continua. O compose do Easypanel da ArvisX liga por padrão, e `ONBOARDING_GUIADO=off` volta ao wizard.

- **A implantação conduzida pelo Vix registra cada passo e termina mesmo sem abrir o painel** Cada passo da implantação (criar agente, conectar canal, publicar e os opcionais) que fica pronto pela primeira vez vira uma linha de auditoria `onboarding.passo_feito`, com o passo e a origem (`vix` ou `tela`), e dá para ver onde as empresas novas travam. Quem monta tudo pelas telas sem abrir o painel do Vix agora tem o onboarding concluído do mesmo jeito: antes a conta ficava "em onboarding" para sempre. Sem migration.

- **A implantação com o Vix fica visual — holofote na tela, mapa de estações e "Faz pra mim"** Na missão do Vix ("Me leva até lá"), a tela escurece e só o botão do passo fica aceso, com o balão do Vix ao lado, sem cobrir o botão nem a janela do QR. A lista de passos vira um mapa de cinco estações (agente, funil, WhatsApp, publicar, ver atender) que acendem quando ficam prontas, com os opcionais à parte. Os passos que o Vix consegue fazer sozinho (equipe, funil e conhecimento) ganham o botão "Faz pra mim": a pessoa escreve o que quer, ou toca numa sugestão, e o Vix responde com o cartão de ação de sempre — nada é criado sem o Confirmar. O cartão do funil proposto mostra as etapas em lista, com a de ganho e a de perda marcadas. O fechamento passa a listar o funil montado e a primeira conversa respondida pela IA, com um confete que respeita a preferência de movimento reduzido. Com a missão em curso, o estado é relido a cada 5 segundos (antes, 8). Sem migration.

- **Planos com textos que vendem, comparativo por benefício e o plano Equipe Completa** Cada plano ganha textos do dono em Admin › Cobrança › Planos. A tela de assinatura compara os planos em cards e mostra a diferença de preço e o que entra e sai por área antes de confirmar.

- **Cobrança por Stripe Managed Payments e imposto em três modos** O imposto da cobrança ganha três modos em Admin › Cobrança › Régua: Desligado, Stripe Tax e Managed Payments (a Stripe vende e recolhe o IVA, com taxa adicional). Admin › Cobrança › Planos ganha "Sincronizar produtos na Stripe" (sem duplicar), exigido antes do primeiro Managed Payments, e cada plano pode ser marcado "Fora do Managed Payments" (Equipe Completa já vem). Assinatura de Managed Payments não troca para plano fora dele: cancele e assine de novo.

- **O agente externo fica sabendo quando uma pessoa assume a conversa, e a empresa pode barrar mensagens por regra antes da IA** - **O agente externo sabe ficar calado:** `crm_get_conversation` informa se a IA está pausada e quem assumiu; `conversation.ai_paused` e `conversation.ai_resumed` saem pelo webhook das automações.
  - **Prazo de silêncio:** depois que alguém responde pela tela, a IA se cala (padrão 5 minutos; `screen_reply_silence_minutes`, só pela rota de atendimento).
  - **Filtro de entrada:** a empresa cadastra termos de ofensa, spam e assunto fora do escopo; a mensagem que casar não vai a modelo nenhum e recebe resposta curta, ou nada. Nasce desligado e sem lista (`docs/arvisx/SUPERFICIE-DE-AGENTE.md`).

  Migration 9811: gatilho em `conversations`, sem dado alterado.

- **Seis gatilhos novos para sistemas externos, texto inteiro no webhook, consulta de proposta e passagem entre agentes** Mais coisas a escutar por webhook ("Avisar outro sistema"):

- **Agentes criam tarefa, anotam, anexam documento e propõem a próxima ação** Nove ferramentas novas, iguais para o agente externo (token) e os nativos, para registrar o que combinaram:

  Nenhuma envia mensagem. Valem as regras da tela, com auditoria e o agente como autor; repetir o pedido em 10 minutos devolve o primeiro resultado. Migrations 9809 (duas colunas de tarefa) e 9818 (índice único de nota): nada é apagado.

- **Assistente dentro do CRM (Vix), desligado por padrão** O CRM ganha um assistente que tira dúvidas pela base de ajuda, consulta os dados da empresa com a permissão de quem pergunta e mostra a tela certa, em botão fixo (Ctrl+J).

- **Follow-up de etapa pode sair mesmo com a conversa atribuída a uma pessoa** O follow-up de etapa parava com a conversa atribuída a vendedor (numa instalação, de 28 inscrições 7 foram canceladas com `pessoa_no_comando`). Cada fluxo ganha "enviar mesmo com a conversa atribuída a uma pessoa", desligado por padrão. Não vence handoff pedido por IA ou cliente, atendimento humano fixo, contato interno ou bloqueado, opt-out nem horários, e não acorda a IA.

- **Em "Os seus e os do seu setor", o atendente vê também os negócios do setor** A opção "Os seus e os do seu setor" (Configurações → Atendimento) valia só para as conversas; o funil continuava "só os seus". Agora o atendente vê também os negócios cujo responsável está no mesmo setor que ele, e pode editá-los e movê-los de etapa (é o modo para cobrir férias e ausências).

### Corrigido

- **A busca da janela Encaminhar acha o contato digitado sem acento** Na janela **Encaminhar**, a busca passa a ignorar acento: `joao` acha "João" e `conceicao` acha "Conceição", pela regra da busca do Inbox (cobre também ñ, ü, ø e ß). Contribuição de @bfs2021 (#4078, issue #4072).

- **Abrir a conversa de quem acabou de ser cadastrado só acontece no canal que pode enviar** **Salvar e iniciar conversa** só abre a conversa em canal que pode enviar: antes, `channel_session_id` desligado ou fora do ar criava conversa vazia; agora recusa com o motivo na tela. Sem canal escolhido, contato com telefone prefere o canal que disca. Para integrações: `POST /api/v1/conversations/open-with-contact` responde `409` (`state_conflict`) nesses casos, e `start_conversation_and_send` responde `session_unavailable`.

- **O agente de IA corrige sozinho o tipo de agenda errado, e o registro do turno mostra o que cada ferramenta respondeu** Quando o agente de IA pedia um tipo de atendimento inexistente na agenda, passava a conversa para uma pessoa. Agora a recusa traz a lista dos tipos ativos e ele tenta de novo; a lista também diz quais têm horário configurado. O registro técnico de cada turno guarda um resumo do que cada ferramenta respondeu e marca "recusado" quando ela funcionou mas disse não (antes aparecia "ok"). Ninguém precisa fazer nada.

- **O agente não fecha conversa que uma pessoa acabou de assumir** A regra "o agente não fecha conversa que uma pessoa assumiu" era conferida só na leitura: se a pessoa assumisse entre a leitura e o fechamento, o agente ainda fechava. Agora a conferência está na função do banco (migration 9824), com a conversa travada, e vale também para arquivar e resolver. A tela não muda. O `init` aplica a migration no deploy; sem ela, o agente responde "indisponível" ao fechar até ser aplicada.

- **Cards de plano da página inicial centralizados** Com três planos na vitrine, os cards da página inicial ficavam estreitos e à esquerda por causa de uma quarta coluna reservada. A linha agora é centralizada, com largura própria por card.

- **Ficha do contato no Inbox e tela de Auditoria** No Inbox, a faixa do alto da ficha do contato (personalizar e recolher) fica colada no topo ao rolar; antes ela parava um pouco abaixo e o conteúdo passava por cima. Com a ficha estreita, os campos do funil (texto longo, sim/não) não espremem mais os outros campos numa coluna fina: cada campo ocupa a largura inteira.

- **Logo enviado pela empresa volta ao tamanho certo no login e perde a moldura branca no tema claro** O logo enviado em Marca voltou ao tamanho certo na tela de acesso (até 80 px, antes 48 px). No menu lateral do tema claro, perdeu a moldura branca com sombra e mostra a arte clara, quando enviada; a moldura fica só no tema escuro. A marca padrão não muda.

- **Modelo da Meta com nome comprido não empurra mais a tela para o lado no celular** Em Conexões, na aba de modelos do número oficial, nome de modelo comprido não faz mais a página rolar para o lado no celular: o nome quebra de linha dentro do cartão.

- **O guia de montagem não mostra mais a tela antiga do onboarding** No onboarding guiado, a tela antiga aparecia por um instante a cada passo e prendia a pessoa no último. Agora cada passo volta direto ao CRM e as páginas antigas não abrem para quem está no guia.

- **A busca das respostas rápidas e da menção passa a achar o nome mesmo quando o acento está só de um lado** Na Inbox, a busca das respostas rápidas (`/orcamento` acha "Orçamento") e a da menção (`@andreia` acha "Andréia") passam a ignorar acento dos dois lados, pela mesma régua da busca da Inbox (`termoSemAcento`). O texto exibido e gravado não muda, e caixa, busca vazia e ordem seguem como antes. Contribuição de @webtecnica (#4070, #4071).
