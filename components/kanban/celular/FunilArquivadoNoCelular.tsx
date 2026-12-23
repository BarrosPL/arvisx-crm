"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";

import { BotaoConfigurarDaArea } from "@/components/shell/BotaoConfigurarDaArea";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Button } from "@/components/ui/button";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import { chaveDoQuadro } from "@/hooks/kanban/useBoard";
import type { Stage } from "@/lib/kanban/types";
import { formatValorDoNegocio, MOEDA_PADRAO } from "@/lib/money";
import type { Lead } from "@/lib/types/leads";

/**
 * O FUNIL ARQUIVADO NO CELULAR (protótipo `mobile-novo`, `#/funil/arquivado`):
 * o nome do funil no título (vai para o cabeçalho da casca), o aviso "Este
 * funil está arquivado" com o caminho para Funis, a lista dos leads em leitura
 * ("etapa · valor · data", cada um abre o lead) e o "Configurar" embaixo.
 *
 * É o mesmo funil em leitura do computador (#1298): nada aqui move nem cria.
 * No computador continua o quadro em leitura com o aviso de sempre.
 */
export function FunilArquivadoNoCelular({
  nome,
  leads,
  etapas,
  carregando,
  erro,
  pipelineId,
  hrefDoNegocio,
}: {
  nome: string;
  leads: Lead[];
  etapas: Stage[];
  carregando: boolean;
  erro: string | null;
  /** Para o "Tentar novamente" pedir o quadro de novo. */
  pipelineId: string;
  hrefDoNegocio: (leadId: string) => string;
}) {
  const t = useT();
  const qc = useQueryClient();
  const aoTentarDeNovo = () => void qc.invalidateQueries({ queryKey: chaveDoQuadro(pipelineId) });
  const nomeDaEtapa = new Map(etapas.map((e) => [e.id, e.name]));
  const situacao = (l: Lead) =>
    l.status === "lost"
      ? t("Perdido")
      : l.status === "won"
        ? t("Ganho")
        : (nomeDaEtapa.get(l.stage_id) ?? "—");
  const data = (iso: string | null | undefined) =>
    iso
      ? new Date(iso).toLocaleDateString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        })
      : null;

  return (
    <div className="flex flex-col gap-3.5 pb-20" data-testid="funil-arquivado-no-celular">
      <CabecalhoDaPagina
        titulo={nome}
        voltar={{ href: "/app/kanban?lista=1", rotulo: t("Funis") }}
      />
      <div
        role="status"
        className="flex items-start gap-3 rounded-[14px] bg-warning-bg px-4 py-3 text-[14.5px] text-text"
        data-testid="funil-arquivado-aviso"
      >
        <IconeDoMenu nome="flag" className="mt-0.5 shrink-0 text-warning-fg" />
        <div className="grid gap-0.5">
          <b className="font-semibold">{t("Este funil está arquivado")}</b>
          <span className="text-text-muted">
            {t("Você pode olhar os leads, mas não mover nem criar.")}{" "}
            <Link
              href="/app/kanban?lista=1"
              className="text-text underline"
              data-testid="funil-arquivado-ir-para-funis"
            >
              {t("Ir para Funis")}
            </Link>{" "}
            {t("para tirar do arquivo.")}
          </span>
        </div>
      </div>

      {erro ? (
        <div role="alert" className="grid gap-2 rounded-[14px] bg-error-bg px-4 py-3 text-[14.5px]">
          <b className="font-semibold text-error-fg">{t("Não consegui carregar este funil")}</b>
          <span className="text-text-muted">{erro}</span>
          <Button variant="outline" size="sm" className="w-fit" onClick={aoTentarDeNovo}>
            {t("Tentar novamente")}
          </Button>
        </div>
      ) : carregando ? (
        <div className="grid gap-2" aria-label={t("Carregando…")}>
          <Skeleton className="h-16 w-full rounded-[14px]" />
          <Skeleton className="h-16 w-full rounded-[14px]" />
        </div>
      ) : leads.length === 0 ? (
        <p className="rounded-[16px] border border-border bg-surface p-4 text-[14.5px] text-text-muted">
          {t("Nenhum lead neste funil.")}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-[16px] border border-border bg-surface px-4">
          {leads.map((l) => (
            <li key={l.id}>
              <Link
                href={hrefDoNegocio(l.id)}
                className="grid gap-0.5 py-3 text-text no-underline active:opacity-70"
              >
                <span className="text-[16px] font-semibold wrap-anywhere">{l.title}</span>
                <span className="text-[13.5px] text-text-muted">
                  {[
                    situacao(l),
                    l.value_cents != null
                      ? formatValorDoNegocio(l.value_cents, l.currency ?? MOEDA_PADRAO, {
                          semCentavos: true,
                        })
                      : null,
                    data(l.updated_at),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {/* O "Configurar" preso embaixo, logo acima da barra de abas. */}
      <div
        className="fixed inset-x-0 z-30 flex justify-end border-t border-border bg-surface px-4 py-3"
        style={{ bottom: "max(var(--rodape-ocupado, 0px), env(safe-area-inset-bottom, 0px))" }}
      >
        <BotaoConfigurarDaArea
          area="funil"
          className="h-11 rounded-[12px] border border-border-control px-4 text-[15px]"
        />
      </div>
    </div>
  );
}
