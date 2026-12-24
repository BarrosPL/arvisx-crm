"use client";

import * as React from "react";

import { Folha, OpcaoDaFolha } from "@/components/crm-celular/Folha";
import { ConfigurarNaFolha } from "@/components/crm-celular/ConfigurarNaFolha";
import { AcoesDoTopo, CLASSE_DO_BOTAO_DO_TOPO } from "@/components/shell/AcoesDoTopo";
import { BarraDaSubtela, ItemDoMenuDaSubtela } from "@/components/shell/BarraDaSubtela";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { useT } from "@/hooks/i18n/useT";

import { MiniCalendario } from "../MiniCalendario";

/**
 * OS BOTÕES DA AGENDA NO CABEÇALHO DO CELULAR (protótipo `mobile-novo`,
 * `#/agenda`): o calendário abre a folha "Escolher dia" (o mesmo
 * minicalendário da coluna do computador) e o "…" abre a folha "Agenda" com
 * Lista de espera, Histórico e o grupo Configurar — tudo o que no computador
 * mora nos botões do topo da tela. No Histórico e na Lista de espera fica só a
 * engrenagem, que abre a mesma folha.
 *
 * Só desenha abaixo de `lg` (`AcoesDoTopo`): no computador nada muda.
 */
export function TopoDaAgendaNoCelular({
  modo,
  calendario,
}: {
  modo: "agenda" | "subtela";
  /** Ausente fora da tela principal (Histórico, Lista de espera). */
  calendario?: React.ComponentProps<typeof MiniCalendario>;
}) {
  const t = useT();
  const [folha, setFolha] = React.useState<"mais" | "dia" | null>(null);
  return (
    <>
      <AcoesDoTopo>
        {modo === "agenda" && calendario && (
          <button
            type="button"
            className={CLASSE_DO_BOTAO_DO_TOPO}
            aria-label={t("Escolher dia no calendário")}
            data-testid="agenda-escolher-dia-no-celular"
            onClick={() => setFolha("dia")}
          >
            <IconeDoMenu nome="agenda" className="size-[22px]" />
          </button>
        )}
        <button
          type="button"
          className={CLASSE_DO_BOTAO_DO_TOPO}
          aria-label={
            modo === "agenda"
              ? t("Mais ações da agenda: lista de espera, histórico, configurar")
              : t("Configurar Agenda")
          }
          data-testid="agenda-mais-no-celular"
          onClick={() => setFolha("mais")}
        >
          <IconeDoMenu nome={modo === "agenda" ? "more" : "config"} className="size-[22px]" />
        </button>
      </AcoesDoTopo>

      <Folha aberta={folha === "mais"} aoMudar={(a) => setFolha(a ? "mais" : null)} titulo={t("Agenda")} testid="folha-agenda-mais">
        <OpcaoDaFolha href="/app/agenda/lista-de-espera" icone={<IconeDoMenu nome="list" />} rotulo={t("Lista de espera")} />
        <OpcaoDaFolha href="/app/agenda/historico" icone={<IconeDoMenu nome="history" />} rotulo={t("Histórico")} />
        <ConfigurarNaFolha area="agenda" icones={{ tipos: "agenda", avisos: "bell" }} />
      </Folha>

      {calendario && (
        <Folha aberta={folha === "dia"} aoMudar={(a) => setFolha(a ? "dia" : null)} titulo={t("Escolher dia")} testid="folha-agenda-dia">
          <div className="px-2 pb-2">
            <MiniCalendario
              {...calendario}
              onEscolher={(dia) => {
                calendario.onEscolher(dia);
                setFolha(null);
              }}
            />
          </div>
        </Folha>
      )}
    </>
  );
}

/**
 * Cartão recolhível do celular (`sec(..., { closed: true })` do protótipo):
 * Pessoas, Google Agenda, Outlook e Datas dos leads descem fechados para depois
 * da lista. No computador (`recolher` falso) devolve o conteúdo como sempre.
 */
export function RecolhivelNoCelular({
  recolher,
  titulo,
  children,
  testid,
}: {
  recolher: boolean;
  titulo: string;
  children: React.ReactNode;
  testid?: string;
}) {
  if (!recolher) return <>{children}</>;
  return (
    <details data-testid={testid} className="group rounded-[16px] border border-border bg-surface [&>summary::-webkit-details-marker]:hidden">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-2 px-4 text-[15px] font-semibold text-text">
        {titulo}
        <IconeDoMenu nome="down" className="text-text-subtle transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-1 pb-1 [&>section]:border-0 [&>section]:p-3">{children}</div>
    </details>
  );
}

/**
 * A BARRA DA SUB-TELA da Agenda no celular (Histórico, Lista de espera): a
 * barra da casca com voltar para a agenda, o título no meio e, no "…", as
 * outras portas da folha "Agenda" (Lista de espera ou Histórico, Configurar).
 * No computador nada é desenhado.
 */
export function BarraDaSubtelaDaAgenda({
  titulo,
  atual,
}: {
  titulo: string;
  atual: "historico" | "lista-de-espera";
}) {
  const t = useT();
  return (
    <BarraDaSubtela
      voltar={{ href: "/app/agenda", rotulo: t("Voltar para a agenda") }}
      titulo={titulo}
      tituloDoMenu={t("Agenda")}
      menu={
        <>
          {atual !== "lista-de-espera" && (
            <ItemDoMenuDaSubtela icone="list" href="/app/agenda/lista-de-espera">
              {t("Lista de espera")}
            </ItemDoMenuDaSubtela>
          )}
          {atual !== "historico" && (
            <ItemDoMenuDaSubtela icone="history" href="/app/agenda/historico">
              {t("Histórico")}
            </ItemDoMenuDaSubtela>
          )}
          <ConfigurarNaFolha area="agenda" icones={{ tipos: "agenda", avisos: "bell" }} />
        </>
      }
    />
  );
}
