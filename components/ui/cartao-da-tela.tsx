/**
 * `.card` com `.card__head` do protótipo: título à esquerda, ação à direita, corpo com ou sem recuo.
 *
 * Peça do desenho "Órbita" (2ª passada), promovida do kit da frente operação
 * (`components/operacao/kit.tsx`) para qualquer tela. Cores só pelos tokens.
 */
import * as React from "react";

import { cn } from "@/lib/utils";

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
