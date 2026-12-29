"use client";

import type * as React from "react";

import { useT } from "@/hooks/i18n/useT";
import { usePrevisaoFunil } from "@/hooks/metrics/usePrevisaoFunil";
import { formatValorDoNegocio } from "@/lib/money";
import {
  BarrasPorDia,
  CABECALHO_EM_CARTOES,
  CAIXA_DA_TABELA,
  CartaoDoPainel,
  CelulaDoPainel,
  CELULA_DE_NUMERO,
  CELULA_DO_NOME,
  COR_ANTERIOR,
  CORPO_EM_CARTOES,
  corDaSerie,
  GradeDoPainel,
  LINHA_EM_CARTAO,
  TABELA_EM_CARTOES,
  useFormatosDoPainel,
} from "@/components/painel";
import { Skeleton } from "@/components/ui/skeleton";

/** Um aviso da previsão (já passou, sem data, sem chance, fora do mensal): caixa com borda. */
function Aviso({
  titulo,
  children,
  testId,
}: {
  titulo: string;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <div className="rounded-md border border-border px-3 py-2.5 text-[13px]" data-testid={testId}>
      <p className="font-semibold">{titulo}</p>
      <div className="mt-0.5 text-text-muted tabular-nums">{children}</div>
    </div>
  );
}
/**
 * Painel "Previsão" de `/app/metrics` (issue #1535) — mês × moeda.
 *
 * Três regras de honestidade que a apresentação não pode quebrar:
 *
 * 1. **Moeda diferente não soma.** Cada moeda tem a sua coluna de saldo; não
 *    existe total único na tela, porque não existe na regra
 *    (`lib/leads/previsao.ts`).
 * 2. **"Sem data" e "sem probabilidade" aparecem.** São o que falta calibrar,
 *    não zero: somá-los em silêncio faria a promessa sumir com o valor que não
 *    foi contado.
 * 3. **As duas parcelas nunca são somadas (#3602).** O valor ÚNICO (setup,
 *    implantação, matrícula) e a RECORRÊNCIA NOVA (a mensalidade) têm colunas
 *    próprias, com o mesmo par ponderado/bruto, e nenhuma célula mostra a soma
 *    das duas: elas entram em meses diferentes do caixa. Recorrência que não é
 *    mensal não vira número mensal — aparece à parte, com o valor real.
 *
 * Os vencidos são um RECORTE dos meses, não mais dinheiro: o rótulo diz que já
 * estão somados, para ninguém somar de novo.
 */
