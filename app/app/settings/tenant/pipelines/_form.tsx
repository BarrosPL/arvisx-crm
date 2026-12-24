"use client";
import type { HTMLAttributes, ReactNode } from "react";

import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

/**
 * O PEDAÇO DE FORMULÁRIO DO PROTÓTIPO (`K.field`, `.form-sec`, `.card__foot`).
 *
 * Protótipo `#/funil/configurar/etapas` (22/12): a tela das etapas virou a do
 * `cfgEtapas` + `CFG_EXTRA.etapas` — a lista curta das colunas com os dias, o
 * Ganho/Perdido no fim, e embaixo o cartão «Etapas deste funil» com a «Etapa
 * selecionada». As peças abaixo são as do `kit.js`, medidas no `ds.css`/`app.css`:
 * rótulo 600 13px, dica 13px `ink-3`, seção com 20px de respiro e fio entre as
 * seções, rodapé com fio em cima e os botões à direita.
 */
export function SecaoDoForm({
  titulo,
  subtitulo,
  acao,
  acaoAbaixo,
  children,
  className,
  ...resto
}: {
  titulo?: ReactNode;
  subtitulo?: ReactNode;
  acao?: ReactNode;
  /** A ação embaixo do subtítulo, e não à direita (o «Recolher» do protótipo). */
  acaoAbaixo?: boolean;
  children?: ReactNode;
  className?: string;
} & Omit<HTMLAttributes<HTMLElement>, "title">) {
  return (
    <section
      className={cn("grid gap-4 p-5 [&+&]:border-t [&+&]:border-border", className)}
      {...resto}
    >
      {titulo ? (
        <div
          className={cn(
            "flex flex-wrap items-start gap-2",
            acaoAbaixo ? "flex-col" : "justify-between",
          )}
        >
          <div className="grid gap-1">
            <h2 className="font-display text-lg font-[650] leading-[1.2]">{titulo}</h2>
            {subtitulo ? <p className="text-[13px] text-text-subtle">{subtitulo}</p> : null}
          </div>
          {acao}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** `.card__foot`: fio em cima, 12px × 20px, botões à direita. */
export function RodapeDoForm({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3",
        // Celular (protótipo mobile-novo): o par Descartar/Salvar em duas colunas
        // iguais, de largura toda, no fim do cartão. Um botão só fica como está.
        "max-lg:px-4 max-lg:[&:has(>:nth-child(2))]:grid max-lg:[&:has(>:nth-child(2))]:grid-cols-2 max-lg:[&>*]:min-w-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** `K.field`: rótulo 600 13px, o controle e a dica 13px embaixo. */
export function CampoDoForm({
  rotulo,
  htmlFor,
  opcional,
  dica,
  largo,
  children,
}: {
  rotulo: ReactNode;
  htmlFor?: string;
  opcional?: boolean;
  dica?: ReactNode;
  largo?: boolean;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <div className={cn("grid content-start gap-1.5", largo && "md:col-span-2")}>
      <label className="text-[13px] font-semibold text-text" htmlFor={htmlFor}>
        {rotulo}
        {opcional ? (
          <span className="font-normal text-text-subtle"> {t("(opcional)")}</span>
        ) : null}
      </label>
      {children}
      {dica ? <div className="text-[13px] text-text-subtle">{dica}</div> : null}
    </div>
  );
}

/** `.input-affix`: o campo com o sufixo («%», «dias») colado à direita. */
export function ComSufixo({ sufixo, children }: { sufixo: string; children: ReactNode }) {
  return (
    <div className="flex items-stretch [&>input]:min-w-0 [&>input]:flex-1 [&>input]:rounded-r-none">
      {children}
      <span className="grid place-items-center rounded-r-sm border border-l-0 border-border bg-surface-elevated px-2.5 text-[13px] text-text-subtle">
        {sufixo}
      </span>
    </div>
  );
}

/** `switch switch--row`: o rótulo em negrito à esquerda e a chave à direita. */
export function ChaveEmLinha({
  rotulo,
  dica,
  children,
}: {
  rotulo: ReactNode;
  dica?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3">
      <span>
        <b className="text-sm font-semibold">{rotulo}</b>
        {dica ? <span className="block text-[13px] text-text-subtle">{dica}</span> : null}
      </span>
      {children}
    </label>
  );
}

