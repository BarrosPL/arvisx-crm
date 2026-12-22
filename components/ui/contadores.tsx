/**
 * `.stats` do protótipo: os números do topo da tela (2 colunas no celular, até 4 na tela larga).
 *
 * Peça do desenho "Órbita" (2ª passada), promovida do kit da frente operação
 * (`components/operacao/kit.tsx`) para qualquer tela. Cores só pelos tokens.
 */
import * as React from "react";

import { cn } from "@/lib/utils";

export type Contador = {
  rotulo: React.ReactNode;
  valor: React.ReactNode;
  /** Linha pequena embaixo do número (o `stat__delta` do protótipo). */
  nota?: React.ReactNode;
  tom?: "alta" | "baixa";
  testId?: string;
};

/** `.stats`: 2 colunas no celular, até 4 na tela larga. */
export function Contadores({
  itens,
  className,
  rotulo,
}: {
  itens: Contador[];
  className?: string;
  rotulo?: string;
}) {
  return (
    <div
      aria-label={rotulo}
      className={cn("grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4", className)}
    >
      {itens.map((item, indice) => (
        <div
          key={indice}
          data-testid={item.testId}
          className="grid gap-1 rounded-md border border-border bg-surface px-4 py-3.5"
        >
          <span className="text-xs font-medium text-text-subtle">{item.rotulo}</span>
          <b className="font-display text-2xl font-semibold leading-[1.05] tracking-tight tabular-nums lg:text-3xl">
            {item.valor}
          </b>
          {item.nota ? (
            <em
              className={cn(
                "text-xs not-italic",
                item.tom === "alta"
                  ? "text-success-fg"
                  : item.tom === "baixa"
                    ? "text-error-fg"
                    : "text-text-subtle",
              )}
            >
              {item.nota}
            </em>
          ) : null}
        </div>
      ))}
    </div>
  );
}
