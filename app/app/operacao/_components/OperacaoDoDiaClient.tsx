"use client";
import { useState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";

import { SecoesDaOperacao } from "@/components/operacao/SecoesDaOperacao";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { horaCurtaNoFuso } from "@/lib/operacao/regras";
import type { OperacaoDoDia } from "@/lib/operacao/tipos";

/** De quanto em quanto tempo a tela pede a operação de novo. */
const ATUALIZAR_A_CADA_MS = 30_000;

export function OperacaoDoDiaClient({
  inicial,
  hoje,
  podeGerar,
}: {
  inicial: OperacaoDoDia;
  hoje: string;
  podeGerar: boolean;
}) {
  const t = useT();
  const [dia, setDia] = useState(inicial.dia);
  const [gerando, setGerando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok"; dia: string } | { tipo: "erro" } | null>(null);

  const consulta = useQuery({
    queryKey: ["operacao-do-dia", dia],
    queryFn: () => apiClient.get<{ data: OperacaoDoDia }>(`/api/v1/operacao/dia?dia=${encodeURIComponent(dia)}`),
    initialData: dia === inicial.dia ? { data: inicial } : undefined,
    initialDataUpdatedAt: dia === inicial.dia ? new Date(inicial.lido_em).getTime() : undefined,
    refetchInterval: ATUALIZAR_A_CADA_MS,
  });
  const operacao = consulta.data?.data ?? null;

  async function gerar() {
    setGerando(true);
    setAviso(null);
    try {
      const { data } = await apiClient.post<{ data: { id: string | null; dia: string } }>(
        "/api/v1/operacao/relatorios",
        { dia },
      );
      setAviso({ tipo: "ok", dia: data.dia });
    } catch {
      setAviso({ tipo: "erro" });
    } finally {
      setGerando(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Painel `operacao.html`: a barra do dia num cartão (Dia, Hoje, Atualizado às | Gerar, Relatórios salvos). */}
      <div className="rounded-md border border-border bg-surface px-3.5 py-3" data-testid="operacao-barra">
        <div className="grid grid-cols-2 items-end gap-2 lg:flex lg:flex-wrap">
          <label className="grid min-w-0 gap-1">
            <span className="text-xs font-semibold text-text-muted">{t("Dia")}</span>
            <input
              type="date"
              value={dia}
              max={hoje}
              onChange={(e) => e.target.value && e.target.value <= hoje && setDia(e.target.value)}
              className="h-11 w-full min-w-0 rounded-sm border border-border-control bg-surface px-3 text-sm lg:h-[38px] lg:w-auto"
              data-testid="operacao-dia"
            />
          </label>
          <Button type="button" variant="outline" size="sm" className="h-11 lg:h-[38px]" onClick={() => setDia(hoje)}>
            {t("Hoje")}
          </Button>
          <span className="col-span-2 self-center text-sm text-text-muted lg:col-auto" data-testid="operacao-atualizado">
            {operacao
              ? `${t("Atualizado às")} ${horaCurtaNoFuso(operacao.lido_em, operacao.fuso)} (${operacao.fuso})`
              : t("Carregando…")}
          </span>
          {podeGerar && (
            <div className="col-span-2 flex flex-wrap items-center gap-2 lg:col-auto lg:ml-auto max-lg:[&>*]:h-11 max-lg:[&>*]:flex-1">
              <Button type="button" size="sm" onClick={gerar} disabled={gerando} data-testid="operacao-gerar">
                {gerando ? t("Gerando…") : t("Gerar relatório agora")}
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/app/operacao/relatorios">{t("Relatórios salvos")}</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
      {aviso && (
        <p className={`text-sm ${aviso.tipo === "erro" ? "text-error" : "text-text-muted"}`} role="status">
          {aviso.tipo === "ok" ? t("Relatório do dia salvo.") : t("Não deu para gerar o relatório agora.")}{" "}
          {aviso.tipo === "ok" && (
            <Link href={`/app/operacao/relatorios/${aviso.dia}`} className="underline">
              {t("Abrir relatório")} ({aviso.dia})
            </Link>
          )}
        </p>
      )}
      {consulta.isError && <p className="text-sm text-error">{t("Não deu para carregar a operação do dia agora.")}</p>}
      {operacao && <SecoesDaOperacao operacao={operacao} referencia={operacao.lido_em} />}
    </div>
  );
}
