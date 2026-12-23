"use client";

import { useState } from "react";

import { Folha } from "@/components/crm-celular/Folha";
import { IconeDoCelular } from "@/components/crm-celular/icones";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/hooks/i18n/useT";
import type { Stage } from "@/lib/kanban/types";
import type { Lead } from "@/lib/types/leads";
import { formatSomaPorMoeda, formatValorDoNegocio, MOEDA_PADRAO, somaPorMoeda } from "@/lib/money";
import { cn } from "@/lib/utils";

const semCentavos = (centavos: number, moeda: string) =>
  formatValorDoNegocio(centavos, moeda, { semCentavos: true });

/**
 * AS ETAPAS DO FUNIL NO CELULAR (protótipo `mobile-novo`, `#/funil`): no lugar
 * do quadro de colunas lado a lado, uma etapa por vez.
 *
 * - `.stagebar`: uma barrinha por etapa com o número de leads embaixo; a atual
 *   em verde. Todas cabem na largura (grade de colunas iguais), por mais etapas
 *   que o funil tenha: nada rola de lado.
 * - `.stagehead`: setas "Etapa anterior" / "Próxima etapa", o nome da etapa (que
 *   abre "Renomear etapa" para quem pode), "etapa N de M · X leads · soma" e o
 *   ponderado embaixo. No modo de seleção, a caixa "Selecionar todos em …".
 *
 * Deslizar o dedo para o lado na lista troca de etapa (quem escuta é o quadro).
 */
