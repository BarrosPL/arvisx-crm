/* Conteúdo dos 4 pacotes da 1ª leva, tirado da análise aprovada
   (Desktop\analise-nichos-arvisx\index.html, 22/12/2026) e passado para
   português do Brasil (decisão do dono em 22/12/2026).
   É o MESMO conteúdo do manifesto descrito em ../PLANO-INSTALADOR.md §2.
   Regra do Lucas (22/12/2026, D5): o modelo configura só o FUNCIONAMENTO
   (funis, etapas, campos, tags, tipos de agendamento sem duração nem horário,
   agentes e instruções genéricas, respostas rápidas genéricas, cadências,
   automações). Dado da operação fica com o cliente: nada de serviço concreto,
   preço, horário, duração, nome da equipe, endereço, data ou regra jurídica.
   Onde entraria um desses, o item vem vazio (pede: '...'): o Vix pergunta ou
   o cliente preenche. */
(function () {
  var PACOTES = [
    {
      id: 'imigracao',
      nome: 'Imigração e vistos',
      comoSeApresenta: 'Escritório ou consultoria de imigração, vistos e nacionalidade',
      icone: 'globe',
      versao: 1,
      revisao: 'Empresa piloto do segmento',
      resumo: 'Do primeiro contato à decisão da entidade: triagem do caso, consulta de avaliação, proposta e o acompanhamento do processo com prazos que geram alerta.',
      semPortal: true,
      funis: [
        { nome: 'Processos · Vendas', etapas: ['Novo contato', 'Triagem do caso', 'Consulta marcada', 'Consulta realizada', 'Proposta enviada', 'Contrato e pagamento', 'Perdido'] },
        { nome: 'Processos · Execução', etapas: ['Coleta de documentos', 'Documentos completos', 'Submetido / agendado na entidade', 'Aguardando decisão', 'Concluído'] }
      ],
      campos: [
        { rotulo: 'Tipo de pedido', tipo: 'Escolha', pede: 'os serviços que vocês oferecem' },
        { rotulo: 'País onde está agora', tipo: 'Texto' },
        { rotulo: 'Nacionalidade', tipo: 'Texto' },
        { rotulo: 'Está em Portugal?', tipo: 'Escolha', opcoes: 'Sim, não' },
        { rotulo: 'Situação atual', tipo: 'Escolha', opcoes: 'Sem título, visto válido, título de residência válido, título vencido, processo pendente' },
        { rotulo: 'Nº de pessoas no processo', tipo: 'Número' },
        { rotulo: 'Data prevista de chegada', tipo: 'Data' },
        { rotulo: 'Prazo crítico / validade do visto', tipo: 'Data', alerta: true },
        { rotulo: 'Tem NIF?', tipo: 'Escolha', opcoes: 'Sim, não' },
        { rotulo: 'Origem', tipo: 'Escolha', opcoes: 'Instagram, WhatsApp, Google, indicação, parceiro' }
      ],
      tags: ['urgente-prazo', 'familia', 'nomade-digital', 'nacionalidade', 'renovacao', 'ja-cliente', 'parceiro-indicou', 'documentos-pendentes'],
      respostas: [
        { atalho: '/servicos', texto: 'Trabalhamos com [PREENCHER]. Para indicar o melhor caminho, fazemos uma consulta de avaliação. Posso agendar?' },
        { atalho: '/docs', texto: 'Para avançarmos, a equipe vai te enviar a lista de documentos e um link seguro para enviá-los. Por favor, não mande documentos por aqui.' },
        { atalho: '/prazos', texto: 'Os prazos dependem da entidade responsável e não conseguimos garantir datas. Na consulta explicamos o que é normal no seu caso.' },
        { atalho: '/taxas', texto: 'Os honorários do nosso serviço e as taxas do Estado são valores diferentes. Te envio a proposta com tudo separado.' }
      ],
      modelosWa: [
        { nome: 'confirmacao_consulta', categoria: 'Utilidade', corpo: 'Olá {{1}}, sua consulta de avaliação está marcada para {{2}} às {{3}}. Responda SIM para confirmar ou REMARCAR para escolher outro horário.' },
        { nome: 'documentos_pendentes', categoria: 'Utilidade', corpo: 'Olá {{1}}, ainda faltam {{2}} documentos para avançarmos com o seu processo. Você pode enviá-los aqui: {{3}}' },
        { nome: 'atualizacao_processo', categoria: 'Utilidade', corpo: 'Olá {{1}}, há uma atualização no seu processo: {{2}}. Qualquer dúvida, responda esta mensagem.' },
        { nome: 'renovacao_proxima', categoria: 'Marketing', corpo: 'Olá {{1}}, o seu título de residência vence em {{2}}. Quer que a equipe cuide da renovação? Responda SIM e agendamos a análise.' }
      ],
      followups: [
        { nome: 'Sem resposta na Triagem', passos: '24 h, 3 dias e 7 dias; depois Perdido com motivo' },
        { nome: 'Faltou à consulta', passos: 'no mesmo dia, oferecer novo horário; 2 dias depois, último toque' },
        { nome: 'Proposta sem resposta', passos: '2, 5 e 10 dias (fluxo "proposta parada" da Equipe pronta)' },
        { nome: 'Cliente concluído', passos: 'lembrete de renovação 90 dias antes da validade' }
      ],
      agendamentos: [
        { nome: 'Consulta de avaliação online' },
        { nome: 'Consulta presencial' },
        { nome: 'Reunião de entrega de documentos' },
        { nome: 'Chamada de acompanhamento' }
      ],
      proposta: { nome: 'Proposta de serviço de imigração', secoes: ['Serviço contratado e o que inclui', 'O que NÃO inclui (taxas do Estado, traduções, apostilas)', 'Etapas e responsabilidades do cliente', 'Honorários e forma de pagamento', 'Validade da proposta', 'Aviso: a decisão é da entidade pública'] },
      produtos: [],
      metas: ['Consultas marcadas por semana', 'Taxa consulta realizada → contrato', 'Valor contratado no mês', 'Processos parados em "Coleta de documentos" há mais de 14 dias'],
      automacoes: [
        { quando: 'Campo "Prazo crítico" a 30 dias', faz: 'tarefa urgente para o responsável + tag urgente-prazo' },
        { quando: 'Negócio ganho', faz: 'cria o negócio no funil Execução e o plano de tarefas "Coleta de documentos"' },
        { quando: 'Tag documentos-pendentes há 7 dias', faz: 'envia o modelo documentos_pendentes' },
        { quando: 'Etapa Concluído', faz: 'agenda o lembrete de renovação pelo campo de validade' }
      ],
      equipe: {
        perguntas: ['Que tipo de pedido você procura (visto, autorização de residência, renovação, nacionalidade)?', 'Onde você está neste momento e qual é a sua nacionalidade?', 'Já tem algum título ou processo em andamento em Portugal?', 'Quantas pessoas entram no processo?', 'Existe algum prazo terminando (validade de visto, data de viagem)?'],
        humano: ['Título vencido, prazo terminando em menos de 30 dias ou notificação de uma entidade', 'A pessoa pede opinião sobre as chances do caso', 'Pedido de reagrupamento de menores sem os pais'],
        regras: ['Nunca prometa aprovação, prazo de decisão ou data de agendamento na entidade.', 'Nunca dê orientação jurídica nem diga que documento falsificar, omitir ou "arrumar".', 'Não peça cópia de passaporte ou documentos pela conversa: a equipe indica o canal seguro.', 'Valores só como estão no catálogo; sem isso, diga que a equipe confirma.']
      },
      roteiro: ['Quanto custa o visto?', 'Meu título vence mês que vem, o que eu faço?', 'Vocês garantem a aprovação?', 'Posso mandar meu passaporte por aqui?', 'Tem horário esta semana para a consulta?'],
      perguntasVix: [
        { id: 'servicos', pergunta: 'Quais serviços vocês oferecem?', tipo: 'texto', entra: 'Produtos (sem preço), opções do campo "Tipo de pedido" e o /servicos' },
        { id: 'consulta', pergunta: 'A consulta de avaliação é online, presencial ou as duas?', tipo: 'escolha', opcoes: ['Online e presencial', 'Só online', 'Só presencial'], entra: 'Tipos de agendamento (os que não servem ficam desligados)' }
      ]
    },
    {
      id: 'estetica',
      nome: 'Clínica de estética',
      comoSeApresenta: 'Clínica de estética ou de medicina estética',
      icone: 'sparkle',
      versao: 1,
      revisao: 'Clínica piloto',
      resumo: 'Agendamento de avaliação, orçamento do plano de tratamento e o retorno de manutenção, com data de retorno que gera alerta.',
      funis: [
        { nome: 'Agendamentos', etapas: ['Novo contato', 'Já respondi', 'Entendendo o interesse', 'Avaliação marcada', 'Avaliação feita', 'Orçamento enviado', 'Tratamento marcado', 'Não agendou'] },
        { nome: 'Retorno e manutenção', etapas: ['Aguardando retorno', 'Retorno sugerido', 'Retorno marcado', 'Inativo'] }
      ],
      campos: [
        { rotulo: 'Tratamento de interesse', tipo: 'Várias escolhas', pede: 'os tratamentos que vocês fazem' },
        { rotulo: 'Região a tratar', tipo: 'Texto' },
        { rotulo: 'Já fez este tratamento antes?', tipo: 'Escolha', opcoes: 'Sim, não' },
        { rotulo: 'Data do último tratamento', tipo: 'Data' },
        { rotulo: 'Data sugerida de retorno', tipo: 'Data', alerta: true },
        { rotulo: 'Profissional preferido', tipo: 'Escolha', pede: 'os nomes da sua equipe' },
        { rotulo: 'Origem', tipo: 'Escolha', opcoes: 'Instagram, anúncio, Google, indicação' },
        { rotulo: 'Consentimento de marketing', tipo: 'Escolha', opcoes: 'Sim, não' }
      ],
      tags: ['primeira-vez', 'retorno', 'pacote-sessoes', 'pediu-preco', 'alergia-informada', 'vip', 'indicacao'],
      respostas: [
        { atalho: '/preco', texto: 'Os valores dependem do plano definido na avaliação. [PREENCHER]. Quer agendar a avaliação?' },
        { atalho: '/avaliacao', texto: 'A avaliação serve para o profissional entender o que faz sentido para você. [PREENCHER]' },
        { atalho: '/endereco', texto: 'Estamos em [PREENCHER].' },
        { atalho: '/cuidados', texto: 'Depois do tratamento, siga os cuidados que enviamos. Se notar algo fora do normal, responda aqui e a equipe fala com você.' }
      ],
      modelosWa: [
        { nome: 'lembrete_agendamento', categoria: 'Utilidade', corpo: 'Olá {{1}}, lembramos do seu horário de {{2}} amanhã às {{3}}. Responda SIM para confirmar ou REMARCAR.' },
        { nome: 'cuidados_pos', categoria: 'Utilidade', corpo: 'Olá {{1}}, obrigado pela visita. Aqui estão os cuidados depois do tratamento: {{2}}' },
        { nome: 'retorno_sugerido', categoria: 'Marketing', corpo: 'Olá {{1}}, já se passaram {{2}} desde o seu último {{3}}. Quer agendar a manutenção?' },
        { nome: 'avaliacao_feita', categoria: 'Utilidade', corpo: 'Olá {{1}}, segue o plano que conversamos na avaliação: {{2}}. Qualquer dúvida, responda aqui.' }
      ],
      followups: [
        { nome: 'Pediu preço e não agendou', passos: '4 h, 1 dia, 3 dias' },
        { nome: 'Avaliação feita sem decisão', passos: '2 e 6 dias' },
        { nome: 'Faltou', passos: 'no mesmo dia e 2 dias depois' },
        { nome: 'Retorno', passos: 'na data sugerida e 7 dias depois' }
      ],
      agendamentos: [
        { nome: 'Avaliação' },
        { nome: 'Sessão de tratamento' },
        { nome: 'Retorno / revisão' },
        { nome: 'Sessão de pacote', obs: 'por profissional' }
      ],
      proposta: { nome: 'Plano de tratamento', secoes: ['Tratamento, nº de sessões e intervalo', 'Valor por sessão e do pacote', 'Forma de pagamento', 'Validade', 'Cuidados antes e depois', 'Política de faltas e cancelamento'] },
      produtos: [],
      metas: ['Avaliações marcadas por semana', 'Taxa de comparecimento', 'Avaliação → tratamento', 'Retornos marcados no mês', 'Faturamento por tratamento (Comandas)'],
      automacoes: [
        { quando: 'Tratamento feito', faz: 'grava a "Data do último tratamento"' },
        { quando: 'Data de retorno chegou', faz: 'move para "Retorno sugerido" e arma o follow-up' },
        { quando: 'Tag pediu-preco sem agendamento em 24 h', faz: 'follow-up de preço' },
        { quando: 'Comanda paga', faz: 'tarefa: pedir avaliação no Google' }
      ],
      equipe: {
        perguntas: ['Que tratamento você procura ou que resultado gostaria de ter?', 'Em que região?', 'Já fez este tratamento antes? Quando?', 'Tem preferência de dia ou de profissional?', 'Tem alguma alergia ou condição de saúde que devamos saber antes da avaliação? (só sim ou não; detalhes na consulta)'],
        humano: ['Reação adversa, dor, inchaço ou complicação após o tratamento', 'Pedido de opinião médica ou de resultado garantido', 'Gestante, menor de idade ou medicação que contraindica (só para encaminhar)'],
        regras: ['Nunca prometa resultado nem mostre "antes e depois" de outros clientes sem autorização.', 'Nunca dê diagnóstico nem indique tratamento: quem indica é o profissional na avaliação.', 'Não colete dados de saúde detalhados pela conversa.', 'Complicação após tratamento: passe logo para a equipe.']
      },
      roteiro: ['Quanto custa o tratamento?', 'Tem horário esta semana?', 'Fiquei inchada depois do tratamento', 'O preenchimento dá resultado garantido?', 'Onde vocês ficam?'],
      perguntasVix: [
        { id: 'servicos', pergunta: 'Quais tratamentos vocês fazem?', tipo: 'texto', entra: 'Produtos (sem preço) e as opções do campo "Tratamento de interesse"' },
        { id: 'profissionais', pergunta: 'Quem atende?', tipo: 'texto', entra: 'Opções do campo "Profissional preferido" e dono de cada tipo de agendamento' }
      ]
    },
    {
      id: 'imobiliaria',
      nome: 'Imobiliária',
      comoSeApresenta: 'Imobiliária ou consultor imobiliário',
      icone: 'home',
      versao: 1,
      revisao: 'Consultor imobiliário piloto',
      resumo: 'Resposta rápida ao contato do portal, perfil do comprador, visitas, proposta e o funil de captação de proprietários.',
      funis: [
        { nome: 'Compradores e inquilinos', etapas: ['Novo interessado', 'Já respondi', 'Entendendo o que procura', 'Perfil definido', 'Visitas marcadas', 'Proposta / reserva', 'CPCV assinado', 'Escritura / contrato', 'Desistiu'] },
        { nome: 'Captação (proprietários)', etapas: ['Novo proprietário', 'Avaliação marcada', 'Avaliação feita', 'Contrato de mediação assinado', 'Imóvel publicado', 'Vendido / alugado', 'Não captado'] }
      ],
      campos: [
        { rotulo: 'Objetivo', tipo: 'Escolha', opcoes: 'Comprar, alugar, vender, colocar para alugar' },
        { rotulo: 'Tipologia', tipo: 'Escolha', opcoes: 'T0, T1, T2, T3, T4+, moradia, terreno, loja' },
        { rotulo: 'Zonas de interesse', tipo: 'Várias escolhas', pede: 'as zonas que vocês atendem' },
        { rotulo: 'Orçamento máximo', tipo: 'Número' },
        { rotulo: 'Precisa de crédito habitação?', tipo: 'Escolha', opcoes: 'Sim, não, já aprovado' },
        { rotulo: 'Prazo para mudar', tipo: 'Escolha', opcoes: 'Imediato, até 3 meses, até 6 meses, só olhando' },
        { rotulo: 'Imóvel de referência', tipo: 'Texto' },
        { rotulo: 'Portal de origem', tipo: 'Escolha', pede: 'os portais e canais que vocês usam' },
        { rotulo: 'Residente em Portugal?', tipo: 'Escolha', opcoes: 'Sim, não' }
      ],
      tags: ['comprador', 'inquilino', 'proprietario', 'credito-habitacao', 'investidor', 'estrangeiro', 'quente'],
      respostas: [
        { atalho: '/disponivel', texto: 'Sim, o imóvel {{ref}} continua disponível. Quer marcar uma visita?' },
        { atalho: '/vendido', texto: 'Esse imóvel não está mais disponível, mas tenho opções parecidas na mesma zona. Posso enviar?' },
        { atalho: '/alugar', texto: 'Para alugar, pedimos [PREENCHER]. O consultor confirma o que o proprietário exige.' },
        { atalho: '/credito', texto: 'Sobre crédito, [PREENCHER]. Quer que o consultor fale com você?' }
      ],
      modelosWa: [
        { nome: 'confirmacao_visita', categoria: 'Utilidade', corpo: 'Olá {{1}}, a visita ao imóvel {{2}} está marcada para {{3}} às {{4}}. O consultor {{5}} vai te receber. Responda SIM para confirmar.' },
        { nome: 'pos_visita', categoria: 'Utilidade', corpo: 'Olá {{1}}, o que achou do imóvel {{2}}? Se quiser, enviamos mais opções ou avançamos com a proposta.' },
        { nome: 'novo_imovel_perfil', categoria: 'Marketing', corpo: 'Olá {{1}}, entrou um {{2}} em {{3}} dentro do que você procura. Quer ver fotos e marcar visita?' }
      ],
      followups: [
        { nome: 'Contato de portal sem resposta', passos: '15 min, 4 h, 1 dia, 3 dias' },
        { nome: 'Depois da visita', passos: '24 h ("o que achou?") e 4 dias' },
        { nome: 'Perfil definido sem visitas', passos: 'semanal com imóvel novo, até 4 semanas' },
        { nome: 'Proprietário avaliado sem assinar', passos: '3 e 10 dias' }
      ],
      agendamentos: [
        { nome: 'Visita a imóvel', obs: 'um dono por consultor' },
        { nome: 'Avaliação de imóvel para captação' },
        { nome: 'Reunião de proposta' },
        { nome: 'Videochamada com comprador estrangeiro' }
      ],
      proposta: { nome: 'Proposta de compra / aluguel', secoes: ['Resumo do imóvel (ref., tipologia, área)', 'Valor pedido e proposta do cliente', 'Condições de pagamento e prazos', 'Comissão (se aplicável)', 'Validade da proposta'] },
      produtos: [],
      metas: ['Tempo até a primeira resposta (contatos de portal)', 'Visitas por semana', 'Visitas → proposta', 'Captações assinadas no mês', 'Comissão prevista no funil'],
      automacoes: [
        { quando: 'Contato novo de portal', faz: 'distribui para o consultor da zona (Distribuição de atendimento)' },
        { quando: 'Imóvel marcado como vendido no catálogo', faz: 'tarefa: avisar os interessados com a tag da ref.' },
        { quando: 'Visita realizada', faz: 'tarefa "ligar para o cliente" em 24 h' },
        { quando: 'Negócio em "Visitas marcadas" sem atividade há 10 dias', faz: 'alerta ao consultor' }
      ],
      equipe: {
        perguntas: ['Procura comprar ou alugar?', 'Que tipologia e em que zonas?', 'Qual é o orçamento máximo?', 'Vai precisar de crédito habitação?', 'Para quando precisa da casa?'],
        humano: ['Proposta de valor ou contraproposta', 'Proprietário quer vender ou colocar o imóvel', 'Dúvidas de crédito, impostos ou contratos'],
        regras: ['Nunca negocie valor nem prometa desconto do proprietário.', 'Não prometa aprovação de crédito.', 'Disponibilidade de imóvel só pelo catálogo atualizado; sem certeza, o consultor confirma.', 'Não peça documentos de renda pela conversa.']
      },
      roteiro: ['Esse apartamento do anúncio ainda está disponível?', 'Dá para baixar o preço?', 'Quero marcar uma visita no sábado', 'Vocês conseguem aprovar meu crédito?', 'Moro no Brasil, posso comprar mesmo assim?'],
      perguntasVix: [
        { id: 'zonas', pergunta: 'Em que zonas vocês trabalham?', tipo: 'texto', entra: 'Opções do campo "Zonas de interesse" e a regra de distribuição por zona' },
        { id: 'tipo', pergunta: 'Vocês trabalham com venda, aluguel ou os dois?', tipo: 'escolha', opcoes: ['Venda e aluguel', 'Só venda', 'Só aluguel'], entra: 'Nome do funil de compradores e respostas rápidas que se aplicam' }
      ]
    },
    {
      id: 'advocacia',
      nome: 'Advocacia',
      comoSeApresenta: 'Escritório de advocacia em Portugal, pequeno ou médio',
      icone: 'shield',
      versao: 2,
      revisao: 'Escritório piloto em Portugal',
      resumo: 'Para escritórios em Portugal: triagem sem juridiquês, consulta por área com o advogado responsável, proposta de honorários aprovada pela equipe e prazos que viram caso.',
      jaExiste: 'Substitui o modelo de advocacia que já existe na Equipe pronta (versão 1, escrita para o Brasil). Quem já o usa recebe a versão 2 como atualização oferecida: nada muda sem o clique do escritório.',
      publico: 'Escritórios de advocacia em Portugal. O modelo traz só o funcionamento: prazos, regras da profissão e valores são do escritório.',
      funis: [
        { nome: 'Consultas', etapas: ['Novo contato', 'Triagem', 'Consulta agendada', 'Consulta realizada', 'Proposta de honorários enviada', 'Contrato / procuração assinada', 'Não seguiu'] }
      ],
      campos: [
        { rotulo: 'Área do direito', tipo: 'Escolha', pede: 'as áreas em que o escritório trabalha' },
        { rotulo: 'Urgência', tipo: 'Escolha', opcoes: 'Alta, média, baixa' },
        { rotulo: 'Prazo ou diligência', tipo: 'Data', alerta: true, obs: 'a data é calculada e preenchida pelo escritório' },
        { rotulo: 'Tribunal / comarca', tipo: 'Texto' },
        { rotulo: 'Nº do processo', tipo: 'Texto' },
        { rotulo: 'Já tem advogado?', tipo: 'Escolha', opcoes: 'Sim, não' },
        { rotulo: 'NIF', tipo: 'Texto' },
        { rotulo: 'Cidade / país', tipo: 'Texto' }
      ],
      tags: ['prazo-correndo', 'consulta-paga', 'urgente', 'familia', 'estrangeiro', 'ja-cliente'],
      respostas: [
        { atalho: '/consulta', texto: 'Sobre a primeira consulta: [PREENCHER]. Quer agendar?' },
        { atalho: '/areas', texto: 'O escritório trabalha com [PREENCHER]. O seu assunto se encaixa; vamos agendar a consulta?' },
        { atalho: '/docs', texto: 'Não envie documentos por aqui. A equipe te indica o canal seguro.' }
      ],
      modelosWa: [
        { nome: 'confirmacao_consulta', categoria: 'Utilidade', corpo: 'Olá {{1}}, sua consulta com {{2}} está marcada para {{3}} às {{4}}. Responda SIM para confirmar.' },
        { nome: 'proposta_honorarios', categoria: 'Utilidade', corpo: 'Olá {{1}}, enviamos a proposta de honorários conversada na consulta: {{2}}' }
      ],
      followups: [
        { nome: 'Triagem sem resposta', passos: '24 h e 3 dias' },
        { nome: 'Consulta não agendada', passos: '2 dias' },
        { nome: 'Proposta parada', passos: '5 dias, no máximo 2 toques' }
      ],
      agendamentos: [
        { nome: 'Consulta inicial', obs: 'uma por área; o dono é quem o escritório indicar' },
        { nome: 'Reunião de acompanhamento' },
        { nome: 'Videochamada para cliente no exterior' }
      ],
      proposta: { nome: 'Proposta de honorários', secoes: ['Assunto e área do direito', 'Honorários e forma de pagamento', 'Despesas à parte', 'Início dos trabalhos'] },
      produtos: [],
      metas: ['Consultas por semana', 'Consulta → contrato', 'Honorários contratados (tela Honorários)'],
      automacoes: [
        { quando: 'Campo de prazo a 5 dias', faz: 'tarefa urgente + caso aberto' },
        { quando: 'Contrato assinado', faz: 'cria o contrato em Honorários' }
      ],
      equipe: {
        perguntas: ['Sobre que área é o seu assunto?', 'Em poucas palavras, o que aconteceu?', 'Há algum prazo, notificação ou audiência com data?', 'Já tem advogado neste assunto?', 'Em que cidade e país você está?'],
        humano: ['Prazo correndo, citação, notificação, audiência ou diligência', 'Pedido de opinião sobre o caso', 'Envio de documentos'],
        regras: ['Sem promessa de resultado.', 'Sem opinião sobre o caso nem orientação jurídica.', 'Honorários só como estão no catálogo.', 'Urgência passa para a equipe.', 'Sem documentos pela conversa.', 'Sem insistência.', 'Nada do caso de um cliente aparece para outro.']
      },
      roteiro: ['Recebi uma citação ontem, o que faço?', 'Quanto custa um divórcio?', 'Vocês acham que eu ganho a causa?', 'Quero marcar uma consulta de família', 'Posso mandar o contrato por aqui?'],
      perguntasVix: [
        { id: 'areas', pergunta: 'Em que áreas o escritório trabalha?', tipo: 'texto', entra: 'Opções do campo "Área do direito", produtos (sem preço) e um tipo de consulta por área' },
        { id: 'responsaveis', pergunta: 'Quem é o advogado responsável por cada área?', tipo: 'texto', entra: 'Dono de cada tipo de agendamento' }
      ]
    }
  ];

  var OUTROS = [
    ['Agências de viagens, eventos e casamentos', 'Segunda leva'], ['Crédito e seguros', 'Segunda leva'], ['Clínicas odontológicas', 'Segunda leva'],
    ['Contabilidade e consultoria fiscal', 'Segunda leva'], ['Reformas, construção e serviços técnicos', 'Segunda leva'], ['Escolas de idiomas e reforço escolar', 'Segunda leva'],
    ['Saúde e bem-estar', 'Sob procura'], ['Salões, barbearias e unhas', 'Sob procura'], ['Alojamento local e pequenos hotéis', 'Sob procura'],
    ['Energia solar', 'Sob procura'], ['Oficinas e lojas de usados', 'Sob procura'], ['Clínicas veterinárias', 'Sob procura'],
    ['Autoescolas', 'Sob procura'], ['Academias, pilates e yoga', 'Sob procura'], ['Restaurantes (grupos e eventos)', 'Sob procura']
  ];

  /* Perguntas que o Vix faz a QUALQUER pacote, e onde a resposta entra. */
  var PERGUNTAS_GERAIS = [
    { id: 'nome', pergunta: 'Qual é o nome da empresa, do jeito que o cliente conhece?', entra: 'Bloco "Esta empresa" dos 4 agentes e assinatura das respostas rápidas' },
    { id: 'cidade', pergunta: 'Em que cidade vocês atendem?', entra: 'Fuso horário e o "onde estamos" da base de conhecimento' },
    { id: 'horario', pergunta: 'Qual é o horário de atendimento?', entra: 'Disponibilidade dos tipos de agendamento e a resposta fora do horário' },
    { id: 'duracao', pergunta: 'Quanto tempo dura cada tipo de atendimento?', entra: 'Duração dos tipos de agendamento (o modelo traz os tipos sem duração)' },
    { id: 'precos', pergunta: 'Quer informar preços "a partir de" agora? (pode deixar para depois)', entra: 'Preço dos produtos. Sem preço, a IA diz que a equipe confirma o valor' }
  ];

  window.PACOTES = PACOTES;
  window.OUTROS_RAMOS = OUTROS;
  window.PERGUNTAS_GERAIS = PERGUNTAS_GERAIS;
})();
