import { notFound } from "next/navigation";

import { CabecalhoDaSubTela } from "@/components/settings/CabecalhoDaSubTela";
import { InstalarModelo } from "@/components/modelos-prontos/InstalarModelo";
import { ehRamo } from "@/lib/pacotes-de-ramo";
import { guardaDosModelos } from "../../_guarda";

export const dynamic = "force-dynamic";
export const metadata = { title: "Modelos prontos" };

export default async function InstalarModeloPage({ params }: { params: Promise<{ ramo: string }> }) {
  const { user } = await guardaDosModelos();
  const { ramo } = await params;
  if (!ehRamo(ramo)) notFound();
  return (
    <>
      <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6">
        <CabecalhoDaSubTela idioma={user.idioma} />
      </div>
      <InstalarModelo ramo={ramo} />
    </>
  );
}
