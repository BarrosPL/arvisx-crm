"use client";

/**
 * O "não tem nada aqui" dos painéis: uma linha de texto discreta no lugar do
 * gráfico/ranking, com a altura mínima de um gráfico pequeno para a grade não
 * pular quando o dado chega. Padrão: "Sem dados no período".
 *
 * Vazio é diferente de carregando: para "está vindo", use `EsqueletoDoPainel`.
 */
import * as React from "react";

import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

export function EstadoVazio({
  texto,
  compacto,
  className,
  testId,
}: {
  /** Mensagem já traduzida; sem ela, t("Sem dados no período"). */
  texto?: React.ReactNode;
  /** Sem a altura mínima (dentro de cartão de número, lista curta). */
  compacto?: boolean;
  className?: string;
  testId?: string;
}) {
  const t = useT();
  return (
    <div
      data-estado-vazio
      data-testid={testId}
      className={cn(
        "flex items-center justify-center rounded-sm text-center text-[13px] text-text-subtle",
        compacto ? "py-2" : "min-h-[120px] border border-dashed border-border px-4 py-6",
        className,
      )}
    >
      <p>{texto ?? t("Sem dados no período")}</p>
    </div>
  );
}
