"use client";

/**
 * Meta do mês e progresso no Desempenho (issue #3025, fatia 1).
 *
 * ─── Por que este painel existe ─────────────────────────────────────────────
 * A tela mostrava só o realizado. Sem ALVO não há percentual, e a comparação
 * mês a mês ficava na cabeça de quem cobra o time. Aqui estão os quatro números,
 * com a MESMA régua de barra do card de funil logo abaixo: o que muda de um
 * painel para o outro é o denominador, não o desenho.
 *
 * ─── Por que o estado chega por prop ────────────────────────────────────────
 * Quem busca é o `MetricsClient` (um pedido só para a tela). O painel recebe
 * carregando/erro/vazio/ok e por isso é medido em DOM sem banco e sem mock de
 * rede — o que precisa de prova aqui é o DESFECHO de cada estado, e o mais
 * importante deles é o VAZIO: "sem meta" é ausência de cadastro, e mostrar
 * `0 de 0` ali seria afirmar que a empresa não vendeu nada.
 *
 * ─── O caso atingido ───────────────────────────────────────────────────────
 * Percentual acima de 100 é informação (vendeu mais do que a meta), mas a barra
 * para em 100% e "quanto falta" fica ausente em vez de negativo: `-7` seria uma
 * dívida que não existe.
 */
import { useT } from "@/hooks/i18n/useT";
import { CartaoDoPainel, corDaSerie } from "@/components/painel";
import { Skeleton } from "@/components/ui/skeleton";
import type { ValoresDoPeriodo } from "@/lib/metrics/valores-do-periodo";
import { mesLegivel } from "@/lib/metas/periodo";
import { MOEDA_PADRAO, formatValorDoNegocio } from "@/lib/money";
import Link from "next/link";

export interface MetaDaEmpresa {
  id: string;
  /** #4796: `vendedor` é a meta individual — a mais estreita das três. */
  escopo: "empresa" | "funil" | "vendedor";
  /** #4796: quantidade de vendas ganhas ou valor vendido (em centavos). */
  indicador: "vendas_ganhas" | "valor_vendido";
  pipeline_id: string | null;
  pipeline_nome: string | null;
  /** #4796: dono da meta individual; `null` nas metas de empresa/funil. */
  vendedor_id: string | null;
  /** #4796: moeda do alvo em valor; `null` na meta por quantidade. */
  moeda: string | null;
  alvo: number;
  realizado: number;
  percentual: number;
  falta: number;
  atingida: boolean;
  /** #4796: projeção até o fim do mês no ritmo medido; `null` sem o que projetar. */
  projecao: number | null;
  /** #4796: em valor, o realizado veio de leitura paginada e pode ser um piso. */
  realizado_truncado: boolean;
}

export type EstadoDaMeta = "carregando" | "erro" | "vazio" | "ok";

interface Props {
  estado: EstadoDaMeta;
  /** O 1º dia do mês da meta, como `YYYY-MM-01`; nulo quando não há meta. */
  periodo: string | null;
  metas: readonly MetaDaEmpresa[];
  /** manager+: mostra a porta do cadastro em Configurações. */
  podeConfigurar: boolean;
  /**
   * As duas parcelas do período (fatia 2, item 1, da #3602). Ausente ou
   * `null` = nada a mostrar (resposta antiga ou leitura ainda sem o bloco).
   */
  valores?: ValoresDoPeriodo | null;
  /** #4796: nome de exibição de cada vendedor com meta (ausente = rótulo genérico). */
  nomes?: Readonly<Record<string, string>>;
}

/** Número da meta na UNIDADE do indicador: reais em valor, contagem em quantidade. */
function numeroDaMeta(meta: MetaDaEmpresa, valor: number): string {
  if (meta.indicador === "valor_vendido") {
    return formatValorDoNegocio(valor, meta.moeda ?? MOEDA_PADRAO);
  }
  return String(valor);
}

