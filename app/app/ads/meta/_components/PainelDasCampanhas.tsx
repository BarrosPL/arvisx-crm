"use client";

import { useState } from "react";

import {
  BarraDeProporcao,
  BarrasDeRanking,
  CartaoDeNumero,
  CartaoDoPainel,
  CelulaDoPainel,
  COR_ANTERIOR,
  corDaSerie,
  FaixaDeNumeros,
  GradeDoPainel,
  Legenda,
  SeletorSegmentado,
  useFormatosDoPainel,
} from "@/components/painel";
import { useT } from "@/hooks/i18n/useT";
import type { LinhaDeCampanha } from "@/lib/plataformas-de-anuncio/types";

import { dinheiroDaConta, resumirCampanhas } from "./resumo-das-campanhas";
import { ESTADO_LEGIVEL } from "./TabelaDeCampanhas";

/**
 * Os números e os quadros do painel do Meta Ads (protótipo
 * `docs/arvisx/prototipo/ads-desempenho`), somados das linhas que a tabela já
 * recebeu. Nenhum dado novo: ver `resumo-das-campanhas.ts`. Gasto por dia e
 * comparação com o período anterior pediriam leitura nova e ficaram de fora.
 *
 * A soma usa TODAS as campanhas lidas, não só as visíveis com "Só ativas": o
 * filtro é escolha de leitura da tabela, e o total do período não muda com ele.
 */

/** Seletor "Com gasto · Todas": o mesmo na lista e na tabela. */
export type FiltroDeGasto = "com" | "todas";

/** Quantas campanhas a lista mostra em "Todas"; o resto fica na tabela. */
export const PRIMEIRAS_DA_LISTA = 8;

/** O rótulo do seletor com a contagem miúda ao lado (`.seg .ct` do protótipo). */
export function OpcaoComContagem({ rotulo, contagem }: { rotulo: string; contagem: string }) {
  return (
    <>
      {rotulo}
      <span className="font-mono text-[11px] font-medium text-text-subtle">{contagem}</span>
    </>
  );
}

/** O link "Ver … na tabela" (`.lnk`): 44px de alvo no celular. */
function LinkDaTabela({ children, aoClicar }: { children: React.ReactNode; aoClicar?: () => void }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      className="inline-flex min-h-11 items-center text-[13px] font-semibold text-accent hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden lg:min-h-0"
    >
      {children}
    </button>
  );
}

/** Célula da grade cujo último cartão estica até o fim da linha (`.stretch` do protótipo). */
const COLUNA_QUE_ESTICA = "flex flex-col gap-3 lg:gap-4 lg:[&>*:last-child]:flex-1";

