/**
 * Chip de filtro no padrão `.chip` do protótipo.
 *
 * Peça do desenho "Órbita" (2ª passada), promovida de `app/app/ai/_components/visual.tsx`
 * para ser usada por qualquer tela. Cores só pelos tokens (claro e escuro).
 */
import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/** O `.chip` do protótipo (filtro em pílula); ligado = tinta cheia. */
export function Chip({
  ligado,
  className,
  ...resto
}: { ligado: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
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
    />
  );
}
