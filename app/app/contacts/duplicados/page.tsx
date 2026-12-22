import type { Metadata } from "next";
import { ContatosDuplicados } from "@/components/contacts/ContatosDuplicados";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contatos duplicados" };

/**
 * Contatos duplicados (`#/contatos/duplicados` do protótipo): página própria,
 * aberta pelo botão "Duplicados (N)" de Contatos.
 */
export default function ContatosDuplicadosPage() {
  return <ContatosDuplicados />;
}
