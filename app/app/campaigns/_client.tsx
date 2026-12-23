"use client";
/**
 * A lista de campanhas (PRD §24).
 *
 * Mostra o que decide o próximo clique: em que pé está, para quantas pessoas,
 * quantas saíram e quando. Quem quiser o detalhe abre a campanha — a lista não
 * tenta ser o painel.
 */
import Link from "next/link";
import { useMemo, useState } from "react";

import { EstadoDaCampanha } from "@/components/campanhas/EstadoDaCampanha";
import { EmptyState } from "@/components/empty";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCampanhas } from "@/hooks/campanhas/useCampanhas";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { CaretDown, Megaphone, Plus, SlidersHorizontal } from "@/lib/ui/icons";
import { CabecalhoDaTela, GradeDeItens, ItemDaGrade } from "@/components/operacao/kit";
import { STATUS_DA_CAMPANHA } from "@/lib/campanhas/tipos";
import { AcoesDoTopo, CLASSE_DO_BOTAO_DO_TOPO } from "@/components/shell/AcoesDoTopo";
import { BotaoFlutuante } from "@/components/shell/BotaoFlutuante";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";

export function ListaDeCampanhas() {
  const t = useT();
  // A data segue quem está lendo, não o idioma de quem escreveu a tela.
  const idioma = useTagDeIdioma();
  const [status, setStatus] = useState<string>("");
  const filtros = useMemo(() => ({ status: status || undefined, limit: 30 }), [status]);
  const q = useCampanhas(filtros);
  const celular = useTelaDeCelular();
  const campanhas = useMemo(() => q.data?.pages.flatMap((p) => p.data) ?? [], [q.data]);

  // O protótipo `#/campanhas`: cabeçalho com Configuração e Nova campanha,
  // o filtro de situação na barra e as campanhas em grade de cartões.
  return (
    <div className="space-y-6 max-lg:space-y-4">
      {celular && (
        <>
          {/* Celular (protótipo `mobile-novo`, `#/campanhas`): Configuração no
              cabeçalho da casca e Nova campanha no botão flutuante. */}
          <AcoesDoTopo>
            <Link
              href="/app/campaigns/settings"
              className={CLASSE_DO_BOTAO_DO_TOPO}
              aria-label={t("Configuração de campanhas")}
              data-testid="campanhas-configuracao-no-celular"
            >
              <IconeDoMenu nome="config" className="size-[22px]" />
            </Link>
          </AcoesDoTopo>
          <BotaoFlutuante href="/app/campaigns/new" rotulo={t("Nova campanha")} data-testid="nova-campanha-no-celular" />
        </>
      )}
      <CabecalhoDaTela
        titulo={t("Campanhas")}
        subtitulo={t("Escolha o público, escreva a mensagem e acompanhe quem recebeu.")}
        acoes={
          celular ? undefined : <>
            <Button variant="outline" asChild>
              <Link href="/app/campaigns/settings">
                <SlidersHorizontal aria-hidden />
                {t("Configuração")}
              </Link>
            </Button>
            <Button asChild>
              <Link href="/app/campaigns/new">
                <Plus size={16} weight="bold" aria-hidden />
                <span>{t("Nova campanha")}</span>
              </Link>
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only max-lg:not-sr-only max-lg:w-full max-lg:text-sm max-lg:font-semibold" htmlFor="filtro-status">
          {t("Situação")}
        </label>
        {/* `.select` do protótipo: largura do conteúdo, seta própria à direita. */}
        <div className="relative max-sm:w-full">
        <select
          id="filtro-status"
          className="h-11 appearance-none rounded-sm border border-border-control bg-surface pl-3 pr-9 text-sm max-sm:w-full lg:h-9"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">{t("Todas")}</option>
          {STATUS_DA_CAMPANHA.map((s) => (
            <option key={s} value={s}>
              {t(rotulo(s))}
            </option>
          ))}
        </select>
        <CaretDown size={16} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-muted" />
        </div>
      </div>

      {q.isLoading ? (
        <GradeDeItens min={280}>
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 w-full" />
          ))}
        </GradeDeItens>
      ) : q.isError ? (
        <div role="alert" className="rounded-md border border-border bg-error-bg p-5 text-center">
          <p className="text-sm text-error-fg">{t("Erro ao carregar as campanhas.")}</p>
          <Button size="sm" variant="outline" className="mt-2" onClick={() => q.refetch()}>
            {t("Tentar novamente")}
          </Button>
        </div>
      ) : campanhas.length === 0 ? (
        <div className="rounded-md border border-border bg-surface p-2">
          <EmptyState
            icon={Megaphone}
            headline={t("Nenhuma campanha ainda.")}
            subcopy={t(
              "Uma campanha fala com uma lista de contatos que você escolhe, no ritmo do número — nunca em rajada.",
            )}
            primary={{ label: t("Nova campanha"), href: "/app/campaigns/new" }}
          />
        </div>
      ) : (
        <>
          <GradeDeItens min={280}>
            {campanhas.map((c) => (
              <ItemDaGrade
                key={c.id}
                className="relative transition-colors hover:border-border-strong"
                icone={<Megaphone />}
                titulo={
                  // O link cobre o cartão inteiro (`after:inset-0`), como a
                  // linha clicável de antes.
                  <Link
                    href={`/app/campaigns/${c.id}`}
                    className="after:absolute after:inset-0 after:content-[''] hover:underline"
                  >
                    {c.name}
                  </Link>
                }
                etiquetas={<EstadoDaCampanha status={c.status} />}
                meta={
                  <>
                    <span>
                      {c.snapshot_eligible > 0 ? (
                        <>
                          <b className="font-semibold text-text">{c.snapshot_eligible}</b>{" "}
                          {t("contatos na lista")}
                        </>
                      ) : (
                        t("lista ainda não preparada")
                      )}
                    </span>
                    {c.snapshot_excluded > 0 ? (
                      <span>
                        {c.snapshot_excluded} {t("fora")}
                      </span>
                    ) : null}
                    <span>{quando(c, t, idioma)}</span>
                  </>
                }
              />
            ))}
          </GradeDeItens>
          {q.hasNextPage && (
            <div className="flex justify-center">
              <Button
                variant="ghost"
                onClick={() => q.fetchNextPage()}
                disabled={q.isFetchingNextPage}
              >
                {q.isFetchingNextPage ? t("Carregando…") : t("Carregar mais")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function rotulo(status: string): string {
  const mapa: Record<string, string> = {
    draft: "Rascunho",
    preparing: "Montando a lista",
    ready: "Preparada",
    scheduled: "Agendada",
    running: "Enviando",
    paused: "Pausada",
    completed: "Concluída",
    cancelled: "Cancelada",
    failed: "Falhou",
  };
  return mapa[status] ?? status;
}

/** A data que importa depende do estado — mostrar "criada em" numa campanha que já terminou é ruído. */
function quando(
  c: { status: string; scheduled_at: string | null; started_at: string | null; completed_at: string | null; created_at: string },
  t: (s: string) => string,
  idioma: string,
): string {
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString(idioma, { day: "2-digit", month: "2-digit" });
  if (c.status === "scheduled" && c.scheduled_at) return `${t("começa")} ${fmt(c.scheduled_at)}`;
  if (c.completed_at) return `${t("terminou")} ${fmt(c.completed_at)}`;
  if (c.started_at) return `${t("começou")} ${fmt(c.started_at)}`;
  return `${t("criada")} ${fmt(c.created_at)}`;
}
