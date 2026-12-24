"use client";

/**
 * `.segbar` do protótipo: a barra única dividida em partes (parte do todo,
 * até 6 partes), com 2px de folga entre os pedaços e a legenda com o % de cada.
 *
 * Total 0: o trilho aparece vazio (cinza) e a legenda diz 0% — nunca divide
 * por zero nem inventa proporção.
 */
import * as React from "react";

import { useFormatosDoPainel } from "./formatos";
import { Legenda } from "./Legenda";
import { corDaSerie } from "./paleta";
import { cn } from "@/lib/utils";

export type ParteDaProporcao = {
  rotulo: string;
  valor: number;
  /** Cor da parte; sem ela, a da série na ordem (`corDaSerie(i)`). */
  cor?: string;
};

/** Fração (0..1) de cada parte no total. Total 0 (ou negativo) → tudo 0. */
export function fracoesDasPartes(valores: readonly number[]): number[] {
  const limpos = valores.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const total = limpos.reduce((a, v) => a + v, 0);
  return limpos.map((v) => (total > 0 ? v / total : 0));
}

export function BarraDeProporcao({
  partes,
  alta,
  semLegenda,
  formatarValor,
  className,
  testId,
}: {
  partes: readonly ParteDaProporcao[];
  /** `.segbar--tall` (22px em vez de 14px). */
  alta?: boolean;
  /** Esconde a legenda (quando a tela já escreve os números ao lado). */
  semLegenda?: boolean;
  /** Mostra o valor absoluto na legenda junto do %, ex.: `(v) => f.inteiro(v)`. */
  formatarValor?: (valor: number) => string;
  className?: string;
  testId?: string;
}) {
  const f = useFormatosDoPainel();
  const fracoes = fracoesDasPartes(partes.map((p) => p.valor));
  const cores = partes.map((p, i) => p.cor ?? corDaSerie(i));
  const pct = (i: number) => f.porcentagem(fracoes[i] ?? 0, 0);
  const descricao = partes.map((p, i) => `${p.rotulo} ${pct(i)}`).join(", ");

  return (
    <div className={cn("grid gap-2", className)} data-testid={testId}>
      <div
        role="img"
        aria-label={descricao}
        className={cn(
          "flex gap-0.5 overflow-hidden rounded-[4px] bg-surface-3",
          alta ? "h-[22px]" : "h-3.5",
        )}
      >
        {partes.map((p, i) =>
          (fracoes[i] ?? 0) > 0 ? (
            <span
              key={i}
              data-parte={p.rotulo}
              data-fracao={fracoes[i]}
              title={`${p.rotulo}: ${formatarValor ? `${formatarValor(p.valor)} · ` : ""}${pct(i)}`}
              className="block h-full min-w-[3px]"
              style={{ flexGrow: fracoes[i], flexBasis: 0, background: cores[i] }}
            />
          ) : null,
        )}
      </div>
      {semLegenda ? null : (
        <Legenda
          itens={partes.map((p, i) => ({
            rotulo: p.rotulo,
            cor: cores[i] ?? corDaSerie(i),
            valor: formatarValor ? `${formatarValor(p.valor)} · ${pct(i)}` : pct(i),
          }))}
        />
      )}
    </div>
  );
}
