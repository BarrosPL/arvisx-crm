"use client";

/**
 * Relatório "PERDAS" (issue #1537) — por motivo, por categoria e pela etapa de
 * onde o negócio saiu, em quantidade e em valor POR MOEDA.
 *
 * As tabelas são as chaves de `agruparPerdas`, na ordem que ela devolve (maior
 * primeiro): a conta mora em `lib/metrics/perdas.ts`, testada, e esta tela só
 * apresenta — reimplementar a soma aqui faria a tela e o teste dizerem coisas
 * diferentes.
 *
 * Só manager+ (a rota é manager+): é o funil inteiro, não o pedaço de quem
 * olha.
 */
import { useState } from "react";

import {
  BarrasDeRanking,
  CartaoDoPainel,
  CelulaDoPainel,
  COR_ANTERIOR,
  EsqueletoDoPainel,
  GradeDoPainel,
  SeletorSegmentado,
} from "@/components/painel";
import type { JanelaDeMetricas } from "@/lib/metrics/periodo-do-desempenho";
import { ErroDoPainel } from "./ErroDoPainel";
import { useT } from "@/hooks/i18n/useT";
import { rotuloDoMotivoDePerda } from "@/lib/schemas/leads";
import { SEM_CATEGORIA, SEM_ETAPA, SEM_MOEDA, SEM_MOTIVO } from "@/lib/metrics/perdas";
import { usePerdasMetrics } from "@/hooks/metrics/usePerdasMetrics";
import { formatValorDoNegocio } from "@/lib/money";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
function formataMoeda(moeda: string, cents: number): string {
  if (!/^[A-Z]{3}$/.test(moeda)) return "—";
  return formatValorDoNegocio(cents, moeda);
}

/** Os rótulos que o SERVIDOR põe no lugar da ausência: texto do produto, traduzível. */
const SENTINELAS = new Set<string>([SEM_MOTIVO, SEM_CATEGORIA, SEM_ETAPA, SEM_MOEDA]);

type Corte = "motivo" | "categoria" | "etapa";

/**
 * Desenho do protótipo dos painéis (`dashboards/desempenho`): as três tabelas
 * viraram UM ranking em barras com o seletor Por motivo / Por categoria / Por
 * etapa de saída. Os números são os mesmos de antes, na ordem que
 * `agruparPerdas` devolve; a ausência ("Sem motivo registrado", "Etapa
 * desconhecida") fica na cor recessiva.
 */
export function PerdasPanel({ janela }: { janela: JanelaDeMetricas }) {
  const t = useT();
  const [corte, setCorte] = useState<Corte>("motivo");
  const { data, isLoading, isError, isFetching, refetch } = usePerdasMetrics(janela);
  if (janela === undefined || isLoading)
    return (
      <CartaoDoPainel className="h-full" titulo={t("Perdas")}>
        <p className="text-sm text-muted-foreground">{t("Carregando…")}</p>
        <EsqueletoDoPainel forma="ranking" quantidade={3} />
      </CartaoDoPainel>
    );
  if (isError || !data)
    return <ErroDoPainel mensagem={t("Erro ao carregar o relatório de perdas.")} tentando={isFetching} onRetry={() => void refetch()} />;

  const relatorio = data.data;
  const linhas =
    corte === "motivo" ? relatorio.porMotivo : corte === "categoria" ? relatorio.porCategoria : relatorio.porEtapa;
  // Nome de etapa e motivo próprio são dado; o motivo canônico e as
  // sentinelas são texto do produto.
  const rotulo = (chave: string) => {
    if (chave === SEM_MOTIVO) return t(SEM_MOTIVO);
    // Literal: `SEM_CATEGORIA` vem de outro módulo, e a chave tem de estar à vista.
    if (chave === SEM_CATEGORIA) return t("Sem categoria");
    if (chave === SEM_ETAPA) return t(SEM_ETAPA);
    if (chave === SEM_MOEDA) return t(SEM_MOEDA);
    if (corte === "motivo") {
      const canonico = rotuloDoMotivoDePerda(chave);
      return canonico === chave ? chave : t(canonico);
    }
    return chave;
  };

  return (
    <CartaoDoPainel
      className="h-full"
      titulo={t("Perdas")}
      subtitulo={
        <>
          {t("Por motivo, categoria e etapa de saída — quantidade e valor por moeda.")}
          {relatorio.truncado ? ` ${t("Cortado no limite de leitura.")}` : ""}
        </>
      }
      ferramentas={
        <SeletorSegmentado<Corte>
          rotulo={t("Perdas")}
          // No celular as três abas dividem a linha e o texto quebra em vez de
          // passar da borda ("Por etapa de saída" é o mais longo).
          className="max-lg:w-full max-lg:[&>button]:px-2 max-lg:[&>button]:leading-tight max-lg:[&>button]:whitespace-normal"
          valor={corte}
          aoMudar={setCorte}
          opcoes={[
            { valor: "motivo", rotulo: t("Por motivo"), testId: "perdas-por-motivo" },
            { valor: "categoria", rotulo: t("Por categoria"), testId: "perdas-por-categoria" },
            { valor: "etapa", rotulo: t("Por etapa de saída"), testId: "perdas-por-etapa" },
          ]}
        />
      }
      rodape={t("Moedas nunca são somadas entre si: cada balde é o total da própria moeda.")}
    >
      {/* Protótipo `ads-desempenho`: o ranking e o "Valor por moeda" lado a
          lado no computador; sem perda, só a frase. Perda é desfecho ruim: as
          barras ficam na cor recessiva, sentinelas incluídas. */}
      {linhas.length === 0 ? (
        <p className="text-[13px] text-text-subtle">{t("Nenhuma perda na janela.")}</p>
      ) : (
      <GradeDoPainel>
      <CelulaDoPainel colunas={7}>
      <BarrasDeRanking
        rotulo={t("Perdas")}
        textoVazio={t("Nenhuma perda na janela.")}
        linhas={linhas.map((linha) => ({
          chave: linha.chave,
          rotulo: rotulo(linha.chave),
          valor: linha.quantidade,
          depois: t("leads"),
          cor: COR_ANTERIOR,
          testId: SENTINELAS.has(linha.chave) ? "perda-sem-registro" : undefined,
        }))}
      />
      </CelulaDoPainel>

      <CelulaDoPainel colunas={5} className="space-y-2">
        <h3 className="font-mono text-[11px] leading-none font-semibold tracking-[.08em] text-text-subtle uppercase">{t("Valor por moeda")}</h3>
        <Table className={TABELA_LISTA_NO_CELULAR}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("Moeda")}</TableHead>
              <TableHead className="text-right">{t("Leads")}</TableHead>
              <TableHead className="text-right">{t("Valor")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {relatorio.porMoeda.map((m) => (
              <TableRow key={m.moeda}>
                <TableCell>{m.moeda === SEM_MOEDA ? t(SEM_MOEDA) : m.moeda}</TableCell>
                <TableCell className="text-right tabular-nums">{m.quantidade}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formataMoeda(m.moeda, m.valor_cents)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CelulaDoPainel>
      </GradeDoPainel>
      )}
    </CartaoDoPainel>
  );
}
