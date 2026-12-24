"use client";

/**
 * `details.tview` do protótipo: "Ver em tabela", fechado por padrão, com os
 * mesmos números do gráfico em texto — é o equivalente acessível de todo
 * gráfico do kit (e a relief exigida pela série 5, abaixo de 3:1 no claro).
 *
 * Tabela pequena (período × séries). Para a LISTA de registros da tela
 * (vendas, campanhas…), continue com a tabela da própria tela e o padrão
 * `TABELA_LISTA_NO_CELULAR` (`components/area/lista-no-celular`).
 */
import * as React from "react";

import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

export function VerEmTabela({
  colunas,
  linhas,
  rotulo,
  legenda,
  className,
  testId,
}: {
  /** Cabeçalhos; da 2ª em diante ficam à direita (números). */
  colunas: readonly React.ReactNode[];
  linhas: readonly (readonly React.ReactNode[])[];
  /** Texto do botão; sem ele, t("Ver em tabela"). */
  rotulo?: React.ReactNode;
  /** `<caption>` só para leitor de tela (ex.: o título do gráfico). */
  legenda?: string;
  className?: string;
  testId?: string;
}) {
  const t = useT();
  return (
    <details data-testid={testId} className={cn("group text-[13px]", className)}>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-xs font-semibold text-text-subtle lg:min-h-0 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="group-open:hidden">
          ▸
        </span>
        <span aria-hidden className="hidden group-open:inline">
          ▾
        </span>
        <span>{rotulo ?? t("Ver em tabela")}</span>
      </summary>
      <div className="mt-2 max-w-full overflow-x-auto rounded-md border border-border">
        <table className="w-full border-collapse">
          {legenda ? <caption className="sr-only">{legenda}</caption> : null}
          <thead>
            <tr>
              {colunas.map((c, i) => (
                <th
                  key={i}
                  scope="col"
                  className={cn(
                    "border-b border-border px-3 py-2 text-xs font-semibold whitespace-nowrap text-text-subtle",
                    i === 0 ? "text-left" : "text-right",
                  )}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha, r) => (
              <tr key={r} className="border-b border-border last:border-b-0">
                {linha.map((celula, i) =>
                  i === 0 ? (
                    <th key={i} scope="row" className="px-3 py-2 text-left font-normal">
                      {celula}
                    </th>
                  ) : (
                    <td key={i} className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                      {celula}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
