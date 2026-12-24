"use client";

/**
 * `.goal` do protótipo: o medidor de meta — nome, % grande, trilho com a parte
 * cumprida e a linha de baixo com o "x de y" e o "faltam z" (os textos são da
 * tela; o kit só calcula o % e desenha).
 *
 * Meta 0 ou ausente: o % vira "—" e o trilho fica vazio (sem dividir por zero).
 * Passou da meta: o % mostra o número real (ex.: 105%), o trilho para em 100%
 * e pinta em `--color-success`.
 */
import * as React from "react";

import { cn } from "@/lib/utils";

import { useFormatosDoPainel } from "./formatos";
import { corDaSerie } from "./paleta";

/** Fração cumprida (pode passar de 1). Meta ≤ 0 ou ausente → null. */
export function fracaoDaMeta(atual: number, meta: number | null | undefined): number | null {
  if (meta == null || !Number.isFinite(meta) || meta <= 0) return null;
  return Math.max(0, atual) / meta;
}

export function BarraDeMeta({
  nome,
  atual,
  meta,
  sufixoDoPercentual,
  esquerda,
  direita,
  nota,
  marcador,
  className,
  testId,
}: {
  nome: React.ReactNode;
  atual: number;
  meta: number | null | undefined;
  /** Texto pequeno depois do %, ex.: t("da meta"). */
  sufixoDoPercentual?: React.ReactNode;
  /** Linha de baixo, à esquerda (ex.: "€ 43.200 de € 60.000 vendidos"). */
  esquerda?: React.ReactNode;
  /** Linha de baixo, à direita (ex.: "Faltam € 16.800 para a meta"). */
  direita?: React.ReactNode;
  /** `.note` embaixo (ex.: "No ritmo atual, o mês fecha em …"). */
  nota?: React.ReactNode;
  /** Posição (0..1) de um tique de referência no trilho (ex.: o ritmo esperado hoje). */
  marcador?: number;
  className?: string;
  testId?: string;
}) {
  const f = useFormatosDoPainel();
  const fracao = fracaoDaMeta(atual, meta);
  const atingida = fracao !== null && fracao >= 1;
  const largura = fracao === null ? 0 : Math.min(100, fracao * 100);

  return (
    <div
      data-testid={testId}
      data-meta-atingida={atingida ? "" : undefined}
      className={cn(
        "grid gap-2 border-t border-border py-3 first:border-t-0 first:pt-0",
        className,
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2.5">
        <span className="font-bold">{nome}</span>
        <span
          className="font-display text-2xl leading-none font-[650] tabular-nums"
          data-percentual
        >
          {f.porcentagem(fracao, 0)}
          {sufixoDoPercentual && fracao !== null ? (
            <small className="ml-1 font-sans text-xs font-medium text-text-subtle">
              {sufixoDoPercentual}
            </small>
          ) : null}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={typeof nome === "string" ? nome : undefined}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(largura)}
        aria-valuetext={f.porcentagem(fracao, 0)}
        className="relative h-3 rounded-md bg-surface-3"
      >
        <span
          className="absolute inset-y-0 left-0 rounded-md"
          style={{
            width: `${largura}%`,
            background: atingida ? "var(--color-success)" : corDaSerie(0),
          }}
        />
        {marcador != null ? (
          <i
            aria-hidden
            className="absolute -top-1 -bottom-1 w-0.5 rounded-[1px] bg-text-muted"
            style={{ left: `${Math.min(100, Math.max(0, marcador * 100))}%` }}
          />
        ) : null}
      </div>
      {esquerda || direita ? (
        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1.5 text-[13px] text-text-muted">
          <span>{esquerda}</span>
          {direita ? (
            <span className={cn(atingida && "font-bold text-success")}>{direita}</span>
          ) : null}
        </div>
      ) : null}
      {nota ? <div className="text-xs leading-normal text-text-subtle">{nota}</div> : null}
    </div>
  );
}
