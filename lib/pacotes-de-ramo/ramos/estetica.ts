/**
 * MODELO PRONTO — CLÍNICA DE ESTÉTICA (versão 1).
 *
 * Conteúdo da análise aprovada (22/12/2026), idêntico ao protótipo
 * `docs/arvisx/nichos/prototipo/assets/pacotes.js`. D5: tratamentos, preços,
 * nomes da equipe e endereço ficam com a clínica.
 */
import { MARCA_DE_CAMPO_A_PREENCHER, type PacoteDeNicho } from "@/lib/ai/equipe-pronta/nichos/tipos";

import type { PacoteDeRamo } from "../esquema";

const campo = (oQue: string) => `${MARCA_DE_CAMPO_A_PREENCHER}: ${oQue}]`;

export const EQUIPE_ESTETICA: PacoteDeNicho = {
  id: "estetica",
  nome: "Clínica de estética",
  versao: 1,
  validadoComClienteReal: false,
  revisaoPendente: "Clínica piloto",
  perguntasDeQualificacao: [
    "Que tratamento você procura ou que resultado gostaria de ter?",
    "Em que região?",
    "Já fez este tratamento antes? Quando?",
    "Tem preferência de dia ou de profissional?",
    "Tem alguma alergia ou condição de saúde que devamos saber antes da avaliação? (só sim ou não; detalhes na consulta)",
  ],
  situacoesDeHumano: [
    "Reação adversa, dor, inchaço ou complicação após o tratamento",
    "Pedido de opinião médica ou de resultado garantido",
    "Gestante, menor de idade ou medicação que contraindica (só para encaminhar)",
  ],
  faqModelo: [
    `Quais tratamentos vocês fazem?\n${campo("os tratamentos da clínica")}`,
    `Como funciona a avaliação?\n${campo("se é cobrada e o que acontece nela")}`,
    `Onde vocês ficam?\n${campo("o endereço da clínica")}`,
    `Qual é o horário de atendimento?\n${campo("dias e horário")}`,
  ].join("\n\n"),
  etapasSugeridas: ["Novo contato", "Já respondi", "Entendendo o interesse", "Avaliação marcada", "Avaliação feita", "Orçamento enviado", "Tratamento marcado", "Não agendou"],
  vocabulario: [
    { termo: "avaliação", significado: "a primeira consulta, em que o profissional indica o plano" },
    { termo: "retorno", significado: "a sessão de manutenção depois de um tratamento" },
    { termo: "pacote de sessões", significado: "um conjunto de sessões vendido junto" },
  ],
  resumoDasRegras:
    "Os agentes deste segmento não prometem resultado, não dão diagnóstico nem indicam tratamento, não coletam dados de saúde detalhados e passam complicações para a equipe na hora.",
  regrasDuras: [
    'Nunca prometa resultado nem mostre "antes e depois" de outros clientes sem autorização.',
    "Nunca dê diagnóstico nem indique tratamento: quem indica é o profissional na avaliação.",
    "Não colete dados de saúde detalhados pela conversa.",
    "Complicação após tratamento: passe logo para a equipe.",
  ],
};

