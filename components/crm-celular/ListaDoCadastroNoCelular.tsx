"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { SegmentoDosContatos } from "@/components/crm-celular/SegmentoDosContatos";
import { BotaoFlutuante } from "@/components/shell/BotaoFlutuante";
import { IconeDoMenu, type NomeDoIcone } from "@/components/shell/IconeDoMenu";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";

export interface ItemDoCadastro {
  id: string;
  href: string;
  titulo: ReactNode;
  /** A linha de baixo do nome (razão social, e-mail). */
  linha?: ReactNode;
  /** A última linha, pequena (cidade, situação, "Atualizado …"). */
  rodape?: ReactNode;
}

/**
 * A LISTA DE EMPRESAS E DE PESSOAS NO CELULAR (protótipo `mobile-novo`,
 * `#/empresas` e `#/pessoas`): título e subtítulo (o título vai para o
 * cabeçalho da casca), o segmentado Contatos/Empresas/Pessoas, a busca, um
 * cartão por registro (que leva à ficha) e o botão flutuante de criar. O que
 * cada tela busca, mostra e cria continua com ela.
 */
export function ListaDoCadastroNoCelular({
  titulo,
  sub,
  atual,
  rotuloDaBusca,
  busca,
  aoBuscar,
  carregando,
  vazio,
  itens,
  icone,
  rotuloDoNovo,
  aoNovo,
}: {
  titulo: string;
  sub: string;
  atual: "empresas" | "pessoas";
  rotuloDaBusca: string;
  busca: string;
  aoBuscar: (v: string) => void;
  carregando: boolean;
  vazio: ReactNode;
  itens: ItemDoCadastro[];
  icone?: NomeDoIcone;
  rotuloDoNovo: string;
  aoNovo: () => void;
}) {
  const t = useT();
  return (
    <div className="flex flex-col gap-3.5" data-testid={`${atual}-no-celular`}>
      <header className="-mt-1">
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        <p className="text-[14px] text-text-muted">{sub}</p>
      </header>
      <SegmentoDosContatos atual={atual} />
      <label className="flex h-12 items-center gap-2.5 rounded-[12px] bg-surface-elevated px-3.5 text-text-subtle">
        <IconeDoMenu nome="search" />
        <input
          type="search"
          value={busca}
          onChange={(e) => aoBuscar(e.target.value)}
          placeholder={rotuloDaBusca}
          aria-label={rotuloDaBusca}
          className="min-w-0 flex-1 bg-transparent text-base text-text outline-hidden placeholder:text-text-subtle"
        />
      </label>
      {carregando ? (
        <div className="flex flex-col gap-2.5" aria-label={t("Carregando…")}>
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[92px] w-full rounded-[16px]" />
          ))}
        </div>
      ) : itens.length === 0 ? (
        vazio
      ) : (
        <ul className="flex flex-col gap-2.5">
          {itens.map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                className="flex items-start gap-3.5 rounded-[16px] border border-border bg-surface p-3.5 text-text no-underline active:bg-surface-elevated"
              >
                {icone && (
                  <span
                    aria-hidden
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-surface-elevated text-text-muted"
                  >
                    <IconeDoMenu nome={icone} />
                  </span>
                )}
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="text-[16.5px] leading-snug font-semibold wrap-anywhere">
                    {item.titulo}
                  </span>
                  {item.linha && (
                    <span className="truncate text-[14px] text-text-muted">{item.linha}</span>
                  )}
                  {item.rodape && (
                    <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13.5px] text-text-muted">
                      {item.rodape}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <BotaoFlutuante rotulo={rotuloDoNovo} onClick={aoNovo} />
    </div>
  );
}
