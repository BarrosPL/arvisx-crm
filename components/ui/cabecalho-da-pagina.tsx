/**
 * Cabeçalho de página no padrão `.page__title` + `.page__sub` do protótipo.
 *
 * Peça do desenho "Órbita" (2ª passada), promovida de `app/app/ai/_components/visual.tsx`
 * para ser usada por qualquer tela. Cores só pelos tokens (claro e escuro).
 */
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Cabeçalho de página do protótipo (`.page__title` + `.page__sub` + ações à direita). */
export function CabecalhoDaPagina({
  titulo,
  sub,
  acoes,
  antes,
  depois,
  className,
}: {
  titulo: ReactNode;
  sub?: ReactNode;
  acoes?: ReactNode;
  /** O "‹ Voltar" acima do título. */
  antes?: ReactNode;
  /** A linha logo abaixo (etiquetas de estado). */
  depois?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-3", className)}>
      {antes}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-[240px] flex-1">
          <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">{titulo}</h1>
          {sub ? <p className="mt-1.5 text-sm text-muted-foreground lg:text-base">{sub}</p> : null}
        </div>
        {acoes ? <div className="flex flex-wrap items-center gap-2">{acoes}</div> : null}
      </div>
      {depois}
    </header>
  );
}
