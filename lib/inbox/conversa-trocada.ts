/**
 * O envio saiu por OUTRA conversa — e a tela precisa ir atrás dele.
 *
 * Responder numa conversa de número excluído leva a mensagem à conversa do
 * mesmo contato no número vivo (`POST /api/v1/messages`). A resposta do envio
 * traz o `conversation_id` de onde a mensagem ficou; quando ele é outro, o
 * hook de envio avisa por este evento, e o Inbox abre a conversa nova.
 *
 * Evento de janela, e não callback, porque o envio sai de vários lugares
 * (texto, anexo, áudio, contato, resposta rápida) e todos passam pelo mesmo
 * hook: um ponto só avisa, um ponto só escuta.
 */
export const EVENTO_CONVERSA_TROCADA = "deskcomm:conversa-trocada";

export interface ConversaTrocada {
  /** A conversa em que a pessoa escreveu. */
  de: string;
  /** A conversa em que a mensagem ficou. */
  para: string;
}

export function avisarConversaTrocada(troca: ConversaTrocada): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<ConversaTrocada>(EVENTO_CONVERSA_TROCADA, { detail: troca }));
}
