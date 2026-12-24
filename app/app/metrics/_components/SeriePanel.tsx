"use client";

/**
 * A EVOLUÇÃO DOS GANHOS no Desempenho (issue #3024, fatia 1).
 *
 * A tela mostrava só número e tabela — dava para saber QUANTO, não PARA ONDE
 * ESTÁ INDO. Este painel entrega a TENDÊNCIA: um gráfico de linha com a
 * quantidade de ganhos por balde de tempo (dia, semana ou mês) e, logo abaixo,
 * no MESMO `Card`, a tabela desses mesmos baldes. Nenhum número que já estava
 * na tela é tocado: a série é um recorte novo, não uma segunda versão do que
 * os outros painéis dizem.
 *
 * O balde sem ganho APARECE com zero — a conta (`lib/metrics/serie-temporal`)
 * nasce dos baldes da janela, não dos dias com ganho, justamente para o vale
 * não sumir do gráfico. Aqui só se apresenta.
 */
import { useState } from "react";

import {
  BarrasPorDia,
  CartaoDoPainel,
  corDaSerie,
  CurvaDoPeriodo,
  SeletorSegmentado,
  VerEmTabela,
} from "@/components/painel";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import type { JanelaDeMetricas } from "@/lib/metrics/periodo-do-desempenho";
import { ErroDoPainel } from "./ErroDoPainel";
import { type FunilDaSerie, useSerieTemporal } from "@/hooks/metrics/useSerieTemporal";
import { type Granularidade } from "@/lib/metrics/serie-temporal";

/** A opção do seletor que NÃO é funil nenhum: a organização inteira. */
const TODOS_OS_FUNIS = "__todos__";

/**
 * O rótulo do balde na data: `AAAA-MM` vira mês/ano, `AAAA-MM-DD` vira dia/mês.
 * O idioma é o da sessão — o `Intl` do browser segue o `tagDeIdioma` do produto,
 * nunca um "pt-BR" escrito à mão.
 */
function rotuloDoBalde(balde: string, tagDoIdioma: string): string {
  const dia = balde.length === 7 ? `${balde}-01` : balde;
  const d = new Date(`${dia}T00:00:00`);
  if (Number.isNaN(d.getTime())) return balde;
  return balde.length === 7
    ? d.toLocaleDateString(tagDoIdioma, { month: "2-digit", year: "numeric" })
    : d.toLocaleDateString(tagDoIdioma, { day: "2-digit", month: "2-digit" });
}

export function SeriePanel({ funis, janela }: { funis: FunilDaSerie[]; janela: JanelaDeMetricas }) {
  const t = useT();
  const tagDoIdioma = useTagDeIdioma();
  const [granularidade, setGranularidade] = useState<Granularidade>("dia");
  // Recorte por funil (#4918): a escolha da tela é o ID do funil; `null` é a
  // organização inteira — exatamente o pedido que a rota fazia antes.
  const [funil, setFunil] = useState<string>(TODOS_OS_FUNIS);
  const funilId = funil === TODOS_OS_FUNIS ? null : funil;
  const { data, isLoading, isError, isFetching, refetch } = useSerieTemporal(granularidade, funilId, janela);

  const serie = janela === undefined || isError ? undefined : data?.data;
  const formatar = (n: number) => n.toLocaleString(tagDoIdioma);

  const rotulos = serie ? serie.baldes.map((b) => rotuloDoBalde(b.balde, tagDoIdioma)) : [];
  const valores = serie ? serie.baldes.map((b) => b.ganhos) : [];
  const series = [{ nome: t("Ganhos"), valores, cor: corDaSerie(0) }];
  const tituloDoGrafico = t("Ganhos por período");

  // Desenho do protótipo dos painéis (`dashboards/desempenho`): o seletor de
  // funil e Dia/Semana/Mês nas ferramentas do cartão, a curva no dia e barras na
  // semana e no mês, e a tabela Período · Ganhos (todos os baldes, inclusive os
  // zerados) no "Ver em tabela" logo abaixo, no MESMO cartão.
  return (
    <CartaoDoPainel
      className="h-full"
      titulo={
        <>
          {t("Ganhos por período")}
          {serie ? ` · ${serie.total}` : ""}
        </>
      }
      subtitulo={
        // O ESCOPO do número (#4918). O nome do funil vem da RESPOSTA, não do
        // seletor: é o conjunto que a rota de fato contou. Sem funil, o card
        // diz que a conta é a da organização inteira — antes ele não dizia
        // nada e dava a soma de todos os funis como se fosse uma coisa só.
        serie ? (
          <span data-testid="escopo-dos-ganhos">
            {serie.funil ? `${t("Funil:")} ${serie.funil.name}` : t("Organização inteira")}
          </span>
        ) : undefined
      }
      ferramentas={
        <>
          {funis.length > 0 ? (
            <Select value={funil} onValueChange={setFunil}>
              <SelectTrigger
                className="min-w-0 max-lg:basis-full lg:w-48"
                aria-label={t("Funil selecionado")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS_OS_FUNIS}>{t("Organização inteira")}</SelectItem>
                {funis.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          <SeletorSegmentado<Granularidade>
            rotulo={t("Granularidade")}
            valor={granularidade}
            aoMudar={setGranularidade}
            opcoes={[
              { valor: "dia", rotulo: t("Dia") },
              { valor: "semana", rotulo: t("Semana") },
              { valor: "mes", rotulo: t("Mês") },
            ]}
          />
        </>
      }
    >
      {janela === undefined || isLoading ? (
        <Skeleton className="h-[180px] w-full lg:h-[220px]" aria-busy="true" aria-label={t("Carregando…")} />
      ) : !serie ? (
        <ErroDoPainel
          mensagem={t("Erro ao carregar a evolução dos ganhos.")}
          tentando={isFetching}
          onRetry={() => void refetch()}
        />
      ) : serie.total === 0 && !serie.truncado ? (
        <p className="text-sm text-muted-foreground">{t("Sem ganhos no período.")}</p>
      ) : (
        <>
          {granularidade === "dia" ? (
            <CurvaDoPeriodo
              testId="ganhos-no-tempo"
              titulo={tituloDoGrafico}
              rotulos={rotulos}
              series={series}
              semTabela
            />
          ) : (
            <BarrasPorDia
              testId="ganhos-no-tempo"
              titulo={tituloDoGrafico}
              rotulos={rotulos}
              series={series}
              semTabela
            />
          )}

          <VerEmTabela
            rotulo={t("Ver em tabela (Período · Ganhos)")}
            legenda={tituloDoGrafico}
            colunas={[t("Período"), t("Ganhos")]}
            linhas={serie.baldes.map((b) => [rotuloDoBalde(b.balde, tagDoIdioma), formatar(b.ganhos)])}
          />
          {serie.truncado && (
            <p className="text-xs text-muted-foreground">
              {t("Série cortada no teto de leitura.")}
            </p>
          )}
        </>
      )}
    </CartaoDoPainel>
  );
}
