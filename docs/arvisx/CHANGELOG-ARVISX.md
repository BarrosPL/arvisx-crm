# Changelog do ArvisX (detalhado)

As entradas do ArvisX que ainda não saíram numa versão cortada, com o texto inteiro. O `CHANGELOG.md`
da raiz guarda a versão curta, porque a seção que o agente da VPS mostra tem teto de 30.000 bytes
(`tests/unit/changelog-cabe-na-tela-da-vps.test.ts`) e a 1.145 do Deskcomm já ocupa 23 mil deles.

## [Não lançado]

## [1.180.0-arvisx.1] — 2026-12-30

O `CHANGELOG.md` da raiz traz estas entradas em versão curta (a seção tem teto de 30.000 bytes na tela da VPS). Aqui fica o texto inteiro.

### Entradas dos fragmentos de `.changes/`

#### Adicionado

- **Fila de aprovação do agente de IA de comentários** As sugestões do agente de comentários agora têm onde ser aprovadas. "Comentários" ganhou item no menu, no grupo do Inbox, com o número de sugestões esperando (o atalho do Inbox mostra o mesmo número). A tela tem três partes, cada uma com endereço próprio: Para aprovar, Todos e Com a equipe. Em Para aprovar, cada cartão mostra a rede, a conexão, quem comentou, o comentário, a publicação, o motivo do agente, as ações e os textos sugeridos, e o prazo da resposta privada. O gerente ou o administrador pode aprovar como está, editar (os textos e as ações, só entre as que o agente tem ligadas) e aprovar, descartar ou responder ele mesmo. As ações saem pelas mesmas regras das respostas feitas pela tela: com a conexão em modo de registro, nada é publicado. Texto editado com dado pessoal ou palavrão mostra um aviso antes de sair. Se duas pessoas aprovarem a mesma sugestão ao mesmo tempo, só uma aprovação vale. Sugestão com a resposta privada fora do prazo de 7 dias só pode ser aprovada sem a privada. Comentário apagado na rede invalida a sugestão. Sem migration.

- **Base de dados dos agentes de IA de comentários** A atualização aplica uma migration no banco que prepara os agentes de IA de comentários do Instagram e da página do Facebook: a configuração de cada agente (autonomia e interruptores), as regras de qual agente atende cada comentário de uma conexão (por publicação, anúncio ou palavra-chave, com prioridade e um agente padrão), a decisão do agente para cada comentário e o contexto da publicação. Os comentários guardados passam a registrar a rede (os que já existem ficam como Instagram). Nada muda na tela nem no atendimento: nenhum agente de comentários é criado, e o recurso só aparece nas próximas entregas.

- **Motor do agente de IA de comentários (só sugere)** A atualização aplica uma migration no banco que liga o motor dos agentes de IA de comentários do Instagram e da página do Facebook. Quando uma conexão tiver um agente de comentários publicado, cada comentário novo passa por um filtro sem IA (emoji, marcação de amigo, comentário da própria conta, ofensa e spam da lista da empresa, comentário com mais de 48 horas), depois pelo teto de respostas por hora e pelo limite de IA, e o agente sugere o que fazer: responder em público, chamar no privado, ocultar ou passar para a equipe. A sugestão passa pelas travas de sempre (preço e condição só com base no conhecimento ou no catálogo, nada de dado pessoal em público, nada de vocabulário interno, nada de palavrão, nada de resposta repetida) e fica esperando aprovação; nada é publicado. Nada muda na tela: o agente de comentários ainda não pode ser criado pela tela, e a fila de aprovação chega numa próxima entrega.

- **O agente de IA de comentários pode responder sozinho** Com a autonomia em "Responder sozinho", o agente de comentários executa o que decidiu, sem esperar aprovação: oculta o ofensivo, passa para a equipe, cria o contato no funil, chama no privado e responde em público, nessa ordem (se a privada falhar, a pública "te chamei no direct" não sai). O modo da conexão continua mandando: com a conexão em modo de registro, as respostas ficam só simuladas. Antes de agir, o agente confere de novo se a ação ainda está ligada; se não estiver, a sugestão fica na fila para uma pessoa. Quando a rede não confirma a resposta, o comentário vai para a equipe. Comentários passados para a equipe ou ocultados pelo agente viram aviso na Central. As respostas públicas do agente numa mesma conexão saem com pelo menos 20 segundos de intervalo. A resposta privada do agente entra na conversa como mensagem da IA e não pausa o atendimento automático: quando a pessoa responder, o agente de atendimento do canal assume já sabendo qual foi o comentário. Na tela Comentários, a resposta do agente leva o selo "Pelo agente" com o nome dele. Comentário com resposta que saiu de verdade conta como uma conversa na franquia de IA do plano. A atualização aplica a migration 9845.

- **Aviso na Central quando a sugestão do agente de comentários espera aprovação há mais de 24 horas** Com o agente de comentários em "Só sugerir", uma vez por dia o CRM confere se há sugestão esperando aprovação há mais de 24 horas. Havendo, a Central ganha um aviso por agente, para gerente e administrador, dizendo quantas sugestões estão paradas e onde aprovar (Comentários › Para aprovar). O aviso se fecha sozinho quando a fila esvazia; se alguém o fechar antes, ele volta no dia seguinte. Organização suspensa não recebe o aviso. A atualização agenda uma rotina nova no serviço de agendamento (`sugestao-parada`), que entra sozinha com a imagem nova; sem migration.

- **Tela do agente de IA de comentários** Em IA › Agentes, "Criar novo" agora pergunta o tipo: atendimento de conversas (como antes) ou comentários do Instagram e da página do Facebook. O agente de comentários tem uma tela própria, com uma parte por endereço: Instruções (o que a empresa quer nas respostas e o modelo de IA), Conhecimento, Redes (em quais conexões ele responde, com filtro por publicação, anúncio ou palavra, prioridade e uma regra padrão por conexão), Ações (os cinco interruptores, o funil do contato e negócio, anúncios, respostas a respostas e preço em público), Autonomia (com a taxa de sugestões aprovadas sem edição nos últimos 7 dias), Limites (respostas por hora) e Testar, que mostra o que o agente faria com um comentário sem publicar nem gravar nada. Publicar e pausar funcionam como nos outros agentes. O cartão do Instagram e do Facebook em Conexões passa a mostrar qual agente de comentários atende a conexão. A atualização aplica uma migration que deixa o agente de comentários publicar sem número de WhatsApp. "Responder sozinho" pode ser escolhido, mas nesta versão o agente ainda só sugere.

- **Vendas registradas também pela API com token de integração** `/api/v1/vendas` (registrar e listar) e `/api/v1/vendas/{id}` (apagar) passam a aceitar
  `Authorization: Bearer dsk_…`, além da sessão da tela. Registrar pede o escopo `mcp:write` e
  papel `agent`; listar pede `mcp:read`; apagar pede `mcp:write` e papel `manager`, porque o token
  não é a pessoa que registrou. A organização é sempre a do token, o negócio e o contato informados
  são conferidos contra ela, o `Idempotency-Key` evita a venda em dobro no reenvio, e a auditoria
  registra o token como autor. O botão "Registrar venda" e o painel continuam iguais.

