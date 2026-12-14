/**
 * A UNIDADE DA FRANQUIA para o agente de comentários (decisão P15 do dono,
 * 12/12/2026: "a resposta a comentário conta na franquia de conversas do plano").
 *
 * A franquia de conversas conta "contato distinto atendido por um agente"
 * (`docs/arvisx/IA-POR-PLANO.md`), e comentário não tem contato. A unidade
 * definida aqui:
 *
 *   **um comentário com resposta EXECUTADA pelo agente conta UMA conversa**
 *   — pública, privada ou as duas, no mesmo comentário, contam uma vez só.
 *
 * O que NÃO conta:
 *   - a decisão sugerida (`aguardando`) — nada saiu ainda;
 *   - a decisão descartada, vencida ou invalidada;
 *   - ocultar, passar para a equipe, criar contato e `sem_acao` — não são
 *     resposta a ninguém;
 *   - o pré-filtro (emoji, marcação, própria conta), que nem chama modelo.
 *
 * A resposta simulada (conexão em "Registrando") também não conta: nada saiu.
 *
 * ONDE CONTA: no ponto em que a resposta é executada — a aprovação da fila
 * (PR 5) e o "Responder sozinho" (PR 6) chamam `contaNaFranquia` com as ações
 * que DE FATO saíram. Esta entrega (PR 3, só sugerir) não executa nada, então
 * não conta nada: a função existe para que o ponto de contagem nasça com a
 * régua escrita, e não reinventada em cada chamador.
 */
import type { AcaoDoAgenteDeComentarios } from "../vocabulario";

/** As ações que são resposta a alguém. */
export const ACOES_QUE_CONTAM_NA_FRANQUIA: readonly AcaoDoAgenteDeComentarios[] = [
  "responder_publico",
  "chamar_no_privado",
];

/**
 * Este comentário conta uma conversa na franquia? `executadas` são as ações que
 * SAÍRAM de verdade (não simuladas) para este comentário, somando as execuções.
 */
export function contaNaFranquia(executadas: readonly AcaoDoAgenteDeComentarios[], simulada: boolean): boolean {
  if (simulada) return false;
  return executadas.some((a) => ACOES_QUE_CONTAM_NA_FRANQUIA.includes(a));
}
