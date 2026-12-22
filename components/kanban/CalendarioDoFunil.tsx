"use client";
import { useMemo, useState } from "react";

import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { atalhosDoFunil } from "@/lib/leads/atalhos-do-card";
import { camposDeDataDoNegocio, camposDoFunil, camposPorEscopo } from "@/lib/leads/campos-do-funil";
import {
  CAMPO_FECHAMENTO_PREVISTO,
  chaveDoDia,
  diasDaSemana,
  gradeDoMesCheia,
  negociosPorDia,
} from "@/lib/kanban/calendario-do-funil";
import type { Pipeline, Stage } from "@/lib/kanban/types";
import { formatValorDoNegocio, MOEDA_PADRAO } from "@/lib/money";
import type { Lead } from "@/lib/types/leads";
import { cn } from "@/lib/utils";

import { LeadDossier } from "./LeadDossier";

/**
 * Valor sentinela do "sem segundo campo".
 *
 * `SelectItem` com `value=""` não existe (o Radix recusa): a ausência precisa
 * de um código próprio, que nunca é a chave de um campo real — `customFieldSchema`
 * exige chave começando por letra, e este valor começa por hífen.
 */
const SEM_INTERVALO = "-sem-intervalo";

/**
 * Leads por dia na grade do MÊS, como o `.month` do protótipo (dois e "+2 mais").
 * Na semana a célula é alta e mostra todos.
 */
const PORDIA_VISIVEIS = 2;

interface Props {
  pipelineId: string;
  /** O funil inteiro — é de `settings.fields` que saem os campos de data. */
  pipeline: Pipeline;
  stages: Stage[];
  /** Os negócios já filtrados pelos filtros da URL, a mesma entrada do quadro. */
  leads: Lead[];
}