- **Histórico da conversa pelo MCP diz se a mensagem chegou** A ferramenta `crm_get_conversation_history` passa a devolver, em cada mensagem, quando ela foi entregue (`delivered_at`), quando foi lida (`read_at`) e o código do erro do canal quando o envio falhou (`error_code`), ao lado do `status` que já vinha. Um agente externo que envia um template pelo MCP agora confere se ele chegou ao cliente sem precisar da chave de serviço do banco. Os campos são só acrescentados: nenhum nome mudou, e quem já lia o histórico continua lendo igual. A descrição de `crm_move_lead_stage` também passa a ensinar ao agente o caminho da venda paga que continua em outro funil: mover para a etapa de ganho e deixar a automação "negócio ganho → criar card no outro funil" abrir o pós-venda, com o negócio original continuando ganho.

- **O dono do negócio é avisado na Central quando o cliente escreve sem atendente** Quando o cliente escreve numa conversa que ninguém assumiu e ele tem negócio aberto com dono, o
  dono recebe um aviso na Central (sino e lista), com o botão "Abrir conversa". O aviso é só dentro
  do CRM: não vai ao celular, não toca som e nada é enviado ao cliente. A IA continua respondendo.

  - Um aviso por conversa e por dono: enquanto ele estiver aberto, mensagens novas não geram outro.
  - Depois de resolvido, um aviso novo da mesma conversa só sai 1 hora depois do anterior.
  - Com mais de um negócio aberto de donos diferentes, cada dono recebe o seu.

  Nenhuma configuração nova.

- **Comentários da página do Facebook no CRM** A atualização aplica uma migration no banco. O cartão da página do Facebook em Conexões › Facebook / Instagram ganha o bloco "Comentários da página", com os mesmos modos do Instagram: Desligado (o padrão), Registrando e Ativo. Ligado, os comentários das publicações da página chegam à tela Comentários junto com os do Instagram, com o nome de quem comentou, e a equipe pode responder em público, responder pelo Messenger (até 7 dias depois do comentário) e ocultar. Comentário apagado ou ocultado na própria rede aparece marcado, e o apagado não aceita mais resposta. Para usar, cada página precisa de "Reautorizar para comentários", que pede três permissões novas da Meta (`pages_manage_engagement`, `pages_read_user_content` e `pages_read_engagement`); o app da Meta da instalação precisa ter essas permissões aprovadas. As páginas que não ligam os comentários continuam exatamente como antes.

- **Token com "Criar e editar contatos" cria contato sem enviar mensagem** O escopo `contacts:write` da tela API Tokens passou a criar contato de verdade: `POST /api/v1/contacts` aceita o token
  (`Authorization: Bearer dsk_…`) e a ferramenta MCP nova `crm_create_contact` faz o mesmo. Sem esse escopo, a criação por
  token é recusada com 403. Telefone, documento ou e-mail repetido não cria nada e devolve o contato que já existe. Nenhuma
  mensagem é enviada.

- **Financeiro pelo MCP — contas, resumo, lançamentos, baixa e estorno** Os agentes de IA conectados por MCP passam a operar o financeiro (os lançamentos da tela Faturamento) com seis ferramentas novas: `financeiro_contas_e_categorias` (as contas e as categorias de entrada e saída), `financeiro_resumo` (o relatório do período por moeda, o mesmo da tela), `financeiro_listar_lancamentos` (com período, situação pendente, pago ou vencido, contato e negócio), `financeiro_lancar`, `financeiro_dar_baixa` (com a referência externa e o comprovante do pagamento) e `financeiro_estornar` (contra-lançamento; o original continua no histórico).

  Ler pede o escopo `mcp:read`. Lançar, dar baixa e estornar pedem `mcp:write` e a permissão nova "Lançar, dar baixa e estornar no financeiro", marcada na criação do token em Configurações › Tokens de API — um token já emitido não ganha esse poder sozinho. O mesmo pagamento não dá baixa em dois lançamentos: o agente recebe a recusa com o nome do caso. Dentro de uma conversa com cliente, o resumo e as escritas recusam, e a listagem mostra só os lançamentos daquele cliente. Todas entram desligadas nos agentes da casa; quem quiser liga uma a uma. Sem migration nesta parte.

- **Financeiro ganha cadastro de fornecedores, saldo por conta e totais de A receber e A pagar** O Financeiro passa a ter um cadastro próprio de fornecedores: para quem a empresa paga
  (aluguel, contador, distribuidora), separado dos contatos do CRM. Cada fornecedor pode ter
  CPF, CNPJ ou NIF, e-mail, telefone, observação e uma categoria padrão de saída, que já vem
  escolhida no novo a pagar. Fornecedor não se apaga: desativa-se.

  Duas leituras novas, pela API e pelos agentes: o saldo atual de cada conta (saldo inicial
  mais o que entrou menos o que saiu, na moeda da conta) e os totais em aberto, vencidos e
  pagos de uma seleção de lançamentos, sempre por moeda. A lista de lançamentos ganhou os
  filtros de conta, fornecedor e direção (entrada ou saída).

  A atualização aplica a migration 9904 sozinha; nada muda nos lançamentos que já existem.

- **Lançamento financeiro com cliente, negócio e prova do pagamento; filtro de vencidos na API** O lançamento do financeiro passa a saber **de quem é**: `POST /api/v1/financeiro/lancamentos`
  aceita `contact_id` e `crm_lead_id` (recusa com 422 contato ou negócio de outra empresa), e,
  quando só o negócio vem, o contato do negócio é preenchido sozinho. Os lançamentos que a
  recorrência gera herdam o negócio do molde e o contato desse negócio.

  A baixa (`PATCH /api/v1/financeiro/lancamentos/{id}` com `pay: true`) aceita a
  **prova do pagamento**: `external_provider` (`asaas`, `reduniq`, `pix`, `transferencia` ou `outro`),
  `external_ref` e `proof_url`. A prova é gravada junto com a baixa e não muda depois de pago.
  A mesma referência do mesmo provedor não quita dois lançamentos: a segunda baixa recebe 409.

  `GET /api/v1/financeiro/lancamentos` filtra por `contact_id`, `crm_lead_id` e
  `status=overdue` (pendentes com vencimento antes de hoje, no fuso da empresa).

  A atualização aplica sozinha a migration 9850; nada a fazer na VPS.

