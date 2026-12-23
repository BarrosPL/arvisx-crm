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
export const PASSOS_DA_IMPLANTACAO = [
  // Modelos prontos (protótipo "Vix › Implantação", 22/12/2026): o primeiro passo
  // oferece começar com o funcionamento do segmento já configurado. Com ele, a
  // equipe de IA e o funil "vêm no modelo". Fica feito quando um modelo está
  // instalado, ou quando a pessoa já montou agente e funil pelo outro caminho.
  "pacote",
  "agente",
  // O funil e o "ver atender" voltaram em 08/12/2026 (Etapa 2 do onboarding): o
  // wizard tinha os dois, e a implantação do Vix os tinha perdido. Medido em
  // produção no mesmo dia: o passo de ver o agente responder nunca tinha sido
  // feito por ninguém (10 pulos, 0 testes), e o funil foi montado 1 vez em 14.
  "funil",
  "canal",
  "agente_publicado",
  "primeira_resposta",
  "contatos",
  "conhecimento",
  "equipe",
] as const;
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
  pacote: "Usar um modelo pronto (funis, campos, respostas e a Equipe de IA já configurados para o tipo de negócio)",
  canal: "Conectar um canal de atendimento (WhatsApp, Instagram etc.)",
  agente: "Criar o primeiro agente de IA",
  funil: "Montar o funil de vendas (as etapas por onde o cliente passa, do primeiro contato à venda)",
  agente_publicado: "Publicar o agente para ele começar a atender",
  primeira_resposta: "Ver o agente atender: uma mensagem de verdade respondida pela IA no WhatsApp",
  conhecimento: "Dar conhecimento ao agente (o que ele precisa saber sobre a empresa)",
  contatos: "Ter contatos no CRM (importados ou vindos das conversas)",
  equipe: "Convidar a equipe",
};

/** A versão curta, para a lista do painel. */
export const ROTULO_CURTO_DO_PASSO: Record<PassoDaImplantacao, string> = {
  pacote: "Usar um modelo pronto",
  canal: "Conectar o WhatsApp ou outro canal",
  agente: "Criar o primeiro agente",
  funil: "Montar o funil",
  agente_publicado: "Publicar o agente",
  primeira_resposta: "Ver o agente atender",
  conhecimento: "Dar conhecimento ao agente",
  contatos: "Ter contatos no CRM",
  equipe: "Convidar a equipe",
};
