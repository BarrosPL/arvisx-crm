/**
 * OS PASSOS DA IMPLANTAÇÃO, sem nenhuma dependência de servidor.
 *
 * Mora à parte de `implantacao.ts` (que lê o banco) para o painel do Vix, que roda no
 * navegador, poder usar os mesmos nomes sem puxar o cliente do Supabase junto.
 */
export const PASSOS_DA_IMPLANTACAO = ["canal", "agente", "agente_publicado", "conhecimento", "contatos", "equipe"] as const;
export type PassoDaImplantacao = (typeof PASSOS_DA_IMPLANTACAO)[number];

export type SituacaoDoPasso = "feito" | "pendente" | "desconhecido";

/** O nome que a PESSOA vê, nunca o de tabela. O prompt usa este texto. */
export const ROTULO_DO_PASSO: Record<PassoDaImplantacao, string> = {
  canal: "Conectar um canal de atendimento (WhatsApp, Instagram etc.)",
  agente: "Criar o primeiro agente de IA",
  agente_publicado: "Publicar o agente para ele começar a atender",
  conhecimento: "Dar conhecimento ao agente (o que ele precisa saber sobre a empresa)",
  contatos: "Ter contatos no CRM (importados ou vindos das conversas)",
  equipe: "Convidar a equipe",
};

/** A versão curta, para a lista do painel. */
export const ROTULO_CURTO_DO_PASSO: Record<PassoDaImplantacao, string> = {
  canal: "Conectar o WhatsApp ou outro canal",
  agente: "Criar o primeiro agente",
  agente_publicado: "Publicar o agente",
  conhecimento: "Dar conhecimento ao agente",
  contatos: "Ter contatos no CRM",
  equipe: "Convidar a equipe",
};