- **Financeiro em mais de uma moeda na mesma empresa, parcela "n de m" e correção de pendentes** A mesma empresa passa a lançar em reais e em euros (ou outra moeda ISO-4217 com centavos). Em Configurações › Financeiro, cada conta nova escolhe a sua moeda (padrão: a da empresa), e ela não muda depois de criada. O lançamento nasce na moeda da conta escolhida: um banco em euro lança em euro. Na tela Faturamento, com mais de uma moeda, o valor do lançamento novo é lido na moeda da conta, a conta mostra a moeda ao lado do nome e a lista ganha o filtro "Moeda". Os totais e o relatório continuam separados por moeda, nunca somados, e o estorno sai na moeda do original.

  Pela API (`POST /api/v1/financeiro/lancamentos`) e pelo MCP (`financeiro_lancar`), o lançamento aceita `currency` (tem de ser a da conta), parcela `installment_number` de `installment_count`, a referência de origem `source_ref` (o id no sistema de onde veio; a mesma referência não entra duas vezes na empresa) e, quando já nasce pago, `paid_on` com a data do pagamento e a prova do pagamento. A baixa aceita `paid_on` para pagamento de dia passado (nunca futuro). O `PATCH` sem `pay` corrige o vencimento e a descrição de um lançamento pendente, e a listagem filtra por `currency`. Duas ferramentas novas no MCP: `financeiro_editar_pendente` e `financeiro_cancelar` (pendente lançado à mão; o registro de auditoria guarda o motivo). Pago continua imutável, agora também na moeda.

  Migration 9854, aditiva: a moeda de contas e lançamentos ganha a forma de código ISO (o que estiver minúsculo sobe para maiúsculas), e os lançamentos ganham as colunas da parcela e da origem. Nada a fazer na atualização.

- **Guia de uso com as lições do agente de comentários** O Guia de uso do app (módulo Agentes) ganhou três lições, com a foto de cada tela: criar um agente de comentários, configurá-lo (Redes, Ações, Testar e Autonomia) e aprovar as sugestões dele na tela Comentários. As fotos usam a empresa de demonstração do curso, sem dado de cliente. Nada a fazer na atualização.

- **Nome do contato editável direto no painel do inbox** No painel do contato, ao lado da conversa, o nome ganhou um lápis. Clicar no nome ou no
  lápis abre o campo ali mesmo: Enter ou o botão de confirmar salvam, Esc cancela. Antes era
  preciso sair da conversa e passar por Ver contato, Editar, Nome e Salvar.

  Ao salvar, os negócios **abertos** desse contato cujo título era o nome antigo (ou estava
  vazio, ou era o telefone, ou "Novo contato pelo ...") passam a ter o nome novo, e o card do
  funil acompanha. Negócios ganhos ou perdidos e títulos escritos à mão ficam como estão.
  Quem só lê (papel de leitura, suporte somente leitura) e contatos anonimizados veem o nome
  sem o lápis.

- **Etiquetas ao lado do nome no cabeçalho da conversa** No cabeçalho da conversa aberta, as etiquetas aparecem logo depois do nome do cliente. A
  etiqueta do contato (vale em todas as conversas dele) tem fundo cheio; a que vale só para a
  conversa tem contorno tracejado. Cabe o que der na linha: o resto vira "+N", que abre a
  lista inteira. O "+" abre a busca para pôr ou criar uma etiqueta, escolhendo "Contato" ou
  "Só esta conversa", e o "x" de cada chip tira a etiqueta. Tudo o que muda ali muda também
  no painel do contato, e vice-versa. O nome encolhe com reticências, mas não some.

  As etiquetas saíram do cartão da lista de conversas, como no desenho aprovado. Elas
  continuam no cabeçalho, no painel do contato e no filtro da lista.

- **Modelos prontos por segmento (Imigração e vistos, Clínica de estética, Imobiliária, Advocacia)** Em **Configurar › Empresa › Modelos prontos** a empresa instala, de uma vez, a configuração de
  um segmento: funis e etapas, campos do negócio, tags, respostas rápidas, tipos de agendamento,
  modelo de proposta, follow-ups (desligados), rascunhos de modelos do WhatsApp e o questionário da
  Equipe de IA pronta. Nada do que a empresa já tem é apagado ou renomeado: nome repetido sempre
  pergunta o que fazer, com a sugestão de usar o que já existe. Dados da operação (contatos,
  preços, serviços, equipe) continuam vazios.

  A tela mostra o que foi instalado item a item, desfaz um item (o que está em uso é arquivado,
  nunca apagado) e, só para o dono da conta, desfaz o modelo inteiro. Versão nova de um modelo é
  apenas oferecida: nada muda sem o clique em Atualizar, e o que a empresa editou fica como está.
  Disponível em todos os planos. Migration 9849 cria o registro da instalação.

- **O painel de vendas mostra o total de cada outra moeda** A venda registrada em outra moeda (por exemplo, um contrato em euro numa empresa que
  soma em real) continua fora do Valor vendido, porque o painel não converte moedas.
  Agora o painel diz quanto foi vendido em cada outra moeda, à parte, e a lista mostra o
  valor dessa venda na moeda dela, em vez de só "outra moeda".

- **Relatório mensal automático por e-mail, com resumo opcional no WhatsApp** No 1º dia útil de cada mês, a partir das 8h no fuso da empresa, o novo cron `relatorio-mensal`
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

- **A conversa mostra o responsável do negócio sem atribuir** A conversa sem atendente passa a mostrar, na lista do Inbox, o responsável do negócio aberto do
  cliente — o mesmo dono do card no funil. Nada é atribuído: a conversa continua sem atendente, a IA
  (nativa ou um agente externo) continua respondendo e a Fila não muda.

  - **Minhas** passa a incluir a conversa sem atendente do cliente cujo negócio aberto é seu.
  - Nos modos de visibilidade "só as suas" e "as suas e as do setor", o atendente dono do negócio
    aberto passa a enxergar a conversa sem atendente desse cliente, mesmo fora do setor. A conversa
    que está com um colega continua fora.

  Nenhuma configuração nova: vale assim que a atualização entra, com os donos que os negócios já têm.

- **Teste grátis com data de início e de fim escolhidas no painel da empresa** No card **Cobrança** da empresa (Admin › Empresas), o dono da instalação agora escolhe quando o
  teste grátis começa e quando termina. A empresa isenta para a demonstração pode ter o teste
  **agendado** para o dia em que o agente entra no ar: até lá ela continua isenta, sem limite nem
  régua, e no dia marcado o cron `cobranca` cria a assinatura em teste com o fim escolhido (sem fim,
  vale a duração do plano). Em teste sem provedor de pagamento, **Mudar fim do teste** troca a data
  de fim e a régua volta a avisar três dias antes da nova data. Teste de no máximo 90 dias; início
  até 180 dias à frente. Cada ação fica na auditoria (`cobranca.teste_agendado`,
  `cobranca.teste_ajustado`, `cobranca.teste_agendado_cancelado`, `cobranca.teste_iniciado`).
  Migration 9855.

