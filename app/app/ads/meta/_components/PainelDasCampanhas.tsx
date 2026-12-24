"use client";

import {
  BarrasDeRanking,
  CartaoDeNumero,
  CartaoDoPainel,
  CelulaDoPainel,
  FaixaDeNumeros,
  GradeDoPainel,
  corDaSerie,
  useFormatosDoPainel,
} from "@/components/painel";
import { useT } from "@/hooks/i18n/useT";
import type { LinhaDeCampanha } from "@/lib/plataformas-de-anuncio/types";

import { dinheiroDaConta, resumirCampanhas } from "./resumo-das-campanhas";

/**
 * Os números e as barras do painel do Meta Ads (protótipo
 * `docs/arvisx/prototipo/dashboards/meta-ads.html`), somados das linhas que a
 * tabela já recebeu. Nenhum dado novo: ver `resumo-das-campanhas.ts`.
 *
 * A soma usa TODAS as campanhas lidas, não só as visíveis com "Só ativas": o
 * filtro é escolha de leitura da tabela, e o total do período não muda com ele.
 */
export function PainelDasCampanhas({
  linhas,
  moeda,
}: {
  linhas: LinhaDeCampanha[];
  moeda: string;
}) {
  const t = useT();
  const f = useFormatosDoPainel();
  const resumo = resumirCampanhas(linhas);
  const indicador = resumo.indicadorPrincipal ? t(resumo.indicadorPrincipal) : null;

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
        <CelulaDoPainel colunas={6}>
          <CartaoDoPainel
            titulo={t("Valor Gasto por campanha")}
            data-testid="meta-ads-gasto-por-campanha"
          >
            <BarrasDeRanking
              rotulo={t("Valor Gasto por campanha")}
              textoVazio={t("Nenhuma campanha com gasto no período.")}
              linhas={resumo.porGasto.map((l) => ({
                chave: l.campanhaId,
                rotulo: l.nome,
                valor: l.gasto ?? 0,
                exibicao: dinheiroDaConta(l.gasto, moeda),
              }))}
            />
          </CartaoDoPainel>
        </CelulaDoPainel>
        <CelulaDoPainel colunas={6}>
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
        </CelulaDoPainel>
      </GradeDoPainel>
    </>
  );
}
