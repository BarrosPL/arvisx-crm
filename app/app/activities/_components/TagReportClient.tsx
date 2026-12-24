"use client";

import Link from "next/link";
import { useEffect } from "react";

import { EmptyState } from "@/components/empty";
import {
  CartaoDoPainel,
  CelulaDoPainel,
  EsqueletoDoPainel,
  GradeDoPainel,
  corDaSerie,
} from "@/components/painel";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useT } from "@/hooks/i18n/useT";
import { useTagReport } from "@/hooks/reports/useTagReport";
import { esperaLegivel, type LinhaDeEtiqueta } from "@/lib/reports/etiquetas";
import { Tag } from "@/lib/ui/icons";

import { ConversasPorEtiqueta } from "./ConversasPorEtiqueta";

/**
 * A PERGUNTA: qual assunto ocupou a operação neste período.
 *
 * Mesmo desenho de estados da aba Atividades (carregando, erro, vazio) — duas
 * abas com dois vocabulários de "sem dado" seriam a mesma tela contada em duas
 * línguas. Nada aqui recalcula: volume, desfecho, espera e `fatia` vêm todos da
 * rota (#1888), que já declarou o denominador.
 *
 * Sem CSV na primeira versão: o corpo da #1891 diz "não medido", então é
 * decisão de produto pendente, não código faltando.
 *
 * Painel (protótipo `dashboards/atividades.html?aba=etiquetas`): à esquerda as
 * barras abertas x resolvidas por etiqueta, à direita a MESMA tabela, com a
 * Fatia em barra. O Período e a contagem moram na fileira das abas
 * (`Relatorios`): esta aba recebe `dias` e devolve a contagem por `aoContar`.
 */

/**
 * Célula de número que, no celular, vira "Rótulo valor" dentro do cartão da
 * etiqueta: o cabeçalho some abaixo de `md` e o rótulo vem do `data-rotulo`.
 * Só classes `max-lg:` — no computador é a tabela de sempre.
 */
const CELULA_DE_NUMERO =
  "text-right tabular-nums max-lg:p-0 max-lg:text-left max-lg:before:mr-1 max-lg:before:text-muted-foreground max-lg:before:content-[attr(data-rotulo)]";

