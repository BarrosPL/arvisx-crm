"use client";

import Link from "next/link";
import { useState } from "react";

import { EmptyState } from "@/components/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { CartaoDoKit as CartaoDaTela } from "@/components/operacao/kit";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useT } from "@/hooks/i18n/useT";
import { useActivityReport } from "@/hooks/reports/useActivityReport";
import type {
  LinhaDeAtividade,
  LinhaDeAtor,
  LinhaDeTipo,
  LinhaDoDia,
} from "@/lib/reports/atividades";
import { ClockCounterClockwise } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

const PERIODOS = [7, 30, 90] as const;

/**
 * Marcador do ator: FORMA, nunca cor — os mesmos três desenhos do kanban e da
 * timeline. Preenchido = gente, anel = agente, tracejado = nem um nem outro.
 * Um quarto alfabeto nesta tela obrigaria a decorar dois.
 */
function MarcadorDeAtor({ forma }: { forma: LinhaDeAtor["forma"] }) {
  return (
    <span
      aria-hidden
      className={cn(
        "h-2 w-2 shrink-0",
        forma === "filled" && "rounded-full bg-accent",
        forma === "ring" && "rounded-full border border-accent bg-surface",
        forma === "dashed" && "rounded-full border border-dashed border-border-strong",
      )}
    />
  );
}

function BarraDeLinha({ fatia }: { fatia: number }) {
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-elevated">
      <div className="h-full rounded-full bg-cta" style={{ width: `${fatia}%` }} />
    </div>
  );
}

