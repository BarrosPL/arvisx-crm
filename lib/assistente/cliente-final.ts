/**
 * A LINHA QUE O VIX NÃO CRUZA: nada cujo efeito chegue ao CLIENTE FINAL.
 *
 * Decisão do dono do produto (21/12/2026, análise "Melhorias do Vix"): o Vix
 * pode criar e configurar qualquer coisa dentro do CRM pela pessoa, sempre por
 * cartão de confirmação. O que ele nunca faz é a ação que chega ao cliente da
 * empresa: mandar mensagem, responder lead ou comentário, marcar, remarcar ou
 * cancelar agendamento, enviar proposta, disparar campanha ou follow-up. Nesses
 * pedidos ele orienta a configurar um agente de IA do plano, que faz esse
 * trabalho pelos canais ligados.
 *
 * Esta é a trava em CÓDIGO (o prompt só ensina o modelo a pedir certo). Dado
 * puro, lido por três lugares: o executor (recusa antes de qualquer efeito), a
 * cerca do catálogo (`tests/unit/assistente-cliente-final.test.ts`) e o turno
 * (a orientação que volta ao modelo junto da recusa).
 *
 * EXCEÇÕES, declaradas pelo nome: LIGAR quem fala com o cliente. O Vix não
 * manda a mensagem; ele liga a CONFIGURAÇÃO (um agente, uma regra automática,
 * a equipe) que depois manda, e quem decide ligar é o dono, no cartão
 * REFORÇADO (nível `sensivel`: a pessoa digita a palavra de confirmação).
 *
 *   - `agente_publicar` (decisão de 21/12/2026);
 *   - `agente_voltar_versao`, `equipe_ativar_para_todos` e `automacao_ligar`
 *     (DECISÃO DO DONO DE 25/12/2026, Fase 1 do Vix, item 5: "o Vix LIGA a
 *     configuração; o agente ou a automação é que manda a mensagem, decidido
 *     pelo dono no cartão reforçado").
 *
 * Mandar mensagem, marcar, remarcar ou cancelar agendamento e enviar proposta
 * ao cliente final CONTINUAM proibidos, sem exceção. Qualquer outra capacidade
 * que alcance o cliente final é recusada, mesmo que alguém a declare no
 * catálogo: a exceção exige o nome nesta lista, o alcance certo E o nível
 * `sensivel`.
 */

/** Ferramentas (pelo nome do MCP) cujo efeito chega ao cliente final. */
export const FERRAMENTAS_QUE_ALCANCAM_O_CLIENTE_FINAL = [
  // mensagem, comentário, material e status
  "crm_send_whatsapp_message",
  "crm_start_conversation_and_send",
  "crm_send_material",
  "crm_publish_whatsapp_status",
  "crm_reply_comment",
  "crm_private_reply_comment",
  // proposta
  "crm_send_proposal",
  // agendamento (o cliente recebe aviso, confirmação ou o próprio horário)
  "crm_book_appointment",
  "crm_find_and_book_appointment",
  "crm_reschedule_appointment",
  "crm_cancel_appointment",
  "crm_confirm_appointment",
  // follow-up e regra automática ligada
  "crm_schedule_followup",
  "crm_enroll_followup_flow",
  "crm_set_automation_rule_active",
  // quem fala com o cliente: devolver a conversa à IA, publicar ou voltar versão de agente
  "crm_resume_ai",
  "crm_resume_ai_attendance",
  "crm_request_human_handoff",
  "crm_publish_ai_agent_version",
  "crm_rollback_ai_agent",
] as const;

/**
 * Rotas de ESCRITA cujo efeito chega ao cliente final. Regex sobre o caminho
 * (com o `[id]` já trocado por qualquer segmento). Leitura (GET) nunca casa.
 */
export const ROTAS_QUE_ALCANCAM_O_CLIENTE_FINAL: readonly RegExp[] = [
  /^\/api\/v1\/messages(\/|$)/,
  /^\/api\/v1\/conversations\/[^/]+\/(messages|reactivate-bot|ia-com-dono)(\/|$)/,
  /^\/api\/v1\/conversations\/open-with-contact(\/|$)/,
  /^\/api\/v1\/agenda\/agendamentos(\/|$)/,
  /^\/api\/v1\/proposals\/[^/]+\/send(\/|$)/,
  /^\/api\/v1\/campaigns(\/|$)/,
  /^\/api\/v1\/cadencias\/[^/]+\/inscricoes(\/|$)/,
  /^\/api\/v1\/ai\/followups\/enrollments(\/|$)/,
  /^\/api\/v1\/ai\/followup-flows\/[^/]+\/publish(\/|$)/,
  /^\/api\/v1\/automation-rules\/runs\/[^/]+\/(disparar|resend)(\/|$)/,
  /^\/api\/v1\/social-comments(\/|$)/,
  /^\/api\/v1\/ai\/cases\/[^/]+\/reply(\/|$)/,
  /^\/api\/v1\/ai\/agents\/[^/]+\/(publish|rollback)(\/|$)/,
];

