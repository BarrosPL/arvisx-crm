"use client";

import { format } from "date-fns";

import type { Agendamento, Pessoa } from "@/components/agenda/tipos";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { dataDeParede, diaLocalISO } from "@/lib/agenda/fuso";

/**
 * O cartão "HOJE" da coluna da Agenda (protótipo "Órbita"): os compromissos de
 * hoje, na ordem do relógio, com hora de início e fim, com quem e quem atende.
 *
 * Só leitura do que a tela já tem — os mesmos compromissos da grade, no mesmo
 * fuso. Tocar num item abre o MESMO detalhe que tocar no bloco da grade abre.
 * A ocupação do Google não entra: é bloco de terceiro, sem detalhe para abrir.
 */
export function CartaoDeHoje({
  agendamentos,
  pessoas,
  hoje,
  fuso,
  onAbrir,
}: {
  agendamentos: Agendamento[];
  pessoas: Pessoa[];
  /** Hoje na organização, `YYYY-MM-DD`. */
  hoje: string;
  fuso: string;
  onAbrir: (id: string) => void;
}) {
  const t = useT();
  const localeDaData = useLocaleDeData();
  const nomes = new Map(pessoas.map((p) => [p.id, p.nome]));
  const deHoje = agendamentos
    .filter((a) => a.origem !== "google_sync" && diaLocalISO(new Date(a.comeca), fuso) === hoje)
    .sort((a, b) => a.comeca.localeCompare(b.comeca));

  return (
    <section data-testid="cartao-de-hoje" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-5">
      <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-text-subtle">
        {t("Hoje")} · {format(new Date(`${hoje}T12:00:00`), "EEEE, d", { locale: localeDaData })}
      </h2>
      {deHoje.length === 0 ? (
        <p className="text-sm text-text-muted">{t("Nada marcado para hoje.")}</p>
      ) : (
        deHoje.map((a) => {
          const quem = nomes.get(a.responsavelId)?.split(" ")[0];
          const sub = [a.quemSeraAtendido, quem].filter(Boolean).join(" · ");
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => onAbrir(a.id)}
              className="grid grid-cols-[56px_minmax(0,1fr)] gap-3 rounded-md border border-l-4 border-border border-l-text bg-surface p-3 text-left hover:bg-surface-elevated focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
            >
              <time className="font-mono text-sm font-semibold leading-tight">
                {format(dataDeParede(new Date(a.comeca), fuso), "HH:mm")}
                <small className="block text-[11px] font-normal text-text-subtle">
                  {format(dataDeParede(new Date(a.termina), fuso), "HH:mm")}
                </small>
              </time>
              <span className="min-w-0">
                <span className="block font-semibold">{a.titulo}</span>
                {sub ? <span className="block truncate text-sm text-text-muted">{sub}</span> : null}
              </span>
            </button>
          );
        })
      )}
    </section>
  );
}
