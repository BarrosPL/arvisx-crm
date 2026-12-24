"use client";

/**
 * Os formatos de número dos painéis, no idioma da sessão.
 *
 * Não reinventa dinheiro: `dinheiro` é o `formatCents` de `lib/money.ts` e
 * `dinheiroSemCentavos` é o `formatCentsSemCentavos` (unidades menores da
 * moeda, com a rede para moeda inválida). O resto é `Intl.NumberFormat` com a
 * etiqueta de `useTagDeIdioma()`, o mesmo que `components/relatorios/painel-de-vendas.tsx` faz.
 */
import { useMemo } from "react";

import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { formatCents, formatCentsSemCentavos } from "@/lib/money";

export type FormatosDoPainel = {
  /** 1234 → "1.234". `null`/`undefined` → "—". */
  inteiro: (valor: number | null | undefined) => string;
  /** Fração 0..1 → "62,2%". `null` → "—". */
  porcentagem: (fracao: number | null | undefined, casas?: number) => string;
  /** 12500 → "12,5 mil" (rótulo de eixo). */
  compacto: (valor: number) => string;
  /** Centavos na moeda → "€ 1.234,56". */
  dinheiro: (centavos: number | null | undefined, moeda: string) => string;
  /** Centavos na moeda → "€ 1.235". */
  dinheiroSemCentavos: (centavos: number | null | undefined, moeda: string) => string;
  /** Centavos na moeda → "€ 12 mil" (rótulo de eixo). */
  dinheiroCompacto: (centavos: number, moeda: string) => string;
};

const TRACO = "—";

function casasDa(moeda: string): number {
  try {
    return (
      new Intl.NumberFormat("en", { style: "currency", currency: moeda }).resolvedOptions()
        .maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

/** Versão pura (testável sem React): recebe a etiqueta BCP-47. */
export function formatosDoPainel(tag: string): FormatosDoPainel {
  const inteiro = new Intl.NumberFormat(tag, { maximumFractionDigits: 0 });
  const compacto = new Intl.NumberFormat(tag, { notation: "compact", maximumFractionDigits: 1 });
  return {
    inteiro: (v) => (v == null || Number.isNaN(v) ? TRACO : inteiro.format(v)),
    porcentagem: (f, casas = 1) =>
      f == null || Number.isNaN(f)
        ? TRACO
        : new Intl.NumberFormat(tag, {
            style: "percent",
            minimumFractionDigits: 0,
            maximumFractionDigits: casas,
          }).format(f),
    compacto: (v) => compacto.format(v),
    dinheiro: (c, moeda) => (c == null ? TRACO : formatCents(c, moeda)),
    dinheiroSemCentavos: (c, moeda) => (c == null ? TRACO : formatCentsSemCentavos(c, moeda)),
    dinheiroCompacto: (c, moeda) => {
      try {
        return new Intl.NumberFormat(tag, {
          style: "currency",
          currency: moeda,
          notation: "compact",
          maximumFractionDigits: 1,
        }).format(c / 10 ** casasDa(moeda));
      } catch {
        return formatCentsSemCentavos(c, moeda);
      }
    },
  };
}

/** Os formatos no idioma em vigor. */
export function useFormatosDoPainel(): FormatosDoPainel {
  const tag = useTagDeIdioma();
  return useMemo(() => formatosDoPainel(tag), [tag]);
}
