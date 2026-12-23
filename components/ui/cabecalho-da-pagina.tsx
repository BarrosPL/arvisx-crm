/**
 * Cabeçalho de página no padrão `.page__title` + `.page__sub` do protótipo.
 *
 * Peça do desenho "Órbita" (2ª passada), promovida de `app/app/ai/_components/visual.tsx`
 * para ser usada por qualquer tela. Cores só pelos tokens (claro e escuro).
 */
import type { ReactNode } from "react";

import { BarraDaSubtela } from "@/components/shell/BarraDaSubtela";
import { cn } from "@/lib/utils";

/** Cabeçalho de página do protótipo (`.page__title` + `.page__sub` + ações à direita). */
export function CabecalhoDaPagina({
  titulo,
  sub,
  acoes,
  antes,
  depois,
  voltar,
  menuDoCelular,
  className,
}: {
  titulo: ReactNode;
  sub?: ReactNode;
  acoes?: ReactNode;
  /** O "‹ Voltar" acima do título. */
  antes?: ReactNode;
  /** A linha logo abaixo (etiquetas de estado). */
  depois?: ReactNode;
  /**
   * SUB-TELA NO CELULAR (protótipo `mobile-novo`, `MX.page`): com `voltar`, abaixo
   * de `lg` o cabeçalho da casca vira a barra da sub-tela: voltar à esquerda, o
   * título no meio e o "…" (`menuDoCelular`) à direita. O `antes` e o título
   * grande saem da vista no celular (o título continua sendo o `h1` da página,
   * para leitor de tela). No computador nada muda.
   */
  voltar?: { href: string; rotulo?: string };
  /**
   * As ações secundárias do "…" da barra (use `ItemDoMenuDaSubtela`). Quem
   * mora aqui deve sair de `acoes` no celular (`max-lg:hidden` na própria
   * ação), para não aparecer duas vezes.
   */
  menuDoCelular?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-3", className)}>
      {voltar ? <BarraDaSubtela voltar={voltar} titulo={titulo} menu={menuDoCelular} /> : null}
      {voltar && antes ? <div className="max-lg:hidden">{antes}</div> : antes}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-[240px] flex-1">
          <h1
            className={cn(
              "text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]",
              voltar && "max-lg:sr-only",
            )}
          >
            {titulo}
          </h1>
          {sub ? (
            <p
              className={cn(
                "mt-1.5 text-sm text-muted-foreground lg:text-base",
                voltar && "max-lg:mt-0 max-lg:text-text-muted",
              )}
            >
              {sub}
            </p>
          ) : null}
        </div>
        {acoes ? <div className="flex flex-wrap items-center gap-2">{acoes}</div> : null}
      </div>
      {depois}
    </header>
  );
}
