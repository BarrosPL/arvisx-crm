import type { Metadata } from "next";

import { FilaDeSugestoes } from "@/components/comentarios/FilaDeSugestoes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Comentários com a equipe" };

/**
 * Comentários — sub-tela "Com a equipe": os comentários que o agente passou para
 * a equipe (aprovados com "Passar para a equipe"), com o motivo. A casca
 * (papel, título e abas) está em `../layout.tsx`.
 */
export default function ComentariosComAEquipePage() {
  return <FilaDeSugestoes modo="equipe" />;
}
