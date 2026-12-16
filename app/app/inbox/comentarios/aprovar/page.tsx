import type { Metadata } from "next";

import { FilaDeSugestoes } from "@/components/comentarios/FilaDeSugestoes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Comentários para aprovar" };

/**
 * Comentários — sub-tela "Para aprovar": as sugestões do agente de comentários
 * esperando uma pessoa (gerente ou administrador, P5), da mais antiga. A casca
 * (papel, título e abas) está em `../layout.tsx`.
 */
export default function ComentariosParaAprovarPage() {
  return <FilaDeSugestoes modo="aprovar" />;
}
