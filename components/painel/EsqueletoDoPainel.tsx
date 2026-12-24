"use client";

/**
 * Esqueleto de carregamento dos painéis, nas formas que se repetem: a faixa de
 * números, um gráfico e um ranking. Monta sobre o `Skeleton` do app
 * (`components/ui/skeleton.tsx`, a faixa que atravessa e passa no contraste) —
 * não há esqueleto novo aqui, só o desenho de cada bloco.
 */
import * as React from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

export function EsqueletoDoPainel({
  forma,
  quantidade,
  className,
  testId,
}: {
  /** `numeros`: a faixa de cartões; `grafico`: um gráfico; `ranking`: linhas de barra. */
  forma: "numeros" | "grafico" | "ranking";
  /** Cartões (padrão 4) ou linhas do ranking (padrão 5). */
  quantidade?: number;
  className?: string;
  testId?: string;
}) {
  const t = useT();
  const rotulo = <span className="sr-only">{t("Carregando…")}</span>;
  if (forma === "numeros") {
    const n = quantidade ?? 4;
    return (
      <div
        role="status"
        aria-busy
        data-testid={testId}
        className={cn(
          "grid grid-cols-2 gap-2.5 lg:gap-3",
          n >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3",
          className,
        )}
      >
        {rotulo}
        {Array.from({ length: n }, (_, i) => (
          <div
            key={i}
            className="grid gap-2 rounded-md border border-border bg-surface p-3 lg:px-4 lg:py-3.5"
          >
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-7 w-24" />
          </div>
        ))}
      </div>
    );
  }
  if (forma === "ranking") {
    const n = quantidade ?? 5;
    return (
      <div role="status" aria-busy data-testid={testId} className={cn("grid gap-3", className)}>
        {rotulo}
        {Array.from({ length: n }, (_, i) => (
          <div key={i} className="grid gap-1.5">
            <div className="flex justify-between gap-3">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-3 w-12" />
            </div>
            <Skeleton className="h-2" style={{ width: `${90 - i * 14}%` }} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div role="status" aria-busy data-testid={testId} className={cn("grid gap-2", className)}>
      {rotulo}
      <Skeleton className="h-[180px] w-full lg:h-[220px]" />
    </div>
  );
}
