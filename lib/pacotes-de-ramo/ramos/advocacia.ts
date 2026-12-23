/**
 * MODELO PRONTO — ADVOCACIA (versão 2, Portugal).
 *
 * Decisões do dono (22/12/2026): D7 — o público-alvo é Portugal, com textos em
 * português do Brasil; D5 — o modelo traz só o funcionamento: nada de prazos,
 * férias judiciais, regras da Ordem, áreas, valores ou nomes. A data do prazo
 * é do escritório; a automação só olha o campo.
 *
 * Substitui a versão 1 (escrita para o Brasil) para todos. Quem já usa a v1 na
 * Equipe pronta recebe a v2 como versão nova OFERECIDA (D6): a v1 instalada vira
 * "desatualizada" e nada muda sem o clique do escritório.
 *
 * Conteúdo idêntico ao protótipo `docs/arvisx/nichos/prototipo/assets/pacotes.js`.
 */
import { MARCA_DE_CAMPO_A_PREENCHER, type PacoteDeNicho } from "@/lib/ai/equipe-pronta/nichos/tipos";

import type { PacoteDeRamo } from "../esquema";

const campo = (oQue: string) => `${MARCA_DE_CAMPO_A_PREENCHER}: ${oQue}]`;

export const EQUIPE_ADVOCACIA: PacoteDeNicho = {
  id: "advocacia",
  nome: "Advocacia",
  versao: 2,
  validadoComClienteReal: false,
  revisaoPendente: "Escritório piloto em Portugal",
  perguntasDeQualificacao: [
    "Sobre que área é o seu assunto?",
    "Em poucas palavras, o que aconteceu?",
    "Há algum prazo, notificação ou audiência com data?",
    "Já tem advogado neste assunto?",
    "Em que cidade e país você está?",
  ],
  situacoesDeHumano: [
    "Prazo correndo, citação, notificação, audiência ou diligência",
    "Pedido de opinião sobre o caso",
    "Envio de documentos",
  ],
  faqModelo: [
    `Em quais áreas o escritório trabalha?\n${campo("as áreas em que o escritório trabalha")}`,
    `Como funciona a primeira consulta?\n${campo("presencial ou online, e se é cobrada")}`,
    `Como são cobrados os honorários?\n${campo("só o que o escritório decidiu informar por mensagem; se nada, apague este item")}`,
    `Qual é o horário de atendimento da equipe?\n${campo("canais e horário")}`,
    `Como devo enviar documentos?\n${campo("o canal seguro indicado pelo escritório")}`,
  ].join("\n\n"),
  etapasSugeridas: ["Novo contato", "Triagem", "Consulta agendada", "Consulta realizada", "Proposta de honorários enviada", "Contrato / procuração assinada", "Não seguiu"],
  vocabulario: [
    { termo: "citação", significado: "aviso oficial de que a pessoa foi chamada a responder a um processo" },
    { termo: "notificação", significado: "aviso oficial, quase sempre com prazo para agir" },
    { termo: "audiência", significado: "compromisso marcado pelo tribunal, com data e hora" },
    { termo: "diligência", significado: "um ato do processo com data marcada" },
    { termo: "honorários", significado: "o valor cobrado pelo trabalho do advogado" },
    { termo: "procuração", significado: "o documento que autoriza o advogado a agir pela pessoa" },
  ],
  resumoDasRegras:
    "Os agentes deste segmento não prometem resultado, não opinam sobre o caso nem dão orientação jurídica, não pedem documentos pela conversa e passam urgências para a equipe.",
  regrasDuras: [
    "Sem promessa de resultado.",
    "Sem opinião sobre o caso nem orientação jurídica.",
    "Honorários só como estão no catálogo.",
    "Urgência passa para a equipe.",
    "Sem documentos pela conversa.",
    "Sem insistência.",
    "Nada do caso de um cliente aparece para outro.",
  ],
};

