import { redirect } from "next/navigation";

/**
 * ENDEREÇO ANTIGO. O catálogo financeiro (contas, formas de pagamento, plano de
 * contas, comissão e recorrências) mudou de lugar na fase 1 do Módulo
 * Financeiro (decisão do Lucas em 30/12/2026): agora é Financeiro › Ajustes,
 * cada lista com endereço próprio. Quem chega por link salvo, pela busca ou
 * pelo curso cai na primeira lista, Contas — nada some, só muda de lugar.
 */
export default function Page() {
  redirect("/app/financeiro/ajustes/contas");
}