export function PrevisaoPanel() {
  const t = useT();
  const f = useFormatosDoPainel();
  const { data, isLoading, isError } = usePrevisaoFunil();

  if (isLoading) {
    return (
      <CartaoDoPainel titulo={t("Previsão")} aria-busy="true">
        <p className="text-sm text-muted-foreground">{t("Carregando…")}</p>
        <Skeleton className="h-40 w-full" />
      </CartaoDoPainel>
    );
  }

  if (isError || !data) {
    return (
      <CartaoDoPainel titulo={t("Previsão")}>
        <p className="text-sm text-destructive">{t("Erro ao carregar a previsão.")}</p>
      </CartaoDoPainel>
    );
  }

  const vazia =
    data.meses.length === 0 &&
    data.sem_data.length === 0 &&
    data.sem_probabilidade.length === 0;

  const dinheiro = (centavos: number, moeda: string) => formatValorDoNegocio(centavos, moeda);
  // Protótipo dos painéis: barras Ponderado x Bruto do VALOR ÚNICO por mês,
  // acima da mesma tabela. Um gráfico por moeda — moeda diferente não soma
  // (regra 1), então nem divide o mesmo eixo.
  const moedasDosMeses = Array.from(new Set(data.meses.map((faixa) => faixa.moeda)));

  return (
    <CartaoDoPainel
      titulo={t("Previsão")}
      subtitulo={
        <>
          {t("Por mês previsto de fechamento.")}{" "}
          {data.fonte === "ia_quando_houver"
            ? t("Chance vinda da inteligência artificial quando existe, e da etapa quando não.")
            : t("Chance de fechamento definida em cada etapa do funil.")}
        </>
      }
    >
        {data.truncado ? (
          // O corte é DITO. Sem esta frase, a soma de um recorte da carteira
          // pareceria a previsão inteira (#4322).
          <p className="text-xs text-warning-fg" data-testid="previsao-truncada">
            {t(
              "Este funil tem mais negócios abertos do que a previsão consegue ler. Os valores abaixo são parciais.",
            )}
          </p>
        ) : null}

        {vazia ? (
          <p className="text-sm text-muted-foreground">
            {t("Nenhum negócio aberto com valor neste funil.")}
          </p>
        ) : null}

        {/* Protótipo `ads-desempenho`: gráfico (5/12) e tabela (7/12) lado a
            lado; os avisos embaixo, em duas colunas. */}
        {data.meses.length > 0 ? (
        <GradeDoPainel>
        <CelulaDoPainel colunas={5}>
        {moedasDosMeses.length > 0 ? (
          <div className="space-y-2">
            {moedasDosMeses.map((moeda) => {
              const faixas = data.meses.filter((faixa) => faixa.moeda === moeda);
              return (
                <div key={moeda} className="space-y-1">
                  {moedasDosMeses.length > 1 ? (
                    <p className="text-xs font-semibold text-text-subtle">{moeda}</p>
                  ) : null}
                  <BarrasPorDia
                    titulo={`${t("Previsão")} · ${moeda}`}
                    rotulos={faixas.map((faixa) => faixa.mes)}
                    series={[
                      {
                        nome: `${t("Valor único")} · ${t("Ponderado")}`,
                        valores: faixas.map((faixa) => faixa.unico.ponderado_cents),
                        cor: corDaSerie(0),
                      },
                      {
                        nome: `${t("Valor único")} · ${t("Bruto")}`,
                        valores: faixas.map((faixa) => faixa.unico.bruto_cents),
                        cor: COR_ANTERIOR,
                      },
                    ]}
                    formatarValor={(v) => f.dinheiro(v, moeda)}
                    formatarEixo={(v) => f.dinheiroCompacto(v, moeda)}
                    classeDaAltura="h-[200px]"
                    semTabela
                  />
                </div>
              );
            })}
          </div>
        ) : null}

        </CelulaDoPainel>
        {/* No celular a tabela vira um cartão por mês, em uma coluna: nada
            rola para o lado e nada passa dos 390px. */}
        <CelulaDoPainel colunas={7}>
          <div className={CAIXA_DA_TABELA}>
            <table className={`w-full text-[13px] ${TABELA_EM_CARTOES}`}>
              <thead className={CABECALHO_EM_CARTOES}>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th rowSpan={2} className="px-2.5 py-2 font-medium">
                    {t("Mês")}
                  </th>
                  <th rowSpan={2} className="px-2.5 py-2 font-medium">
                    {t("Moeda")}
                  </th>
                  <th colSpan={2} className="px-2.5 py-2 text-right font-medium">
                    {t("Valor único")}
                  </th>
                  <th colSpan={2} className="px-2.5 py-2 text-right font-medium">
                    {t("Recorrência nova (mensal)")}
                  </th>
                  <th rowSpan={2} className="px-2.5 py-2 text-right font-medium">
                    {t("Leads")}
                  </th>
                </tr>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-2.5 py-2 text-right font-medium">{t("Ponderado")}</th>
                  <th className="px-2.5 py-2 text-right font-medium">{t("Bruto")}</th>
                  <th className="px-2.5 py-2 text-right font-medium">{t("Ponderado")}</th>
                  <th className="px-2.5 py-2 text-right font-medium">{t("Bruto")}</th>
                </tr>
              </thead>
              <tbody className={CORPO_EM_CARTOES}>
                {data.meses.map((faixa) => (
                  <tr
                    key={`${faixa.moeda}-${faixa.mes}`}
                    className={`border-b border-border last:border-b-0 ${LINHA_EM_CARTAO}`}
                  >
                    <td className={`tabular-nums ${CELULA_DO_NOME} lg:font-normal`}>{faixa.mes}</td>
                    <td data-rotulo={t("Moeda")} className={`${CELULA_DE_NUMERO} lg:text-left`}>
                      {faixa.moeda}
                    </td>
                    <td data-rotulo={`${t("Valor único")} · ${t("Ponderado")}`} className={CELULA_DE_NUMERO}>
                      {dinheiro(faixa.unico.ponderado_cents, faixa.moeda)}
                    </td>
                    <td
                      data-rotulo={`${t("Valor único")} · ${t("Bruto")}`}
                      className={`${CELULA_DE_NUMERO} text-muted-foreground`}
                    >
                      {dinheiro(faixa.unico.bruto_cents, faixa.moeda)}
                    </td>
                    <td
                      data-rotulo={`${t("Recorrência nova (mensal)")} · ${t("Ponderado")}`}
                      className={CELULA_DE_NUMERO}
                    >
                      {dinheiro(faixa.recorrente_mensal.ponderado_cents, faixa.moeda)}
                    </td>
                    <td
                      data-rotulo={`${t("Recorrência nova (mensal)")} · ${t("Bruto")}`}
                      className={`${CELULA_DE_NUMERO} text-muted-foreground`}
                    >
                      {dinheiro(faixa.recorrente_mensal.bruto_cents, faixa.moeda)}
                    </td>
                    <td data-rotulo={t("Leads")} className={CELULA_DE_NUMERO}>
                      {faixa.n}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="pt-2 text-xs text-muted-foreground">
            {t(
              "As duas parcelas nunca são somadas: o valor único entra uma vez e a recorrência entra todo mês.",
            )}
          </p>
        </CelulaDoPainel>
        </GradeDoPainel>
        ) : null}

        {/* Os quatro avisos ficam embaixo, em duas colunas: "já passou" e "sem
            data" à esquerda, "sem chance" e "fora do mensal" à direita. Cada um
            só aparece quando existe — aviso vazio é ruído. */}
        {data.vencidos.length + data.sem_data.length + data.sem_probabilidade.length +
          data.recorrencia_nao_mensal.length >
        0 ? (
          <GradeDoPainel>
            <CelulaDoPainel colunas={6} className="flex flex-col gap-3 lg:gap-4">
              {data.vencidos.length > 0 && (
                <Aviso
                  testId="previsao-vencidos"
                  titulo={t("Data prevista já passou — estes negócios já estão somados nos meses acima")}
                >
                  {data.vencidos.map((balde) => (
                    <p key={`vencidos-${balde.moeda}`}>
                      {balde.moeda}: {dinheiro(balde.unico.ponderado_cents, balde.moeda)} ·{" "}
                      {t("bruto")} {dinheiro(balde.unico.bruto_cents, balde.moeda)} · {balde.n}{" "}
                      {t("negócios")}
                      {balde.recorrente_mensal.bruto_cents > 0
                        ? ` · ${t("recorrência mensal")}: ${t("Ponderado")} ${dinheiro(
                            balde.recorrente_mensal.ponderado_cents,
                            balde.moeda,
                          )} · ${t("Bruto")} ${dinheiro(balde.recorrente_mensal.bruto_cents, balde.moeda)}`
                        : null}
                    </p>
                  ))}
                </Aviso>
              )}
              {data.sem_data.length > 0 && (
                <Aviso titulo={t("Sem data prevista — entram, mas sem mês no cronograma")}>
                  {data.sem_data.map((balde) => (
                    <p key={`sem-data-${balde.moeda}`}>
                      {balde.moeda}: {dinheiro(balde.unico.ponderado_cents, balde.moeda)} ·{" "}
                      {t("bruto")} {dinheiro(balde.unico.bruto_cents, balde.moeda)} · {balde.n}{" "}
                      {t("leads")}
                      {balde.recorrente_mensal.bruto_cents > 0
                        ? ` · ${t("recorrência mensal")}: ${t("Ponderado")} ${dinheiro(
                            balde.recorrente_mensal.ponderado_cents,
                            balde.moeda,
                          )} · ${t("Bruto")} ${dinheiro(balde.recorrente_mensal.bruto_cents, balde.moeda)}`
                        : null}
                    </p>
                  ))}
                </Aviso>
              )}
            </CelulaDoPainel>
            <CelulaDoPainel colunas={6} className="flex flex-col gap-3 lg:gap-4">
              {data.sem_probabilidade.length > 0 && (
                <Aviso titulo={t("Sem chance definida na etapa — falta calibrar")}>
                  {data.sem_probabilidade.map((balde) => (
                    <p key={`sem-prob-${balde.moeda}`}>
                      {balde.moeda}: {dinheiro(balde.unico.bruto_cents, balde.moeda)} · {balde.n}{" "}
                      {t("leads")}
                      {balde.recorrente_mensal.bruto_cents > 0
                        ? ` · ${t("recorrência mensal")} ${t("Bruto")} ${dinheiro(
                            balde.recorrente_mensal.bruto_cents,
                            balde.moeda,
                          )}`
                        : null}
                    </p>
                  ))}
                </Aviso>
              )}
              {data.recorrencia_nao_mensal.length > 0 && (
                <Aviso titulo={t("Recorrência fora do mensal — não entra na projeção por mês")}>
                  {data.recorrencia_nao_mensal.map((balde) => (
                    <p key={`fora-do-mes-${balde.moeda}`}>
                      {balde.moeda}: {dinheiro(balde.bruto_cents, balde.moeda)} · {balde.n}{" "}
                      {t("leads")}
                    </p>
                  ))}
                </Aviso>
              )}
            </CelulaDoPainel>
          </GradeDoPainel>
        ) : null}
    </CartaoDoPainel>
  );
}
