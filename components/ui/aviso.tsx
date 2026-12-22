/**
 * Aviso no padrão `.notice` do protótipo: ícone, título, texto e ações embaixo.
 *
 * Peça do desenho "Órbita" (2ª passada), promovida de `app/app/ai/_components/visual.tsx`
 * para ser usada por qualquer tela. Cores só pelos tokens (claro e escuro).
 */
import type { HTMLAttributes, ReactNode } from "react";

import { CheckCircle, Info, Sparkle, Warning } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

export type TipoDoAviso = "info" | "warning" | "danger" | "success" | "gold";

/** `.notice--*` do protótipo: fundo `--c-*-soft` opaco e borda do tom a 25–30%. */
const FUNDO: Record<TipoDoAviso, string> = {
  info: "border-info/25 bg-info-bg",
  warning: "border-warning/30 bg-warning-bg",
  danger: "border-error/30 bg-error-bg",
  success: "border-success/30 bg-success-bg",
  gold: "border-ouro-linha bg-ouro-fundo",
};

const ICONE: Record<TipoDoAviso, { Icone: typeof Info; cor: string }> = {
  info: { Icone: Info, cor: "text-info-fg" },
  warning: { Icone: Warning, cor: "text-warning-fg" },
  danger: { Icone: Warning, cor: "text-error-fg" },
  success: { Icone: CheckCircle, cor: "text-success-fg" },
  gold: { Icone: Sparkle, cor: "text-ouro-texto" },
};

/** O `.notice` do protótipo: ícone, título em negrito, texto e ações embaixo. */
export function Aviso({
  tipo = "info",
  titulo,
  children,
  acoes,
  className,
  ...resto
}: {
  tipo?: TipoDoAviso;
  titulo?: ReactNode;
  children?: ReactNode;
  acoes?: ReactNode;
  className?: string;
} & Omit<HTMLAttributes<HTMLDivElement>, "title">) {
  const { Icone, cor } = ICONE[tipo];
  return (
    <div
      className={cn("flex items-start gap-3 rounded-md border px-3.5 py-3 text-[13px]", FUNDO[tipo], className)}
      {...resto}
    >
      <Icone size={18} aria-hidden className={cn("mt-px shrink-0", cor)} />
      <div className="min-w-0 flex-1">
        {titulo ? <div className="font-semibold">{titulo}</div> : null}
        {children}
        {acoes ? <div className="mt-2 flex flex-wrap gap-2">{acoes}</div> : null}
      </div>
    </div>
  );
}
