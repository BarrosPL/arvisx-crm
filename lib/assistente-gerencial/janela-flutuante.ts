/**
 * ArvisX: a JANELA FLUTUANTE do Assistente gerencial do upstream fica DESLIGADA.
 *
 * Decisão do Lucas (26/12/2026): o ArvisX tem UM assistente na tela, o Vix. A
 * janela global do operador que veio do DeskcommCRM (1.146+) não aparece como
 * segundo botão ao lado dele; o código fica no repositório e as capacidades
 * dela (consultar a Inbox, editar fluxo e automação por conversa) serão
 * absorvidas pelo Vix em tarefa separada. Os editores de follow-up e de
 * automação continuam com o chat próprio (`ChatDoEditor`), que não passa por aqui.
 *
 * Para ligar de novo numa instalação, só por variável: `ASSISTENTE_GERENCIAL_JANELA=on`.
 */
export function janelaFlutuanteDoAssistenteLigada(): boolean {
  return process.env.ASSISTENTE_GERENCIAL_JANELA === "on";
}
