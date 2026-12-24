/**
 * `.dgrid` do protótipo dos painéis: 12 colunas no computador (≥ 1024px), tudo
 * empilhado no celular. Cada filho é uma `CelulaDoPainel` com a largura em
 * colunas (3, 4, 5, 6, 7, 8 ou 12).
 *
 * `FaixaDeNumeros` é o `.kpis`: até N colunas no computador, 2 no celular (ou 1
 * com `umaColunaNoCelular`).
 */
import * as React from "react";

import { cn } from "@/lib/utils";

export function GradeDoPainel({
  children,
  className,
  ...resto
}: { children: React.ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("grid grid-cols-1 gap-3 lg:grid-cols-12 lg:gap-4 [&>*]:min-w-0", className)}
      {...resto}
    >
      {children}
    </div>
  );
}

export type ColunasDaCelula = 3 | 4 | 5 | 6 | 7 | 8 | 12;

// Classes escritas por extenso para o scanner do Tailwind enxergá-las.
const SPAN: Record<ColunasDaCelula, string> = {
  3: "lg:col-span-3",
  4: "lg:col-span-4",
  5: "lg:col-span-5",
  6: "lg:col-span-6",
  7: "lg:col-span-7",
  8: "lg:col-span-8",
  12: "lg:col-span-12",
};

export function CelulaDoPainel({
  colunas = 12,
  children,
  className,
  ...resto
}: {
  /** Largura no computador, em colunas de 12. No celular é sempre a linha inteira. */
  colunas?: ColunasDaCelula;
  children: React.ReactNode;
  className?: string;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("min-w-0", SPAN[colunas], className)} {...resto}>
      {children}
    </div>
  );
}

const COLUNAS_DA_FAIXA: Record<2 | 3 | 4 | 5 | 6, string> = {
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
  6: "lg:grid-cols-6",
};

export function FaixaDeNumeros({
  colunas = 4,
  umaColunaNoCelular,
  rotulo,
  children,
  className,
}: {
  /** Colunas no computador (o `--n` do protótipo). */
  colunas?: 2 | 3 | 4 | 5 | 6;
  /** `.kpis--1m`: no celular, um cartão por linha. */
  umaColunaNoCelular?: boolean;
  /** `aria-label` do grupo, quando a faixa não tem título visível. */
  rotulo?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role={rotulo ? "group" : undefined}
      aria-label={rotulo}
      className={cn(
        "grid gap-2.5 lg:gap-3 [&>*]:min-w-0",
        umaColunaNoCelular ? "grid-cols-1" : "grid-cols-2",
        COLUNAS_DA_FAIXA[colunas],
        className,
      )}
    >
      {children}
    </div>
  );
}
