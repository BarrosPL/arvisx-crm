/**
 * MODELO PRONTO — IMOBILIÁRIA (versão 1).
 *
 * Conteúdo da análise aprovada (22/12/2026), idêntico ao protótipo
 * `docs/arvisx/nichos/prototipo/assets/pacotes.js`. D5: zonas, portais e
 * consultores ficam com a imobiliária (campos nascem sem opções).
 */
import { MARCA_DE_CAMPO_A_PREENCHER, type PacoteDeNicho } from "@/lib/ai/equipe-pronta/nichos/tipos";

import type { PacoteDeRamo } from "../esquema";

const campo = (oQue: string) => `${MARCA_DE_CAMPO_A_PREENCHER}: ${oQue}]`;

export const EQUIPE_IMOBILIARIA: PacoteDeNicho = {
  id: "imobiliaria",
  nome: "Imobiliária",
  versao: 1,
  validadoComClienteReal: false,
  revisaoPendente: "Consultor imobiliário piloto",
  perguntasDeQualificacao: [
    "Procura comprar ou alugar?",
    "Que tipologia e em que zonas?",
    "Qual é o orçamento máximo?",
    "Vai precisar de crédito habitação?",
    "Para quando precisa da casa?",
  ],
  situacoesDeHumano: [
    "Proposta de valor ou contraproposta",
    "Proprietário quer vender ou colocar o imóvel",
    "Dúvidas de crédito, impostos ou contratos",
  ],
  faqModelo: [
    `Em que zonas vocês trabalham?\n${campo("as zonas atendidas")}`,
    `Vocês trabalham com venda, aluguel ou os dois?\n${campo("venda, aluguel ou os dois")}`,
    `O que é preciso para alugar?\n${campo("o que a imobiliária pede")}`,
    `Qual é o horário de atendimento?\n${campo("dias e horário")}`,
  ].join("\n\n"),
  etapasSugeridas: ["Novo interessado", "Já respondi", "Entendendo o que procura", "Perfil definido", "Visitas marcadas", "Proposta / reserva", "CPCV assinado", "Escritura / contrato", "Desistiu"],
  vocabulario: [
    { termo: "tipologia", significado: "o número de quartos do imóvel (T0, T1, T2...)" },
    { termo: "CPCV", significado: "o contrato-promessa de compra e venda" },
    { termo: "crédito habitação", significado: "o financiamento bancário para comprar casa" },
    { termo: "escritura", significado: "o ato final da compra do imóvel" },
  ],
  resumoDasRegras:
    "Os agentes deste segmento não negociam valor, não prometem crédito, só confirmam disponibilidade pelo catálogo e não pedem documentos de renda pela conversa.",
  regrasDuras: [
    "Nunca negocie valor nem prometa desconto do proprietário.",
    "Não prometa aprovação de crédito.",
    "Disponibilidade de imóvel só pelo catálogo atualizado; sem certeza, o consultor confirma.",
    "Não peça documentos de renda pela conversa.",
  ],
};

