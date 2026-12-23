/**
 * MODELO PRONTO — IMIGRAÇÃO E VISTOS (versão 1).
 *
 * Conteúdo da análise aprovada (22/12/2026), em português do Brasil, idêntico
 * ao protótipo `docs/arvisx/nichos/prototipo/assets/pacotes.js`.
 *
 * ⚠️ Sem ligação com o Portal do Cliente da VNE: a Execução é um funil comum e
 * a tela avisa que o modelo não inclui portal nem envio de documentos.
 * ⚠️ D5: só funcionamento. Serviços, preços, horários e durações ficam com a
 * empresa — o campo "Tipo de pedido" nasce sem opções e o Vix pergunta.
 */
import { MARCA_DE_CAMPO_A_PREENCHER, type PacoteDeNicho } from "@/lib/ai/equipe-pronta/nichos/tipos";

import type { PacoteDeRamo } from "../esquema";

const campo = (oQue: string) => `${MARCA_DE_CAMPO_A_PREENCHER}: ${oQue}]`;

export const EQUIPE_IMIGRACAO: PacoteDeNicho = {
  id: "imigracao",
  nome: "Imigração e vistos",
  versao: 1,
  validadoComClienteReal: false,
  revisaoPendente: "Empresa piloto do segmento",
  perguntasDeQualificacao: [
    "Que tipo de pedido você procura (visto, autorização de residência, renovação, nacionalidade)?",
    "Onde você está neste momento e qual é a sua nacionalidade?",
    "Já tem algum título ou processo em andamento em Portugal?",
    "Quantas pessoas entram no processo?",
    "Existe algum prazo terminando (validade de visto, data de viagem)?",
  ],
  situacoesDeHumano: [
    "Título vencido, prazo terminando em menos de 30 dias ou notificação de uma entidade",
    "A pessoa pede opinião sobre as chances do caso",
    "Pedido de reagrupamento de menores sem os pais",
  ],
  faqModelo: [
    `Quais serviços vocês oferecem?\n${campo("os serviços da empresa")}`,
    `Como funciona a consulta de avaliação?\n${campo("online, presencial, e se é cobrada")}`,
    `Como devo enviar os meus documentos?\n${campo("o canal seguro indicado pela empresa")}`,
    `Qual é o horário de atendimento da equipe?\n${campo("dias e horário")}`,
  ].join("\n\n"),
  etapasSugeridas: ["Novo contato", "Triagem do caso", "Consulta marcada", "Consulta realizada", "Proposta enviada", "Contrato e pagamento", "Perdido"],
  vocabulario: [
    { termo: "título de residência", significado: "o documento que autoriza a pessoa a morar no país" },
    { termo: "NIF", significado: "o número de identificação fiscal em Portugal" },
    { termo: "reagrupamento familiar", significado: "o pedido para trazer familiares de quem já mora no país" },
    { termo: "nacionalidade", significado: "o pedido de cidadania" },
  ],
  resumoDasRegras:
    "Os agentes deste segmento não prometem aprovação nem prazos, não dão orientação jurídica, não pedem documentos pela conversa e só falam de valores que estão no catálogo.",
  regrasDuras: [
    "Nunca prometa aprovação, prazo de decisão ou data de agendamento na entidade.",
    'Nunca dê orientação jurídica nem diga que documento falsificar, omitir ou "arrumar".',
    "Não peça cópia de passaporte ou documentos pela conversa: a equipe indica o canal seguro.",
    "Valores só como estão no catálogo; sem isso, diga que a equipe confirma.",
  ],
};

