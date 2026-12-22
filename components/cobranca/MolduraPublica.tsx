/**
 * A moldura das telas fora do app (`.pub` do protótipo, `box()` em public.js):
 * barra no topo com o logotipo e o botão de tema, e a caixa centrada com o
 * título (`.login__title`, 28px) e o conteúdo em coluna (gap de 16px).
 *
 * Usada pela conta suspensa (`#/conta-suspensa`) e pela contratação
 * (`#/cobranca/contratar`). A marca de revendedor não assina pela tela: com
 * ela, o topo mostra só o nome.
 */
import type { ReactNode } from "react";

import { LogotipoDoProduto } from "@/components/branding/MarcaDoProduto";
import { cn } from "@/lib/utils";

import { BotaoDoTema } from "./BotaoDoTema";

export function MolduraPublica({
  titulo,
  sub,
  marca,
  ehDoProduto,
  larga = false,
  rotuloDoTema,
  children,
}: {
  titulo: ReactNode;
  sub?: ReactNode;
  marca: string;
  ehDoProduto: boolean;
  larga?: boolean;
  rotuloDoTema: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-background">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3.5">
        {ehDoProduto ? (
          <LogotipoDoProduto nome={marca} className="h-[22px] w-auto" />
        ) : (
          <span className="font-display text-base font-semibold">{marca}</span>
        )}
        <BotaoDoTema rotulo={rotuloDoTema} />
      </header>
      <main id="main" className="grid place-items-center px-4 py-6">
        <div className={cn("grid w-full gap-4 [&>*]:min-w-0", larga ? "max-w-[880px]" : "max-w-[440px]")}>
          <div>
            <h1 className="font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.025em]">{titulo}</h1>
            {sub ? <div className="mt-1.5 text-text-muted">{sub}</div> : null}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
