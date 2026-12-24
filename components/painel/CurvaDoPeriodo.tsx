"use client";

/**
 * O gráfico de linha/área do período (`type: 'line'` do protótipo): uma ou
 * mais séries ao longo dos dias/meses, área suave na série principal, linha
 * tracejada para referência (período anterior), grade horizontal recessiva,
 * cruz + dica ao passar o mouse/dedo, legenda quando há 2+ séries e o "Ver em
 * tabela" com os mesmos números.
 *
 * Recharts como o resto do app (`components/relatorios/painel-de-vendas.tsx`):
 * `ResponsiveContainer` + cores por `var(--token)` (nunca `hsl(var())` — ver
 * `tests/unit/graficos-usam-cor-que-existe.test.ts`). Um eixo só, sempre.
 */
import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

import { EstadoVazio } from "./EstadoVazio";
import { useFormatosDoPainel } from "./formatos";
import { Legenda } from "./Legenda";
import { COR_DA_GRADE } from "./paleta";
import {
  chaveDaSerie,
  coresDasSeries,
  dadosDoGrafico,
  DicaDoGrafico,
  larguraDoEixo,
  marcasDoEixo,
  linhasDaTabela,
  temDado,
  type PropsDoGraficoDoPeriodo,
  type SerieDoPainel,
} from "./serie";
import { VerEmTabela } from "./VerEmTabela";

export type SerieDaCurva = SerieDoPainel & {
  /** Preenche a área sob a linha (padrão: só na 1ª série). */
  area?: boolean;
  /** Linha tracejada (referência, período anterior). */
  tracejada?: boolean;
};

export function CurvaDoPeriodo({
  rotulos,
  rotulosLongos,
  series,
  titulo,
  formatarValor,
  formatarEixo,
  rotuloDoEixo,
  semTabela,
  textoVazio,
  classeDaAltura = "h-[180px] lg:h-[220px]",
  className,
  testId,
}: Omit<PropsDoGraficoDoPeriodo, "series"> & { series: readonly SerieDaCurva[] }) {
  const t = useT();
  const f = useFormatosDoPainel();
  const id = React.useId().replace(/:/g, "");
  const formatar = formatarValor ?? f.inteiro;
  const eixo = formatarEixo ?? f.compacto;
  const longos = rotulosLongos ?? rotulos;
  const cores = coresDasSeries(series);
  const dados = React.useMemo(() => dadosDoGrafico(rotulos, series), [rotulos, series]);

  if (!temDado(rotulos, series))
    return <EstadoVazio texto={textoVazio} testId={testId} className={className} />;

  const maximo = Math.max(
    0,
    ...dados.flatMap((p) => series.map((_, k) => p[chaveDaSerie(k)] ?? 0)),
  );

  return (
    <div className={cn("grid min-w-0 gap-3", className)} data-testid={testId}>
      {series.length > 1 ? (
        <Legenda
          itens={series.map((s, k) => ({ rotulo: s.nome, cor: cores[k] ?? "", linha: true }))}
        />
      ) : null}
      <figure
        role="group"
        aria-label={titulo}
        className={cn("relative w-full min-w-0", classeDaAltura)}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={dados}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            accessibilityLayer
          >
            <defs>
              {series.map((s, k) => (
                <linearGradient key={k} id={`${id}-area-${k}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor={cores[k]} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={cores[k]} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} stroke={COR_DA_GRADE} />
            <XAxis
              dataKey="i"
              tickFormatter={(i: number) => rotulos[i] ?? ""}
              tick={{ fontSize: 11, fill: "var(--color-text-subtle)" }}
              tickLine={false}
              axisLine={{ stroke: "var(--color-border-strong)" }}
              interval="preserveStartEnd"
              minTickGap={16}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "var(--color-text-subtle)" }}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              ticks={marcasDoEixo(maximo).ticks}
              domain={marcasDoEixo(maximo).domain}
              tickFormatter={eixo}
              width={larguraDoEixo(marcasDoEixo(maximo).domain[1], eixo)}
            />
            <Tooltip
              cursor={{ stroke: "var(--color-text-subtle)", strokeWidth: 1 }}
              content={({ active, label }) => {
                const i = Number(label);
                return (
                  <DicaDoGrafico
                    ativo={active}
                    indice={Number.isFinite(i) ? i : -1}
                    rotulo={longos[i] ?? ""}
                    series={series}
                    cores={cores}
                    formatar={formatar}
                  />
                );
              }}
            />
            {series.map((s, k) => (
              <Area
                key={k}
                type="monotone"
                name={s.nome}
                dataKey={chaveDaSerie(k)}
                stroke={cores[k]}
                strokeWidth={2}
                strokeDasharray={s.tracejada ? "4 4" : undefined}
                fill={(s.area ?? k === 0) ? `url(#${id}-area-${k})` : "transparent"}
                dot={false}
                activeDot={{
                  r: 4.5,
                  stroke: "var(--color-surface)",
                  strokeWidth: 2,
                  fill: cores[k],
                }}
                isAnimationActive={false}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </figure>
      {semTabela ? null : (
        <VerEmTabela
          legenda={titulo}
          colunas={[rotuloDoEixo ?? t("Período"), ...series.map((s) => s.nome)]}
          linhas={linhasDaTabela(longos, series, formatar, false)}
        />
      )}
    </div>
  );
}
