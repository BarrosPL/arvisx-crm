"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * A FOLHA DE BAIXO das telas do CRM no celular (protótipo `mobile-novo`,
 * `.sheet`): sobe da borda de baixo, cantos de 24px em cima, a alça, o título
 * de 19px e o corpo que rola até 92% da altura. Por baixo é o `Sheet` do kit
 * (Radix Dialog: foco preso, Esc fecha, leitor de tela ouve o título), só com
 * o desenho da folha do protótipo.
 *
 * `rodape` é a fileira fixa embaixo (ex.: "Limpar filtros" + "Aplicar").
 */
export function Folha({
  aberta,
  aoMudar,
  titulo,
  descricao,
  children,
  rodape,
  alta = false,
  testid,
}: {
  aberta: boolean;
  aoMudar: (aberta: boolean) => void;
  titulo: ReactNode;
  descricao?: ReactNode;
  children: ReactNode;
  rodape?: ReactNode;
  /** Folha alta (formulário comprido): ocupa até 92% da altura desde o início. */
  alta?: boolean;
  testid?: string;
}) {
  return (
    <Sheet open={aberta} onOpenChange={aoMudar}>
      <SheetContent
        side="bottom"
        data-testid={testid}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "flex max-h-[92dvh] flex-col gap-0 rounded-t-[24px] border-0 p-0 pb-[env(safe-area-inset-bottom)]",
          alta && "h-[92dvh]",
        )}
      >
        <span
          aria-hidden
          className="mx-auto mt-2 mb-1 h-[5px] w-10 shrink-0 rounded-full bg-border-strong"
        />
        <div className="flex items-center gap-2 pt-1.5 pr-12 pb-2 pl-5">
          <SheetTitle className="min-w-0 flex-1 truncate font-display text-[19px] leading-tight font-semibold">
            {titulo}
          </SheetTitle>
        </div>
        {descricao ? (
          <SheetDescription className="px-5 pb-2 text-sm text-text-muted">
            {descricao}
          </SheetDescription>
        ) : (
          <SheetDescription className="sr-only">{titulo}</SheetDescription>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">{children}</div>
        {rodape && (
          <div className="flex gap-2 border-t border-border px-4 pt-3 pb-3 [&>*]:min-w-0 [&>*]:flex-1">
            {rodape}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Título de grupo dentro da folha (`.sheet__group`: mono, maiúsculas). */
export function GrupoDaFolha({ children }: { children: ReactNode }) {
  return (
    <div className="px-3 pt-2 pb-1 font-mono text-[11.5px] leading-none font-semibold tracking-[.04em] text-text-subtle uppercase">
      {children}
    </div>
  );
}

/**
 * Uma opção da folha (`.opt`: 56px, ícone à esquerda, texto e linha menor).
 * `role="menuitem"` por padrão: a folha de ações é o menu do celular, e quem
 * procura "o item do menu" (leitor de tela, e2e) acha o mesmo papel do menu
 * do computador.
 */
export function OpcaoDaFolha({
  icone,
  rotulo,
  detalhe,
  perigo = false,
  atual = false,
  desabilitada = false,
  aoTocar,
  href,
  role = "menuitem",
  ariaLabel,
  testid,
}: {
  icone?: ReactNode;
  rotulo: ReactNode;
  detalhe?: ReactNode;
  perigo?: boolean;
  atual?: boolean;
  desabilitada?: boolean;
  aoTocar?: () => void;
  href?: string;
  role?: string;
  ariaLabel?: string;
  testid?: string;
}) {
  const classe = cn(
    "flex min-h-14 w-full items-center gap-3.5 rounded-[12px] px-3 text-left text-base text-text no-underline active:bg-surface-elevated disabled:cursor-default",
    perigo && "text-error-fg",
  );
  const conteudo = (
    <>
      {icone && (
        <span
          aria-hidden
          className={cn(
            "grid shrink-0 place-items-center [&>svg]:size-5",
            perigo ? "text-error-fg" : atual ? "text-accent" : "text-text-muted",
          )}
        >
          {icone}
        </span>
      )}
      <span className="grid min-w-0 flex-1">
        <span className="truncate">{rotulo}</span>
        {detalhe && <small className="text-[13px] leading-snug text-text-subtle">{detalhe}</small>}
      </span>
    </>
  );
  if (href) {
    return (
      <Link href={href} role={role} aria-label={ariaLabel} data-testid={testid} className={classe}>
        {conteudo}
      </Link>
    );
  }
  return (
    <button
      type="button"
      role={role}
      aria-label={ariaLabel}
      aria-current={atual ? "step" : undefined}
      disabled={desabilitada || atual}
      data-testid={testid}
      onClick={aoTocar}
      className={classe}
    >
      {conteudo}
    </button>
  );
}