export function NavegacaoDasEtapas({
  etapas,
  leadsPorEtapa,
  indice,
  onIr,
  podeRenomear,
  onRenomear,
  emSelecao,
  todosSelecionados,
  onAlternarTodos,
}: {
  etapas: Stage[];
  leadsPorEtapa: Map<string, Lead[]>;
  indice: number;
  onIr: (indice: number) => void;
  podeRenomear: boolean;
  onRenomear: (stageId: string, nome: string) => void;
  emSelecao: boolean;
  todosSelecionados: boolean;
  onAlternarTodos: () => void;
}) {
  const t = useT();
  const [renomeando, setRenomeando] = useState(false);
  const etapa = etapas[indice];
  const [rascunho, setRascunho] = useState(etapa?.name ?? "");
  if (!etapa) return null;

  const leads = leadsPorEtapa.get(etapa.id) ?? [];
  const moeda = (l: Lead) => l.currency ?? MOEDA_PADRAO;
  const total = somaPorMoeda(leads, (l) => l.value_cents, moeda);
  const prob = etapa.is_won ? 100 : etapa.is_lost ? 0 : (etapa.win_probability ?? null);
  const ponderado =
    prob === null
      ? null
      : somaPorMoeda(
          leads,
          (l) => (l.value_cents == null ? null : Math.round((l.value_cents * prob) / 100)),
          moeda,
        );
  const temTotal = [...total.values()].some((c) => c > 0);
  const n = leads.length;

  return (
    <div data-testid="etapas-no-celular">
      <div
        role="tablist"
        aria-label={t("Etapas")}
        className="mt-3.5 grid gap-1"
        style={{ gridTemplateColumns: `repeat(${etapas.length}, minmax(0, 1fr))` }}
      >
        {etapas.map((e, k) => {
          const qtd = (leadsPorEtapa.get(e.id) ?? []).length;
          const atual = k === indice;
          return (
            <button
              key={e.id}
              type="button"
              role="tab"
              aria-selected={atual}
              aria-label={`${e.name}, ${qtd} ${qtd === 1 ? t("lead") : t("leads")}`}
              onClick={() => onIr(k)}
              className={cn(
                "grid min-h-11 justify-items-center gap-[5px] pt-1 pb-0.5 text-xs font-semibold tabular-nums",
                atual ? "text-text" : "text-text-subtle",
              )}
            >
              <i
                aria-hidden
                className={cn("h-1.5 w-full rounded-[3px]", atual ? "bg-accent" : "bg-border")}
              />
              <span>{qtd}</span>
            </button>
          );
        })}
      </div>

      <div className="-mx-1 flex items-center gap-1 pt-0.5 pb-2.5">
        <button
          type="button"
          aria-label={t("Etapa anterior")}
          disabled={indice === 0}
          onClick={() => onIr(Math.max(0, indice - 1))}
          className="grid size-10 shrink-0 place-items-center rounded-full text-text-muted active:bg-surface-elevated disabled:opacity-30"
        >
          <IconeDoMenu nome="left" pequeno />
        </button>
        <div className="grid min-w-0 flex-1 gap-0.5 text-center">
          <h2 className="truncate font-display text-lg leading-tight font-semibold">
            {podeRenomear ? (
              <button
                type="button"
                title={t("Renomear etapa")}
                data-testid="renomear-etapa-no-celular"
                onClick={() => {
                  setRascunho(etapa.name);
                  setRenomeando(true);
                }}
                className="max-w-full truncate rounded-lg px-1.5 py-0.5 underline decoration-text-subtle decoration-dotted underline-offset-4"
              >
                {etapa.name}
              </button>
            ) : (
              etapa.name
            )}
          </h2>
          <span className="text-[12.5px] text-text-subtle tabular-nums">
            {t("etapa")} {indice + 1} {t("de")} {etapas.length} · {n}{" "}
            {n === 1 ? t("lead") : t("leads")}
            {temTotal && (
              <>
                {" · "}
                <b className="font-semibold text-text-muted">
                  {formatSomaPorMoeda(total, semCentavos)}
                </b>
              </>
            )}
          </span>
          {temTotal && ponderado !== null && (
            <span className="text-xs text-text-subtle tabular-nums">
              {t("ponderado")} {formatSomaPorMoeda(ponderado, semCentavos)}
            </span>
          )}
        </div>
        {emSelecao && (
          <button
            type="button"
            aria-pressed={todosSelecionados}
            aria-label={`${todosSelecionados ? t("Desmarcar todos em") : t("Selecionar todos em")} ${etapa.name}`}
            disabled={n === 0}
            onClick={onAlternarTodos}
            className="grid size-10 shrink-0 place-items-center rounded-full"
          >
            <span
              aria-hidden
              className={cn(
                "grid size-[22px] place-items-center rounded-md border-2",
                todosSelecionados
                  ? "border-accent bg-accent text-accent-foreground"
                  : "border-border-control",
              )}
            >
              {todosSelecionados && <IconeDoCelular nome="check" tamanho={14} />}
            </span>
          </button>
        )}
        <button
          type="button"
          aria-label={t("Próxima etapa")}
          disabled={indice >= etapas.length - 1}
          onClick={() => onIr(Math.min(etapas.length - 1, indice + 1))}
          className="grid size-10 shrink-0 place-items-center rounded-full text-text-muted active:bg-surface-elevated disabled:opacity-30"
        >
          <IconeDoMenu nome="right" pequeno />
        </button>
      </div>

      {podeRenomear && (
        <Folha
          aberta={renomeando}
          aoMudar={setRenomeando}
          titulo={t("Renomear etapa")}
          rodape={
            <Button
              variant="primary"
              disabled={!rascunho.trim() || rascunho.trim() === etapa.name}
              onClick={() => {
                onRenomear(etapa.id, rascunho.trim());
                setRenomeando(false);
              }}
            >
              {t("Salvar")}
            </Button>
          }
        >
          <label className="grid gap-1.5 px-3 pt-1 text-sm font-medium">
            {t("Nome da etapa")}
            <Input
              value={rascunho}
              maxLength={80}
              onChange={(e) => setRascunho(e.target.value)}
              className="h-11 text-base"
            />
          </label>
        </Folha>
      )}
    </div>
  );
}
