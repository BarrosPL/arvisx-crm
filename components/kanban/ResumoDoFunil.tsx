"use client";
import { useMemo } from "react";
import { useT } from "@/hooks/i18n/useT";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { diaDeHojeLocal } from "@/lib/ai/pacing-knobs";
import { estaAtrasado } from "@/lib/kanban/filters";
import { formatSomaPorMoeda, formatValorDoNegocio, MOEDA_PADRAO, somaPorMoeda } from "@/lib/money";
import type { Lead } from "@/lib/types/leads";

/**
 * O RESUMO DO FUNIL (`.funnel-sum` do protótipo): em aberto, ganho no mês e
 * quantos estão com o próximo passo atrasado. Tudo calculado dos negócios que
 * o quadro já leu — nenhuma consulta a mais.
 *
 * - "em aberto · N leads": soma e contagem dos abertos.
 * - "ganho em <mês>": soma dos ganhos com `closed_at` no mês corrente (local).
 * - "com próximo passo atrasado": a MESMA régua do chip "Atrasados".
 */
export function ResumoDoFunil({ leads }: { leads: Lead[] }) {
  const t = useT();
  const tag = useTagDeIdioma();
  const resumo = useMemo(() => {
    const moeda = (l: Lead) => l.currency ?? MOEDA_PADRAO;
    const abertos = leads.filter((l) => l.status === "open");
    const agora = new Date();
    const ganhosNoMes = leads.filter((l) => {
      if (l.status !== "won" || !l.closed_at) return false;
      const d = new Date(l.closed_at);
      return d.getFullYear() === agora.getFullYear() && d.getMonth() === agora.getMonth();
    });
    const hoje = diaDeHojeLocal();
    return {
      emAberto: somaPorMoeda(abertos, (l) => l.value_cents, moeda),
      nAbertos: abertos.length,
      ganho: somaPorMoeda(ganhosNoMes, (l) => l.value_cents, moeda),
      atrasados: leads.filter((l) => estaAtrasado(l, hoje)).length,
    };
  }, [leads]);
  const mes = new Intl.DateTimeFormat(tag, { month: "long" }).format(new Date());
  const valor = (m: Map<string, number>) =>
    m.size === 0
      ? formatValorDoNegocio(0, MOEDA_PADRAO, { semCentavos: true })
      : formatSomaPorMoeda(m, (c, moeda) => formatValorDoNegocio(c, moeda, { semCentavos: true }));

  return (
    <div
      className="hidden flex-wrap items-baseline gap-x-6 gap-y-2 lg:flex"
      data-testid="resumo-do-funil"
    >
      <div className="flex items-baseline gap-2">
        <b className="font-display text-2xl leading-none font-semibold tracking-tight tabular-nums">{valor(resumo.emAberto)}</b>
        <span className="text-xs text-text-muted">
          {t("em aberto")} · {resumo.nAbertos} {resumo.nAbertos === 1 ? t("lead") : t("leads")}
        </span>
      </div>
      <div className="flex items-baseline gap-2">
        <b className="font-display text-2xl leading-none font-semibold tracking-tight tabular-nums">{valor(resumo.ganho)}</b>
        <span className="text-xs text-text-muted">
          {t("ganho em")} {mes}
        </span>
      </div>
      <div className="flex items-baseline gap-2">
        <b className="font-display text-2xl leading-none font-semibold tracking-tight tabular-nums text-destructive">
          {resumo.atrasados}
        </b>
        <span className="text-xs text-text-muted">{t("com próximo passo atrasado")}</span>
      </div>
    </div>
  );
}