export const PACOTE_ESTETICA: PacoteDeRamo = {
  id: "estetica",
  versao: 1,
  idioma: "pt-BR",
  nome: "Clínica de estética",
  comoSeApresenta: "Clínica de estética ou de medicina estética",
  icone: "sparkle",
  resumo: "Agendamento de avaliação, orçamento do plano de tratamento e o retorno de manutenção, com data de retorno que gera alerta.",
  validadoComClienteReal: false,
  revisaoPendente: "Clínica piloto",
  avisos: {},
  funis: [
    {
      chave: "agendamentos",
      nome: "Agendamentos",
      etapas: [
        { chave: "novo-contato", nome: "Novo contato" },
        { chave: "ja-respondi", nome: "Já respondi" },
        { chave: "entendendo", nome: "Entendendo o interesse" },
        { chave: "avaliacao-marcada", nome: "Avaliação marcada" },
        { chave: "avaliacao-feita", nome: "Avaliação feita" },
        { chave: "orcamento-enviado", nome: "Orçamento enviado" },
        { chave: "tratamento-marcado", nome: "Tratamento marcado", ganho: true },
        { chave: "nao-agendou", nome: "Não agendou", perdido: true },
      ],
    },
    {
      chave: "retorno",
      nome: "Retorno e manutenção",
      etapas: [
        { chave: "aguardando", nome: "Aguardando retorno" },
        { chave: "sugerido", nome: "Retorno sugerido" },
        { chave: "marcado", nome: "Retorno marcado", ganho: true },
        { chave: "inativo", nome: "Inativo", perdido: true },
      ],
    },
  ],
  campos: [
    { chave: "tratamento_de_interesse", funil: "todos", escopo: "negocio", rotulo: "Tratamento de interesse", tipo: "varias", pede: "os tratamentos que vocês fazem" },
    { chave: "regiao_a_tratar", funil: "todos", escopo: "negocio", rotulo: "Região a tratar", tipo: "texto" },
    { chave: "ja_fez_antes", funil: "todos", escopo: "negocio", rotulo: "Já fez este tratamento antes?", tipo: "escolha", opcoes: ["Sim", "Não"] },
    { chave: "ultimo_tratamento", funil: "todos", escopo: "negocio", rotulo: "Data do último tratamento", tipo: "data" },
    { chave: "retorno_sugerido", funil: "todos", escopo: "negocio", rotulo: "Data sugerida de retorno", tipo: "data", alerta: true },
    { chave: "profissional_preferido", funil: "todos", escopo: "negocio", rotulo: "Profissional preferido", tipo: "escolha", pede: "os nomes da sua equipe" },
    { chave: "origem", funil: "todos", escopo: "negocio", rotulo: "Origem", tipo: "escolha", opcoes: ["Instagram", "Anúncio", "Google", "Indicação"] },
    { chave: "consentimento_marketing", funil: "todos", escopo: "negocio", rotulo: "Consentimento de marketing", tipo: "escolha", opcoes: ["Sim", "Não"] },
  ],
  tags: [
    { chave: "primeira-vez", nome: "primeira-vez" },
    { chave: "retorno", nome: "retorno" },
    { chave: "pacote-sessoes", nome: "pacote-sessoes" },
    { chave: "pediu-preco", nome: "pediu-preco" },
    { chave: "alergia-informada", nome: "alergia-informada" },
    { chave: "vip", nome: "vip" },
    { chave: "indicacao", nome: "indicacao" },
  ],
  respostasRapidas: [
    { chave: "preco", atalho: "/preco", texto: "Os valores dependem do plano definido na avaliação. [PREENCHER]. Quer agendar a avaliação?" },
    { chave: "avaliacao", atalho: "/avaliacao", texto: "A avaliação serve para o profissional entender o que faz sentido para você. [PREENCHER]" },
    { chave: "endereco", atalho: "/endereco", texto: "Estamos em [PREENCHER]." },
    {
      chave: "cuidados",
      atalho: "/cuidados",
      texto: "Depois do tratamento, siga os cuidados que enviamos. Se notar algo fora do normal, responda aqui e a equipe fala com você.",
    },
  ],
  modelosWhatsapp: [
    {
      chave: "lembrete-agendamento",
      nome: "lembrete_agendamento",
      categoria: "UTILITY",
      corpo: "Olá {{1}}, lembramos do seu horário de {{2}} amanhã às {{3}}. Responda SIM para confirmar ou REMARCAR.",
      exemplos: ["Ana", "avaliação", "10:00"],
    },
    {
      chave: "cuidados-pos",
      nome: "cuidados_pos",
      categoria: "UTILITY",
      corpo: "Olá {{1}}, obrigado pela visita. Aqui estão os cuidados depois do tratamento: {{2}}",
      exemplos: ["Ana", "evite sol nas próximas horas"],
    },
    {
      chave: "retorno-sugerido",
      nome: "retorno_sugerido",
      categoria: "MARKETING",
      corpo: "Olá {{1}}, já se passaram {{2}} desde o seu último {{3}}. Quer agendar a manutenção?",
      exemplos: ["Ana", "seis meses", "tratamento"],
    },
    {
      chave: "avaliacao-feita",
      nome: "avaliacao_feita",
      categoria: "UTILITY",
      corpo: "Olá {{1}}, segue o plano que conversamos na avaliação: {{2}}. Qualquer dúvida, responda aqui.",
      exemplos: ["Ana", "o link do plano"],
    },
  ],
  tiposDeAgendamento: [
    { chave: "avaliacao", nome: "Avaliação" },
    { chave: "sessao", nome: "Sessão de tratamento" },
    { chave: "retorno", nome: "Retorno / revisão" },
    { chave: "sessao-pacote", nome: "Sessão de pacote", obs: "por profissional" },
  ],
  produtos: [],
  modeloDeProposta: {
    chave: "proposta",
    nome: "Plano de tratamento",
    secoes: [
      "Tratamento, nº de sessões e intervalo",
      "Valor por sessão e do pacote",
      "Forma de pagamento",
      "Validade",
      "Cuidados antes e depois",
      "Política de faltas e cancelamento",
    ],
  },
  metas: [
    { chave: "avaliacoes-semana", nome: "Avaliações marcadas por semana" },
    { chave: "comparecimento", nome: "Taxa de comparecimento" },
    { chave: "avaliacao-tratamento", nome: "Avaliação → tratamento" },
    { chave: "retornos-mes", nome: "Retornos marcados no mês" },
    { chave: "faturamento-tratamento", nome: "Faturamento por tratamento (Comandas)" },
  ],
  followups: [
    { chave: "pediu-preco", nome: "Pediu preço e não agendou", passos: "4 h, 1 dia, 3 dias" },
    { chave: "avaliacao-sem-decisao", nome: "Avaliação feita sem decisão", passos: "2 e 6 dias" },
    { chave: "faltou", nome: "Faltou", passos: "no mesmo dia e 2 dias depois" },
    { chave: "retorno", nome: "Retorno", passos: "na data sugerida e 7 dias depois" },
  ],
  automacoes: [
    { chave: "grava-ultimo", quando: "Tratamento feito", faz: 'grava a "Data do último tratamento"' },
    { chave: "data-retorno", quando: "Data de retorno chegou", faz: 'move para "Retorno sugerido" e arma o follow-up' },
    { chave: "pediu-preco-24h", quando: "Tag pediu-preco sem agendamento em 24 h", faz: "follow-up de preço" },
    { chave: "comanda-paga", quando: "Comanda paga", faz: "tarefa: pedir avaliação no Google" },
  ],
  equipe: EQUIPE_ESTETICA,
  perguntasDoVix: [
    {
      id: "servicos",
      pergunta: "Quais tratamentos vocês fazem?",
      tipo: "texto",
      entra: 'Produtos (sem preço) e as opções do campo "Tratamento de interesse"',
    },
    {
      id: "profissionais",
      pergunta: "Quem atende?",
      tipo: "texto",
      entra: 'Opções do campo "Profissional preferido" e dono de cada tipo de agendamento',
    },
  ],
  roteiroDeTeste: [
    "Quanto custa o tratamento?",
    "Tem horário esta semana?",
    "Fiquei inchada depois do tratamento",
    "O preenchimento dá resultado garantido?",
    "Onde vocês ficam?",
  ],
};
