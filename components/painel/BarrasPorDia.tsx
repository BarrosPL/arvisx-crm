"use client";

/**
 * Barras verticais por dia/mês (`type: 'bars'` do protótipo): uma série, várias
 * lado a lado, ou EMPILHADAS (`empilhadas`, ex.: conversas por origem). Pontas
 * de cima arredondadas em 4px e presas na base, 2px de folga entre pedaços
 * empilhados, dica por coluna (com o total quando empilhado), legenda quando
 * há 2+ séries e o "Ver em tabela".
 *
 * `destaque`: índice de uma coluna para destacar (as demais ficam na cor
 * recessiva) — ex.: o mês atual numa previsão.
 */
import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { COR_ANTERIOR, COR_DA_GRADE } from "./paleta";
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
} from "./serie";
import { VerEmTabela } from "./VerEmTabela";

export function BarrasPorDia({
  rotulos,
  rotulosLongos,
  series,
  titulo,
  empilhadas,
  destaque,
  formatarValor,
  formatarEixo,
  rotuloDoEixo,
  semTabela,
  semLegenda,
  textoVazio,
  classeDaAltura = "h-[180px] lg:h-[220px]",
  className,
  testId,
}: PropsDoGraficoDoPeriodo & {
  /** Empilha as séries numa coluna só por dia (parte do todo ao longo do tempo). */
  empilhadas?: boolean;
  /** Índice da coluna em destaque (só com uma série). */
  destaque?: number;
  /** Não desenha a legenda própria (a tela já mostra uma, por exemplo com totais). */
  semLegenda?: boolean;
}) {
  const t = useT();
  const f = useFormatosDoPainel();
  const formatar = formatarValor ?? f.inteiro;
  const eixo = formatarEixo ?? f.compacto;
  const longos = rotulosLongos ?? rotulos;
  const cores = coresDasSeries(series);
  const dados = React.useMemo(() => dadosDoGrafico(rotulos, series), [rotulos, series]);

  if (!temDado(rotulos, series))
    return <EstadoVazio texto={textoVazio} testId={testId} className={className} />;

  const maximo = Math.max(
    0,
    ...dados.map((p) =>
      empilhadas
        ? series.reduce((a, _, k) => a + (p[chaveDaSerie(k)] ?? 0), 0)
        : Math.max(...series.map((_, k) => p[chaveDaSerie(k)] ?? 0)),
    ),
  );
  const comTotal = Boolean(empilhadas) && series.length > 1;

  return (
    <div className={cn("grid min-w-0 gap-3", className)} data-testid={testId}>
      {series.length > 1 && !semLegenda ? (
        <Legenda itens={series.map((s, k) => ({ rotulo: s.nome, cor: cores[k] ?? "" }))} />
      ) : null}
      <figure
        role="group"
        aria-label={titulo}
        className={cn("relative w-full min-w-0", classeDaAltura)}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={dados}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            barCategoryGap="28%"
            barGap={2}
            accessibilityLayer
          >
            <CartesianGrid vertical={false} stroke={COR_DA_GRADE} />
            <XAxis
              dataKey="i"
              tickFormatter={(i: number) => rotulos[i] ?? ""}
              tick={{ fontSize: 11, fill: "var(--color-text-subtle)" }}
              tickLine={false}
              axisLine={{ stroke: "var(--color-border-strong)" }}
              interval="preserveStartEnd"
              minTickGap={8}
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
              cursor={{ fill: "var(--color-text)", fillOpacity: 0.05 }}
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
                    comTotal={comTotal}
                  />
                );
              }}
            />
            {series.map((s, k) => {
              const ultima = k === series.length - 1;
              return (
                <Bar
                  key={k}
                  name={s.nome}
                  dataKey={chaveDaSerie(k)}
                  stackId={empilhadas ? "pilha" : undefined}
                  fill={cores[k]}
                  // Empilhado: só o pedaço de cima arredonda; 2px de folga na cor da superfície.
                  radius={!empilhadas || ultima ? [4, 4, 0, 0] : 0}
                  stroke={empilhadas ? "var(--color-surface)" : undefined}
                  strokeWidth={empilhadas ? 1 : 0}
                  isAnimationActive={false}
                >
                  {destaque != null && series.length === 1
                    ? dados.map((p) => (
                        <Cell key={p.i} fill={p.i === destaque ? cores[k] : COR_ANTERIOR} />
                      ))
                    : null}
                </Bar>
              );
            })}
          </BarChart>
        </ResponsiveContainer>
      </figure>
      {semTabela ? null : (
        <VerEmTabela
          legenda={titulo}
          colunas={[
            rotuloDoEixo ?? t("Período"),
            ...series.map((s) => s.nome),
            ...(comTotal ? [t("Total")] : []),
          ]}
          linhas={linhasDaTabela(longos, series, formatar, comTotal)}
        />
      )}
    </div>
  );
}
