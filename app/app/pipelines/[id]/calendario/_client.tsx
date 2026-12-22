"use client";
import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { useT } from "@/hooks/i18n/useT";
import { useBoard } from "@/hooks/kanban/useBoard";
import { CoresDosCanaisProvider } from "@/hooks/channels/useCoresDosCanais";
import { CalendarioDoFunil } from "@/components/kanban/CalendarioDoFunil";
import { BotaoConfigurarDaArea } from "@/components/shell/BotaoConfigurarDaArea";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Aviso } from "@/components/ui/aviso";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { applyFilters, filtersFromParams } from "@/lib/kanban/filters";
import { categoriaDoMotivo } from "@/lib/leads/motivos-de-perda-do-funil";

/** A mesma leitura de erro do quadro: a mensagem do Supabase, com o código. */
function formatError(err: unknown, t: (texto: string) => string): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object") {
    const obj = err as { message?: unknown; code?: unknown };
    if (typeof obj.message === "string") {
      const code = typeof obj.code === "string" ? ` [${obj.code}]` : "";
      return `${obj.message}${code}`;
    }
    try {
      return JSON.stringify(err);
    } catch {
      return t("Erro desconhecido");
    }
  }
  return String(err);
}

/**
 * A página "Funil — calendário" do protótipo: "‹ Quadro", título, subtítulo,
 * "Configurar" da área, a barra (campo de data, campo final, Mês/Semana,
 * período) e a grade, com o aviso "Funil sem campo de data?" embaixo.
 *
 * Os leads são os MESMOS do quadro (`useBoard`), com os filtros que vieram na
 * URL do quadro: as duas telas nunca discordam sobre quem está no funil. O
 * "‹ Quadro" devolve os mesmos filtros.
 */
export function CalendarioDoFunilClient({ pipelineId }: { pipelineId: string }) {
  const t = useT();
  const searchParams = useSearchParams();
  const { data, isLoading, error } = useBoard(pipelineId, null);

  const filters = useMemo(() => filtersFromParams(searchParams), [searchParams]);
  const categoriaDo = useMemo(() => {
    const settings = data?.pipeline.settings;
    return (motivo: string) => categoriaDoMotivo(motivo, settings);
  }, [data?.pipeline.settings]);
  const leads = useMemo(
    () => (data ? applyFilters(data.leads, filters, { categoriaDo }) : []),
    [data, filters, categoriaDo],
  );

  const qs = searchParams.toString();
  const hrefDoQuadro = qs ? `/app/pipelines/${pipelineId}?${qs}` : `/app/pipelines/${pipelineId}`;

  return (
    <CoresDosCanaisProvider>
      {/* `.page` do protótipo: 24px entre o "‹ Quadro" (btn ghost sm), o
          cabeçalho, a barra, a grade e o aviso. */}
      <div className="flex flex-col gap-6" data-testid="pagina-calendario-do-funil">
        <Link
          href={hrefDoQuadro}
          data-testid="calendario-voltar-ao-quadro"
          className="inline-flex h-8 w-fit items-center gap-2 rounded-[6px] px-3 text-[13px] font-semibold text-text transition-colors hover:bg-surface-elevated"
        >
          <IconeDoMenu nome="left" className="text-text-muted" />
          {t("Quadro")}
        </Link>
        <CabecalhoDaPagina
          titulo={t("Funil — calendário")}
          sub={t("Leads pela data de fechamento prevista")}
          acoes={<BotaoConfigurarDaArea area="funil" className="h-8 max-lg:hidden" />}
        />

        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm">
            {t("Não consegui carregar este funil:")} {formatError(error, t)}
          </div>
        ) : isLoading || !data ? (
          <div className="flex min-h-[28rem] animate-pulse items-center justify-center text-muted-foreground">
            {t("Carregando…")}
          </div>
        ) : (
          <CalendarioDoFunil
            pipelineId={pipelineId}
            pipeline={data.pipeline}
            stages={data.stages}
            leads={leads}
          />
        )}

        <Aviso
          tipo="info"
          titulo={t("Funil sem campo de data?")}
          data-testid="calendario-aviso-campo-de-data"
        >
          {t("Crie um campo do tipo data em")}{" "}
          <Link href="/app/settings/tenant/pipelines" className="underline">
            {t("Campos do lead")}
          </Link>
          {". "}
          {t("Sem leads no período, o calendário mostra “Nenhum lead neste período”.")}
        </Aviso>
      </div>
    </CoresDosCanaisProvider>
  );
}
