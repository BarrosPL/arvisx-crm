import { notFound } from "next/navigation";

import { ehRamo } from "@/lib/pacotes-de-ramo";
import { InstalarNoPasso } from "./_client";

export const dynamic = "force-dynamic";

/**
 * O instalador dentro do passo "Qual é o seu negócio?". Enquanto o onboarding
 * não termina, o layout de `/app` manda tudo para cá; por isso o instalador
 * dos Modelos prontos é desenhado aqui mesmo, e ao terminar o passo é marcado.
 */
export default async function InstalarNoPassoPage({ params }: { params: Promise<{ ramo: string }> }) {
  const { ramo } = await params;
  if (!ehRamo(ramo)) notFound();
  return <InstalarNoPasso ramo={ramo} />;
}
