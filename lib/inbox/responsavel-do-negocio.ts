/**
 * O RESPONSÁVEL DO NEGÓCIO NA CONVERSA — quem ACOMPANHA o cliente, sem atender
 * (migration 9846).
 *
 * ─── O defeito ──────────────────────────────────────────────────────────────
 *
 * Em pós-venda com agente de IA (nativo ou externo, por webhook e API), a
 * conversa fica SEM atendente de propósito: atribuí-la grava
 * `assignee_kind = 'user'`, e dono humano é veto da IA (`conversa_de_humano`,
 * `lib/ai/elegibilidade/ia-com-dono.ts`) — além do silêncio durável do
 * "Assumir". O cliente, porém, tem dono: o responsável do NEGÓCIO aberto, o
 * mesmo do card no funil. A conversa aparecia "sem responsável", fora de
 * "Minhas" e, em `own`/`own_and_sector`, invisível para o próprio dono.
 *
 * ─── A régua ────────────────────────────────────────────────────────────────
 *
 * O responsável é DERIVADO (campo calculado `responsaveis_do_negocio`), nunca
 * gravado na conversa: nada aqui toca `assigned_to_user_id`, `assignee_kind`,
 * `status` nem `bot_silenced_until`. Ele só vale para a conversa SEM atendente —
 * havendo atendente, a conversa é de quem atende, e o dono do negócio não a
 * puxa para "Minhas" por cima de um colega. A mesma regra mora em três lugares,
 * que precisam concordar: a policy `conversations_select` (quem LÊ), o
 * `fn_inbox_contagens` (o crachá de Minhas) e o filtro abaixo (a lista).
 */

/** O nome do campo calculado, como o PostgREST o expõe. */
export const CAMPO_RESPONSAVEIS_DO_NEGOCIO = "responsaveis_do_negocio";

/**
 * O termo do `or=` de "Minhas" para a conversa sem atendente do cliente cujo
 * negócio aberto é meu. Compõe com os outros termos (`assigned_to_user_id.eq.X`,
 * participações) dentro do MESMO `or(...)`.
 *
 * `cs.{id}` = o array contém o id. O id vem do ator autenticado (nunca do
 * corpo), e é um uuid: não carrega vírgula nem parêntese que quebrem a
 * gramática do `or=`.
 */
export function minhaPeloNegocio(usuarioId: string): string {
  return `and(assigned_to_user_id.is.null,${CAMPO_RESPONSAVEIS_DO_NEGOCIO}.cs.{${usuarioId}})`;
}

/**
 * Quem a linha do Inbox mostra como responsável do negócio — ou `null`.
 *
 * Só quando a conversa NÃO tem atendente: com atendente, o selo é o dele (é
 * quem responde). O primeiro da lista é o do negócio mexido por último.
 */
export function responsavelDoNegocioAExibir(c: {
  assigned_to_user_id: string | null;
  responsaveis_do_negocio?: string[] | null;
}): string | null {
  if (c.assigned_to_user_id) return null;
  const lista = Array.isArray(c.responsaveis_do_negocio) ? c.responsaveis_do_negocio : [];
  const primeiro = lista.find((id) => typeof id === "string" && id.length > 0);
  return primeiro ?? null;
}
