/**
 * HÁ UM WHATSAPP NO AR PARA A PROPOSTA SAIR?
 *
 * A proposta sai como PDF pelo WhatsApp, na conversa do cliente
 * (`lib/propostas/enviar-proposta.ts`). Sem nenhum número conectado, quem
 * clicava em "Enviar ao cliente" só descobria depois: a mensagem ficava na
 * fila ou falhava. O editor usa esta resposta para avisar ANTES do clique.
 *
 * Recebe a lista crua de `GET /api/v1/channel-sessions`. Devolve `null` quando
 * a resposta não é uma lista (leitura falhou ou ainda não chegou): sem saber,
 * a tela não afirma nada — "nenhum número conectado" dito por engano é o
 * convite a parear de novo um número que está no ar.
 *
 * Conectado = `status === "WORKING"` e não pausado pelo operador
 * (`metadata.disabled`), a mesma régua do envio e das campanhas.
 */
export function temWhatsAppConectado(canais: unknown): boolean | null {
  if (!Array.isArray(canais)) return null;
  return canais.some((c) => {
    if (!c || typeof c !== "object") return false;
    const canal = c as { status?: unknown; metadata?: unknown };
    const meta = canal.metadata && typeof canal.metadata === "object" ? (canal.metadata as Record<string, unknown>) : null;
    return canal.status === "WORKING" && meta?.disabled !== true;
  });
}