export function PainelDasCampanhas({
  linhas,
  moeda,
  aoVerTodasNaTabela,
}: {
  linhas: LinhaDeCampanha[];
  moeda: string;
  /** "Ver todas na tabela": a tela põe a tabela em "Todas" e rola até ela. */
  aoVerTodasNaTabela?: () => void;
}) {
  const t = useT();
  const f = useFormatosDoPainel();
  const resumo = resumirCampanhas(linhas);
  const indicador = resumo.indicadorPrincipal ? t(resumo.indicadorPrincipal) : null;

  const [filtro, setFiltro] = useState<FiltroDeGasto>("com");
  const listaDoFiltro =
    filtro === "com" ? resumo.comGasto : resumo.todasPorGasto.slice(0, PRIMEIRAS_DA_LISTA);
  const maiorGasto = resumo.comGasto[0]?.gasto ?? 0;

  const rodapeDoGasto =
    filtro === "com" ? (
      resumo.semGasto > 0 ? (
        <>
          {(resumo.semGasto === 1
            ? t("{n} campanha sem gasto no período.")
            : t("{n} campanhas sem gasto no período.")
          ).replace("{n}", f.inteiro(resumo.semGasto))}{" "}
          <LinkDaTabela aoClicar={aoVerTodasNaTabela}>{t("Ver todas na tabela")}</LinkDaTabela>
        </>
      ) : null
    ) : resumo.quantidade > PRIMEIRAS_DA_LISTA ? (
      <>
        {t("Mostrando {a} de {b}.")
          .replace("{a}", f.inteiro(PRIMEIRAS_DA_LISTA))
          .replace("{b}", f.inteiro(resumo.quantidade))}{" "}
        <LinkDaTabela aoClicar={aoVerTodasNaTabela}>
          {t("Ver as {n} na tabela").replace("{n}", f.inteiro(resumo.quantidade))}
        </LinkDaTabela>
      </>
    ) : null;

  const maiorImpressao = Math.max(0, ...resumo.comGasto.map((l) => l.impressoes ?? 0));
  const largura = (v: number | null) =>
    maiorImpressao > 0 && v !== null && v > 0 ? Math.min(100, (100 * v) / maiorImpressao) : 0;

  const partes = resumo.divisao.map((p, i) => ({
    chave: p.chave,
    rotulo: p.nome ?? t("Outros"),
    valor: p.gasto,
    fracao: p.fracao,
    cor: p.chave === "outros" ? COR_ANTERIOR : corDaSerie(i),
  }));

  return (
    <>
      <FaixaDeNumeros colunas={4} rotulo={t("Números do período")} data-testid="meta-ads-numeros">
        <CartaoDeNumero
          testId="meta-ads-total-gasto"
          destaque
          rotulo={t("Valor Gasto")}
          valor={dinheiroDaConta(resumo.gasto, moeda)}
          nota={t("Soma das {n} campanhas da tabela").replace("{n}", f.inteiro(resumo.quantidade))}
        />
        <CartaoDeNumero
          testId="meta-ads-total-impressoes"
          rotulo={t("Impressões")}
          valor={f.inteiro(resumo.impressoes)}
          nota={t("Soma das campanhas")}
        />
        <CartaoDeNumero
          testId="meta-ads-total-campanhas"
          rotulo={t("Campanhas")}
          valor={f.inteiro(resumo.quantidade)}
          nota={t("{n} com status Ativa").replace("{n}", f.inteiro(resumo.ativas))}
        />
        <CartaoDeNumero
          testId="meta-ads-total-resultados"
          rotulo={indicador ? `${t("Resultados")} (${indicador})` : t("Resultados")}
          valor={f.inteiro(resumo.resultadosDoPrincipal)}
          nota={
            indicador
              ? t("Soma só das campanhas com este indicador")
              : t("Nenhuma campanha com indicador de resultado")
          }
        />
      </FaixaDeNumeros>

      <GradeDoPainel>
        <CelulaDoPainel colunas={7} className={COLUNA_QUE_ESTICA}>
          <CartaoDoPainel
            titulo={t("Valor Gasto por campanha")}
            data-testid="meta-ads-gasto-por-campanha"
            ferramentas={
              <SeletorSegmentado<FiltroDeGasto>
                rotulo={t("Valor Gasto por campanha")}
                valor={filtro}
                aoMudar={setFiltro}
                opcoes={[
                  {
                    valor: "com",
                    rotulo: (
                      <OpcaoComContagem
                        rotulo={t("Com gasto")}
                        contagem={f.inteiro(resumo.comGasto.length)}
                      />
                    ),
                  },
                  {
                    valor: "todas",
                    rotulo: (
                      <OpcaoComContagem rotulo={t("Todas")} contagem={f.inteiro(resumo.quantidade)} />
                    ),
                  },
                ]}
              />
            }
            rodape={rodapeDoGasto}
          >
            <BarrasDeRanking
              rotulo={t("Valor Gasto por campanha")}
              textoVazio={t("Nenhuma campanha com gasto no período.")}
              maximo={maiorGasto}
              linhas={listaDoFiltro.map((l) => ({
                chave: l.campanhaId,
                rotulo: l.nome,
                valor: l.gasto ?? 0,
                exibicao: dinheiroDaConta(l.gasto, moeda),
              }))}
            />
          </CartaoDoPainel>

          <CartaoDoPainel
            titulo={t("Impressões e alcance")}
            subtitulo={t("Campanhas com gasto no período. Frequência = impressões ÷ alcance.")}
            data-testid="meta-ads-impressoes-e-alcance"
            ferramentas={
              <Legenda
                itens={[
                  { rotulo: t("Impressões"), cor: corDaSerie(0) },
                  { rotulo: t("Alcance"), cor: COR_ANTERIOR },
                ]}
              />
            }
          >
            {resumo.comGasto.length === 0 ? (
              <BarrasDeRanking linhas={[]} textoVazio={t("Nenhuma campanha com gasto no período.")} />
            ) : (
              <ul className="grid gap-3" aria-label={t("Impressões e alcance")}>
                {resumo.comGasto.map((l) => (
                  <li key={l.campanhaId} className="grid gap-1">
                    <div className="flex justify-between gap-2.5 text-[13px]">
                      <span className="min-w-0 truncate" title={l.nome}>
                        {l.nome}
                      </span>
                      <b className="font-bold whitespace-nowrap tabular-nums">
                        {f.inteiro(l.impressoes)} · {f.inteiro(l.alcance)}{" "}
                        <span className="font-medium text-text-subtle">
                          · {t("freq.")}{" "}
                          {l.frequencia === null
                            ? "—"
                            : l.frequencia.toLocaleString("pt-BR", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                        </span>
                      </b>
                    </div>
                    {[
                      { v: l.impressoes, cor: corDaSerie(0) },
                      { v: l.alcance, cor: COR_ANTERIOR },
                    ].map((barra, i) => (
                      <span
                        key={i}
                        aria-hidden
                        className="block h-2 overflow-hidden rounded-[4px] bg-surface-elevated"
                      >
                        <span
                          className="block h-full min-w-[3px] rounded-[4px]"
                          style={{ width: `${largura(barra.v)}%`, background: barra.cor }}
                        />
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </CartaoDoPainel>
        </CelulaDoPainel>

        <CelulaDoPainel colunas={5} className={COLUNA_QUE_ESTICA}>
          <CartaoDoPainel
            titulo={t("Custo por Resultado")}
            subtitulo={
              indicador
                ? t("Comparado só entre campanhas do mesmo indicador: {indicador}.").replace(
                    "{indicador}",
                    indicador,
                  )
                : undefined
            }
            data-testid="meta-ads-custo-por-resultado"
          >
            <BarrasDeRanking
              rotulo={t("Custo por Resultado")}
              cor={corDaSerie(1)}
              textoVazio={t("Nenhuma campanha com custo por resultado no período.")}
              linhas={resumo.custoDoPrincipal.map((l) => ({
                chave: l.campanhaId,
                rotulo: l.nome,
                valor: l.resultado.custoPorResultado ?? 0,
                exibicao: dinheiroDaConta(l.resultado.custoPorResultado, moeda),
                depois: `· ${f.inteiro(l.resultado.valor)} ${t("resultados")}`,
              }))}
            />
          </CartaoDoPainel>

          <CartaoDoPainel
            titulo={t("Divisão do Valor Gasto")}
            subtitulo={t("Parte de cada campanha no total do período.")}
            data-testid="meta-ads-divisao-do-gasto"
          >
            {partes.length === 0 ? (
              <BarrasDeRanking linhas={[]} textoVazio={t("Nenhuma campanha com gasto no período.")} />
            ) : (
              <>
                <BarraDeProporcao
                  semLegenda
                  partes={partes.map((p) => ({ rotulo: p.rotulo, valor: p.valor, cor: p.cor }))}
                  formatarValor={(v) => dinheiroDaConta(v, moeda)}
                />
                <ul className="grid gap-2">
                  {partes.map((p) => (
                    <li
                      key={p.chave}
                      className="grid grid-cols-[12px_minmax(0,1fr)_auto_auto] items-center gap-2 text-[13px]"
                    >
                      <i aria-hidden className="size-2.5 rounded-[3px]" style={{ background: p.cor }} />
                      <span className="truncate" title={p.rotulo}>
                        {p.rotulo}
                      </span>
                      <b className="tabular-nums">{dinheiroDaConta(p.valor, moeda)}</b>
                      <em className="min-w-[46px] text-right text-text-subtle not-italic tabular-nums">
                        {f.porcentagem(p.fracao, 1)}
                      </em>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CartaoDoPainel>

          <CartaoDoPainel
            titulo={t("Status das campanhas")}
            subtitulo={t("Das {n} campanhas lidas no período.").replace(
              "{n}",
              f.inteiro(resumo.quantidade),
            )}
            data-testid="meta-ads-status-das-campanhas"
          >
            <BarrasDeRanking
              rotulo={t("Status das campanhas")}
              maximo={resumo.quantidade}
              linhas={resumo.porStatus.map((s) => ({
                chave: s.status ?? "__sem_status__",
                rotulo: s.status ? t(ESTADO_LEGIVEL[s.status] ?? s.status) : "—",
                valor: s.quantidade,
                cor: s.status === "ACTIVE" ? corDaSerie(0) : COR_ANTERIOR,
              }))}
            />
          </CartaoDoPainel>
        </CelulaDoPainel>
      </GradeDoPainel>
    </>
  );
}
