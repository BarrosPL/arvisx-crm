/**
 * Peças visuais da área de IA no desenho "Órbita" (2ª passada).
 *
 * Variantes LOCAIS do protótipo (`.notice`, `.chip`, `.page__title`): os
 * componentes compartilhados (`components/ui/**`) são da frente da casca, e
 * estas peças só existem para as telas de `app/app/ai/**` seguirem o protótipo
 * sem mexer neles. Cores só pelos tokens (claro e escuro).
 */
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { CheckCircle, Info, Sparkle, Warning } from "@/lib/ui/icons";

type TipoDoAviso = "info" | "warning" | "danger" | "success" | "gold";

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
} & Omit<React.HTMLAttributes<HTMLDivElement>, "title">) {
  const { Icone, cor } = ICONE[tipo];
  return (
    <div
      className={cn("flex items-start gap-3 rounded-md border px-3.5 py-3 text-sm", FUNDO[tipo], className)}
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

/** O `.chip` do protótipo (filtro em pílula); ligado = tinta cheia. */
export function Chip({
  ligado,
  className,
  ...resto
}: { ligado: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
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

/** Cabeçalho de página do protótipo (`.page__title` + `.page__sub` + ações à direita). */
export function CabecalhoDaPagina({
  titulo,
  sub,
  acoes,
  antes,
  depois,
}: {
  titulo: ReactNode;
  sub?: ReactNode;
  acoes?: ReactNode;
  /** O "‹ Voltar" acima do título. */
  antes?: ReactNode;
  /** A linha logo abaixo (etiquetas de estado). */
  depois?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3">
      {antes}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-[240px] flex-1">
          <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">{titulo}</h1>
          {sub ? <p className="mt-1.5 text-sm text-muted-foreground lg:text-lg">{sub}</p> : null}
        </div>
        {acoes ? <div className="flex flex-wrap items-center gap-2">{acoes}</div> : null}
      </div>
      {depois}
    </header>
  );
}

/** Iniciais para o avatar do agente (nome real do cadastro, nada inventado). */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0]!.slice(0, 2);
  return (partes[0]![0]! + partes[1]![0]!).toUpperCase();
}
