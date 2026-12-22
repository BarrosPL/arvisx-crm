import { requireAuth } from "@/lib/auth/server";
import { ConnectNuvemshopClient } from "./_client";
import { traduzir } from "@/lib/i18n/dicionario";

export const dynamic = "force-dynamic";

export default async function ConnectNuvemshopPage() {
  const user = await requireAuth();
  const idioma = user.idioma;

  return (
    <div className="grid gap-4 [&>*]:min-w-0">
      <header>
        <h2 className="font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.025em]">{traduzir("Conectar Nuvemshop", idioma)}</h2>
        <p className="mt-1.5 text-text-muted">
          {traduzir("Importe pedidos, clientes e produtos da sua loja Nuvemshop.", idioma)}
        </p>
      </header>
      <ConnectNuvemshopClient />
    </div>
  );
}
