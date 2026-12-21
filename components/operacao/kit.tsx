/**
 * Kit local da frente "operação" (2ª passada do visual Órbita).
 *
 * Variantes LOCAIS dos blocos do protótipo `frontend-novo` que as telas desta
 * frente repetem: cabeçalho da página (`.page__head`), contadores (`.stats`) e
 * cartão com cabeçalho (`.card` + `.card__head`). Ficam aqui, e não em
 * `components/ui/**`, porque os componentes compartilhados pertencem à frente
 * da casca; esta frente só pinta com os tokens que já existem.
 */
import * as React from "react";

import { cn } from "@/lib/utils";

/** `.page__head`: título e subtítulo à esquerda, ações à direita, alinhadas embaixo. */
export function CabecalhoDaTela({
  titulo,
  subtitulo,
  acoes,
  className,
}: {
  titulo: React.ReactNode;
  subtitulo?: React.ReactNode;
  acoes?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-end gap-4", className)}>
      <div className="min-w-0 flex-1 sm:min-w-[240px]">
        <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">
          {titulo}
        </h1>
        {subtitulo ? (
          <p className="mt-1.5 text-sm text-text-muted lg:text-lg">{subtitulo}</p>
        ) : null}
      </div>
      {acoes ? (
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          {acoes}
        </div>
      ) : null}
    </header>
  );
}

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

/** `.card` com `.card__head` (título à esquerda, ação à direita). */
export function CartaoDaTela({
  titulo,
  acao,
  children,
  semRecuo,
  className,
  ...resto
}: {
  titulo?: React.ReactNode;
  acao?: React.ReactNode;
  children: React.ReactNode;
  /** `pad: false` do protótipo: tabela e lista encostam na borda do cartão. */
  semRecuo?: boolean;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLElement>, "title">) {
  return (
    <section
      className={cn("overflow-hidden rounded-md border border-border bg-surface", className)}
      {...resto}
    >
      {titulo || acao ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          {titulo ? (
            <h2 className="font-display text-lg font-semibold leading-tight">{titulo}</h2>
          ) : (
            <span />
          )}
          {acao}
        </div>
      ) : null}
      <div className={semRecuo ? undefined : "p-5"}>{children}</div>
    </section>
  );
}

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
          <div className="font-display text-lg font-semibold leading-tight [overflow-wrap:anywhere]">
            {titulo}
          </div>
          {subtitulo ? <p className="mt-0.5 text-sm text-text-subtle">{subtitulo}</p> : null}
        </div>
      </div>
      {etiquetas ? <div className="flex flex-wrap gap-1.5">{etiquetas}</div> : null}
      {meta ? (
        <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 border-t border-border pt-2.5 text-sm text-text-muted">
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
