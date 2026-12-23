"use client";

import { addDays, format, startOfWeek } from "date-fns";
import * as React from "react";

import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Button } from "@/components/ui/button";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { dataDeParede, diaLocalISO } from "@/lib/agenda/fuso";
import type { HorarioPublicado } from "@/lib/agenda/grade-interativa";
import { cn } from "@/lib/utils";

import { corDaTrilha } from "../paleta";
import type { Agendamento, Pessoa } from "../tipos";

/**
 * A AGENDA DO CELULAR EM LISTA — o desenho do protótipo `mobile-novo`
 * (`#/agenda`, `m-telas.js` › `agenda()`): no lugar da grade de horas, um grupo
 * por dia ("Hoje · sexta, 11", "Segunda, 14 de dezembro"…), um cartão por
 * compromisso (hora de começo e de fim, título, cliente · quem atende, a faixa
 * da cor de quem atende à esquerda), a faixa listrada "Ocupado" do Google e, no
 * fim de cada dia, o botão tracejado "Horário livre … — marcar".
 *
 * Na visão Dia vem antes a faixa dos sete dias da semana (`.daystrip`), com o
 * ponto em quem tem compromisso; tocar num dia leva a ele. Dia sem nada mostra
 * "Dia livre" com "Marcar horário".
 *
 * Os dias da semana são os mesmos da grade do computador (`GradeDaAgenda`):
 * só os dias de atendimento da empresa, mais hoje e todo dia com compromisso
 * (nada some). Arrastar para remarcar não existe no toque: Remarcar e Cancelar
 * moram no compromisso aberto, como o protótipo manda.
 *
 * Os `data-testid` dos cartões são os da grade (`agendamento-<id>`): só um dos
 * dois desenhos é montado por vez (`useTelaDeCelular`).
 */
