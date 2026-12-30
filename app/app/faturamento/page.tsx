import { redirect } from "next/navigation";

/**
 * ENDEREÇO ANTIGO. O Faturamento virou o Módulo Financeiro (fase 1, telas
 * aprovadas pelo Lucas em 30/12/2026): os números do período estão em
 * Financeiro › Relatórios, e os lançamentos em A receber e A pagar.
 *
 * Sem filtro, vai para A receber (decisão do Lucas). Com filtro (`situacao`,
 * `contact_id`, `crm_lead_id` — os links do bloco "Financeiro" da ficha e os
 * salvos), também, e a query vai junto: o link continua mostrando o que
 * mostrava.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [chave, valor] of Object.entries(await searchParams)) {
    for (const v of Array.isArray(valor) ? valor : valor === undefined ? [] : [valor]) params.append(chave, v);
  }
  const qs = params.toString();
  redirect(`/app/financeiro/a-receber${qs ? `?${qs}` : ""}`);
}