function quandoLegivel(iso: string, idioma: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(idioma, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SerieDiaria({ dias }: { dias: LinhaDoDia[] }) {
  const teto = Math.max(1, ...dias.map((d) => d.quantidade));
  // 2ª passada do visual: o `.chart` do protótipo `#/atividades` — barras na cor
  // da ação, o dia de pico no sinal verde e só a primeira e a última data
  // escritas embaixo. O rótulo de cada dia continua no `title` e para leitor
  // de tela.
  const pico = dias.findIndex((d) => d.quantidade === teto && d.quantidade > 0);
  return (
    <div>
      <div
        className="flex h-[140px] items-end gap-1.5 overflow-x-auto border-b border-border pt-2"
        data-testid="serie-diaria"
      >
        {dias.map((d, indice) => (
          <div key={d.data} className="flex h-full min-w-[4px] flex-1 flex-col items-center justify-end gap-1">
            {/* O número do dia, escrito. Com mouse ele mora no `title` da barra
                (passar o cursor mostra); no dedo não há hover, e a altura da
                barra sozinha não diz quanto foi. */}
            <span className="text-[10px] tabular-nums text-text-subtle [@media(hover:hover)]:sr-only">
              {d.quantidade}
            </span>
            <div
              className={cn(
                "w-full rounded-t-[4px]",
                indice === pico ? "bg-ouro" : "bg-cta/75",
              )}
              style={{ height: `${Math.max(2, (d.quantidade / teto) * 120)}px` }}
              title={`${d.rotulo}: ${d.quantidade}`}
              data-dia={d.data}
              data-quantidade={d.quantidade}
            />
            <span className="sr-only">{d.rotulo}</span>
          </div>
        ))}
      </div>
      {dias.length > 0 ? (
        <div className="mt-4 flex justify-between font-mono text-[11px] font-medium text-text-subtle" aria-hidden>
          <span>{dias[0]!.rotulo}</span>
          <span>{dias[dias.length - 1]!.rotulo}</span>
        </div>
      ) : null}
    </div>
  );
}

export function ActivityReportClient() {
  const t = useT();
  const [dias, setDias] = useState<number>(7);
  const { data, isLoading, isError } = useActivityReport(dias);

  const relatorio = data?.data;

  const seletor = (
    <Select value={String(dias)} onValueChange={(v) => setDias(Number(v))}>
      <SelectTrigger className="w-auto min-w-[150px] gap-6 border-border-control lg:h-9" aria-label={t("Período")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PERIODOS.map((p) => (
          <SelectItem key={p} value={String(p)}>
            {t("Últimos")} {p} {t("dias")}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        {seletor}
        <div className="grid gap-3 sm:grid-cols-3" aria-busy="true" aria-label={t("Carregando…")}>
          <Skeleton className="h-[104px] w-full" />
          <Skeleton className="h-[104px] w-full" />
          <Skeleton className="h-[104px] w-full" />
        </div>
        <Skeleton className="h-[220px] w-full" />
      </div>
    );
  }

  if (isError || !relatorio) {
    return (
      <div className="flex flex-col gap-6">
        {seletor}
        <p className="rounded-md border border-error-fg/30 bg-error-bg px-4 py-3 text-sm text-error-fg" role="alert">
          {t("Erro ao carregar o relatório.")}
        </p>
      </div>
    );
  }

  const { total, resumo, atores, tipos, atividades, truncado, vocabulario } = relatorio;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {seletor}
        <p className="text-sm text-text-subtle" data-testid="total-de-atividades">
          {total} {total === 1 ? t("acontecimento") : t("acontecimentos")}
        </p>
      </div>

      {total === 0 ? (
        // Zero é RESPOSTA, não erro: "ninguém mexeu em nada neste período" é
        // exatamente o que o gestor precisa saber, e um gráfico de zeros diria
        // a mesma coisa em silêncio.
        <EmptyState
          icon={ClockCounterClockwise}
          headline={t("Nada aconteceu neste período")}
          subcopy={t(
            "Nenhum acontecimento foi registrado na janela escolhida — nem por pessoas, nem pelos agentes. Aumente o período ou confira se o atendimento está de pé.",
          )}
          primary={{ label: t("Ver conversas"), href: "/app/inbox" }}
        />
      ) : (
        <>
          {/* A PERGUNTA, respondida em três números: quanto foi gente, quanto
              foi agente, quanto não foi nem um nem outro. */}
          {/* `.stats` do protótipo: 4 colunas na tela larga, três usadas. */}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(180px,100%),1fr))] gap-3">
            <CartaoDeOrigem
              rotulo={t("A equipe")}
              valor={resumo.pessoas}
              total={total}
              forma="filled"
            />
            <CartaoDeOrigem
              rotulo={t("Os agentes")}
              valor={resumo.agentes}
              total={total}
              forma="ring"
            />
            <CartaoDeOrigem
              rotulo={t("Automático")}
              valor={resumo.automatico}
              total={total}
              forma="dashed"
            />
          </div>

          <CartaoDaTela titulo={t("Quando")}>
            <SerieDiaria dias={relatorio.dias} />
          </CartaoDaTela>

          <div className="grid gap-4 lg:grid-cols-2">
            <CartaoDaTela titulo={t("Quem fez")}>
              <div className="grid gap-2" data-testid="ranking-de-atores">
                {atores.map((a) => (
                  <LinhaComBarra
                    key={a.chave}
                    forma={a.forma}
                    nome={a.nome}
                    quantidade={a.quantidade}
                    fatia={a.fatia}
                  />
                ))}
              </div>
            </CartaoDaTela>

            <CartaoDaTela titulo={t("O que foi feito")}>
              <div className="grid gap-2" data-testid="ranking-de-tipos">
                {tipos.map((tp: LinhaDeTipo) => (
                  <LinhaComBarra
                    key={tp.type}
                    nome={tp.rotulo}
                    quantidade={tp.quantidade}
                    fatia={tp.fatia}
                  />
                ))}
              </div>
            </CartaoDaTela>
          </div>

          <CartaoDaTela titulo={t("Linha do tempo da operação")}>
              <ol className="grid" data-testid="lista-de-atividades">
                {atividades.map((i: LinhaDeAtividade) => (
                  // `.timeline` do protótipo: a bolinha de quem fez, o que foi
                  // feito com o nome de quem fez, o negócio e o contato, e a
                  // hora em mono embaixo.
                  <li
                    key={i.id}
                    className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-2.5 pb-4 text-sm before:absolute before:top-7 before:bottom-0 before:left-[13px] before:w-[1.5px] before:bg-border last:pb-0 last:before:hidden"
                  >
                    <span className="grid size-7 place-items-center rounded-full bg-surface-elevated">
                      <MarcadorDeAtor forma={i.atorForma} />
                    </span>
                    <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="font-semibold">{i.rotulo}</span>
                      <span className="text-xs text-text-subtle">{i.atorNome}</span>
                      {/* O "e daí" da linha: daqui se chega ao negócio. Um
                          relatório que só lista é decorativo. */}
                      {i.negocioId && (
                        <Link
                          href={`/app/leads/${i.negocioId}`}
                          className="text-xs text-accent underline underline-offset-2 max-lg:inline-flex max-lg:min-h-11 max-lg:items-center"
                        >
                          {i.negocioTitulo ?? `${t(vocabulario.deal)} ${i.negocioId.slice(0, 8)}`}
                        </Link>
                      )}
                      {i.contatoNome && (
                        <span className="text-xs text-text-subtle">· {i.contatoNome}</span>
                      )}
                      {i.motivo && (
                        <span className="w-full text-xs text-text-subtle max-lg:wrap-anywhere lg:truncate">
                          {i.motivo}
                        </span>
                      )}
                      <time
                        dateTime={i.quando}
                        className="w-full font-mono text-xs font-medium tabular-nums text-text-subtle"
                      >
                        {quandoLegivel(i.quando, "pt-BR")}
                      </time>
                    </div>
                  </li>
                ))}
              </ol>
              {truncado && (
                // O corte é DITO. Sem esta frase, um período movimentado
                // pareceria calmo — a lista terminaria e ninguém saberia que
                // ela terminou antes do período.
                <p className="mt-3 text-xs text-text-subtle" data-testid="aviso-de-corte">
                  {t("A lista mostra só os mais recentes.")} {t("No período houve")} {total}{" "}
                  {t("acontecimentos.")}
                </p>
              )}
          </CartaoDaTela>
        </>
      )}
    </div>
  );
}

