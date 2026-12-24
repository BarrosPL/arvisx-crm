import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * As peças das telas de entrada (login, cadastro, senha, 2 etapas, convite,
 * organização, bloqueios), na direção D · Simples aprovada pelo Lucas em
 * 22/12/2026 — protótipo em `docs/arvisx/prototipo/entrada` (assets/d.css):
 *
 *   logo em cima → cartão discreto no centro → links pequenos abaixo → rodapé mínimo.
 *
 * Sem diretiva: servem ao servidor (as páginas) e ao cliente (o passo do plano do
 * cadastro, `EscolhaDoPlano`), porque são só marcação. A casca com o fundo e o
 * rodapé é `CascaDaEntrada`; o logo, `LogoDaEntrada`.
 */

/** O cartão: 420 px no padrão, 1000 px no passo dos planos. */
export function CartaoDeEntrada({
  largo = false,
  className,
  children,
  ...resto
}: {
  largo?: boolean;
  className?: string;
  children: ReactNode;
} & Omit<React.HTMLAttributes<HTMLDivElement>, "className" | "children">) {
  return (
    <div
      {...resto}
      data-entrada="cartao"
      className={cn(
        "relative grid w-full min-w-0 gap-6 rounded-[12px] border border-border bg-surface px-5 py-6 text-text shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:px-9 sm:pt-9 sm:pb-8 dark:shadow-none",
        largo ? "max-w-[1000px]" : "max-w-[420px]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Título (e o que vier abaixo dele: subtítulo, nome da empresa). */
export function CabecalhoDaEntrada({
  titulo,
  antes,
  children,
}: {
  titulo: ReactNode;
  antes?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="grid gap-2">
      {antes}
      <h1 className="font-display text-[22px] leading-[1.12] font-semibold tracking-[-0.015em] sm:text-2xl">
        {titulo}
      </h1>
      {children}
    </div>
  );
}

/** Linha de texto sob o título. */
export function SubtituloDaEntrada({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/** O corpo do cartão: campos, avisos e botões, a 16 px um do outro. */
export function CorpoDaEntrada({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 gap-4">{children}</div>;
}

/** Os links pequenos ABAIXO do cartão ("Esqueci minha senha", "Já tem conta? Entrar"). */
export function LinksDaEntrada({ children }: { children: ReactNode }) {
  return (
    <nav
      data-entrada="links"
      className="grid justify-items-center gap-1.5 text-center text-[13px] text-muted-foreground"
    >
      {children}
    </nav>
  );
}

/** Classe do link sublinhado das telas de entrada; `forte` é o "Entrar" de "Já tem conta? Entrar". */
export function classeDoLinkDaEntrada(forte = false): string {
  return cn(
    "underline underline-offset-4 hover:text-text",
    forte ? "font-medium text-text" : "text-muted-foreground",
  );
}