/** "R$ 46,8 mil": o valor curto da etiqueta do dia, como no protótipo. */
function valorCurto(lead: Lead, tag: string): string | null {
  if (lead.value_cents == null) return null;
  const moeda = lead.currency ?? MOEDA_PADRAO;
  try {
    return new Intl.NumberFormat(tag, {
      style: "currency",
      currency: moeda,
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(lead.value_cents / 100);
  } catch {
    return formatValorDoNegocio(lead.value_cents, moeda, { semCentavos: true });
  }
}

/** Primeira letra maiúscula ("dezembro de 2026" → "Dezembro de 2026"). */
function maiuscula(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase() + texto.slice(1);
}

/**
 * O calendário do funil (#2770), agora na página própria "Funil — calendário"
 * (`/app/pipelines/[id]/calendario`), como no protótipo (`funilCal()` em
 * areas-crm.js).
 *
 * ─── O campo de data ───────────────────────────────────────────────────────
 *
 * O padrão é o "Fechamento previsto" (`expected_close_date`), que todo funil
 * tem: o calendário nunca fica sem o que mostrar. Os campos de data
 * personalizados do funil (`data_inicio`, data do evento) continuam na mesma
 * lista, e o segundo seletor ainda monta o intervalo (ida e retorno).
 *
 * ─── Clicar abre a ficha ───────────────────────────────────────────────────
 *
 * O mesmo `LeadDossier` do quadro, com o mesmo `fieldDefs` e o mesmo nome de
 * etapa: o calendário é outro ÂNGULO do mesmo funil, não outro produto.
 */
/**
 * `funil` no lugar do apelido antigo no corpo, e não por gosto do idioma.
 *
 * O guarda de vocabulário (tests/unit/vocabulario-do-funil.test.ts) varre todo
 * arquivo .tsx procurando a palavra do sistema em texto de tela: a régua é um
 * regex cru sobre o fonte, então renomear o apelido local fecha o falso
 * positivo e não esconde nada de quem lê o código.
 */
export function CalendarioDoFunil({ pipelineId, pipeline: funil, stages, leads }: Props) {
  const t = useT();
  const tag = useTagDeIdioma();
  const { data: members } = useAssignableMembers(true);
  const ownerNames = useMemo(
    () => new Map((members ?? []).map((m) => [m.user_id, m.full_name])),
    [members],
  );

  const campos = useMemo(
    () => [
      { key: CAMPO_FECHAMENTO_PREVISTO, label: t("Fechamento previsto") },
      ...camposDeDataDoNegocio(funil.settings).map((c) => ({ key: c.key, label: c.label })),
    ],
    [funil.settings, t],
  );

  const [visao, setVisao] = useState<"mes" | "semana">("mes");
  const [ancora, setAncora] = useState(() => new Date());
  const [campoEscolhido, setCampoEscolhido] = useState<string | null>(null);
  const [campoFinalEscolhido, setCampoFinalEscolhido] = useState<string | null>(null);
  const [dossieId, setDossieId] = useState<string | null>(null);

  /**
   * Derivado, não sincronizado por efeito: o campo escolhido só vale se AINDA
   * existe no funil (renomearam, apagaram). Sem ele, o padrão é o fechamento
   * previsto, que existe sempre.
   */
  const campo =
    campoEscolhido && campos.some((c) => c.key === campoEscolhido)
      ? campoEscolhido
      : CAMPO_FECHAMENTO_PREVISTO;
  const campoFinal =
    campoFinalEscolhido &&
    campoFinalEscolhido !== SEM_INTERVALO &&
    campoFinalEscolhido !== campo &&
    campos.some((c) => c.key === campoFinalEscolhido)
      ? campoFinalEscolhido
      : null;

  const porDia = useMemo(
    () => negociosPorDia(leads, campo, campoFinal),
    [leads, campo, campoFinal],
  );

  const dias: Date[] = useMemo(
    () =>
      visao === "mes"
        ? gradeDoMesCheia(ancora.getFullYear(), ancora.getMonth())
        : diasDaSemana(ancora),
    [visao, ancora],
  );
  /** Dia de outro mês na grade do mês: número em cinza, sem leads (são do mês vizinho). */
  const foraDoMes = (dia: Date) => visao === "mes" && dia.getMonth() !== ancora.getMonth();

  const hoje = chaveDoDia(new Date());
  const noPeriodo = dias.some(
    (dia) => !foraDoMes(dia) && (porDia.get(chaveDoDia(dia))?.length ?? 0) > 0,
  );

  const leadDoDossie = dossieId ? (leads.find((l) => l.id === dossieId) ?? null) : null;

  const rotuloDoPeriodo =
    visao === "mes"
      ? maiuscula(
          new Intl.DateTimeFormat(tag, { month: "long", year: "numeric" }).format(
            new Date(ancora.getFullYear(), ancora.getMonth(), 1),
          ),
        )
      : `${new Intl.DateTimeFormat(tag, { day: "numeric", month: "short", year: "numeric" }).format(
          dias[0]!,
        )} – ${new Intl.DateTimeFormat(tag, { day: "numeric", month: "short" }).format(
          dias[dias.length - 1]!,
        )}`;

  function mover(delta: number) {
    setAncora((atual) =>
      visao === "mes"
        ? new Date(atual.getFullYear(), atual.getMonth() + delta, 1)
        : new Date(atual.getFullYear(), atual.getMonth(), atual.getDate() + 7 * delta),
    );
  }

  /** "+N mais": abre a semana daquele dia, onde a célula mostra todos. */
  function verSemanaDe(dia: Date) {
    setAncora(dia);
    setVisao("semana");
  }

  // "DOM", "SEG"…: o `Intl` dá "dom." — o ponto sai, a caixa alta é do CSS.
  const cabecalho = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(tag, { weekday: "short" })
      .format(new Date(2026, 2, 1 + i))
      .replace(/\.$/, ""),
  );

  const segmento = (ligado: boolean) =>
    cn(
      "inline-flex min-h-8 items-center rounded-[4px] px-3 text-[13px] font-semibold transition-colors",
      ligado
        ? "bg-surface text-foreground shadow-sm"
        : "text-muted-foreground hover:text-foreground",
    );

  return (
    <div className="flex flex-col gap-6" data-testid="calendario-do-funil">
      {/* `.tb` do protótipo: os dois campos e Mês/Semana à esquerda; o período
          com as setas à direita. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <Select value={campo} onValueChange={setCampoEscolhido}>
            <SelectTrigger
              aria-label={t("Campo de data")}
              data-testid="calendario-campo"
              className="h-9 w-auto gap-3 text-sm"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {campos.map((c) => (
                <SelectItem key={c.key} value={c.key}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={campoFinal ?? SEM_INTERVALO}
            onValueChange={(valor) =>
              setCampoFinalEscolhido(valor === SEM_INTERVALO ? null : valor)
            }
          >
            <SelectTrigger
              aria-label={t("Campo de data final")}
              data-testid="calendario-campo-final"
              className="h-9 w-auto gap-3 text-sm"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SEM_INTERVALO}>{t("Sem intervalo")}</SelectItem>
              {campos
                .filter((c) => c.key !== campo)
                .map((c) => (
                  <SelectItem key={c.key} value={c.key}>
                    {c.label}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>

          <div
            role="group"
            aria-label={t("Período")}
            className="inline-flex gap-0.5 rounded-sm bg-surface-elevated p-[3px]"
          >
            <button
              type="button"
              data-testid="calendario-mes"
              aria-pressed={visao === "mes"}
              onClick={() => setVisao("mes")}
              className={segmento(visao === "mes")}
            >
              {t("Mês")}
            </button>
            <button
              type="button"
              data-testid="calendario-semana"
              aria-pressed={visao === "semana"}
              onClick={() => setVisao("semana")}
              className={segmento(visao === "semana")}
            >
              {t("Semana")}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="w-10 px-0 lg:w-8"
            aria-label={visao === "mes" ? t("Mês anterior") : t("Semana anterior")}
            data-testid="calendario-anterior"
            onClick={() => mover(-1)}
          >
            <IconeDoMenu nome="left" />
          </Button>
          {/* `<b>` como no protótipo: na fonte do texto, não na dos títulos. */}
          <b
            className="min-w-0 truncate text-sm leading-normal font-bold"
            aria-live="polite"
            data-testid="calendario-periodo"
          >
            {rotuloDoPeriodo}
          </b>
          <Button
            variant="outline"
            size="sm"
            className="w-10 px-0 lg:w-8"
            aria-label={visao === "mes" ? t("Próximo mês") : t("Próxima semana")}
            data-testid="calendario-proximo"
            onClick={() => mover(1)}
          >
            <IconeDoMenu nome="right" />
          </Button>
        </div>
      </div>

      {/* `.month` do protótipo: grade na superfície, dia da semana em mono caixa
          alta, número do dia em mono, hoje no círculo da ação principal, dias do
          mês vizinho em cinza e o lead na etiqueta verde. */}
      <div className="overflow-hidden rounded-[10px] border border-border bg-surface">
        <div className="grid grid-cols-7">
          {cabecalho.map((rotulo, i) => (
            <span
              key={`${rotulo}-${i}`}
              className="border-b border-border p-2 font-mono text-[11px] leading-none font-semibold text-muted-foreground uppercase"
            >
              {rotulo}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {dias.map((dia) => {
            const chave = chaveDoDia(dia);
            const fora = foraDoMes(dia);
            const doDia = fora ? [] : (porDia.get(chave) ?? []);
            const visiveis = visao === "mes" ? doDia.slice(0, PORDIA_VISIVEIS) : doDia;
            const excedente = doDia.length - visiveis.length;

            return (
              <div
                key={chave}
                data-testid={`calendario-dia-${chave}`}
                data-fora-do-mes={fora ? "true" : undefined}
                className={cn(
                  "grid content-start gap-1 border-r border-b border-border p-1.5 [&:nth-child(7n)]:border-r-0",
                  visao === "mes" ? "min-h-[84px]" : "min-h-[240px]",
                  fora && "bg-surface-elevated",
                )}
              >
                <span
                  className={cn(
                    "grid h-6 min-w-6 place-items-center justify-self-start rounded-full font-mono text-xs leading-none font-semibold",
                    chave === hoje ? "bg-cta text-cta-foreground" : "text-text",
                  )}
                >
                  {dia.getDate()}
                </span>

                {visiveis.map((lead) => {
                  const nome = lead.contact_label?.trim() || lead.title;
                  const valor = valorCurto(lead, tag);
                  const rotulo = valor ? `${nome} · ${valor}` : nome;
                  return (
                    <button
                      key={lead.id}
                      type="button"
                      data-testid={`calendario-negocio-${lead.id}`}
                      title={rotulo}
                      onClick={() => setDossieId(lead.id)}
                      className="w-full truncate rounded-[4px] bg-ouro-fundo px-1.5 py-0.5 text-left text-[11px] font-semibold text-ouro-texto transition-colors hover:ring-1 hover:ring-ouro hover:ring-inset lg:text-xs"
                    >
                      {rotulo}
                    </button>
                  );
                })}

                {excedente > 0 ? (
                  <button
                    type="button"
                    data-testid={`calendario-mais-${chave}`}
                    onClick={() => verSemanaDe(dia)}
                    className="justify-self-start text-[11px] text-muted-foreground hover:text-foreground hover:underline"
                  >
                    +{excedente} {t("mais")}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {!noPeriodo && (
        <p className="text-sm text-muted-foreground" data-testid="calendario-vazio">
          {t("Nenhum lead neste período")}
        </p>
      )}

      {leadDoDossie && (
        <LeadDossier
          open
          onOpenChange={(aberto) => {
            if (!aberto) setDossieId(null);
          }}
          lead={leadDoDossie}
          pipelineId={pipelineId}
          fieldDefs={camposPorEscopo(camposDoFunil(funil.settings), "negocio")}
          stageName={stages.find((s) => s.id === leadDoDossie.stage_id)?.name ?? "—"}
          ownerNames={ownerNames}
          // O calendário já tem o funil em mão e NÃO está dentro da árvore do
          // quadro — não há cache `["board", …]` para o dossiê ler (#3487).
          atalhos={atalhosDoFunil(funil.settings)}
        />
      )}
    </div>
  );
}