export function ListaDaAgendaNoCelular({
  visao,
  ancora,
  agora,
  fuso,
  pessoas,
  agendamentos,
  diasDeAtendimento,
  horariosPorDia,
  onAbrirAgendamento,
  onMarcarEm,
  onEscolherDia,
  onNovo,
}: {
  visao: "dia" | "semana";
  ancora: Date;
  agora: Date;
  fuso: string;
  pessoas: Pessoa[];
  agendamentos: Agendamento[];
  diasDeAtendimento?: number[];
  /** Horários publicados por dia (`yyyy-MM-dd` no fuso da organização). */
  horariosPorDia: Record<string, HorarioPublicado[]>;
  onAbrirAgendamento?: (id: string) => void;
  /** Ausente = só leitura (sem tipo, sem papel ou grade travada): sem "Horário livre". */
  onMarcarEm?: (instante: string) => void;
  /** A faixa de dias da visão Dia leva a outro dia. */
  onEscolherDia?: (dia: Date) => void;
  /** "Marcar horário" do dia livre (abre a marcação sem horário escolhido). */
  onNovo?: () => void;
}) {
  const t = useT();
  const locale = useLocaleDeData();
  const hojeISO = diaLocalISO(agora, fuso);
  const semana = React.useMemo(() => {
    const inicio = startOfWeek(ancora, { weekStartsOn: 0 });
    return Array.from({ length: 7 }, (_, i) => addDays(inicio, i));
  }, [ancora]);

  const doDia = React.useCallback(
    (dia: Date) => {
      const chave = format(dia, "yyyy-MM-dd");
      return agendamentos
        .filter((a) => diaLocalISO(new Date(a.comeca), fuso) === chave)
        .sort((a, b) => a.comeca.localeCompare(b.comeca));
    },
    [agendamentos, fuso],
  );

  const dias =
    visao === "dia"
      ? [ancora]
      : semana.filter(
          (d) =>
            !diasDeAtendimento ||
            diasDeAtendimento.includes(d.getDay()) ||
            format(d, "yyyy-MM-dd") === hojeISO ||
            doDia(d).length > 0,
        );

  const pessoaDe = (id: string) => pessoas.find((p) => p.id === id);
  const hora = (iso: string) => format(dataDeParede(new Date(iso), fuso), "HH:mm");
  const diaCurto = (d: Date) => format(d, "EEE", { locale }).replace(".", "").slice(0, 3);

  function tituloDoDia(d: Date): string {
    if (visao === "semana" && format(d, "yyyy-MM-dd") === hojeISO) {
      return `${t("Hoje")} · ${format(d, t("EEEE, d"), { locale })}`;
    }
    return format(d, t("EEEE, d 'de' MMMM"), { locale });
  }

  /** "10h" / "10h30" — o rótulo curto do protótipo para a semana. */
  function horaCurta(rotulo: string): string {
    const [h, m] = rotulo.split(":");
    return m === "00" ? `${Number(h)}h` : `${Number(h)}h${m}`;
  }

  return (
    <div data-testid="lista-da-agenda-no-celular" data-visao={visao} className="flex flex-col gap-4">
      {visao === "dia" && (
        <div
          role="group"
          aria-label={t("Escolher dia")}
          data-testid="faixa-de-dias"
          className="grid grid-cols-7 gap-1.5"
        >
          {semana.map((d) => {
            const chave = format(d, "yyyy-MM-dd");
            const escolhido = chave === format(ancora, "yyyy-MM-dd");
            const tem = doDia(d).length > 0;
            return (
              <button
                key={chave}
                type="button"
                aria-pressed={escolhido}
                aria-label={`${diaCurto(d)} ${format(d, "d")}`}
                data-testid={`faixa-dia-${chave}`}
                onClick={() => onEscolherDia?.(d)}
                className={cn(
                  "relative flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-[12px] border text-[13px] text-text-muted",
                  escolhido
                    ? "border-transparent bg-cta text-cta-foreground"
                    : "border-border bg-surface active:bg-surface-elevated",
                )}
              >
                <span className="leading-none">{diaCurto(d)}</span>
                <b className={cn("text-base leading-none font-bold", escolhido ? "text-cta-foreground" : "text-text")}>
                  {format(d, "d")}
                </b>
                {tem && (
                  <span
                    aria-hidden
                    className={cn(
                      "absolute bottom-1.5 h-1 w-1 rounded-full",
                      escolhido ? "bg-cta-foreground" : "bg-ouro",
                    )}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {dias.map((d) => {
        const chave = format(d, "yyyy-MM-dd");
        const itens = doDia(d);
        const livre = onMarcarEm ? horariosPorDia[chave]?.[0] : undefined;
        return (
          <section key={chave} data-testid={`dia-da-lista-${chave}`} className="flex flex-col gap-2">
            <h2 className="font-mono text-xs leading-none font-semibold tracking-[.04em] text-text-subtle uppercase">
              {tituloDoDia(d)}
            </h2>
            {itens.map((a) => {
              const doGoogle = a.origem === "google_sync";
              if (doGoogle) {
                return (
                  <div
                    key={a.id}
                    data-testid={`agendamento-${a.id}`}
                    data-origem={a.origem}
                    className="flex min-h-10 items-center gap-2 rounded-[12px] border border-border px-3 text-[13.5px] text-text-muted"
                    style={{
                      background:
                        "repeating-linear-gradient(135deg, var(--color-surface-elevated) 0 8px, transparent 8px 16px)",
                    }}
                  >
                    <IconeDoMenu nome="google" pequeno />
                    <b className="font-semibold text-text">{t("Ocupado")}</b>
                    <span className="ml-auto font-mono text-xs tabular-nums">
                      {hora(a.comeca)}–{hora(a.termina)}
                    </span>
                  </div>
                );
              }
              const pessoa = pessoaDe(a.responsavelId);
              const cancelado = a.situacao === "cancelled";
              const linha = [a.quemSeraAtendido, pessoa?.nome.split(" ")[0]].filter(Boolean).join(" · ");
              return (
                <button
                  key={a.id}
                  type="button"
                  data-testid={`agendamento-${a.id}`}
                  data-origem={a.origem}
                  data-situacao={a.situacao}
                  onClick={() => onAbrirAgendamento?.(a.id)}
                  className={cn(
                    "flex w-full min-w-0 items-center gap-3 rounded-[12px] border border-l-4 border-border bg-surface p-3 text-left active:bg-surface-elevated",
                    cancelado && "opacity-60",
                  )}
                  style={{ borderLeftColor: corDaTrilha(pessoa?.trilha ?? 1) }}
                >
                  <span className="grid w-12 shrink-0 font-mono text-[15px] leading-tight font-bold text-text tabular-nums">
                    {hora(a.comeca)}
                    <small className="text-xs font-medium text-text-subtle">{hora(a.termina)}</small>
                  </span>
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <b className={cn("truncate text-[15px] font-semibold text-text", cancelado && "line-through")}>
                      {a.titulo}
                    </b>
                    {linha && <small className="truncate text-[13px] text-text-muted">{linha}</small>}
                  </span>
                </button>
              );
            })}
            {visao === "dia" && itens.length === 0 && (
              <div
                data-testid="dia-livre"
                className="flex flex-col items-center gap-2 rounded-[12px] border border-border bg-surface px-4 py-6 text-center"
              >
                <IconeDoMenu nome="check" className="text-text-subtle" />
                <b className="text-[15px] font-semibold text-text">{t("Dia livre")}</b>
                <p className="text-[13px] text-text-muted">
                  {t("Nenhum horário marcado. Que tal confirmar as visitas da semana?")}
                </p>
                {onNovo && (
                  <Button type="button" onClick={onNovo} className="mt-1">
                    {t("Marcar horário")}
                  </Button>
                )}
              </div>
            )}
            {livre && (
              <button
                type="button"
                data-testid={`marcar-no-horario-livre-${chave}`}
                onClick={() => onMarcarEm?.(livre.instante)}
                className="flex min-h-10 w-full items-center gap-2 rounded-[12px] border border-dashed border-border-control px-3 text-left text-[13.5px] text-text-muted active:bg-surface-elevated"
              >
                <IconeDoMenu nome="plus" pequeno />
                {visao === "dia"
                  ? t("Horário livre às {hora} — marcar").replace("{hora}", livre.rotulo)
                  : t("Horário livre {dia} às {hora} — marcar")
                      .replace("{dia}", diaCurto(d))
                      .replace("{hora}", horaCurta(livre.rotulo))}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}
