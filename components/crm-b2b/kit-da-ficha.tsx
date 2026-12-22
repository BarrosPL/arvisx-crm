"use client";

/**
 * Peças do protótipo (`assets/kit.js`) que Empresas, Pessoas, Contatos
 * duplicados e Funil arquivado repetem (rodada de fidelidade):
 *
 * - `VoltarPara`: o `a.btn.btn--ghost.btn--sm` com "‹" acima do título.
 * - `ListaDoKit` / `ItemDaLista`: `K.list` (`.list__item`: ícone 40px em
 *   `surface-2`, título 600, subtítulo 13px, ação à direita, linha embaixo).
 * - `ParesDoKit`: `K.kv` (`dl.dl`: rótulo 12px 600 em ink-3, valor 14px).
 * - `MaisAcoesDoKit`: `K.more` (o "⋯" de 32px com o menu).
 * - `VazioDoKit`: `APP.empty` (a arte da órbita, título e ação).
 * - `dataCurtaDoKit`: "ontem" ou "dd/mm", como a coluna "Atualizado".
 *
 * Cores só pelos tokens (claro e escuro).
 */
import * as React from "react";
import Link from "next/link";

import { IconeDoMenu, type NomeDoIcone } from "@/components/shell/IconeDoMenu";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

/** "‹ Empresas": botão fantasma pequeno (32px, 13px 600) acima do título. */
export function VoltarPara({ href, rotulo }: { href: string; rotulo: string }) {
  return (
    <Link
      href={href}
      className="inline-flex h-8 w-fit items-center gap-2 rounded-sm px-3 text-[13px] font-semibold text-text hover:bg-surface-elevated focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent-500"
    >
      <IconeDoMenu nome="left" className="text-text-muted" />
      {rotulo}
    </Link>
  );
}

export function ListaDoKit({ children, className }: { children: React.ReactNode; className?: string }) {
  return <ul className={cn("m-0 list-none p-0", className)}>{children}</ul>;
}

/** Um `.list__item`. Sem `icone`, o texto encosta na esquerda (como o protótipo). */
export function ItemDaLista({
  icone,
  titulo,
  sub,
  direita,
  ...resto
}: {
  icone?: NomeDoIcone;
  titulo: React.ReactNode;
  sub?: React.ReactNode;
  direita?: React.ReactNode;
} & Omit<React.LiHTMLAttributes<HTMLLIElement>, "title">) {
  return (
    <li {...resto}>
      <div className="flex min-h-14 items-center gap-3 border-b border-border px-4 py-3 leading-[1.5] hover:bg-surface-elevated">
        {icone ? (
          <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-surface-elevated text-text-muted">
            <IconeDoMenu nome={icone} />
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1 text-sm font-semibold [overflow-wrap:anywhere]">
            {titulo}
          </div>
          {sub ? (
            <div className="line-clamp-2 text-[13px] text-text-subtle">{sub}</div>
          ) : null}
        </div>
        {direita}
      </div>
    </li>
  );
}

/** `K.kv`: pares em grade de colunas de 200px no mínimo. */
export function ParesDoKit({ pares }: { pares: Array<[React.ReactNode, React.ReactNode]> }) {
  return (
    <dl className="m-0 grid grid-cols-[repeat(auto-fill,minmax(min(200px,100%),1fr))] gap-x-5 gap-y-2.5 leading-[1.5]">
      {pares.map(([rotulo, valor], i) => (
        <div key={i}>
          <dt className="text-xs font-semibold text-text-subtle">{rotulo}</dt>
          <dd className="mt-0.5 text-sm [overflow-wrap:anywhere]">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

export type ItemDoMais =
  | "-"
  | {
      rotulo: string;
      icone?: React.ReactNode;
      perigo?: boolean;
      desligado?: boolean;
      aoEscolher: () => void;
    };

/** `K.more`: o "⋯" (32px) com o menu à direita. */
export function MaisAcoesDoKit({ rotulo, itens }: { rotulo: string; itens: ItemDoMais[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={rotulo} className="shrink-0 lg:size-8">
          <IconeDoMenu nome="more" className="text-text-muted" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {itens.map((item, i) =>
          item === "-" ? (
            <DropdownMenuSeparator key={i} />
          ) : (
            <DropdownMenuItem
              key={i}
              className={cn("min-h-11 lg:min-h-0", item.perigo && "text-error-fg focus:text-error-fg")}
              disabled={item.desligado}
              onSelect={item.aoEscolher}
            >
              {item.icone}
              {item.rotulo}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** `APP.empty`: a arte da órbita (88px), o título e a ação. */
export function VazioDoKit({
  titulo,
  texto,
  acao,
}: {
  titulo: string;
  texto?: string;
  acao?: React.ReactNode;
}) {
  return (
    <div className="grid justify-items-center gap-3 px-6 py-10 text-center">
      <svg viewBox="0 0 88 88" aria-hidden className="size-[88px]">
        <ellipse
          cx="44"
          cy="46"
          rx="36"
          ry="13"
          fill="none"
          stroke="var(--color-ouro)"
          strokeWidth="1.5"
          transform="rotate(-14 44 46)"
          strokeDasharray="150 30"
        />
        <circle
          cx="44"
          cy="44"
          r="18"
          fill="var(--color-surface-elevated)"
          stroke="var(--color-border-strong)"
        />
        <g
          transform="translate(32 32)"
          stroke="var(--color-text-muted)"
          fill="none"
          strokeWidth="1.6"
          strokeLinecap="round"
        >
          <path d="M5 12l5 5 9-10" />
        </g>
        <circle cx="78" cy="34" r="3" fill="var(--color-ouro)" />
      </svg>
      <h2 className="font-display text-xl font-[650] leading-[1.25]">{titulo}</h2>
      {texto ? <p className="max-w-[40ch] text-text-muted">{texto}</p> : null}
      {acao ? <div className="mt-2 flex flex-wrap justify-center gap-2">{acao}</div> : null}
    </div>
  );
}

/** "ontem" para ontem, "hoje" para hoje, senão "dd/mm" (a coluna "Atualizado" do protótipo). */
export function useDataCurta(): (iso: string) => string {
  const t = useT();
  return React.useCallback(
    (iso: string) => {
      const d = new Date(iso);
      const hoje = new Date();
      const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
      const dif = Math.round((dia(hoje) - dia(d)) / 86_400_000);
      if (dif === 0) return t("hoje");
      if (dif === 1) return t("ontem");
      return d.toLocaleDateString(undefined, { day: "2-digit", month: "2-digit" });
    },
    [t],
  );
}
