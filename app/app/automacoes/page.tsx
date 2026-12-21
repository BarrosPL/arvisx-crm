import type { Metadata } from "next";

import { PaginaDosWebhooks } from "@/app/app/webhooks/_components/PaginaDosWebhooks";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Automações" };

/** Protótipo `#/automacoes`: a tela dos Webhooks aberta na aba Automações. */
export default async function AutomacoesPage() {
  return <PaginaDosWebhooks aba="automacoes" />;
}
