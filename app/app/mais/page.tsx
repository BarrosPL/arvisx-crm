import type { Metadata } from "next";

import { TelaMais } from "@/components/shell/TelaMais";

export const metadata: Metadata = { title: "Mais" };

/**
 * "Mais" do celular (protótipo `#/mais`): a conta, o Vix, todos os grupos do
 * menu e as ações da conta, numa página com endereço próprio — a quinta aba da
 * barra de baixo leva para cá.
 */
export default function MaisPage() {
  return <TelaMais />;
}
