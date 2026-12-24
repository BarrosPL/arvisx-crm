/**
 * `.legend` do protótipo: quadradinho (ou traço, para linha) da cor + rótulo
 * e, opcional, o valor em negrito. O texto fica nas cores de texto; só a marca
 * carrega a cor da série (regra da skill dataviz).
 */
import * as React from "react";

import { cn } from "@/lib/utils";

export type ItemDaLegenda = {
  rotulo: React.ReactNode;
  cor: string;
  valor?: React.ReactNode;
  /** Traço em vez de quadrado (séries de linha). */
  linha?: boolean;
};

export function Legenda({
  itens,
  className,
}: {
  itens: readonly ItemDaLegenda[];
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-wrap gap-x-3.5 gap-y-1.5 text-xs text-text-muted", className)}>
      {itens.map((item, i) => (
        <li key={i} className="inline-flex min-w-0 items-center gap-1.5">
          <i
            aria-hidden
            className={cn(
              "shrink-0",
              item.linha ? "h-0.5 w-3.5 rounded-[2px]" : "size-2.5 rounded-[3px]",
            )}
            style={{ background: item.cor }}
          />
          <span className="min-w-0">{item.rotulo}</span>
          {item.valor != null ? (
            <b className="font-bold text-text tabular-nums">{item.valor}</b>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
