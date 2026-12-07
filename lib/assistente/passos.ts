/**
 * OS PASSOS DA IMPLANTAÇÃO, sem nenhuma dependência de servidor.
 *
 * Mora à parte de `implantacao.ts` (que lê o banco) para o painel do Vix, que roda no
 * navegador, poder usar os mesmos nomes sem puxar o cliente do Supabase junto.
 */
/**
 * A ORDEM em que o Vix conduz, e a única ordem do produto: a lista do painel, o
 * "próximo" e a fala do Vix saem todos daqui. A equipe de IA vem antes do canal
 * (ela é montada pela conversa e ensaiada sem WhatsApp; conectar o número fica
 * para depois). Até 07/12/2026 a lista do painel marcava o canal como próximo e
 * a fala puxava a equipe: dois "próximos" na mesma tela.
 */
export const PASSOS_DA_IMPLANTACAO = ["agente", "canal", "agente_publicado", "contatos", "conhecimento", "equipe"] as const;
export type PassoDaImplantacao = (typeof PASSOS_DA_IMPLANTACAO)[number];

/**
 * Passos que ajudam mas não seguram o "pronto". Quem trabalha sozinho nunca tem
 * uma segunda pessoa na equipe, e a Equipe pronta já leva o que o dono escreveu
 * (pagamento, perguntas frequentes) no texto dos agentes, sem material à parte.
 * Antes disso a implantação de quem trabalha sozinho nunca terminava, e o Vix
 * ficava para sempre no papel de implantador.
 *
 * "Ter contatos" também não segura (07/12/2026): não é algo que a pessoa FAZ. Quem
 * acabou de conectar o WhatsApp e ainda não recebeu mensagem ficava com a
 * implantação aberta esperando um cliente escrever.
 */
export const PASSOS_OPCIONAIS: readonly PassoDaImplantacao[] = ["contatos", "conhecimento", "equipe"];

export function passoEhOpcional(passo: PassoDaImplantacao): boolean {
  return PASSOS_OPCIONAIS.includes(passo);
}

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