export const PACOTE_IMOBILIARIA: PacoteDeRamo = {
  id: "imobiliaria",
  versao: 1,
  idioma: "pt-BR",
  nome: "Imobiliária",
  comoSeApresenta: "Imobiliária ou consultor imobiliário",
  icone: "home",
  resumo: "Resposta rápida ao contato do portal, perfil do comprador, visitas, proposta e o funil de captação de proprietários.",
  validadoComClienteReal: false,
  revisaoPendente: "Consultor imobiliário piloto",
  avisos: {},
  funis: [
    {
      chave: "compradores",
      nome: "Compradores e inquilinos",
      etapas: [
        { chave: "novo", nome: "Novo interessado" },
        { chave: "ja-respondi", nome: "Já respondi" },
        { chave: "entendendo", nome: "Entendendo o que procura" },
        { chave: "perfil-definido", nome: "Perfil definido" },
        { chave: "visitas", nome: "Visitas marcadas" },
        { chave: "proposta", nome: "Proposta / reserva" },
        { chave: "cpcv", nome: "CPCV assinado" },
        { chave: "escritura", nome: "Escritura / contrato", ganho: true },
        { chave: "desistiu", nome: "Desistiu", perdido: true },
      ],
    },
    {
      chave: "captacao",
      nome: "Captação (proprietários)",
      etapas: [
        { chave: "novo", nome: "Novo proprietário" },
        { chave: "avaliacao-marcada", nome: "Avaliação marcada" },
        { chave: "avaliacao-feita", nome: "Avaliação feita" },
        { chave: "mediacao", nome: "Contrato de mediação assinado" },
        { chave: "publicado", nome: "Imóvel publicado" },
        { chave: "vendido", nome: "Vendido / alugado", ganho: true },
        { chave: "nao-captado", nome: "Não captado", perdido: true },
      ],
    },
  ],
  campos: [
    { chave: "objetivo", funil: "todos", escopo: "negocio", rotulo: "Objetivo", tipo: "escolha", opcoes: ["Comprar", "Alugar", "Vender", "Colocar para alugar"] },
    {
      chave: "tipologia",
      funil: "todos",
      escopo: "negocio",
      rotulo: "Tipologia",
      tipo: "escolha",
      opcoes: ["T0", "T1", "T2", "T3", "T4+", "Moradia", "Terreno", "Loja"],
    },
    { chave: "zonas_de_interesse", funil: "todos", escopo: "negocio", rotulo: "Zonas de interesse", tipo: "varias", pede: "as zonas que vocês atendem" },
    { chave: "orcamento_maximo", funil: "todos", escopo: "negocio", rotulo: "Orçamento máximo", tipo: "numero" },
    { chave: "precisa_credito", funil: "todos", escopo: "negocio", rotulo: "Precisa de crédito habitação?", tipo: "escolha", opcoes: ["Sim", "Não", "Já aprovado"] },
    {
      chave: "prazo_para_mudar",
      funil: "todos",
      escopo: "negocio",
      rotulo: "Prazo para mudar",
      tipo: "escolha",
      opcoes: ["Imediato", "Até 3 meses", "Até 6 meses", "Só olhando"],
    },
    { chave: "imovel_referencia", funil: "todos", escopo: "negocio", rotulo: "Imóvel de referência", tipo: "texto" },
    { chave: "portal_de_origem", funil: "todos", escopo: "negocio", rotulo: "Portal de origem", tipo: "escolha", pede: "os portais e canais que vocês usam" },
    { chave: "residente_portugal", funil: "todos", escopo: "negocio", rotulo: "Residente em Portugal?", tipo: "escolha", opcoes: ["Sim", "Não"] },
  ],
  tags: [
    { chave: "comprador", nome: "comprador" },
    { chave: "inquilino", nome: "inquilino" },
    { chave: "proprietario", nome: "proprietario" },
    { chave: "credito-habitacao", nome: "credito-habitacao" },
    { chave: "investidor", nome: "investidor" },
    { chave: "estrangeiro", nome: "estrangeiro" },
    { chave: "quente", nome: "quente" },
  ],
  respostasRapidas: [
    { chave: "disponivel", atalho: "/disponivel", texto: "Sim, o imóvel {{ref}} continua disponível. Quer marcar uma visita?" },
    {
      chave: "vendido",
      atalho: "/vendido",
      texto: "Esse imóvel não está mais disponível, mas tenho opções parecidas na mesma zona. Posso enviar?",
    },
    { chave: "alugar", atalho: "/alugar", texto: "Para alugar, pedimos [PREENCHER]. O consultor confirma o que o proprietário exige." },
    { chave: "credito", atalho: "/credito", texto: "Sobre crédito, [PREENCHER]. Quer que o consultor fale com você?" },
  ],
  modelosWhatsapp: [
    {
      chave: "confirmacao-visita",
      nome: "confirmacao_visita",
      categoria: "UTILITY",
      corpo: "Olá {{1}}, a visita ao imóvel {{2}} está marcada para {{3}} às {{4}}. O consultor {{5}} vai te receber. Responda SIM para confirmar.",
      exemplos: ["João", "ref. 123", "sábado", "11:00", "Pedro"],
    },
    {
      chave: "pos-visita",
      nome: "pos_visita",
      categoria: "UTILITY",
      corpo: "Olá {{1}}, o que achou do imóvel {{2}}? Se quiser, enviamos mais opções ou avançamos com a proposta.",
      exemplos: ["João", "ref. 123"],
    },
    {
      chave: "novo-imovel-perfil",
      nome: "novo_imovel_perfil",
      categoria: "MARKETING",
      corpo: "Olá {{1}}, entrou um {{2}} em {{3}} dentro do que você procura. Quer ver fotos e marcar visita?",
      exemplos: ["João", "T2", "uma das zonas que você escolheu"],
    },
  ],
  tiposDeAgendamento: [
    { chave: "visita", nome: "Visita a imóvel", obs: "um dono por consultor" },
    { chave: "avaliacao-captacao", nome: "Avaliação de imóvel para captação" },
    { chave: "reuniao-proposta", nome: "Reunião de proposta" },
    { chave: "videochamada", nome: "Videochamada com comprador estrangeiro", online: true },
  ],
  produtos: [],
  modeloDeProposta: {
    chave: "proposta",
    nome: "Proposta de compra / aluguel",
    secoes: [
      "Resumo do imóvel (ref., tipologia, área)",
      "Valor pedido e proposta do cliente",
      "Condições de pagamento e prazos",
      "Comissão (se aplicável)",
      "Validade da proposta",
    ],
  },
  metas: [
    { chave: "primeira-resposta", nome: "Tempo até a primeira resposta (contatos de portal)" },
    { chave: "visitas-semana", nome: "Visitas por semana" },
    { chave: "visita-proposta", nome: "Visitas → proposta" },
    { chave: "captacoes-mes", nome: "Captações assinadas no mês" },
    { chave: "comissao-prevista", nome: "Comissão prevista no funil" },
  ],
  followups: [
    { chave: "portal-sem-resposta", nome: "Contato de portal sem resposta", passos: "15 min, 4 h, 1 dia, 3 dias" },
    { chave: "pos-visita", nome: "Depois da visita", passos: '24 h ("o que achou?") e 4 dias' },
    { chave: "perfil-sem-visitas", nome: "Perfil definido sem visitas", passos: "semanal com imóvel novo, até 4 semanas" },
    { chave: "proprietario-sem-assinar", nome: "Proprietário avaliado sem assinar", passos: "3 e 10 dias" },
  ],
  automacoes: [
    { chave: "distribuir-zona", quando: "Contato novo de portal", faz: "distribui para o consultor da zona (Distribuição de atendimento)" },
    { chave: "imovel-vendido", quando: "Imóvel marcado como vendido no catálogo", faz: "tarefa: avisar os interessados com a tag da ref." },
    { chave: "visita-realizada", quando: "Visita realizada", faz: 'tarefa "ligar para o cliente" em 24 h' },
    { chave: "visitas-10d", quando: 'Negócio em "Visitas marcadas" sem atividade há 10 dias', faz: "alerta ao consultor" },
  ],
  equipe: EQUIPE_IMOBILIARIA,
  perguntasDoVix: [
    {
      id: "zonas",
      pergunta: "Em que zonas vocês trabalham?",
      tipo: "texto",
      entra: 'Opções do campo "Zonas de interesse" e a regra de distribuição por zona',
    },
    {
      id: "tipo",
      pergunta: "Vocês trabalham com venda, aluguel ou os dois?",
      tipo: "escolha",
      opcoes: ["Venda e aluguel", "Só venda", "Só aluguel"],
      entra: "Nome do funil de compradores e respostas rápidas que se aplicam",
    },
  ],
  roteiroDeTeste: [
    "Esse apartamento do anúncio ainda está disponível?",
    "Dá para baixar o preço?",
    "Quero marcar uma visita no sábado",
    "Vocês conseguem aprovar meu crédito?",
    "Moro no Brasil, posso comprar mesmo assim?",
  ],
};
