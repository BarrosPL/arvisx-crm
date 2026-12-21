"use client";

import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import * as React from "react";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { CaretLeft, CaretRight } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

/**
 * O MINICALENDÁRIO da coluna da Agenda (protótipo "Órbita", `datepicker()`).
 *
 * Não é função nova: é outra porta para a MESMA navegação dos botões
 * "Período anterior"/"Próximo período" — escolher um dia move a âncora da
 * grade para ele, como "Hoje" faz com o dia de hoje. Não marca nada e não lê
 * nada do servidor: o ponto embaixo do dia vem dos compromissos que a tela já
 * carregou para a janela visível.
 *
 * O mês mostrado acompanha a âncora; as setas do próprio minicalendário só
 * folheiam os meses, sem mexer na grade, até a pessoa escolher um dia.
 */
export function MiniCalendario({
  ancora,
  hoje,
  diasComCompromisso,
  onEscolher,
}: {
  /** O dia que a grade está mostrando (âncora local, meio-dia). */
  ancora: Date;
  /** Hoje NA ORGANIZAÇÃO, como âncora local. */
  hoje: Date;
  /** `YYYY-MM-DD` dos dias com compromisso na janela já carregada. */
  diasComCompromisso: ReadonlySet<string>;
  onEscolher: (dia: Date) => void;
}) {
  const t = useT();
  const localeDaData = useLocaleDeData();
  const chaveDaAncora = format(ancora, "yyyy-MM");
  // O mês folheado vale enquanto a âncora não muda de mês; mudou (pelas setas
  // da barra, por "Hoje" ou por um dia escolhido aqui), o minicalendário volta
  // a mostrar o mês da grade — sem efeito sincronizando estado.
  const [folheado, setFolheado] = React.useState<{ base: string; mes: Date } | null>(null);
  const mes = folheado && folheado.base === chaveDaAncora ? folheado.mes : startOfMonth(ancora);

  const dias: Date[] = [];
  for (
    let d = startOfWeek(startOfMonth(mes), { weekStartsOn: 0 });
    d <= endOfWeek(endOfMonth(mes), { weekStartsOn: 0 });
    d = addDays(d, 1)
  ) {
    dias.push(d);
  }

  return (
    <section
      data-testid="minicalendario"
      aria-label={t("Escolher data")}
      className="rounded-lg border border-border bg-surface p-3 shadow-sm"
    >
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label={t("Mês anterior")}
          onClick={() => setFolheado({ base: chaveDaAncora, mes: addMonths(mes, -1) })}
          className="grid size-9 place-items-center rounded-sm text-text-muted hover:bg-surface-elevated hover:text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
        >
          <CaretLeft size={14} weight="bold" aria-hidden />
        </button>
        <span aria-live="polite" className="font-display text-base font-semibold first-letter:uppercase">
          {format(mes, t("MMMM 'de' yyyy"), { locale: localeDaData })}
        </span>
        <button
          type="button"
          aria-label={t("Próximo mês")}
          onClick={() => setFolheado({ base: chaveDaAncora, mes: addMonths(mes, 1) })}
          className="grid size-9 place-items-center rounded-sm text-text-muted hover:bg-surface-elevated hover:text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
        >
          <CaretRight size={14} weight="bold" aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {dias.slice(0, 7).map((d) => (
          <span key={`c-${d.toISOString()}`} aria-hidden className="py-1.5 text-[11px] font-semibold uppercase text-text-subtle">
            {format(d, "EEEEE", { locale: localeDaData })}
          </span>
        ))}
        {dias.map((d) => {
          const chave = format(d, "yyyy-MM-dd");
          const doMes = isSameMonth(d, mes);
          const escolhido = isSameDay(d, ancora);
          const ehHoje = isSameDay(d, hoje);
          return (
            <button
              key={chave}
              type="button"
              data-testid={`minicalendario-${chave}`}
              aria-pressed={escolhido}
              aria-label={`${format(d, t("d 'de' MMMM"), { locale: localeDaData })}${ehHoje ? `, ${t("hoje")}` : ""}`}
              onClick={() => onEscolher(d)}
              className={cn(
                "relative h-9 rounded-sm text-sm font-medium tabular-nums transition-colors duration-fast ease-out",
                "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500",
                doMes ? "text-text" : "text-text-subtle opacity-60",
                escolhido ? "bg-cta font-bold text-cta-foreground" : "hover:bg-surface-elevated",
                ehHoje && !escolhido && "ring-[1.5px] ring-inset ring-ouro",
                ehHoje && escolhido && "ring-[1.5px] ring-inset ring-ouro",
              )}
            >
              {format(d, "d")}
              {diasComCompromisso.has(chave) ? (
                <span
                  aria-hidden
                  className={cn(
                    "absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full",
                    escolhido ? "bg-cta-foreground" : "bg-ouro",
                  )}
                />
              ) : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}