- **A venda registrada pela API aceita a moeda** `POST /api/v1/vendas` aceita o campo `currency` (uma das moedas que o produto serve).
  Assim, um contrato em euro lançado num negócio que está em real sai em euro, e não
  como o mesmo número em real. Sem o campo, a moeda continua sendo a do negócio, ou a
  da organização quando a venda não tem negócio.

- **Ficha do negócio do Vix e cartões reforçados para terminar a implantação** O assistente Vix ganha a **Ficha do negócio** (migration 9861): o que a empresa vende, para
  quem, preços, horários, tom e o que pode ou não prometer. O Vix lê a ficha em toda conversa,
  para não perguntar de novo o que já foi contado, e propõe mudanças por cartão. A ficha fica na
  aba nova "Ficha do negócio" da tela IA › Vix: qualquer membro vê, só administrador edita.

  Novos cartões reforçados (a pessoa digita a palavra confirmar): ligar e desligar uma regra
  automática que a equipe já escreveu, ativar a Equipe pronta para todos e pausá-la, voltar um
  agente para uma versão anterior, instalar um modelo pronto do ramo, cadastrar e arquivar
  produtos no catálogo, e ligar ou desligar o módulo Propostas. O Vix continua sem mandar
  mensagem, marcar horário ou enviar proposta ao cliente final: ele só liga a configuração.

- **Vix medido por mensagem, no Claude Sonnet 5.5, com teto de custo por empresa por dia** O assistente Vix passa a gravar, a cada mensagem, os tokens (inclusive os do cache), o custo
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

- **A ficha do negócio chega aos agentes da Equipe pronta** A **Ficha do negócio** do Vix passa a entrar no texto dos quatro agentes da Equipe pronta, na
  seção "O que o dono definiu" (até 4.000 caracteres). Ela chega por versão nova: depois de mudar
  a ficha, a equipe aparece desatualizada, e a mudança só vale para os clientes quando a equipe é
  atualizada. Sem ficha preenchida, o texto dos agentes fica exatamente como antes.

  A ficha ganha seis campos (serviços, quem da equipe atende o quê, onde atende, por onde o
  cliente chega, como a venda acontece e políticas) e um histórico (migration 9902): a aba Ficha
  do negócio mostra o que mudou, quando e por onde (tela, Vix ou modelo), e o administrador traz
  de volta o texto de antes com um clique. O Vix ganha a leitura `perfil_ler`.

  Atualizar a Equipe pronta pelo Vix passa a ser cartão simples enquanto a equipe está em ensaio
  (só os telefones de teste falam com ela) e continua reforçado (digitar confirmar) com a equipe
  ativa. Se a equipe for ativada entre o cartão e o clique, o cartão simples é recusado.

- **O material que o Vix ajuda a escrever chega aos agentes** Quando o Vix cria um material de perguntas e respostas, o cartão agora diz para
  quem ele vai.

  - **Equipe pronta.** Os quatro agentes passam a usar o material depois do cartão
    "Atualizar a Equipe pronta". É um cartão reforçado: a pessoa digita
    `confirmar`.
  - **Agentes avulsos.** O material entra num rascunho de cada agente. Ele vale
    depois de publicar.

  Antes, o material ficava guardado e nenhum agente o lia.

  Sem chave de busca (embedding), a Equipe pronta passa a ler os materiais direto,
  no modo leitura direta. O Vix não pede mais chave do Google para isso.

  O Vix também arquiva material pelo cartão e troca o modo de consulta de um
  agente.

  Nada disso envia mensagem a cliente.

#### Alterado

- **Documentação e guia de uso do agente de IA de comentários** O agente de IA de comentários do Instagram e da página do Facebook ganha um guia de uso para a empresa (`docs/arvisx/AGENTE-DE-COMENTARIOS.md`: liberar os comentários na conexão, criar o agente, aprovar sugestões, passar a publicar de verdade, deixar responder sozinho, custo e o que fazer quando algo dá errado) e um documento técnico (`docs/integracao/comentarios-sociais.md`). O roteiro do App Review da Meta passa a cobrir as permissões de comentário da página do Facebook e traz o vídeo dos comentários. Na lista de pontos de IA, "Decidir o que fazer com um comentário" passa a dizer que, em "Responder sozinho", o agente faz o que decidiu. Nada muda no funcionamento.

- **Agente pago pela IA incluída no plano roda no Claude Haiku 5.5** O agente que usa a chave de IA da instalação (a IA incluída no plano, sem chave própria da
  empresa) passa a rodar sempre no Claude Haiku 5.5. Na tela do agente, sem chave própria, o
  seletor de modelo mostra só o Haiku, com uma linha que explica onde cadastrar a chave da
  empresa para escolher outro modelo. Ao criar, salvar ou publicar (pela tela, pela API ou pelo MCP), a versão sem chave própria é
  ajustada para o Haiku; e os agentes já publicados em outro modelo pela chave da instalação
  passam a responder no Haiku sem precisar abrir a tela. O custo registrado em Uso de IA é o do
  modelo que rodou.

  Agente com chave própria da empresa: nada muda, a escolha de modelo continua livre. Instalação
  sem chave da Anthropic no ambiente: nada muda.

- **Configurações em cartões com frase e grupos com nome** O índice de Configurações mostra cada configuração num cartão com ícone, nome e uma
  frase curta do que ela faz. As telas que caíam em "Outras configurações" e as de
  "Acesso por sistemas" ganharam grupos com nome (Vendas e propostas, Agenda,
  Atendimento e contatos, Integrações, Ajuda), e a busca passa a procurar também na
  frase. Nenhuma tela entrou ou saiu, e quem vê cada item continua o mesmo.

- **Telas de números viram painéis com gráficos** Desempenho, Vendas, Conversas e vendas, Leads por origem, Meta Ads, Google Ads,
  Atividades, Operação do dia, Relatórios do dia, Evolução da IA e Faturamento passam a
  mostrar os mesmos números em painel: cartões no topo, barras, curvas do período e
  rankings, com "Ver em tabela" em cada gráfico. Nenhum número novo foi criado e nenhum
  filtro, botão ou link saiu; no celular tudo cabe em uma coluna.

- **O Financeiro vira um item só no menu, com Visão geral, A receber, A pagar, Relatórios e Ajustes** Faturamento, Vendas, Honorários e o catálogo de Configurações › Financeiro passam a morar
  num item só do menu, "Financeiro", com abas. Nada sumiu: cada tela mudou de lugar.

  - **Visão geral** mostra o saldo de cada conta, o que entra e sai nos próximos 30 dias e
    o que venceu, sempre separado por moeda.
  - **A receber** e **A pagar** são a antiga lista de lançamentos do Faturamento, dividida
    por tipo, com filtro de situação (em aberto, vencidos, pagos, todos), vencimento,
    cliente ou negócio, conta e moeda. O "Novo a pagar" escolhe o fornecedor e já traz a
    categoria padrão dele. O "…" de cada título edita o vencimento ou cancela o lançamento.
  - **Relatórios** é o painel do período que ficava no Faturamento.
  - **Ajustes** reúne contas (com o saldo inicial), formas de pagamento, plano de contas,
    comissão, recorrências e o cadastro novo de fornecedores, cada seção no seu endereço e
    cada cadastro num modal.

  Os endereços antigos (`/app/faturamento` e `/app/settings/tenant/financeiro`) continuam
  funcionando e levam à tela nova com os mesmos filtros. Nada precisa ser feito na VPS.

