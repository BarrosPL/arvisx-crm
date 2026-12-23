"use client";
import Link from "next/link";
import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { IconeDoMenu, type NomeDoIcone } from "@/components/shell/IconeDoMenu";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useT } from "@/hooks/i18n/useT";
import { useTelaLarga } from "@/lib/ui/tela-larga";
import { cn } from "@/lib/utils";

import { CLASSE_DO_BOTAO_DO_TOPO } from "./AcoesDoTopo";

/** O `id` do lugar, no cabeçalho do celular (`TopBar`), onde a barra da sub-tela entra. */
export const ALVO_DA_BARRA_DA_SUBTELA = "barra-da-subtela";

/**
 * A BARRA DA SUB-TELA NO CELULAR — o `.bar.bar--fixed` do protótipo
 * `mobile-novo` (`MX.page`): voltar à esquerda, o título no meio e o "…" com
 * as ações secundárias à direita (ou um vão do mesmo tamanho, para o título
 * ficar no centro).
 *
 * Ela entra NO LUGAR do cabeçalho da casca (portal para dentro do `TopBar`;
 * a regra em `app/globals.css` esconde o título grande, a busca e o Vix e
 * troca o fundo pelo branco com fio embaixo). Mesma altura (56px), então
 * `--altura-do-topo` continua valendo para quem cola embaixo dela.
 *
 * Só abaixo de `lg`. No computador nada é desenhado.
 *
 * Quem usa: `CabecalhoDaPagina` com `voltar`. As ações do "…" chegam prontas
 * (`menu`), de preferência como `ItemDoMenuDaSubtela`.
 */
export function BarraDaSubtela({
  voltar,
  titulo,
  menu,
  tituloDoMenu,
}: {
  voltar: { href: string; rotulo?: string };
  titulo: ReactNode;
  menu?: ReactNode;
  tituloDoMenu?: string;
}) {
  const t = useT();
  const telaLarga = useTelaLarga();
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (telaLarga !== false) return setAlvo(null);
    setAlvo(document.getElementById(ALVO_DA_BARRA_DA_SUBTELA));
  }, [telaLarga]);
  if (!alvo) return null;
  return createPortal(
    <>
      <Link
        href={voltar.href}
        aria-label={voltar.rotulo ?? t("Voltar")}
        className={cn(CLASSE_DO_BOTAO_DO_TOPO, "h-11 w-11 before:hidden")}
        data-testid="voltar-da-subtela"
      >
        <IconeDoMenu nome="left" className="size-[22px]" />
      </Link>
      <div
        aria-hidden
        className="min-w-0 flex-1 truncate text-center text-[17px] font-[650] text-text"
        data-testid="titulo-da-subtela"
      >
        {titulo}
      </div>
      {menu ? (
        <Sheet>
          <SheetTrigger asChild>
            <button
              type="button"
              aria-label={t("Mais ações")}
              className={cn(CLASSE_DO_BOTAO_DO_TOPO, "h-11 w-11 before:hidden")}
              data-testid="mais-acoes-da-subtela"
            >
              <IconeDoMenu nome="more" className="size-[22px]" />
            </button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="gap-1 px-2 pt-7 pb-[max(16px,env(safe-area-inset-bottom,0px))]"
          >
            <SheetTitle className="px-3 pb-2 text-[19px]">
              {tituloDoMenu ?? t("Mais ações")}
            </SheetTitle>
            <div className="flex flex-col">{menu}</div>
          </SheetContent>
        </Sheet>
      ) : (
        <span aria-hidden className="w-11 shrink-0" />
      )}
    </>,
    alvo,
  );
}

const CLASSE_DO_ITEM =
  "flex min-h-14 w-full items-center gap-3 rounded-[12px] px-3 text-left text-base text-text no-underline active:bg-surface-elevated [&>svg:first-child]:text-text-muted";

/**
 * Uma linha do "…" da sub-tela (`.opt` do protótipo): ícone, rótulo, e fecha
 * a folha ao tocar. Com `href` é link; sem, botão (`onClick`).
 */
export function ItemDoMenuDaSubtela({
  icone,
  perigo = false,
  href,
  children,
  className,
  ...resto
}: {
  icone?: NomeDoIcone;
  perigo?: boolean;
  href?: string;
  children: ReactNode;
  className?: string;
} & Omit<ComponentProps<"button">, "children" | "className">) {
  const classe = cn(
    CLASSE_DO_ITEM,
    perigo && "text-error [&>svg:first-child]:text-error",
    className,
  );
  const conteudo = (
    <>
      {icone ? <IconeDoMenu nome={icone} className="size-[22px] shrink-0" /> : null}
      <span className="min-w-0 flex-1">{children}</span>
    </>
  );
  return (
    <SheetClose asChild>
      {href ? (
        <Link href={href} className={classe}>
          {conteudo}
        </Link>
      ) : (
        <button type="button" className={classe} {...resto}>
          {conteudo}
        </button>
      )}
    </SheetClose>
  );
}
