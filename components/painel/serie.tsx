"use client";

/**
 * O que `CurvaDoPeriodo` e `BarrasPorDia` têm em comum: o formato das séries,
 * a montagem dos dados para o recharts, a tabela equivalente e a dica (tooltip)
 * com a cor de cada série e o total.
 */
import * as React from "react";

import { useT } from "@/hooks/i18n/useT";

import { corDaSerie } from "./paleta";

export type SerieDoPainel = {
  nome: string;
  /** Um valor por rótulo, na mesma ordem de `rotulos`. Ausente conta 0. */
  valores: readonly (number | null | undefined)[];
  /** Cor da série; sem ela, `corDaSerie(posição)`. Passe-a quando um filtro pode tirar séries. */
  cor?: string;
};

export type PropsDoGraficoDoPeriodo = {
  /** Rótulo curto de cada ponto (eixo X), ex.: "01 dez". */
  rotulos: readonly string[];
  /** Rótulo longo de cada ponto (dica e tabela), ex.: "01/12/2026". Padrão: `rotulos`. */
  rotulosLongos?: readonly string[];
  series: readonly SerieDoPainel[];
  /** Nome do gráfico para o leitor de tela (já traduzido), ex.: t("Vendas por dia"). */
  titulo: string;
  /** Valor na dica, na legenda e na tabela. Padrão: inteiro com separador. */
  formatarValor?: (valor: number) => string;
  /** Rótulo do eixo Y (curto). Padrão: compacto ("12 mil"). */
  formatarEixo?: (valor: number) => string;
  /** Cabeçalho da 1ª coluna da tabela. Padrão: t("Período"). */
  rotuloDoEixo?: string;
  /** Sem o "Ver em tabela" (quando a tela já tem a tabela com os mesmos números). */
  semTabela?: boolean;
  /** Mensagem quando não há ponto ou tudo é zero. Padrão: "Sem dados no período". */
  textoVazio?: React.ReactNode;
  /** Altura: padrão `h-[180px] lg:h-[220px]` (protótipo). */
  classeDaAltura?: string;
  className?: string;
  testId?: string;
};

export type PontoDoGrafico = { i: number } & Record<string, number>;

export const chaveDaSerie = (k: number) => `s${k}`;

export function coresDasSeries(series: readonly SerieDoPainel[]): string[] {
  return series.map((s, k) => s.cor ?? corDaSerie(k));
}

/** Linhas para o recharts: `{ i, s0, s1, … }`, um por rótulo. */
export function dadosDoGrafico(
  rotulos: readonly string[],
  series: readonly SerieDoPainel[],
): PontoDoGrafico[] {
  return rotulos.map((_, i) => {
    const ponto: PontoDoGrafico = { i };
    series.forEach((s, k) => {
      const v = s.valores[i];
      ponto[chaveDaSerie(k)] = typeof v === "number" && Number.isFinite(v) ? v : 0;
    });
    return ponto;
  });
}

/** Há algo para desenhar? (algum ponto e algum valor diferente de zero) */
export function temDado(rotulos: readonly string[], series: readonly SerieDoPainel[]): boolean {
  if (rotulos.length === 0 || series.length === 0) return false;
  return series.some((s) => s.valores.some((v) => typeof v === "number" && v !== 0));
}

/** Largura do eixo Y em px, pelo rótulo mais longo (protótipo: 6,4px por caractere + 10). */
/**
 * Marcas inteiras e uniformes do eixo de valores: passo 1, 2 ou 5 × 10ⁿ, no
 * máximo 5 intervalos, de 0 até o primeiro múltiplo do passo que cobre o
 * máximo. Sem isto o recharts gera marcas fracionadas para máximos pequenos e
 * o `allowDecimals={false}` descarta uma (eixo 4, 2, 1, 0).
 */
export function marcasDoEixo(maximo: number): { ticks: number[]; domain: [number, number] } {
  const alvo = Math.max(1, Math.ceil(maximo));
  const base = 10 ** Math.floor(Math.log10(alvo));
  const passo =
    [1, 2, 5, 10].map((m) => m * base).find((p) => Math.ceil(alvo / p) <= 5) ?? 10 * base;
  const passoInteiro = Math.max(1, passo);
  const teto = Math.ceil(alvo / passoInteiro) * passoInteiro;
  const ticks: number[] = [];
  for (let v = 0; v <= teto; v += passoInteiro) ticks.push(v);
  return { ticks, domain: [0, teto] };
}

export function larguraDoEixo(maximo: number, formatar: (v: number) => string): number {
  return Math.ceil(Math.max(formatar(0).length, formatar(maximo).length) * 6.4 + 14);
}

export function DicaDoGrafico({
  ativo,
  indice,
  rotulo,
  series,
  cores,
  formatar,
  comTotal,
}: {
  ativo?: boolean;
  indice: number;
  rotulo: string;
  series: readonly SerieDoPainel[];
  cores: readonly string[];
  formatar: (v: number) => string;
  comTotal?: boolean;
}) {
  const t = useT();
  if (!ativo || indice < 0) return null;
  const valor = (s: SerieDoPainel) => {
    const v = s.valores[indice];
    return typeof v === "number" && Number.isFinite(v) ? v : 0;
  };
  return (
    <div className="min-w-[120px] rounded-lg border border-border bg-surface px-2.5 py-2 text-xs leading-[1.45] whitespace-nowrap text-text shadow-md">
      <b className="mb-0.5 block font-bold">{rotulo}</b>
      {series.map((s, k) => (
        <div key={k} className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center">
            <i
              aria-hidden
              className="mr-1.5 inline-block size-2 rounded-[2px]"
              style={{ background: cores[k] }}
            />
            {s.nome}
          </span>
          <span className="font-bold tabular-nums">{formatar(valor(s))}</span>
        </div>
      ))}
      {comTotal && series.length > 1 ? (
        <div className="mt-1 flex justify-between gap-2 border-t border-border pt-1">
          <span>{t("Total")}</span>
          <span className="font-bold tabular-nums">
            {formatar(series.reduce((a, s) => a + valor(s), 0))}
          </span>
        </div>
      ) : null}
    </div>
  );
}

/** As linhas da tabela equivalente (pula os pontos em que toda série é zero). */
export function linhasDaTabela(
  rotulos: readonly string[],
  series: readonly SerieDoPainel[],
  formatar: (v: number) => string,
  comTotal: boolean,
): React.ReactNode[][] {
  const linhas: React.ReactNode[][] = [];
  rotulos.forEach((r, i) => {
    const vals = series.map((s) => {
      const v = s.valores[i];
      return typeof v === "number" && Number.isFinite(v) ? v : 0;
    });
    if (vals.every((v) => v === 0)) return;
    const linha: React.ReactNode[] = [r, ...vals.map(formatar)];
    if (comTotal) linha.push(formatar(vals.reduce((a, v) => a + v, 0)));
    linhas.push(linha);
  });
  return linhas;
}
