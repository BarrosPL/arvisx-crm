"use client";

import { useT } from "@/hooks/i18n/useT";
import {
  CartaoDeNumero,
  CartaoDoPainel,
  CurvaDoPeriodo,
  FaixaDeNumeros,
  corDaSerie,
  useFormatosDoPainel,
} from "@/components/painel";

/** Um relatório salvo, só com o que a tabela da tela já carrega. */
export interface DiaDoPainel {
  /** `YYYY-MM-DD`, no fuso da empresa. */
  dia: string;
  novas: number | null;
  comEntrada: number | null;
}

/**
 * O topo de Relatórios do dia: os números somados das MESMAS linhas da tabela
 * logo abaixo (até 120 relatórios) e o "Dia a dia" com as duas colunas dela em
 * linha. Nenhuma consulta nova: `linhas` é a lista que a página já leu.
 *
 * `diasDaJanela` conta do relatório mais antigo da lista até hoje (fuso da
 * empresa), para a nota "Nos últimos N dias".
 */
export function PainelDosRelatorios({
  linhas,
  automaticos,
  diasDaJanela,
}: {
  /** Do mais antigo ao mais novo (ordem do gráfico). */
  linhas: readonly DiaDoPainel[];
  automaticos: number;
  diasDaJanela: number;
}) {
  const t = useT();
  const f = useFormatosDoPainel();
  const soma = (valores: Array<number | null>) => valores.reduce<number>((a, v) => a + (v ?? 0), 0);
  const novas = linhas.map((l) => l.novas);
  const comEntrada = linhas.map((l) => l.comEntrada);
  const notaDaSoma = t("Soma dos {n} relatórios da tabela").replace(
    "{n}",
    f.inteiro(linhas.length),
  );

  return (
    <>
      <FaixaDeNumeros colunas={3} umaColunaNoCelular rotulo={t("Relatórios do dia")}>
        <CartaoDeNumero
          testId="relatorios-numero-salvos"
          rotulo={t("Relatórios salvos")}
          valor={f.inteiro(linhas.length)}
          nota={t(
            diasDaJanela === 1
              ? "No último dia · {n} automáticos"
              : "Nos últimos {dias} dias · {n} automáticos",
          )
            .replace("{dias}", f.inteiro(diasDaJanela))
            .replace("{n}", f.inteiro(automaticos))}
        />
        <CartaoDeNumero
          testId="relatorios-numero-novas"
          rotulo={t("Conversas novas")}
          valor={f.inteiro(soma(novas))}
          nota={notaDaSoma}
          destaque
        />
        <CartaoDeNumero
          testId="relatorios-numero-com-entrada"
          rotulo={t("Com mensagem do cliente")}
          valor={f.inteiro(soma(comEntrada))}
          nota={notaDaSoma}
        />
      </FaixaDeNumeros>

      <CartaoDoPainel
        titulo={t("Dia a dia")}
        subtitulo={t("As duas colunas da tabela abaixo, em linha.")}
      >
        <CurvaDoPeriodo
          testId="relatorios-dia-a-dia"
          titulo={t("Conversas por dia nos relatórios")}
          rotuloDoEixo={t("Dia")}
          rotulos={linhas.map((l) => `${l.dia.slice(8, 10)}/${l.dia.slice(5, 7)}`)}
          rotulosLongos={linhas.map((l) => l.dia)}
          series={[
            { nome: t("Conversas novas"), valores: novas, cor: corDaSerie(0), area: false },
            {
              nome: t("Com mensagem do cliente"),
              valores: comEntrada,
              cor: corDaSerie(1),
              area: false,
            },
          ]}
        />
      </CartaoDoPainel>
    </>
  );
}