export function TagReportClient({
  dias = 7,
  aoContar,
}: {
  dias?: number;
  aoContar?: (total: number | null) => void;
}) {
  const t = useT();
  const { data, isLoading, isError } = useTagReport(dias);

  const relatorio = data?.data;
  // Período sem dado não tem contagem (como antes: a frase só aparecia com tabela).
  const totalInformado = relatorio && !relatorio.sem_dados ? relatorio.total_etiquetagens : null;
  useEffect(() => {
    aoContar?.(totalInformado);
  }, [aoContar, totalInformado]);

  if (isLoading) {
    return (
      <GradeDoPainel>
        <CelulaDoPainel colunas={5}>
          <EsqueletoDoPainel forma="ranking" />
        </CelulaDoPainel>
        <CelulaDoPainel colunas={7}>
          <EsqueletoDoPainel forma="ranking" />
        </CelulaDoPainel>
      </GradeDoPainel>
    );
  }

  if (isError || !relatorio) {
    return (
      <p
        className="rounded-md border border-error-fg/30 bg-error-bg px-4 py-3 text-sm text-error-fg"
        role="alert"
      >
        {t("Erro ao carregar o relatório.")}
      </p>
    );
  }

  const { linhas, sem_dados, motivo, truncado } = relatorio;
  const maiorFatia = Math.max(0, ...linhas.map((l) => l.fatia));

  if (sem_dados) {
    // Duas ausências, ditas pela rota: sem etiqueta em uso é vocabulário que
    // ninguém escreveu; sem conversa etiquetada é período que não teve fio.
    // Só o motivo escolhe a frase — adivinhar pelo tamanho da lista mentiria
    // num dos dois casos.
    return (
      <EmptyState
        icon={Tag}
        headline={
          motivo === "nenhuma_etiqueta_em_uso"
            ? t("Nenhuma etiqueta em uso")
            : t("Nenhuma conversa com etiqueta neste período")
        }
        subcopy={t(
          "Aplique etiquetas às conversas ou aumente o período — é por etiqueta que se vê qual assunto ocupa a operação.",
        )}
        primary={{ label: t("Ver conversas"), href: "/app/inbox" }}
      />
    );
  }

  return (
    <GradeDoPainel>
      <CelulaDoPainel colunas={5}>
        <CartaoDoPainel
          titulo={t("Conversas por etiqueta")}
          subtitulo={t("Abertas e resolvidas, os mesmos números da tabela.")}
        >
          <ConversasPorEtiqueta linhas={linhas} />
        </CartaoDoPainel>
      </CelulaDoPainel>
      <CelulaDoPainel colunas={7}>
        <CartaoDoPainel titulo={t("O que mais ocupou a operação")}>
          <Table data-testid="tabela-por-etiqueta" className="max-lg:block">
            <TableHeader className="max-lg:hidden">
              <TableRow>
                <TableHead>{t("Etiqueta")}</TableHead>
                <TableHead className="text-right">{t("Conversas")}</TableHead>
                <TableHead className="text-right">{t("Abertas")}</TableHead>
                <TableHead className="text-right">{t("Resolvidas")}</TableHead>
                <TableHead className="text-right">{t("Espera média")}</TableHead>
                <TableHead className="w-44">{t("Fatia")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="max-lg:block">
              {linhas.map((linha: LinhaDeEtiqueta) => (
                <TableRow
                  key={linha.etiqueta}
                  data-testid="linha-de-etiqueta"
                  className="max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-3 max-lg:py-2"
                >
                  <TableCell className="max-lg:col-span-2 max-lg:p-0">
                    {/* O "e daí" da linha: lista que não leva ao trabalho é
                        decoração. Um marcador por vez (#1886 é o filtro de
                        várias), então o link carrega UMA etiqueta.
                        `filter=all` porque sem ele o Inbox abre na Fila, que
                        esconde as resolvidas e as que têm dono — e a linha
                        conta as duas. */}
                    <Link
                      href={`/app/inbox?filter=all&tag=${encodeURIComponent(linha.etiqueta)}`}
                      data-testid="link-de-etiqueta"
                      className="text-accent underline underline-offset-2 max-lg:inline-flex max-lg:min-h-11 max-lg:items-center"
                    >
                      {linha.etiqueta}
                    </Link>
                  </TableCell>
                  <TableCell data-rotulo={t("Conversas")} className={CELULA_DE_NUMERO}>
                    {linha.conversas}
                  </TableCell>
                  <TableCell data-rotulo={t("Abertas")} className={CELULA_DE_NUMERO}>
                    {linha.abertas}
                  </TableCell>
                  <TableCell data-rotulo={t("Resolvidas")} className={CELULA_DE_NUMERO}>
                    {linha.resolvidas}
                  </TableCell>
                  <TableCell data-rotulo={t("Espera média")} className={CELULA_DE_NUMERO}>
                    {esperaLegivel(linha.espera_media_segundos)}
                  </TableCell>
                  <TableCell className="max-lg:col-span-2 max-lg:px-0">
                    <div className="flex items-center gap-2">
                      {/* Fatia em barra (o `cellbar` do protótipo): a maior
                          fatia enche o trilho, e o número continua escrito. */}
                      <div
                        className="relative h-2 flex-1 overflow-hidden rounded-[4px] bg-surface-3"
                        aria-hidden
                      >
                        <div
                          className="absolute inset-y-0 left-0 min-w-0.5 rounded-r-[4px]"
                          data-largura={(maiorFatia > 0
                            ? (100 * linha.fatia) / maiorFatia
                            : 0
                          ).toFixed(1)}
                          style={{
                            width: `${maiorFatia > 0 ? (100 * linha.fatia) / maiorFatia : 0}%`,
                            background: corDaSerie(0),
                          }}
                        />
                      </div>
                      <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">
                        {linha.fatia}%
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {truncado && (
            <p className="mt-3 text-xs text-muted-foreground" data-testid="aviso-de-corte">
              {/* A tabela é AGREGADA: o corte não encurta uma lista, ele
                  deixa de fora as conversas mais antigas da conta (a rota
                  lê por service_started_at desc até o teto de páginas). */}
              {t(
                "O período passou do limite de leitura: os números contam só as conversas mais recentes.",
              )}
            </p>
          )}
        </CartaoDoPainel>
      </CelulaDoPainel>
    </GradeDoPainel>
  );
}
