/**
 * `.dcard` do protótipo dos painéis: título (16px/650 na fonte de título),
 * subtítulo, ferramentas à direita (seletor segmentado, select), corpo e rodapé
 * pequeno. No celular as ferramentas ocupam a linha inteira e o seletor se
 * estica (`.dcard__tools .seg { flex: 1 }`).
 *
 * Primo do `CartaoDoKit` (`components/ui/kit-do-prototipo.tsx`): mesmo título,
 * mas com rodapé, ferramentas que esticam no celular e o recuo do `.dcard`
 * (14px no celular, 16/18px no computador).
 */
import * as React from "react";

import { cn } from "@/lib/utils";

export function CartaoDoPainel({
  titulo,
  subtitulo,
  ferramentas,
  rodape,
  children,
  plano,
  className,
  ...resto
}: {
  titulo?: React.ReactNode;
  subtitulo?: React.ReactNode;
  /** Controles do cartão (ex.: `SeletorSegmentado`). */
  ferramentas?: React.ReactNode;
  /** `.dcard__foot`: nota pequena no fim (ex.: "Mostrando 5 de 23"). */
  rodape?: React.ReactNode;
  children?: React.ReactNode;
  /** `.dcard--flat`: sem fundo, borda nem recuo. */
  plano?: boolean;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLElement>, "title">) {
  return (
    <section
      className={cn(
        "grid min-w-0 content-start gap-3 [&>*]:min-w-0",
        plano ? "" : "rounded-md border border-border bg-surface p-3.5 lg:px-[18px] lg:py-4",
        className,
      )}
      {...resto}
    >
      {titulo || subtitulo || ferramentas ? (
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0">
            {titulo ? (
              <h2 className="font-display text-base leading-tight font-[650]">{titulo}</h2>
            ) : null}
            {subtitulo ? (
              <p className="mt-0.5 text-[13px] leading-[1.4] text-text-subtle">{subtitulo}</p>
            ) : null}
          </div>
          {ferramentas ? (
            <div className="flex w-full flex-wrap items-center gap-1.5 lg:w-auto max-lg:[&>*]:flex-1">
              {ferramentas}
            </div>
          ) : null}
        </div>
      ) : null}
      {children}
      {rodape ? <div className="text-xs leading-[1.45] text-text-subtle">{rodape}</div> : null}
    </section>
  );
}