export function MetaDoMesPanel({
  estado,
  periodo,
  metas,
  podeConfigurar,
  valores,
  nomes,
}: Props) {
  const t = useT();
  const mes = mesLegivel(periodo);

  // Desenho do `.goal` do protótipo dos painéis (`dashboards/desempenho`):
  // nome e % grande na linha de cima, trilho grosso, "x de y" / "faltam z"
  // embaixo e a projeção em nota. Os `data-meta` continuam os mesmos.
  return (
    <CartaoDoPainel
      className="h-full"
      titulo={
        <>
          {t("Meta do mês")}
          {mes ? ` · ${mes}` : ""}
        </>
      }
      // Protótipo `ads-desempenho`: a regra do quadro é o subtítulo, sempre à
      // vista, e "Definir a meta" vai para as ferramentas do cartão.
      subtitulo={t("Fixo no mês corrente; não segue o filtro de atendente.")}
      ferramentas={
        estado === "ok" && podeConfigurar ? (
          <Link
            href="/app/settings/metas"
            className="inline-flex min-h-11 items-center text-[13px] font-semibold text-accent underline-offset-4 hover:underline lg:min-h-0"
          >
            {t("Definir a meta")}
          </Link>
        ) : undefined
      }
    >
      <div className="flex flex-col">
        {estado === "carregando" ? (
          <div
            className="flex flex-col gap-2"
            aria-busy="true"
            aria-label={t("Carregando a meta do mês")}
          >
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-full" />
          </div>
        ) : null}

        {estado === "erro" ? (
          <p className="text-sm text-muted-foreground">
            {t(
              "Não consegui carregar a meta do mês — isto é uma falha de leitura, não a ausência de meta.",
            )}
          </p>
        ) : null}

        {estado === "vazio" ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">
              {t("Nenhuma meta cadastrada para este mês.")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t(
                "Defina a meta em Configurações › Meta de vendas para ver aqui o quanto já foi feito e o quanto falta.",
              )}
            </p>
            {podeConfigurar ? (
              <div>
                <Link
                  href="/app/settings/metas"
                  className="inline-flex h-11 items-center rounded-sm border border-border-control bg-surface px-4 text-sm font-semibold text-text hover:bg-surface-elevated lg:h-[38px]"
                >
                  {t("Definir a meta")}
                </Link>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("Só quem administra a empresa define a meta.")}
              </p>
            )}
          </div>
        ) : null}

        {estado === "ok"
          ? metas.map((m) => (
              <div
                key={m.id}
                className="grid gap-1.5 border-t border-border py-2.5 first:border-t-0 first:pt-0"
                data-meta={m.indicador}
              >
                {/* `.meta-l` do protótipo `ads-desempenho`: nome e "% da meta"
                    na linha de cima, "x de y" grande, o trilho e, embaixo, o
                    que falta e a projeção. Os `data-meta` continuam os mesmos. */}
                <div className="flex items-baseline justify-between gap-2 text-[13px]">
                  <b className="min-w-0 truncate font-bold">
                    {m.escopo === "vendedor"
                      ? (nomes?.[m.vendedor_id ?? ""] ?? t("Vendedor"))
                      : m.escopo === "funil"
                        ? (m.pipeline_nome ?? t("Funil"))
                        : t("Empresa (total)")}
                  </b>
                  <span className="shrink-0 text-text-subtle">
                    <span data-meta="percentual" className="tabular-nums">
                      {m.percentual}%
                    </span>{" "}
                    {t("da meta")}
                  </span>
                </div>

                <div className="font-display text-[22px] leading-tight font-[650] tabular-nums">
                  <span data-meta="realizado">{numeroDaMeta(m, m.realizado)}</span>{" "}
                  <small className="font-sans text-[13px] font-medium text-text-subtle">
                    {t("de")}{" "}
                    <span className="tabular-nums" data-meta="alvo">
                      {numeroDaMeta(m, m.alvo)}
                    </span>{" "}
                    {m.indicador === "valor_vendido" ? t("vendidos") : t("Vendas ganhas")}
                  </small>
                </div>

                <div className="relative h-2.5 w-full overflow-hidden rounded-[5px] bg-surface-elevated">
                  <div
                    data-meta="barra"
                    className="absolute inset-y-0 left-0 rounded-[5px] transition-[width]"
                    style={{
                      width: `${Math.min(100, Math.max(0, m.percentual))}%`,
                      background: m.atingida ? "var(--color-success)" : corDaSerie(0),
                    }}
                  />
                </div>

                {/* A projeção até o fim do mês (#4796) usa o MESMO cálculo para
                    os dois indicadores: quantidade projetada em vendas, valor
                    projetado na moeda da organização. */}
                <p className="text-xs leading-[1.45] text-text-subtle">
                  <span className={m.atingida ? "font-bold text-success" : undefined}>
                    {m.atingida ? (
                      t("Meta atingida.")
                    ) : (
                      <>
                        {t("Faltam")}{" "}
                        <span className="tabular-nums" data-meta="falta">
                          {numeroDaMeta(m, m.falta)}
                        </span>{" "}
                        {t("para a meta")}
                      </>
                    )}
                  </span>
                  {m.projecao !== null ? (
                    <>
                      {" · "}
                      {t("No ritmo atual, o mês fecha em")}{" "}
                      <span className="tabular-nums" data-meta="projecao">
                        {numeroDaMeta(m, m.projecao)}
                      </span>
                    </>
                  ) : null}
                </p>

                {m.realizado_truncado ? (
                  <p className="text-xs text-muted-foreground" data-meta="piso">
                    {t("Leitura parcial: o realizado em valor soma o que foi lido no período.")}
                  </p>
                ) : null}
              </div>
            ))
          : null}

        {/* As DUAS parcelas do período (fatia 2, item 1, da #3602). Só aparecem
            quando há recorrência preenchida: quem nunca usa o campo continua
            vendo exatamente o painel de antes. Cada moeda na sua linha — somar
            dólar com real produziria um número que não existe (Régua 3). */}
        {valores && valores.negocios_com_recorrencia > 0 ? (
          <div className="flex flex-col gap-2 border-t border-border pt-2.5" data-valores="periodo">
            {valores.por_moeda.map((balde) => (
              <div
                key={balde.moeda ?? "sem-moeda"}
                className="grid grid-cols-2 gap-3 text-sm"
                data-valores="moeda"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <b className="font-display text-base font-[650] tabular-nums" data-valores="unico">
                    {formatValorDoNegocio(balde.unico_centavos, balde.moeda ?? MOEDA_PADRAO)}
                  </b>
                  <span className="text-xs text-text-subtle">{t("Vendido único")}</span>
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <b className="font-display text-base font-[650] tabular-nums">
                    <span data-valores="recorrente-mensal">
                      {formatValorDoNegocio(
                        balde.recorrente_mensal_centavos,
                        balde.moeda ?? MOEDA_PADRAO,
                      )}
                    </span>
                    {t("/mês")}
                  </b>
                  <span className="text-xs text-text-subtle">
                    {t("Recorrência nova (mensal)")} ·{" "}
                    <span data-valores="com-recorrencia">
                      {balde.negocios_com_recorrencia}{" "}
                      {balde.negocios_com_recorrencia === 1
                        ? t("negócio com recorrência")
                        : t("leads com recorrência")}
                    </span>
                  </span>
                </div>
              </div>
            ))}
            {valores.truncado ? (
              <p className="text-xs text-muted-foreground" data-valores="piso">
                {t("Leitura parcial: as parcelas somam o que foi lido no período.")}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </CartaoDoPainel>
  );
}
