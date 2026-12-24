/**
 * `.kpi__spark` do protótipo: a mini-curva de 32px dentro do cartão de número.
 * Decorativa (`aria-hidden`): o número do cartão e o gráfico da tela já dizem
 * o mesmo em texto. SVG puro — não vale montar um recharts por cartão.
 */
import { cn } from "@/lib/utils";

import { corDaSerie } from "./paleta";

const ALTURA = 32;
const LARGURA = 120;

/** Os pontos do caminho (exportado para teste). Valores negativos contam como 0. */
export function caminhoDaMiniCurva(valores: readonly number[]): string {
  if (valores.length < 2) return "";
  const max = Math.max(...valores.map((v) => Math.max(0, v || 0))) || 1;
  const passo = LARGURA / (valores.length - 1);
  return valores
    .map((v, i) => {
      const y = ALTURA - 2 - (Math.max(0, v || 0) / max) * (ALTURA - 6);
      return `${i ? "L" : "M"}${(i * passo).toFixed(1)},${y.toFixed(1)}`;
    })
    .join("");
}

export function MiniCurva({
  valores,
  cor = corDaSerie(0),
  className,
}: {
  valores: readonly number[];
  cor?: string;
  className?: string;
}) {
  const d = caminhoDaMiniCurva(valores);
  if (!d) return null;
  return (
    <svg
      data-mini-curva
      aria-hidden
      viewBox={`0 0 ${LARGURA} ${ALTURA}`}
      preserveAspectRatio="none"
      className={cn("block h-8 w-full overflow-visible", className)}
    >
      <path
        d={d}
        fill="none"
        stroke={cor}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
