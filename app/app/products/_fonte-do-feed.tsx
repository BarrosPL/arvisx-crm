"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { FORMATOS_DO_FEED, type FormatoDoFeed } from "@/lib/catalogo/feed";
import type { FonteDoFeedNaTela } from "@/lib/catalogo/fonte-do-feed";

/** A seta do `.select` do protótipo (o select nativo perde a do sistema com `appearance-none`). */
const SETA_DO_SELECT =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%235F6A7E' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m4 6 4 4 4-4'/%3E%3C/svg%3E\")";

interface PlanoConferido {
  criar: number;
  atualizar: number;
  desativar: number;
  inalterados: number;
  erros: number;
  /** A trava da desativação recusou a rodada: "Sincronizar" fica desligado. */
  recusa: string | null;
}

/**
 * CATÁLOGO POR FEED — a seção que o módulo `catalogo_por_feed` acende na tela de
 * Produtos (#3587, PR #4179 de @webtecnica; doc 322, A). Só existe com o módulo
 * ligado: `page.tsx` nem lê a fonte quando ele está desligado.
 *
 * Duas coisas, nesta ordem: o ESTADO da sincronização (a última leitura, o que
 * ela fez e, quando falha seguido, o motivo) e, para quem pode mudar preço, o
 * endereço do feed com "Conferir" antes de "Sincronizar" — a rodada mexe no
 * preço que o atendente de IA responde, então olhar antes é o caminho do botão.
 */
export function FonteDoFeed({ fonte, podeEditar }: { fonte: FonteDoFeedNaTela | null; podeEditar: boolean }) {
  const t = useT();
  const router = useRouter();
  const [url, setUrl] = React.useState(fonte?.url ?? "");
  const [formato, setFormato] = React.useState<FormatoDoFeed>(fonte?.formato ?? "json");
  const [conferido, setConferido] = React.useState<PlanoConferido | null>(null);
  const [ocupado, setOcupado] = React.useState(false);

  async function enviar(dryRun: boolean) {
    setOcupado(true);
    try {
      const corpo = await apiClient.post<{
        data: {
          em_andamento?: boolean;
          resumo: Omit<PlanoConferido, "recusa">;
          recusa?: string | null;
        };
      }>(
        "/api/v1/products/feed",
        { url: url.trim(), formato, dry_run: dryRun },
        { timeoutMs: dryRun ? 60_000 : 120_000 },
      );
      if (dryRun) {
        setConferido({ ...corpo.data.resumo, recusa: corpo.data.recusa ?? null });
      } else if (corpo.data.em_andamento) {
        setConferido(null);
        toast.success(
          t("Sincronização iniciada em segundo plano. Os produtos aparecerão aos poucos."),
        );
        router.refresh();
      } else {
        setConferido(null);
        toast.success(t("Catálogo sincronizado com o feed."));
        router.refresh();
      }
    } catch (e) {
      showApiError(e);
    } finally {
      setOcupado(false);
    }
  }

  return (
    // `K.card('Catálogo por feed', ...)` do protótipo `#/produtos`: os dados
    // da última leitura em pares (`K.kv`), os dois campos lado a lado e os
    // botões Conferir e Sincronizar.
    <section className="grid gap-4 rounded-md border border-border bg-surface p-5 text-sm" data-testid="fonte-do-feed">
      <h2 className="font-display text-base font-[650] leading-[1.2]">{t("Catálogo por feed")}</h2>

      {fonte ? (
        <div className="grid gap-3" data-testid="estado-do-feed">
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
            <div className="grid gap-0.5">
              <dt className="text-xs font-semibold text-text-subtle">{t("Endereço:")}</dt>
              <dd className="break-all font-mono text-[13px]">{fonte.url}</dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-xs font-semibold text-text-subtle">{t("Última leitura:")}</dt>
              <dd>
                {fonte.ultimaLeitura ?? t("ainda não leu")}
                {fonte.resumo ? (
                  <span data-testid="resumo-do-feed">
                    {" · "}
                    {fonte.resumo.criados} {t("novos")} · {fonte.resumo.atualizados} {t("atualizados")} ·{" "}
                    {fonte.resumo.desativados} {t("desativados")} · {fonte.resumo.erros} {t("com erro")}
                  </span>
                ) : null}
              </dd>
            </div>
          </dl>
          {fonte.falhasSeguidas > 0 ? (
            <p className="rounded-md border border-warning-fg/30 bg-warning-bg px-4 py-3 text-[13px] text-text" role="alert" data-testid="falha-do-feed">
              {t("A leitura do feed falhou {n} vez(es) seguida(s). Nada foi desativado por causa disso.").replace(
                "{n}",
                String(fonte.falhasSeguidas),
              )}{" "}
              {fonte.ultimoErro ? `${t("Último motivo:")} ${fonte.ultimoErro}` : null}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-[13px] text-text-subtle" data-testid="sem-feed">
          {t("Nenhum feed cadastrado nesta empresa.")}
        </p>
      )}

      {podeEditar ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-[13px] font-semibold">
              {t("Endereço do feed")}
              <input
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setConferido(null);
                }}
                placeholder="https://"
                className="h-10 w-full rounded-sm border border-border-strong bg-surface px-3 font-mono text-sm font-normal"
                data-testid="url-do-feed"
              />
            </label>
            <label className="grid gap-1.5 text-[13px] font-semibold">
              {t("Formato do feed")}
              <select
                value={formato}
                onChange={(e) => {
                  const valor = e.target.value as FormatoDoFeed;
                  setFormato(FORMATOS_DO_FEED.includes(valor) ? valor : "json");
                  setConferido(null);
                }}
                className="h-10 w-full cursor-pointer appearance-none rounded-sm border border-border-strong bg-surface bg-[length:16px] bg-[right_12px_center] bg-no-repeat px-3 pr-9 text-sm font-normal hover:border-text-subtle"
                style={{ backgroundImage: SETA_DO_SELECT }}
                data-testid="formato-do-feed"
              >
                <option value="json">JSON</option>
                <option value="csv">CSV</option>
                <option value="xml">XML</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={ocupado || url.trim() === ""}
              onClick={() => void enviar(true)}
              data-testid="conferir-feed"
            >
              {t("Conferir")}
            </Button>
            <Button size="sm" disabled={ocupado || conferido === null || conferido.recusa !== null} onClick={() => void enviar(false)} data-testid="sincronizar-feed">
              {t("Sincronizar")}
            </Button>
          </div>
        </>
      ) : null}

      {conferido ? (
        <p className="text-[13px] text-text-subtle" data-testid="plano-do-feed">
          {t("Se sincronizar agora:")} {conferido.criar} {t("novos")} · {conferido.atualizar} {t("atualizados")} ·{" "}
          {conferido.desativar} {t("desativados")} · {conferido.inalterados} {t("sem mudança")} · {conferido.erros}{" "}
          {t("com erro")}
        </p>
      ) : null}
      {conferido?.recusa ? (
        <p className="rounded-md border border-error-fg/30 bg-error-bg px-4 py-3 text-[13px] text-text" role="alert" data-testid="recusa-do-feed">
          {t("Esta leitura não será aplicada:")} {conferido.recusa}
        </p>
      ) : null}
    </section>
  );
}