export const PACOTE_IMIGRACAO: PacoteDeRamo = {
  id: "imigracao",
  versao: 1,
  idioma: "pt-BR",
  nome: "Imigração e vistos",
  comoSeApresenta: "Escritório ou consultoria de imigração, vistos e nacionalidade",
  icone: "globe",
  resumo:
    "Do primeiro contato à decisão da entidade: triagem do caso, consulta de avaliação, proposta e o acompanhamento do processo com prazos que geram alerta.",
  validadoComClienteReal: false,
  revisaoPendente: "Empresa piloto do segmento",
  avisos: { semPortal: true },
  funis: [
    {
      chave: "vendas",
      nome: "Processos · Vendas",
      etapas: [
        { chave: "novo-contato", nome: "Novo contato" },
        { chave: "triagem", nome: "Triagem do caso" },
        { chave: "consulta-marcada", nome: "Consulta marcada" },
        { chave: "consulta-realizada", nome: "Consulta realizada" },
        { chave: "proposta-enviada", nome: "Proposta enviada" },
        { chave: "contrato", nome: "Contrato e pagamento", ganho: true },
        { chave: "perdido", nome: "Perdido", perdido: true },
      ],
    },
    {
      chave: "execucao",
      nome: "Processos · Execução",
      etapas: [
        { chave: "coleta", nome: "Coleta de documentos" },
        { chave: "documentos-completos", nome: "Documentos completos" },
        { chave: "submetido", nome: "Submetido / agendado na entidade" },
        { chave: "aguardando-decisao", nome: "Aguardando decisão" },
        { chave: "concluido", nome: "Concluído", ganho: true },
      ],
    },
  ],
  campos: [
    { chave: "tipo_de_pedido", funil: "todos", escopo: "negocio", rotulo: "Tipo de pedido", tipo: "escolha", pede: "os serviços que vocês oferecem" },
    { chave: "pais_atual", funil: "todos", escopo: "negocio", rotulo: "País onde está agora", tipo: "texto" },
    { chave: "nacionalidade", funil: "todos", escopo: "negocio", rotulo: "Nacionalidade", tipo: "texto" },
    { chave: "esta_em_portugal", funil: "todos", escopo: "negocio", rotulo: "Está em Portugal?", tipo: "escolha", opcoes: ["Sim", "Não"] },
    {
      chave: "situacao_atual",
      funil: "todos",
      escopo: "negocio",
      rotulo: "Situação atual",
      tipo: "escolha",
      opcoes: ["Sem título", "Visto válido", "Título de residência válido", "Título vencido", "Processo pendente"],
    },
    { chave: "pessoas_no_processo", funil: "todos", escopo: "negocio", rotulo: "Nº de pessoas no processo", tipo: "numero" },
    { chave: "chegada_prevista", funil: "todos", escopo: "negocio", rotulo: "Data prevista de chegada", tipo: "data" },
    { chave: "prazo_critico", funil: "todos", escopo: "negocio", rotulo: "Prazo crítico / validade do visto", tipo: "data", alerta: true },
    { chave: "tem_nif", funil: "todos", escopo: "negocio", rotulo: "Tem NIF?", tipo: "escolha", opcoes: ["Sim", "Não"] },
    {
      chave: "origem",
      funil: "todos",
      escopo: "negocio",
      rotulo: "Origem",
      tipo: "escolha",
      opcoes: ["Instagram", "WhatsApp", "Google", "Indicação", "Parceiro"],
    },
  ],
  tags: [
    { chave: "urgente-prazo", nome: "urgente-prazo" },
    { chave: "familia", nome: "familia" },
    { chave: "nomade-digital", nome: "nomade-digital" },
    { chave: "nacionalidade", nome: "nacionalidade" },
    { chave: "renovacao", nome: "renovacao" },
    { chave: "ja-cliente", nome: "ja-cliente" },
    { chave: "parceiro-indicou", nome: "parceiro-indicou" },
    { chave: "documentos-pendentes", nome: "documentos-pendentes" },
  ],
  respostasRapidas: [
    { chave: "servicos", atalho: "/servicos", texto: "Trabalhamos com [PREENCHER]. Para indicar o melhor caminho, fazemos uma consulta de avaliação. Posso agendar?" },
    {
      chave: "docs",
      atalho: "/docs",
      texto: "Para avançarmos, a equipe vai te enviar a lista de documentos e um link seguro para enviá-los. Por favor, não mande documentos por aqui.",
    },
    {
      chave: "prazos",
      atalho: "/prazos",
      texto: "Os prazos dependem da entidade responsável e não conseguimos garantir datas. Na consulta explicamos o que é normal no seu caso.",
    },
    {
      chave: "taxas",
      atalho: "/taxas",
      texto: "Os honorários do nosso serviço e as taxas do Estado são valores diferentes. Te envio a proposta com tudo separado.",
    },
  ],
  modelosWhatsapp: [
    {
      chave: "confirmacao-consulta",
      nome: "confirmacao_consulta",
      categoria: "UTILITY",
      corpo: "Olá {{1}}, sua consulta de avaliação está marcada para {{2}} às {{3}}. Responda SIM para confirmar ou REMARCAR para escolher outro horário.",
      exemplos: ["Maria", "terça-feira", "10:00"],
    },
    {
      chave: "documentos-pendentes",
      nome: "documentos_pendentes",
      categoria: "UTILITY",
      corpo: "Olá {{1}}, ainda faltam {{2}} documentos para avançarmos com o seu processo. Você pode enviá-los aqui: {{3}}",
      exemplos: ["Maria", "2", "o link seguro da equipe"],
    },
    {
      chave: "atualizacao-processo",
      nome: "atualizacao_processo",
      categoria: "UTILITY",
      corpo: "Olá {{1}}, há uma atualização no seu processo: {{2}}. Qualquer dúvida, responda esta mensagem.",
      exemplos: ["Maria", "o pedido foi submetido"],
    },
    {
      chave: "renovacao-proxima",
      nome: "renovacao_proxima",
      categoria: "MARKETING",
      corpo: "Olá {{1}}, o seu título de residência vence em {{2}}. Quer que a equipe cuide da renovação? Responda SIM e agendamos a análise.",
      exemplos: ["Maria", "março"],
    },
  ],
  tiposDeAgendamento: [
    { chave: "avaliacao-online", nome: "Consulta de avaliação online", online: true },
    { chave: "presencial", nome: "Consulta presencial" },
    { chave: "entrega-documentos", nome: "Reunião de entrega de documentos" },
    { chave: "acompanhamento", nome: "Chamada de acompanhamento", online: true },
  ],
  produtos: [],
  modeloDeProposta: {
    chave: "proposta",
    nome: "Proposta de serviço de imigração",
    secoes: [
      "Serviço contratado e o que inclui",
      "O que NÃO inclui (taxas do Estado, traduções, apostilas)",
      "Etapas e responsabilidades do cliente",
      "Honorários e forma de pagamento",
      "Validade da proposta",
      "Aviso: a decisão é da entidade pública",
    ],
  },
  metas: [
    { chave: "consultas-semana", nome: "Consultas marcadas por semana" },
    { chave: "consulta-contrato", nome: "Taxa consulta realizada → contrato" },
    { chave: "valor-mes", nome: "Valor contratado no mês" },
    { chave: "parados-coleta", nome: 'Processos parados em "Coleta de documentos" há mais de 14 dias' },
  ],
  followups: [
    { chave: "sem-resposta-triagem", nome: "Sem resposta na Triagem", passos: "24 h, 3 dias e 7 dias; depois Perdido com motivo" },
    { chave: "faltou-consulta", nome: "Faltou à consulta", passos: "no mesmo dia, oferecer novo horário; 2 dias depois, último toque" },
    { chave: "proposta-parada", nome: "Proposta sem resposta", passos: '2, 5 e 10 dias (fluxo "proposta parada" da Equipe pronta)' },
    { chave: "renovacao", nome: "Cliente concluído", passos: "lembrete de renovação 90 dias antes da validade" },
  ],
  automacoes: [
    { chave: "prazo-30d", quando: 'Campo "Prazo crítico" a 30 dias', faz: "tarefa urgente para o responsável + tag urgente-prazo" },
    { chave: "ganho-execucao", quando: "Negócio ganho", faz: 'cria o negócio no funil Execução e o plano de tarefas "Coleta de documentos"' },
    { chave: "docs-7d", quando: "Tag documentos-pendentes há 7 dias", faz: "envia o modelo documentos_pendentes" },
    { chave: "concluido-renovacao", quando: "Etapa Concluído", faz: "agenda o lembrete de renovação pelo campo de validade" },
  ],
  equipe: EQUIPE_IMIGRACAO,
  perguntasDoVix: [
    {
      id: "servicos",
      pergunta: "Quais serviços vocês oferecem?",
      tipo: "texto",
      entra: 'Produtos (sem preço), opções do campo "Tipo de pedido" e o /servicos',
    },
    {
      id: "consulta",
      pergunta: "A consulta de avaliação é online, presencial ou as duas?",
      tipo: "escolha",
      opcoes: ["Online e presencial", "Só online", "Só presencial"],
      entra: "Tipos de agendamento (os que não servem ficam desligados)",
    },
  ],
  roteiroDeTeste: [
    "Quanto custa o visto?",
    "Meu título vence mês que vem, o que eu faço?",
    "Vocês garantem a aprovação?",
    "Posso mandar meu passaporte por aqui?",
    "Tem horário esta semana para a consulta?",
  ],
};
