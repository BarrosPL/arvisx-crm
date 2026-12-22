import { formatCents } from "@/lib/money";

/** O campo dos modais de Honorários: controle de 40px como o `.field` do protótipo. */
export const CLASSE_DO_CONTROLE =
  "h-10 w-full rounded-sm border border-border-control bg-surface px-3 text-sm text-text outline-hidden focus:border-accent";

/** "R$ 6.000" como o protótipo: os centavos só aparecem quando existem. */
export function valorSemCentavosZerados(cents: number, moeda: string): string {
  const texto = formatCents(cents, moeda);
  return cents % 100 === 0 ? texto.replace(/[.,]00(?=\D*$)/, "") : texto;
}

