import type { Metadata } from "next";

import { PaginaDosWebhooks } from "@/app/app/webhooks/_components/PaginaDosWebhooks";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Webhooks" };

/** Protótipo `#/automacoes/webhooks`: a tela dos Webhooks (aba por `?aba=`). */
export default async function WebhooksDaAreaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const pedida = (await searchParams).aba;
  return <PaginaDosWebhooks aba={typeof pedida === "string" ? pedida : undefined} />;
}
