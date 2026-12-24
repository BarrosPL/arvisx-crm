/**
 * `.kpi` do protótipo dos painéis: rótulo, número grande e, quando houver,
 * variação (▲/▼ com texto), nota pequena e a mini-curva do período.
 *
 * Diferença para `Contadores` (`components/ui/contadores.tsx`, o `.stats` das
 * telas de operação): este tem o cartão de DESTAQUE (`destaque`, fundo ouro),
 * a mini-curva e o estado vazio/carregando. Para uma fileira simples de números
 * sem nada disso, `Contadores` continua servindo.
 *
 * Vazio: `valor` `null`/`undefined` mostra "—" (nunca "0" inventado).
 */
import * as React from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { MiniCurva } from "./MiniCurva";

export type VariacaoDoNumero = {
  /** Texto já formatado, ex.: "+12,4% em relação ao período anterior". */
  texto: React.ReactNode;
  sentido: "alta" | "baixa";
};

export function CartaoDeNumero({
  rotulo,
  valor,
  nota,
  variacao,
  curva,
  destaque,
  carregando,
  extra,
  testId,
  className,
}: {
  rotulo: React.ReactNode;
  /** Já formatado (use `useFormatosDoPainel`). `null`/`undefined` = sem dado ("—"). */
  valor: React.ReactNode | null | undefined;
  /** Linha pequena embaixo (`kpi__note`), ex.: "23 ganhos · 14 perdidos". */
  nota?: React.ReactNode;
  variacao?: VariacaoDoNumero;
  /** Valores da mini-curva (os MESMOS do gráfico da tela; nada de consulta nova). */
  curva?: readonly number[];
  /** `kpi--hero`: o número principal da tela. */
  destaque?: boolean;
  carregando?: boolean;
  /** Conteúdo extra no fim do cartão (ex.: uma `BarraDeProporcao` pequena). */
  extra?: React.ReactNode;
  testId?: string;
  className?: string;
}) {
  const vazio = valor === null || valor === undefined || valor === "";
  return (
    <div
      data-testid={testId}
      data-destaque={destaque ? "" : undefined}
      aria-busy={carregando || undefined}
      className={cn(
        "relative grid min-w-0 content-start gap-1 rounded-md border p-3 lg:px-4 lg:pt-3.5 lg:pb-3",
        destaque ? "border-ouro-linha bg-ouro-fundo" : "border-border bg-surface",
        className,
      )}
    >
      <div className="flex items-center gap-1.5 text-xs font-semibold text-text-muted lg:text-[13px]">
        {rotulo}
      </div>
      {carregando ? (
        <Skeleton className={cn("h-7 w-24", destaque && "lg:h-10")} />
      ) : (
        <div
          data-valor
          className={cn(
            "font-display leading-[1.05] font-[650] tracking-[-0.02em] tabular-nums",
            destaque ? "text-[1.75rem] lg:text-[2.6rem]" : "text-2xl lg:text-[1.875rem]",
            vazio && "text-text-subtle",
          )}
        >
          {vazio ? "—" : valor}
        </div>
      )}
      {variacao && !carregando ? (
        <div
          className={cn(
            "inline-flex items-center gap-1 text-xs font-bold",
            variacao.sentido === "alta" ? "text-ouro-texto" : "text-error-fg",
          )}
        >
          <span aria-hidden>{variacao.sentido === "alta" ? "▲" : "▼"}</span>
          {variacao.texto}
        </div>
      ) : null}
      {nota ? <div className="text-xs leading-[1.35] text-text-subtle">{nota}</div> : null}
      {curva && curva.length > 1 && !carregando ? (
        <MiniCurva valores={curva} className="mt-1" />
      ) : null}
      {extra}
    </div>
  );
}
