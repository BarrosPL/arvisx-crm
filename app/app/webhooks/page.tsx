import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Endereço antigo. A tela mora na área Automações do protótipo:
 * `?aba=automacoes` vai para `/app/automacoes`; o resto para
 * `/app/automacoes/webhooks`, levando a aba pedida.
 */
export default async function WebhooksAntigoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const aba = (await searchParams).aba;
  if (aba === "automacoes") redirect("/app/automacoes");
  redirect(typeof aba === "string" ? `/app/automacoes/webhooks?aba=${encodeURIComponent(aba)}` : "/app/automacoes/webhooks");
}