- **Página inicial com a conversa de WhatsApp animada, a jornada da IA e as telas do CRM por setor** A página inicial pública ganha a hero nova: um iPhone com a conversa de WhatsApp animada em duas cenas (venda e suporte), o cartão do funil que acende cada etapa, o aviso de reunião marcada, dois botões ("Começar o teste grátis" e "Ver a IA atendendo") e a faixa com os resultados da nossa operação. Logo abaixo, a faixa das empresas do grupo. A seção da prova vira a jornada da IA, do primeiro "olá" à reunião de fechamento, e entra a seção "Veja o Arvisx CRM funcionando no seu setor", com telas reais (dados de exemplo, desfocados) de três setores em seis passos. Os cartões de plano ganham o selo "Configuramos para você", "Em todos os planos" ganha "CRM configurado pela nossa equipe", o teste grátis anunciado passa a 7 dias, o botão Entrar fica destacado e os botões passam a ter o mesmo arredondamento. As capturas do CRM foram trocadas pelas da versão atual. Com movimento reduzido no sistema, a conversa aparece pronta e só troca de cena pelos botões. Nenhuma configuração muda para quem já instalou: o prazo real do teste continua sendo o de cada plano em Admin › Cobrança.

- **A página inicial perde o selo de Black Friday e passa a anunciar 15 dias de teste grátis** A página inicial pública não mostra mais o selo nem a faixa "Black Friday · por tempo limitado": a Equipe de IA pronta continua anunciada em todos os planos, sem promoção. O passo "Conecte o WhatsApp" e a pergunta "Existe limite de usuários ou números?" deixam de dizer que usuários e números são ilimitados e passam a dizer que cada plano tem o seu limite de canais e de pessoas, como os cartões dos planos já mostravam. A oferta da página e de /agendar passa a "15 dias de teste grátis". O prazo real do teste continua sendo o `trial_dias` de cada plano em Admin › Cobrança; quem quiser que o cadastro siga a página põe 15 nos planos oferecidos. O formulário de plano novo sugere 15 dias em vez de 14.

- **Página inicial nova, com navbar flutuante, carrossel do CRM, faixa da IA, modelos por setor e preços lidos da vitrine** A página inicial pública ganha o layout novo: navbar flutuante com menu no celular e barra de progresso de leitura, seis problemas resolvidos pelo CRM, carrossel "Por dentro" com sete telas (a última são as chamadas de voz e vídeo), faixa "Atenda às 22h sem contratar mais ninguém" com os quatro agentes padrão, seção animada "Um CRM que se adapta ao seu setor", selos das empresas do grupo e a faixa dos Agentes Arvisx.

  Os cartões de preço seguem lendo só a vitrine de Admin › Cobrança (planos com "oferecido ao cliente"): mostram canais, pessoas e conversas com IA por mês de cada plano, e a frase "Mais de N canais ou M pessoas?" vem do maior plano oferecido. A chave Mensal | Anual só aparece quando existe plano anual oferecido; cada anual vira o lado "Anual" do cartão do mensal com a mesma moeda e os mesmos limites (canais, pessoas e franquia de IA) ou, se faltar isso, com o nome do mensal seguido de outra palavra. "2 meses grátis" e "pague 10 meses, use 12" só aparecem quando o anual custa exatamente 10 vezes o mensal. Nenhuma configuração muda para quem já instalou.

- **Meta Ads e Desempenho com o desenho do protótipo aprovado** Análise › Meta Ads: o gráfico "Valor Gasto por campanha" e a tabela de campanhas ganharam o
  seletor "Com gasto · Todas" (em "Todas" o gráfico mostra as 8 primeiras e leva às demais na
  tabela). A coluna da direita mostra Custo por Resultado, a Divisão do Valor Gasto e o Status das
  campanhas, e há um quadro novo de Impressões e alcance. Tudo sai da mesma leitura de hoje: nenhum
  número novo é buscado na plataforma. O botão "Atualizar" gira enquanto lê.

  Desempenho: quatro números no topo (ganhos, perdidos, ganhos x perdidos e conversas, somados da
  tabela por atendente), os quadros em pares numa grade de até 1360 px e, no celular, cada tabela
  vira um cartão por linha. Tempos longos aparecem em dias e horas ("592 d 13 h") em vez de minutos.