function CartaoDeOrigem({
  rotulo,
  valor,
  total,
  forma,
}: {
  rotulo: string;
  valor: number;
  total: number;
  forma: LinhaDeAtor["forma"];
}) {
  const fatia = total > 0 ? Math.round((valor / total) * 100) : 0;
  return (
    <section
      data-testid={`origem-${forma}`}
      className="rounded-md border border-border bg-surface p-5"
    >
      {/* `.stat` do protótipo: rótulo, número e fatia, sem marcador. */}
      <p className="text-[13px] text-text-subtle">{rotulo}</p>
      <p className="my-0.5 font-display text-xl font-[650] leading-[1.15] tabular-nums lg:text-[22px]">{valor}</p>
      <p className="text-[13px] text-text-subtle tabular-nums">{fatia}%</p>
    </section>
  );
}

/** `.bars__row` do protótipo: nome, trilho e número na mesma linha. */
function LinhaComBarra({
  forma,
  nome,
  quantidade,
  fatia,
}: {
  forma?: LinhaDeAtor["forma"];
  nome: string;
  quantidade: number;
  fatia: number;
}) {
  return (
    <div className="grid grid-cols-[minmax(90px,30%)_minmax(0,1fr)_auto] items-center gap-2.5 text-[13px]">
      <span className="flex min-w-0 items-center gap-2 text-text-muted" data-forma={forma}>
        <span className="truncate">{nome}</span>
      </span>
      <BarraDeLinha fatia={fatia} />
      <b className="tabular-nums">{quantidade}</b>
    </div>
  );
}
