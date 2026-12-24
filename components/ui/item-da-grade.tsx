/**
 * `.kitem` e `.kgrid` do protótipo: cartão de item com ícone, etiquetas, metadados e ações, e a grade que os arruma.
 *
 * Peça do desenho "Órbita" (2ª passada), promovida do kit da frente operação
 * (`components/operacao/kit.tsx`) para qualquer tela. Cores só pelos tokens.
 */
import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * `.kitem` do protótipo (`K.item`): ícone num quadrado, título em fonte de
 * título, linha de baixo, etiquetas, rodapé de metadados e ações.
 */
export function ItemDaGrade({
  icone,
  titulo,
  subtitulo,
  etiquetas,
  meta,
  rodape,
  apagado,
  className,
  ...resto
}: {
  icone?: React.ReactNode;
  titulo: React.ReactNode;
  subtitulo?: React.ReactNode;
  etiquetas?: React.ReactNode;
  meta?: React.ReactNode;
  rodape?: React.ReactNode;
  /** `.kitem--off`: item pausado/desligado fica um pouco apagado. */
  apagado?: boolean;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLDivElement>, "title">) {
  return (
    <div
      className={cn(
        "grid content-start gap-3 rounded-md border border-border bg-surface p-4",
        apagado && "opacity-[.72]",
        className,
      )}
      {...resto}
    >
      <div className="flex items-start gap-3">
        {icone ? (
          <span
            className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted [&_svg]:size-5"
            aria-hidden
          >
            {icone}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          {/* Protótipo `.kitem__t`: 650 16px/1.25 na fonte de título. */}
          <div className="font-display text-base leading-[1.25] font-[650] [overflow-wrap:anywhere]">
            {titulo}
          </div>
          {/* Protótipo: `<p class="small muted">` (13px, `ink-3`). */}
          {subtitulo ? <p className="mt-0.5 text-[13px] text-text-subtle">{subtitulo}</p> : null}
        </div>
      </div>
      {etiquetas ? <div className="flex flex-wrap gap-1.5">{etiquetas}</div> : null}
      {meta ? (
        <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 border-t border-border pt-2.5 text-[13px] text-text-muted">
          {meta}
        </div>
      ) : null}
      {rodape ? <div className="flex flex-wrap gap-2">{rodape}</div> : null}
    </div>
  );
}

/** `.kgrid`: grade que preenche com cartões de largura mínima `min` (px). */
export function GradeDeItens({
  min = 260,
  children,
  className,
}: {
  min?: number;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn("grid gap-3", className)}
      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(${min}px, 100%), 1fr))` }}
    >
      {children}
    </div>
  );
}