/** O que a capacidade liberada LIGA: um agente de IA ou uma regra automática. */
export type AlcanceNoClienteFinal = "liga_agente" | "liga_automacao";

/**
 * As exceções, só com cartão reforçado, e o alcance que cada uma TEM de
 * declarar. O nome da capacidade é a chave; declarar `alcanceNoClienteFinal`
 * em outra não libera. As três últimas entraram por DECISÃO DO DONO DE
 * 25/12/2026 (antes só `agente_publicar` passava).
 */
export const ALCANCE_DAS_LIBERADAS = {
  agente_publicar: "liga_agente",
  agente_voltar_versao: "liga_agente",
  equipe_ativar_para_todos: "liga_agente",
  automacao_ligar: "liga_automacao",
} as const satisfies Record<string, AlcanceNoClienteFinal>;

export const LIBERADAS_COM_CARTAO_REFORCADO = Object.keys(ALCANCE_DAS_LIBERADAS) as readonly (keyof typeof ALCANCE_DAS_LIBERADAS)[];

/** O mínimo de uma capacidade que a régua precisa ver. */
export interface AlvoDaRegua {
  nome: string;
  nivel: string;
  rotaDaTela: { caminho: string; metodo: string } | null;
  origem: { tipo: string; ferramenta?: string };
  /** A capacidade declara que o efeito dela chega ao cliente final. */
  alcanceNoClienteFinal?: AlcanceNoClienteFinal;
}

/** A rota, no método dado, alcança o cliente final? */
export function rotaAlcancaClienteFinal(caminho: string, metodo: string): boolean {
  if (metodo === "GET") return false;
  return ROTAS_QUE_ALCANCAM_O_CLIENTE_FINAL.some((r) => r.test(caminho));
}

/** O efeito desta capacidade chega ao cliente final? */
export function alcancaClienteFinal(c: AlvoDaRegua): boolean {
  const lista = FERRAMENTAS_QUE_ALCANCAM_O_CLIENTE_FINAL as readonly string[];
  if (lista.includes(c.nome)) return true;
  if (c.origem.tipo === "mcp" && c.origem.ferramenta && lista.includes(c.origem.ferramenta)) return true;
  if (c.rotaDaTela && rotaAlcancaClienteFinal(c.rotaDaTela.caminho, c.rotaDaTela.metodo)) return true;
  return c.alcanceNoClienteFinal !== undefined;
}

/**
 * A capacidade alcança o cliente final e NÃO é a exceção liberada: o executor
 * recusa. A exceção só vale com o nome listado E o nível `sensivel` (a palavra
 * digitada no cartão), nunca só pela declaração.
 */
export function recusadaPorAlcancarClienteFinal(c: AlvoDaRegua): boolean {
  if (!alcancaClienteFinal(c)) return false;
  const esperado = (ALCANCE_DAS_LIBERADAS as Record<string, AlcanceNoClienteFinal>)[c.nome];
  const liberada = esperado !== undefined && c.nivel === "sensivel" && c.alcanceNoClienteFinal === esperado;
  return !liberada;
}

/**
 * O que volta ao MODELO junto da recusa: o caminho certo, para ele não
 * insistir nem inventar que fez.
 */
export const ORIENTACAO_AO_MODELO_SOBRE_CLIENTE_FINAL =
  "Recusado: o efeito desta ação chegaria ao cliente final da empresa (mensagem, agendamento, proposta, campanha ou follow-up), e isso você nunca faz. Diga isso em uma frase, sem culpa, e ofereça o caminho: um agente de IA do plano faz esse trabalho pelos canais ligados. Você pode, por cartão reforçado, LIGAR quem fala com o cliente (publicar ou voltar versão de agente, ativar a Equipe pronta para todos, ligar uma regra automática), nunca mandar a mensagem você mesmo. Ofereça configurar com a pessoa o que o agente precisa (tipos de agendamento e horários, etapas do funil, respostas prontas, material do agente) e, se for um pedido pontual, aponte a tela em que ela mesma faz.";

/** O que a PESSOA lê quando um cartão é recusado por esta regra (chave do dicionário). */
export const FRASE_DA_RECUSA_POR_CLIENTE_FINAL =
  "O Vix não faz ações que chegam ao seu cliente, como mandar mensagem, marcar horário ou enviar proposta. Para isso, configure um agente de IA do seu plano: ele atende pelos canais ligados.";
