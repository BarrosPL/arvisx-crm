import type { Metadata } from "next";

import { ComentariosClient } from "@/components/comentarios/ComentariosClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Comentários" };

/**
 * Comentários — sub-tela "Todos": a lista de sempre, com filtro de rede,
 * conexão e estado. A casca (papel, título e abas) está em `./layout.tsx`.
 */
export default async function ComentariosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const pedido = (await searchParams).canal;
  const canal =
    typeof pedido === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pedido)
      ? pedido
      : null;
  return <ComentariosClient canalInicial={canal} />;
}