- **A videochamada aparece só como "Videochamada"** Na tela de recursos opcionais, a videochamada deixou de citar o nome do programa que roda a sala: agora aparece só como "Videochamada", e o exemplo de endereço do servidor virou um endereço genérico (https://video.suaempresa.com.br). Nada muda no funcionamento: a variável JITSI_SERVER_URL continua a mesma e o botão Vídeo segue aparecendo só quando ela está preenchida.

- **Painel da instalação com o título do desenho Órbita** As telas do painel da instalação ganham o título de página do desenho Órbita. Nenhuma função mudou.

- **Agenda no desenho Órbita** A Agenda ganha o desenho Órbita: título maior, seletor Dia/Semana/Mês em segmento e o dia de hoje marcado em dourado na grade. Nenhuma função mudou.

- **Agentes de IA no desenho Órbita (lista)** A lista de agentes de IA ganha o desenho Órbita: título maior, cartões com mais respiro e o destaque da Equipe de IA pronta sobre a superfície, com os papéis em dourado. Nenhuma função mudou.

- **Telas de atendimento com o título do desenho Órbita** Comentários, Respostas rápidas, Radar de risco e Atividades ganham o título de página maior do desenho Órbita. Nenhuma função mudou.

- **Mais telas com o título do desenho Órbita** Webhooks, Cadências, LGPD, Ouvidoria, Auditoria, Análise, Métricas, Ajuda, Hotelaria, Serviços, Vendas, Operação e outras telas ganham o título de página do desenho Órbita. Nenhuma função mudou.

- **Configurações com o título do desenho Órbita** As telas de Configurações, Equipe, Conexões e os hubs ganham o título de página do desenho Órbita. Nenhuma função mudou.

- **Contatos no desenho Órbita** A lista e a ficha do contato ganham o desenho Órbita: título maior, selos de estado nas cores novas ("Ativo" em azul, "Cliente" em verde, "Bloqueado" em vermelho), cartões com mais respiro e o que o assistente ouviu na conversa em destaque dourado. Nenhuma função mudou.

- **Visual novo: no computador, organização, busca, avisos e conta moram no menu lateral** No computador, a barra do topo saiu. Os controles que ficavam nela passaram para a coluna do menu, como no desenho aprovado:

  - **No alto do menu:** o seletor de organização, a busca (Ctrl K), o sino da Central de avisos e o botão do módulo conectado.
  - **No rodapé do menu:** a sua conta, com o idioma e o tema ao lado.
  - **Grupos do menu:** abrem já abertos só Atendimento, Vendas e CRM e o grupo da tela em que você está. O que você abrir ou fechar fica lembrado neste navegador.

  No celular nada mudou: os controles continuam no cabeçalho. Nenhuma função saiu.

- **Conversas no desenho Órbita** A lista de conversas ganha o cabeçalho com o título e "Iniciar conversa" como ação principal, e a conversa aberta fica marcada em ouro. Cabeçalho da conversa, passagem, nota interna, caixa de mensagem e ficha do contato seguem o protótipo aprovado. Nenhuma função mudou.

- **Telas de CRM com o título do desenho Órbita** Empresas, Pessoas, Produtos e Importações ganham o título de página do desenho Órbita. Nenhuma função mudou.

- **Financeiro com o título do desenho Órbita** Comandas, Honorários e Faturamento ganham o título de página do desenho Órbita. Nenhuma função mudou.

- **Visual novo do CRM: tema escuro por padrão, novas fontes e menu redesenhado** O CRM ganhou a base do visual novo ("Órbita"). Nenhuma função saiu nem mudou de lugar.

  - **Tema escuro por padrão.** O claro continua disponível no menu do usuário, e quem já tinha escolhido um tema continua com ele.
  - **Cores:** a paleta é navy com ouro, nos dois temas.
  - **Fontes:** Onest no texto e Familjen Grotesk nos títulos.
  - **Menu lateral:** uma coluna sólida, com os grupos "Vendas e CRM" e "Agentes de IA". O item aberto fica marcado em ouro.
  - **Barra do celular:** Conversas, Funil, Agenda, Contatos e Mais.

  A cor própria do revendedor continua sobrescrevendo a ação principal e o destaque.

- **Funil no desenho Órbita (lista, calendário, funis e dossiê)** A lista de funis, a visão Lista, o Calendário e o dossiê do negócio ganham o desenho Órbita: título da página maior, seletor de visão em segmento, tabela e calendário sobre a superfície, hoje e os negócios do calendário em ouro, títulos das seções do dossiê no tom principal. Nenhuma função mudou.

- **Funil no desenho Órbita (colunas e cartões)** As colunas do quadro ganham o fundo opaco do protótipo, sem contorno, com o nome da etapa na fonte de título e a contagem em mono. Os cartões ganham a sombra leve do protótipo e o valor em destaque. Nenhuma função mudou.

- **Telas de IA com o título do desenho Órbita** As telas de IA (follow-ups, conhecimento, memória, provedores, roteadores, execuções, uso e as demais) ganham o título de página do desenho Órbita. Nenhuma função mudou.

- **Integrações com o título do desenho Órbita** Nuvemshop, Dados externos e Extensões ganham o título de página do desenho Órbita. Nenhuma função mudou.

- **Tela de entrada com as cores do Órbita** A tela de entrada mantém o mesmo layout, os mesmos textos e os mesmos elementos. Só as cores mudam: o painel passa ao navy e ao ouro do novo visual, e o formulário acompanha o tema escolhido (escuro por padrão).

- **Marketing com o título do desenho Órbita** Prospecção, Campanhas e Meta Ads ganham o título de página do desenho Órbita. Nenhuma função mudou.

- **Aviso de fora do plano com o título do desenho Órbita** O aviso "Isso não está no seu plano" ganha o título maior do desenho Órbita. Nenhuma função mudou.

- **Propostas no desenho Órbita** A lista de propostas ganha o desenho Órbita: título maior, tabela sobre a superfície e o status em etiqueta colorida (o texto é o mesmo). "Aguardando revisão" passa a seguir o tema escuro. Na proposta, o título e o total usam a fonte de título. Nenhuma função mudou.

- **Tarefas no desenho Órbita** Tarefas e Planos de tarefa ganham o título maior do desenho Órbita, e o seletor de visão vira segmento. Nenhuma função mudou.

- **Chamadas com o título do desenho Órbita** A tela de Chamadas ganha o título de página maior do desenho Órbita. Nenhuma função mudou.

- **O Vix abre pelo "Perguntar ao Vix" do menu** O botão redondo do Vix no canto da tela saiu. O assistente abre pela entrada "Perguntar ao Vix"
  no pé do menu lateral (no celular, dentro do "Mais"), pela busca (Ctrl/⌘+K) e pelo atalho
  Ctrl/⌘+J. Os balões de convite, de aviso da conta e do resumo do dia continuam aparecendo no
  canto da tela com o assistente fechado. O andamento da implantação, que aparecia num anel em
  volta do botão, fica no painel do Vix.

#### Corrigido

- **Tipo de agendamento troca "Onde acontece" na edição e reaproveita o nome de um desativado** Em Configurações › Sua empresa › Tipos de agendamento, o botão "Editar" passou a mostrar
  "Onde acontece" e o detalhe do local (endereço no presencial, link da sala no link de
  vídeo), como na criação. Antes, para passar uma consulta de presencial para online, a
  única saída parecia ser desativar o tipo e criar outro. A troca vale para os próximos
  compromissos; os que já estavam marcados continuam como foram marcados.

  Criar um tipo com o mesmo nome de um tipo desativado (ou de um que foi renomeado) não dá
  mais "Já existe um tipo com o nome...": o tipo novo nasce separado, com o endereço técnico
  (slug) ganhando um sufixo, e o antigo continua como estava. Dois tipos ATIVOS com o mesmo
  nome seguem recusados, agora com uma mensagem que diz isso.

- **Telas sem nome de plano escrito e criação de empresa sem o rótulo antigo de plano** Os textos que citavam planos pelo nome ("Os agentes de IA estão no Standard e no Premium.",
  "A Equipe de IA pronta está no plano Premium", "Assinar o Essencial, o Standard ou o Premium")
  passam a falar do plano da empresa sem nomeá-lo: o nome de cada plano vem do cadastro de planos.
  Uma cerca nova reprova nome de plano escrito no código do produto.

  A criação de empresa pelo painel da plataforma não pede mais o rótulo antigo "Plano"
  (standard/pro/enterprise), que nada usava. Empresas que já têm o rótulo continuam com ele.

  Em IA › Provedores, quem não cadastrou chave própria e é atendido pela IA que vem com o sistema
  vê uma nota de que a chave própria é opcional, em vez de um aviso de pendência.

- **Checklist da Equipe pronta confere se as propostas estão ligadas** Com "A empresa envia proposta" marcado no questionário, o item de propostas do checklist da Equipe
  pronta passa a conferir também o interruptor "Ligar propostas comerciais para esta organização"
  (Configurações › Propostas). Desligado, o item fica pendente e leva à tela onde se liga, em vez de
  aparecer verde enquanto o agente de Propostas não consegue criar a proposta. Nada é ligado
  sozinho.

- **Equipe pronta ativa sem chave de embedding quando os agentes usam a leitura direta** O item "base de conhecimento" do checklist da Equipe pronta exigia a base preparada
  (indexada), e preparar pede uma chave de embedding (OpenAI, OpenRouter ou Google). A empresa
  que só tem a chave da conversa ficava com "Ativar para todos" travado, mesmo com os agentes
  no modo "Leitura direta", que não usa embedding e já respondia certo.

  Agora o item fica verde quando todos os agentes da equipe que leem a base estão em
  "Leitura direta". No modo "Busca por assunto" continua valendo a base preparada. O texto do
  checklist e a explicação do modo no agente dizem o que cada um precisa.

- **Equipe pronta num funil que não é o padrão agora recebe o negócio da conversa** Com dois funis e a Equipe pronta instalada no que não é o padrão, o negócio de cada
  conversa nova nascia no funil padrão, fora do alcance dos agentes: a IA não conseguia
  marcar horário ("funil fora do escopo") e passava a conversa. A instalação agora faz o
  canal da equipe entrar no funil dela, na etapa "Novo" da equipe, quando o canal ainda
  segue o padrão. A entrada escolhida em Conexões continua valendo. Quem já instalou
  corrige instalando de novo, ou escolhendo o funil de entrada do canal em Conexões.

- **Um lançamento só se estorna uma vez, mesmo com dois pedidos ao mesmo tempo** Dois estornos do mesmo lançamento feitos ao mesmo tempo (dois agentes, a tela e um agente, dois tokens) podiam passar os dois pela conferência de "já estornado" e criar dois contra-lançamentos, deixando o saldo menor do que é. Agora o banco aceita um só (migration 9853, índice único em `reverses_entry_id`), e quem perde a corrida recebe a mesma recusa de "já estornado", com o id do estorno que ficou. Se uma instalação já tiver estornos repetidos, a atualização mantém o mais antigo ligado e marca os outros na descrição com "[estorno repetido, desvinculado pela migration 9853]" — nenhum lançamento é apagado; a correção do saldo fica com quem cuida do caixa.

- **O botão Ganho do card pede o motivo quando o funil o exige** Com "Exigir motivo de ganho" ligado, o botão Ganho do card (e "Marcar como ganho" no
  menu) podia só mostrar "Preencha os campos obrigatórios antes de continuar: Motivo do
  ganho", sem abrir onde preencher. Acontecia quando a tela tinha o funil lido antes de a
  opção ser ligada. Agora a recusa abre a caixa do motivo, como já fazia o "Mover para"
  do Inbox; preenchido, o negócio fecha como ganho.

- **O Histórico da agenda volta a mostrar os compromissos das próximas semanas** Desde que o Histórico ganhou página própria, a lista só trazia os compromissos da semana
  corrente, e a página não tem como trocar de semana. Um compromisso marcado para a semana
  seguinte não aparecia em "Próximos", e Remarcar e Cancelar pela lista não o alcançavam. A
  lista agora vai do começo desta semana até oito semanas à frente.

- **Lançamento ligado ao cliente e ao negócio pela tela e pela comanda** O "Novo lançamento" do Faturamento ganhou os campos **Cliente** (com busca por nome ou telefone)
  e **Negócio** (os negócios do cliente escolhido). Os dois são opcionais. Aberto com o Faturamento
  filtrado por um cliente ou por um negócio (os links do bloco "Financeiro" da ficha), o lançamento
  já vem ligado a ele, e aparece na lista que a tela está mostrando.

  O lançamento que nasce da **comanda** (a finalização e o estorno) passa a herdar o cliente da
  comanda e, quando a comanda foi aberta pelo ganho, o negócio que a abriu. Ele aparece no bloco
  "Financeiro" da ficha do contato e do negócio. Os lançamentos de comanda que já existiam ganham o
  vínculo que faltava; nenhum valor, conta ou data muda.

  A atualização aplica sozinha a migration 9852; nada a fazer na VPS.

- **Automação "quando uma mensagem for enviada" passa a rodar** Dois gatilhos novos nas automações: "Quando alguém enviar mensagem pelo CRM" e "Quando o
  WhatsApp confirmar uma mensagem enviada". Uma regra com esses eventos já gravada antes
  desta versão nunca rodava, porque o evento era fechado como registro no nascimento; agora
  ela roda para as mensagens enviadas depois da atualização (as antigas não são
  reprocessadas). O caso típico é avisar um sistema externo, por webhook, do que a equipe
  escreveu ao cliente.

  Nesses dois gatilhos a automação não pode enviar mensagem (WhatsApp, IA, fluxo ou pesquisa
  de satisfação): a própria mensagem dispararia a regra de novo, sem fim. A tela explica o
  motivo e não oferece essas ações.

- **O nome dito no chat do site substitui "Visitante do site"** O contato que nasce pelo chat no site recebe o nome provisório "Visitante do site" até a pessoa dizer
  o dela. Esse nome provisório contava como nome já preenchido, e a IA não trocava a ficha quando o
  cliente se apresentava: o "Visitante do site" ia parar na proposta, na comanda e nos painéis. Agora a
  ficha com o nome provisório conta como ficha sem nome: o nome que a pessoa informou entra no lugar
  dele (e no rótulo e no título do negócio aberto que o carregavam). Só o nome provisório é trocado;
  nome de gente continua intocável.

- **Painel da conversa mostra o negócio aberto antes dos fechados** O painel lateral da conversa escolhia como negócio ativo o mais recentemente alterado do
  contato, aberto ou não. Quando um negócio perdido era tocado por último (por exemplo, ao
  juntar dois contatos, que reaponta os negócios e atualiza a data de cada um), a conversa
  passava a aparecer como "Perdido", mesmo com o cliente tendo um negócio aberto em outro
  funil. Agora os negócios abertos do contato vêm sempre primeiro; os fechados seguem depois,
  do mais recente para o mais antigo.

- **A 1ª resposta é medida por atendimento** O tempo da 1ª resposta (média e mediana por atendente, e média por canal) agora conta
  dentro de cada atendimento, e não desde a primeira mensagem da conversa inteira.
  Um atendimento novo começa quando o cliente volta depois de a conversa ter sido
  encerrada ou resolvida, ou depois de ficar parada pela régua do abandono da
  organização (72 horas por padrão). Antes, um cliente antigo que voltava meses depois
  aparecia como "respondido em meses". Os períodos já passados também saem pela
  régua nova, porque o número é calculado na hora.

- **"Conferir promessas em texto livre" aparece ligada quando o motor a roda** Em **IA › Agentes › Confere antes de enviar**, a conferência de promessas em texto livre
  aparecia como "Desligada — vem da configuração do servidor" quando `PROMISE_SEMANTIC_ENABLED`
  estava vazia no `.env`. O motor, porém, trata vazio como `true` e rodava a conferência a cada
  rascunho: cada recusa custava uma consulta ao modelo e uma nova redação, e a resposta ao cliente
  chegava a levar de 40 a 70 segundos sem que a tela explicasse por quê.

  A tela, o onboarding e o guia agora leem a mesma regra do motor: ligada, salvo
  `PROMISE_SEMANTIC_ENABLED=false` ou a escolha salva em **/admin/sistema**, que vence o `.env`.
  O motor não mudou. Quem quiser respostas mais rápidas pode desligar a conferência na tela do
  agente; as conferências fixas antes de enviar continuam rodando.

- **Proposta enviada pelo chat do site chega como link do PDF** O chat no site (e o Telegram) ainda não enviam arquivo, e o envio da proposta por eles falhava com
  "este canal ainda não envia document": a proposta voltava a rascunho e o cliente não recebia nada.
  Nesses canais a proposta agora sai como uma mensagem de texto com o número dela e o **link do PDF**,
  que vale até o dia seguinte ao fim da validade da proposta. Vale para o envio pela tela e para o
  envio pela IA. No WhatsApp nada muda: o PDF continua indo como documento.

- **Ganho e Perdido voltam a ser as últimas colunas do quadro** Num funil que ganhou etapas depois de criado (pela Equipe pronta, por um pacote de funil
  ou por "Nova etapa"), o quadro e o "Mover para" do Inbox podiam mostrar Ganho e Perdido
  no meio das outras colunas, embora Configurações › Etapas os mostrasse no fim. O quadro,
  o seletor do card e o "Mover para" do Inbox agora seguem a mesma regra de Configurações:
  as etapas abertas na ordem do funil, depois Ganho, depois Perdido.

- **Responder uma conversa de número excluído leva a mensagem ao número certo** Conversas presas a um número excluído da Central de Conexões — o histórico de um número
  antigo ou de uma importação — falhavam ao serem respondidas, com "Esse número foi excluído
  da Central de Conexões". Agora a resposta de quem atende vai para a conversa do mesmo
  contato num número conectado: reaberta se já existe, criada se não. O histórico continua
  onde está, e a tela abre a conversa nova logo depois do envio.

  O compositor avisa antes de enviar: "Esta conversa é do histórico de …, um número
  excluído. Sua mensagem vai pelo número …". O número sai, nesta ordem, do funil de entrada
  do número (Conexões) igual ao funil do negócio aberto do contato, de quem é responsável
  pelo número ("Quem atende cada número") ser o dono do negócio, da conversa mais recente do
  contato, ou de ser o único conectado. Quando nada disso decide, o aviso vira um seletor.
  Automações e agentes de IA continuam sem enviar por número excluído.

  O atalho "Abrir conversa" do funil e da lista de contatos passa a abrir a conversa do
  número conectado, e não a do histórico, quando o contato tem as duas.

- **Trocar o telefone principal por um número que já é extra da ficha funciona** Pedir pela API que um telefone extra da ficha vire o principal (por exemplo, um
  número de São Tomé, +239 com 7 dígitos) agora faz a troca, como o botão
  "Tornar principal": o principal antigo fica como extra. Antes a resposta era um
  erro interno e nada era gravado. Quando o número é de outra ficha, a resposta é
  409 com o contato que já tem o número, nunca erro interno.

- **No celular, o título da tela cabe inteiro no cabeçalho** Com os botões da própria tela no cabeçalho do celular, o título virava reticências a 360–390px ("Conver…" em Conversas, "Funil de…" no funil). Agora ele diminui do tamanho do desenho (30px) até 20px para caber numa linha e, se ainda não couber, ocupa duas linhas. Nenhum botão saiu do lugar e o computador não muda.

- **Menu do usuário com nome acessível que inclui o texto à vista** O botão do menu do usuário no menu lateral passa a anunciar, para leitores de tela, o nome e a organização que já mostra na tela, além das iniciais. Os testes de ponta a ponta acompanham o desenho Órbita: fonte Onest, tema escuro padrão e grupos do menu que começam fechados.

- **O Vix não diz mais que fez algo que ainda não aconteceu** Às vezes o Vix escrevia "Montei o funil" ou "Está tudo pronto" quando só tinha
  proposto o cartão, ou sem cartão nenhum.

  Agora a fala é conferida antes de aparecer e de ser gravada. A frase que afirma
  uma ação concluída só fica quando existe, na conversa, um cartão executado
  daquela ação. Senão ela sai, e o Vix diz que a mudança ainda não foi feita e
  que acontece quando a pessoa confirmar o cartão.

  O painel troca o texto já mostrado pelo corrigido. Perguntas, negações ("ainda
  não criei") e falas sobre o cartão ("preparei o cartão") ficam como estão.

### Entradas anteriores aos fragmentos

<!-- ArvisX: as entradas abaixo saíram como 1.109.0 e 1.110.0 do ArvisX (10 e 11/12/2026), numeração que colidia com a do Deskcomm; com a atualização para o Deskcomm 1.141 elas voltam a "Não lançado" e entram na próxima versão cortada. -->

#### Alterado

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

#### ⚠️ Requer atenção

- **IA incluída no plano com franquia de conversas, e plano sem teto deixa de usar a IA da instalação** Com a cobrança ligada, assinante de plano sem teto de IA que usa a chave da instalação perde a IA (conversas vão para a equipe). Dê um teto ao plano ou cadastre chave própria em IA › Credenciais.

- **Planos com textos que vendem, comparativo por benefício e o plano Equipe Completa** Aplicar as migrations 9803 e 9804 (o `init.sh` já as lista), preencher os textos e marcar as telas por `docs/arvisx/PLANOS.md`. Para IVA, ative o Stripe Tax na Stripe antes.

- **A instalação ArvisX não consulta nem envia nada ao projeto de origem por padrão** Atualização pela tela: `ATUALIZACAO_PELA_TELA=on`. Relatório de erros: `SENTRY_DSN`. Catálogo de extensões: `EXTENSOES_ORIGEM`. Quem fixa `APP_IMAGE`, `WORKER_IMAGE` e `SCHEDULER_IMAGE` no `.env` não muda.

- **Cobrança por Stripe Managed Payments e imposto em três modos** Aplicar a migration 9807 antes da imagem (o `init.sh` já a lista). Depois, seguir `docs/arvisx/STRIPE-MANAGED-PAYMENTS.md`: sincronizar, ativar o Managed Payments na Stripe e só então escolher o modo. Mantenha o Stripe Tax ativo para o plano fora dele.

#### Adicionado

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

#### Corrigido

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