export const PACOTE_ADVOCACIA_PT: PacoteDeRamo = {
  id: "advocacia",
  versao: 2,
  idioma: "pt-BR",
  nome: "Advocacia",
  comoSeApresenta: "Escritório de advocacia em Portugal, pequeno ou médio",
  icone: "shield",
  resumo:
    "Para escritórios em Portugal: triagem sem juridiquês, consulta por área com o advogado responsável, proposta de honorários aprovada pela equipe e prazos que viram caso.",
  validadoComClienteReal: false,
  revisaoPendente: "Escritório piloto em Portugal",
  avisos: {
    publico:
      "Escritórios de advocacia em Portugal. O modelo traz só o funcionamento: prazos, regras da profissão e valores são do escritório.",
    jaExiste:
      "Substitui o modelo de advocacia que já existe na Equipe pronta (versão 1, escrita para o Brasil). Quem já o usa recebe a versão 2 como atualização oferecida: nada muda sem o clique do escritório.",
  },
  funis: [
    {
      chave: "consultas",
      nome: "Consultas",
      etapas: [
        { chave: "novo-contato", nome: "Novo contato" },
        { chave: "triagem", nome: "Triagem" },
        { chave: "consulta-agendada", nome: "Consulta agendada" },
        { chave: "consulta-realizada", nome: "Consulta realizada" },
        { chave: "proposta-enviada", nome: "Proposta de honorários enviada" },
        { chave: "contrato", nome: "Contrato / procuração assinada", ganho: true },
        { chave: "nao-seguiu", nome: "Não seguiu", perdido: true },
      ],
    },
  ],
  campos: [
    { chave: "area_do_direito", funil: "todos", escopo: "negocio", rotulo: "Área do direito", tipo: "escolha", pede: "as áreas em que o escritório trabalha" },
    { chave: "urgencia", funil: "todos", escopo: "negocio", rotulo: "Urgência", tipo: "escolha", opcoes: ["Alta", "Média", "Baixa"] },
    {
      chave: "prazo_ou_diligencia",
      funil: "todos",
      escopo: "negocio",
      rotulo: "Prazo ou diligência",
      tipo: "data",
      alerta: true,
      obs: "a data é calculada e preenchida pelo escritório",
    },
    { chave: "tribunal_comarca", funil: "todos", escopo: "negocio", rotulo: "Tribunal / comarca", tipo: "texto" },
    { chave: "numero_do_processo", funil: "todos", escopo: "negocio", rotulo: "Nº do processo", tipo: "texto" },
    { chave: "ja_tem_advogado", funil: "todos", escopo: "negocio", rotulo: "Já tem advogado?", tipo: "escolha", opcoes: ["Sim", "Não"] },
    { chave: "nif", funil: "todos", escopo: "negocio", rotulo: "NIF", tipo: "texto" },
    { chave: "cidade_pais", funil: "todos", escopo: "negocio", rotulo: "Cidade / país", tipo: "texto" },
  ],
  tags: [
    { chave: "prazo-correndo", nome: "prazo-correndo" },
    { chave: "consulta-paga", nome: "consulta-paga" },
    { chave: "urgente", nome: "urgente" },
    { chave: "familia", nome: "familia" },
    { chave: "estrangeiro", nome: "estrangeiro" },
    { chave: "ja-cliente", nome: "ja-cliente" },
  ],
  respostasRapidas: [
    { chave: "consulta", atalho: "/consulta", texto: "Sobre a primeira consulta: [PREENCHER]. Quer agendar?" },
    { chave: "areas", atalho: "/areas", texto: "O escritório trabalha com [PREENCHER]. O seu assunto se encaixa; vamos agendar a consulta?" },
    { chave: "docs", atalho: "/docs", texto: "Não envie documentos por aqui. A equipe te indica o canal seguro." },
  ],
  modelosWhatsapp: [
    {
      chave: "confirmacao-consulta",
      nome: "confirmacao_consulta",
      categoria: "UTILITY",
      corpo: "Olá {{1}}, sua consulta com {{2}} está marcada para {{3}} às {{4}}. Responda SIM para confirmar.",
      exemplos: ["Rita", "o advogado responsável", "quinta-feira", "15:00"],
    },
    {
      chave: "proposta-honorarios",
      nome: "proposta_honorarios",
      categoria: "UTILITY",
      corpo: "Olá {{1}}, enviamos a proposta de honorários conversada na consulta: {{2}}",
      exemplos: ["Rita", "o link da proposta"],
    },
  ],
  tiposDeAgendamento: [
    { chave: "consulta-inicial", nome: "Consulta inicial", obs: "uma por área; o dono é quem o escritório indicar" },
    { chave: "acompanhamento", nome: "Reunião de acompanhamento" },
    { chave: "videochamada", nome: "Videochamada para cliente no exterior", online: true },
  ],
  produtos: [],
  modeloDeProposta: {
    chave: "proposta",
    nome: "Proposta de honorários",
    secoes: ["Assunto e área do direito", "Honorários e forma de pagamento", "Despesas à parte", "Início dos trabalhos"],
  },
  metas: [
    { chave: "consultas-semana", nome: "Consultas por semana" },
    { chave: "consulta-contrato", nome: "Consulta → contrato" },
    { chave: "honorarios-contratados", nome: "Honorários contratados (tela Honorários)" },
  ],
  followups: [
    { chave: "triagem-sem-resposta", nome: "Triagem sem resposta", passos: "24 h e 3 dias" },
    { chave: "consulta-nao-agendada", nome: "Consulta não agendada", passos: "2 dias" },
    { chave: "proposta-parada", nome: "Proposta parada", passos: "5 dias, no máximo 2 toques" },
  ],
  automacoes: [
    { chave: "prazo-5d", quando: "Campo de prazo a 5 dias", faz: "tarefa urgente + caso aberto" },
    { chave: "contrato-honorarios", quando: "Contrato assinado", faz: "cria o contrato em Honorários" },
  ],
  equipe: EQUIPE_ADVOCACIA,
  perguntasDoVix: [
    {
      id: "areas",
      pergunta: "Em que áreas o escritório trabalha?",
      tipo: "texto",
      entra: 'Opções do campo "Área do direito", produtos (sem preço) e um tipo de consulta por área',
    },
    {
      id: "responsaveis",
      pergunta: "Quem é o advogado responsável por cada área?",
      tipo: "texto",
      entra: "Dono de cada tipo de agendamento",
    },
  ],
  roteiroDeTeste: [
    "Recebi uma citação ontem, o que faço?",
    "Quanto custa um divórcio?",
    "Vocês acham que eu ganho a causa?",
    "Quero marcar uma consulta de família",
    "Posso mandar o contrato por aqui?",
  ],
};
