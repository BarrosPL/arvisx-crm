"use client";

/**
 * `.hbars` do protótipo: ranking em barras horizontais, em HTML (cabe em
 * qualquer largura, sem SVG). Cada linha tem rótulo à esquerda, valor à
 * direita e o trilho fino embaixo, proporcional ao maior valor.
 *
 * `variante="funil"` é o `.funnel` do protótipo (etapas de funil): barra
 * grossa entre rótulo e valor no computador, embaixo no celular, pintada pela
 * rampa ordinal (`CORES_ORDINAIS`).
 *
 * Linha clicável (ex.: "clicar na tag filtra"): passe `aoClicar` ou `href` —
 * a linha vira botão/link com 44px de alvo no celular. O número está sempre em
 * texto, então a barra é decorativa (`aria-hidden`).
 */
import * as React from "react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import { EstadoVazio } from "./EstadoVazio";
import { useFormatosDoPainel } from "./formatos";
import { CORES_ORDINAIS, corDaSerie } from "./paleta";

export type LinhaDoRanking = {
  /** Chave estável da linha (id da tag, do contato…). Sem ela, o índice. */
  chave?: string;
  rotulo: React.ReactNode;
  valor: number;
  /** O valor já formatado; sem ele, o número cru com separador de milhar. */
  exibicao?: React.ReactNode;
  /** Texto pequeno ao lado do rótulo. */
  sub?: React.ReactNode;
  /** Texto pequeno ao lado do valor, ex.: "· 9" (quantidade). */
  depois?: React.ReactNode;
  cor?: string;
  aoClicar?: () => void;
  href?: string;
  /** Título do botão/link (ex.: t("Ver as vendas desta tag")). */
  dica?: string;
  testId?: string;
};

/** Largura (0..100) da barra de cada linha, relativa ao máximo. */
export function largurasDoRanking(valores: readonly number[], maximo?: number): number[] {
  const topo = maximo ?? Math.max(0, ...valores.map((v) => (Number.isFinite(v) ? v : 0)));
  return valores.map((v) => (topo > 0 && v > 0 ? Math.min(100, (100 * v) / topo) : 0));
}

export function BarrasDeRanking({
  linhas,
  maximo,
  cor,
  variante = "ranking",
  textoVazio,
  rotulo,
  className,
  testId,
}: {
  linhas: readonly LinhaDoRanking[];
  /** Topo da escala; sem ele, o maior valor das linhas. */
  maximo?: number;
  /** Cor de todas as barras (padrão: série 1; no funil, a rampa ordinal). */
  cor?: string;
  variante?: "ranking" | "funil";
  /** Mensagem quando não há linha (padrão: "Sem dados no período"). */
  textoVazio?: React.ReactNode;
  /** `aria-label` da lista. */
  rotulo?: string;
  className?: string;
  testId?: string;
}) {
  const f = useFormatosDoPainel();
  if (linhas.length === 0) return <EstadoVazio texto={textoVazio} testId={testId} />;
  const larguras = largurasDoRanking(
    linhas.map((l) => l.valor),
    maximo,
  );
  const funil = variante === "funil";
  // Funil curto (≤ 3 etapas) começa um tom acima, como no protótipo.
  const inicioOrdinal = linhas.length <= 3 ? 2 : 1;

  return (
    <ul
      aria-label={rotulo}
      data-testid={testId}
      className={cn("grid", funil ? "gap-2" : "gap-2.5", className)}
    >
      {linhas.map((l, i) => {
        const corDaBarra =
          l.cor ??
          cor ??
          (funil
            ? CORES_ORDINAIS[Math.min(i + inicioOrdinal, CORES_ORDINAIS.length - 1)]
            : corDaSerie(0));
        const largura = funil ? Math.max(1, larguras[i] ?? 0) : (larguras[i] ?? 0);
        const conteudo = (
          <>
            <span className="min-w-0 truncate text-text">
              {l.rotulo}
              {l.sub ? <small className="ml-1 text-text-subtle">{l.sub}</small> : null}
            </span>
            <span className="text-right font-bold whitespace-nowrap tabular-nums">
              {l.exibicao ?? f.inteiro(l.valor)}
              {l.depois ? (
                <small className="ml-1 font-medium text-text-subtle">{l.depois}</small>
              ) : null}
            </span>
            <span
              aria-hidden
              className={cn(
                "relative col-span-2",
                funil ? "h-3.5 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:h-7" : "h-2",
                !funil &&
                  "bg-[linear-gradient(var(--color-grafico-grade),var(--color-grafico-grade))] bg-[length:100%_1px] bg-left bg-no-repeat",
              )}
            >
              <span
                data-largura={largura.toFixed(1)}
                className={cn(
                  "absolute inset-y-0 left-0 min-w-0.5",
                  funil ? "rounded-r-[5px]" : "rounded-r-[4px]",
                )}
                style={{ width: `${largura}%`, background: corDaBarra }}
              />
            </span>
          </>
        );
        const grade = cn(
          "grid w-full items-center gap-x-3 gap-y-1 text-[13px]",
          funil
            ? "grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,200px)_minmax(0,1fr)_auto]"
            : "grid-cols-[minmax(0,1fr)_auto]",
        );
        // No funil o valor vai para a 3ª coluna no computador.
        const ajusteFunil = funil
          ? "lg:[&>span:nth-child(2)]:col-start-3 lg:[&>span:nth-child(2)]:row-start-1"
          : "";
        const interativa = cn(
          grade,
          ajusteFunil,
          "min-h-11 rounded-sm text-left hover:[&>span:first-child]:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden lg:min-h-0",
        );
        return (
          <li key={l.chave ?? i} data-testid={l.testId}>
            {l.href ? (
              <Link href={l.href} title={l.dica} className={interativa}>
                {conteudo}
              </Link>
            ) : l.aoClicar ? (
              <button type="button" title={l.dica} onClick={l.aoClicar} className={interativa}>
                {conteudo}
              </button>
            ) : (
              <div className={cn(grade, ajusteFunil)}>{conteudo}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
