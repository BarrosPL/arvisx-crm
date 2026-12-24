/**
 * Chip de filtro no padrão `.chip` do protótipo.
 *
 * Peça do desenho "Órbita" (2ª passada), promovida de `app/app/ai/_components/visual.tsx`
 * para ser usada por qualquer tela. Cores só pelos tokens (claro e escuro).
 */
import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/**
 * O `.chip` do protótipo (filtro em pílula); ligado = tinta cheia.
 *
 * `contagem` (opcional) põe o número do filtro ao lado do rótulo, como o
 * `.chip__n` do protótipo ("Precisa de você 4"). Ausente, o chip é o de sempre.
 */
export function Chip({
  ligado,
  contagem,
  className,
  children,
  ...resto
}: { ligado: boolean; contagem?: number | null } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={ligado}
      className={cn(
        "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition-colors",
        ligado
          ? "border-text bg-text text-background"
          : "border-border-control bg-card text-text-muted hover:border-text-subtle hover:text-text",
        className,
      )}
      {...resto}
    >
      {children}
      {contagem != null ? (
        <span
          className={cn(
            // Protótipo `.chip__count`: 600 11px/1 mono, 3px 6px.
            "rounded-full px-1.5 py-[3px] text-center font-mono text-[11px] leading-none font-semibold tabular-nums",
            ligado ? "bg-background/20 text-background" : "bg-surface-elevated text-text-muted",
          )}
        >
          {contagem}
        </span>
      ) : null}
    </button>
  );
}
