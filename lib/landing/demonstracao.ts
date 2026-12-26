/**
 * Conteúdo das duas demonstrações da landing aprovada pelo dono em 26/12/2026
 * (protótipo em arvisx-estrategia-comercial/landing-v2, `hero_nova.py` e
 * `montar.py`): a conversa animada do iPhone na hero e a seção
 * "Veja o Arvisx CRM funcionando no seu setor". Texto em português; a página
 * traduz com `t()` antes de passar aos componentes (`components/landing/`).
 */

export type TipoDaMensagem = "lead" | "ia" | "prop";

export interface MensagemDaCena {
  tipo: TipoDaMensagem;
  /** Na proposta (`prop`), o título; o valor vai em `valor`. */
  texto: string;
  valor?: string;
  /** A etapa do cartão do funil que acende quando a mensagem aparece. */
  etapa?: string;
}

export interface CenaDoHero {
  rotulo: string;
  cartao: { titulo: string; negocio: string; valor: string };
  etapas: readonly string[];
  /** "⚡ Primeira resposta em <b>4 s</b>": o trecho em negrito fica em `destaque`. */
  rodape: { antes: string; destaque: string; depois: string };
  toast: { titulo: string; texto: string };
  mensagens: readonly MensagemDaCena[];
  /** A etapa que acende quando a cena termina (só a do suporte: "Equipe avisada"). */
  etapaFinal?: string;
}

export const CENAS_DO_HERO: readonly CenaDoHero[] = [
  {
    rotulo: "Venda",
    cartao: { titulo: "Funil · Tratamentos", negocio: "Marina · Botox completo", valor: "280 €" },
    etapas: ["Novo contato", "Em conversa", "Proposta enviada", "Reunião marcada"],
    rodape: { antes: "⚡ Primeira resposta em ", destaque: "4 s", depois: "" },
    toast: { titulo: "Reunião marcada na agenda", texto: "Sua equipe só entra para fechar." },
    mensagens: [
      { tipo: "lead", texto: "Oi! Vi o anúncio do botox. Quanto custa?" },
      { tipo: "ia", texto: "Olá, Marina! O botox completo fica em 280 €. É a primeira vez que você faz?", etapa: "Em conversa" },
      { tipo: "lead", texto: "Sim, primeira vez. Dói?" },
      { tipo: "ia", texto: "É bem tranquilo e leva uns 20 minutos. Te mando a proposta com o valor e as condições." },
      { tipo: "prop", texto: "Proposta · Botox completo", valor: "280 €", etapa: "Proposta enviada" },
      { tipo: "lead", texto: "Perfeito. Tem horário essa semana?" },
      { tipo: "ia", texto: "Tenho terça às 10h ou quinta às 16h. Qual fica melhor?" },
      { tipo: "lead", texto: "Terça às 10h!" },
      { tipo: "ia", texto: "Marcado ✅ Terça, 10h, com a Dra. Inês. Até lá!", etapa: "Reunião marcada" },
    ],
  },
  {
    rotulo: "Suporte",
    cartao: { titulo: "Atendimento · Pós-venda", negocio: "Joana · Retorno do peeling", valor: "Peeling facial" },
    etapas: ["Dúvida recebida", "Respondida pela IA", "Retorno remarcado", "Equipe avisada"],
    rodape: { antes: "⚡ Resolvido em ", destaque: "1 min", depois: ", sem parar a equipe" },
    toast: { titulo: "Agenda atualizada e equipe avisada", texto: "Ninguém precisou parar o que estava fazendo." },
    mensagens: [
      { tipo: "lead", texto: "Oi! Fiz o peeling semana passada. É normal a pele descascar?", etapa: "Dúvida recebida" },
      {
        tipo: "ia",
        texto: "Olá, Joana! É normal, sim, entre o 3º e o 7º dia. Use o hidratante indicado e evite o sol.",
        etapa: "Respondida pela IA",
      },
      { tipo: "lead", texto: "Ah, que bom. Consigo remarcar meu retorno de quinta?" },
      { tipo: "ia", texto: "Claro! Tenho sexta às 11h ou sábado às 10h." },
      { tipo: "lead", texto: "Sexta às 11h." },
      { tipo: "ia", texto: "Remarcado ✅ Sexta, 11h. Avisei a Dra. Inês.", etapa: "Retorno remarcado" },
    ],
    etapaFinal: "Equipe avisada",
  },
];

/** Os textos fixos do iPhone da hero. */
export const TEXTOS_DO_FONE = {
  rotulo: "Exemplo: a IA vende e dá suporte no WhatsApp",
  contato: "Clínica Aurora",
  iniciais: "CA",
  online: "online",
  agente: "IA · Sofia",
  propostaEnviada: "Enviada pela IA · ver proposta",
  mensagem: "Mensagem",
} as const;

/** A faixa de prova embaixo da hero. */
export const PROVA_DO_HERO = [
  { numero: "84%", texto: "dos contatos atendidos sem ninguém da equipe" },
  { numero: "53 s", texto: "para responder, de dia, de noite e no fim de semana" },
  { numero: "60", texto: "reuniões marcadas pela IA em 11 semanas" },
] as const;

/** "Do primeiro olá à reunião de fechamento" (#operacao-real). */
export const JORNADA_DA_IA = [
  { titulo: "Responde na hora", texto: "Em menos de um minuto, a qualquer hora. Nenhum contato esfria esperando." },
  { titulo: "Entende e qualifica", texto: "Pergunta o que o cliente precisa, ouve áudios e lê documentos." },
  {
    titulo: "Envia a proposta",
    texto: "Com os preços da sua tabela: 222 clientes receberam proposta sem ninguém montar à mão.",
  },
  { titulo: "Marca a reunião de fechamento", texto: "Direto na agenda da sua equipe, no horário livre." },
] as const;

/** "Veja o Arvisx CRM funcionando no seu setor": os setores e os seis passos (fotos em public/img/landing/setor). */
export const NICHOS_DO_SETOR = [
  { chave: "estetica", nome: "Clínica de estética" },
  { chave: "imobiliaria", nome: "Imobiliária" },
  { chave: "advocacia", nome: "Advocacia" },
] as const;

export const TELAS_DO_SETOR = [
  {
    chave: "01-conversas",
    titulo: "A IA atende",
    texto: "Responde na hora e faz as perguntas certas para entender o que o cliente precisa.",
  },
  {
    chave: "02-passagem-equipe",
    titulo: "Passa para a equipe",
    texto: "Dúvida fora do que ela sabe? Não inventa: chama a pessoa certa e explica o caso.",
  },
  { chave: "03-funil", titulo: "Funil organizado", texto: "Cada cliente na etapa certa, com o valor do negócio à vista." },
  { chave: "04-proposta", titulo: "Proposta pronta", texto: "A IA monta a proposta com os preços da sua tabela." },
  { chave: "05-agenda", titulo: "Agenda cheia", texto: "As reuniões e visitas marcadas pela IA, na agenda da equipe." },
  { chave: "06-painel", titulo: "Resultados do mês", texto: "Vendas, conversas e metas num painel só." },
] as const;
