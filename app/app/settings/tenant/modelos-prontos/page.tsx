import { CabecalhoDaSubTela } from "@/components/settings/CabecalhoDaSubTela";
import { ListaDeModelos } from "@/components/modelos-prontos/ListaDeModelos";
import { guardaDosModelos } from "./_guarda";

export const dynamic = "force-dynamic";
export const metadata = { title: "Modelos prontos" };

export default async function ModelosProntosPage() {
  const { user } = await guardaDosModelos();
  return (
    <>
      <div className="mx-auto w-full max-w-5xl px-4 pt-6 sm:px-6">
        <CabecalhoDaSubTela idioma={user.idioma} />
      </div>
      <ListaDeModelos />
    </>
  );
}
