/**
 * Kit local da frente "operação" (2ª passada do visual Órbita).
 *
 * Variantes LOCAIS dos blocos do protótipo `frontend-novo` que as telas desta
 * frente repetem: cabeçalho da página (`.page__head`), contadores (`.stats`) e
 * cartão com cabeçalho (`.card` + `.card__head`).
 *
 * Contadores, CartaoDaTela, ItemDaGrade e GradeDeItens foram promovidos para
 * `components/ui/` (contadores, cartao-da-tela, item-da-grade) pela frente da
 * casca, idênticos; este arquivo só os reexporta para as telas da operação não
 * precisarem mudar o import. Fica aqui só o CabecalhoDaTela, que difere do
 * `CabecalhoDaPagina` de `components/ui` (ações empilhadas no celular, nomes
 * das props) e trocá-lo mudaria o desenho.
 */
import * as React from "react";

import { cn } from "@/lib/utils";
import { MagnifyingGlass } from "@/lib/ui/icons";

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

export { CartaoDaTela } from "@/components/ui/cartao-da-tela";
export { Contadores, type Contador } from "@/components/ui/contadores";
export { GradeDeItens, ItemDaGrade } from "@/components/ui/item-da-grade";

/**
 * `K.card` do protótipo: `.card.card--pad.stack` com o título (`.card__title`,
 * 16px/650 na fonte de título) e a ação na mesma linha, e o subtítulo
 * (`.small.muted`, 8px mais perto do título) logo abaixo. Diferente do
 * `CartaoDaTela` (que tem o `.card__head` com borda), este é o cartão que as
 * telas da operação usam no protótipo.
 */
export function CartaoDoKit({
  titulo,
  subtitulo,
  acao,
  children,
  semRecuo,
  className,
  ...resto
}: {
  titulo?: React.ReactNode;
  subtitulo?: React.ReactNode;
  acao?: React.ReactNode;
  children?: React.ReactNode;
  semRecuo?: boolean;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLElement>, "title">) {
  return (
    <section
      className={cn(
        "grid gap-4 rounded-md border border-border bg-surface",
        semRecuo ? "overflow-hidden" : "p-5",
        className,
      )}
      {...resto}
    >
      {titulo || acao ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {titulo ? (
            <h2 className="font-display text-base font-[650] leading-[1.2]">{titulo}</h2>
          ) : (
            <span />
          )}
          {acao}
        </div>
      ) : null}
      {subtitulo ? <p className="-mt-2 text-[13px] text-text-subtle">{subtitulo}</p> : null}
      {children}
    </section>
  );
}

/** `T(texto, tom, 1)` do protótipo: a bolinha antes do texto da etiqueta. */
export function BolinhaDaEtiqueta() {
  return <span className="size-[7px] shrink-0 rounded-full bg-current" aria-hidden />;
}

/**
 * `K.search` do protótipo (`.search.tb-search`): lupa à esquerda, campo com o
 * fundo `surface-2` e sem borda, até 360px de largura.
 */
export function BuscaDoKit({
  rotulo,
  valor,
  aoMudar,
  className,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("relative w-full max-w-[360px]", className)}>
      <MagnifyingGlass
        size={16}
        aria-hidden
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle"
      />
      <input
        type="search"
        aria-label={rotulo}
        placeholder={rotulo}
        autoComplete="off"
        value={valor}
        onChange={(evento) => aoMudar(evento.target.value)}
        className="h-10 w-full rounded-sm border border-transparent bg-surface-elevated pl-[38px] pr-3 text-sm text-text placeholder:text-text-subtle hover:border-border-strong focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent-500"
      />
    </div>
  );
}
