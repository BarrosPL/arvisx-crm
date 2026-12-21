"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { FileText, Plus } from "@phosphor-icons/react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import type { ApiSuccess } from "@/lib/api/wrappers";
import { formatCents } from "@/lib/money";
import type { ProposalStatus } from "@/lib/propostas/tipos";

interface PropostaResumo {
  id: string;
  titulo: string;
  status: ProposalStatus;
  total_cents: number;
  moeda: string;
  numero: number | null;
  ano: number | null;
  versao: number;
  valid_until?: string | null;
  created_at: string;
  drafted_by_agent_id: string | null;
}

/**
 * Design "Órbita": o status vira etiqueta, com a cor do protótipo. O texto é o
 * mesmo de antes; só ganhou a etiqueta em volta.
 */
const VARIANTE_DO_STATUS: Record<ProposalStatus, NonNullable<BadgeProps["variant"]>> = {
  rascunho: "neutral",
  enviando: "neutral",
  enviada: "info",
  aceita: "success",
  recusada: "error",
  vencida: "warning",
  cancelada: "neutral",
  substituida: "neutral",
};

function aguardaRevisao(p: PropostaResumo): boolean {
  return p.status === "rascunho" && p.drafted_by_agent_id !== null;
}

/** Rascunho da IA primeiro — é o que espera uma decisão; o resto na ordem da rota (mais novo primeiro). */
function ordenarParaRevisao(lista: PropostaResumo[]): PropostaResumo[] {
  return [...lista.filter(aguardaRevisao), ...lista.filter((p) => !aguardaRevisao(p))];
}

/** Hoje no relógio do navegador, como `YYYY-MM-DD` — a régua de `valid_until`. */
function diaISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Os números do topo, como no protótipo — só os que a lista já traz.
 *
 * "Em aberto" soma o que foi ENVIADO e ainda espera resposta do cliente
 * (Enviada e Enviando): rascunho ainda não é proposta para o cliente, e aceita,
 * recusada, vencida, cancelada e substituída já tiveram desfecho. Com moedas
 * diferentes entre essas propostas a soma não tem sentido, e o número fica de
 * fora em vez de somar real com dólar.
 *
 * "Vencem esta semana" conta as enviadas cuja validade cai entre hoje e daqui
 * a sete dias.
 *
 * "Abertas pelo cliente" e "Aceitas no mês" do protótipo NÃO entram: o app não
 * registra quando o cliente abre a proposta, e a lista não traz a data do aceite.
 */
function numerosDoTopo(lista: PropostaResumo[], hoje: Date) {
  const abertas = lista.filter((p) => p.status === "enviada" || p.status === "enviando");
  const moedas = new Set(abertas.map((p) => p.moeda));
  const emAberto =
    moedas.size <= 1
      ? { cents: abertas.reduce((soma, p) => soma + p.total_cents, 0), moeda: abertas[0]?.moeda ?? lista[0]?.moeda ?? "BRL" }
      : null;
  const inicio = diaISO(hoje);
  const fim = diaISO(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 7));
  const vencemNaSemana = lista.filter(
    (p) => p.status === "enviada" && typeof p.valid_until === "string" && p.valid_until >= inicio && p.valid_until <= fim,
  ).length;
  return { emAberto, vencemNaSemana };
}

export function ProposalsClient({ podeCriar }: { podeCriar: boolean }) {
  const t = useT();
  const statusLabels: Record<ProposalStatus, string> = {
    rascunho: t("Rascunho"),
    enviando: t("Enviando"),
    enviada: t("Enviada"),
    aceita: t("Aceita"),
    recusada: t("Recusada"),
    vencida: t("Vencida"),
    cancelada: t("Cancelada"),
    substituida: t("Substituída"),
  };
  const [propostas, setPropostas] = useState<PropostaResumo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    apiClient
      .get<ApiSuccess<PropostaResumo[]>>("/api/v1/proposals", {
        signal: controller.signal,
      })
      .then((res) => {
        if (!controller.signal.aborted) setPropostas(ordenarParaRevisao(res.data));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setErro(true);
        showApiError(error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCarregando(false);
      });

    return () => controller.abort();
  }, [tentativa]);

  const numeros = numerosDoTopo(propostas, new Date());

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-6 lg:px-10 lg:py-8">
      {/* Cabeçalho do protótipo (`.page__head`): título à esquerda, ação principal à direita. */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">{t("Propostas")}</h1>
        {podeCriar ? (
          <Button asChild>
            <Link href="/app/proposals/novo">
              <Plus size={16} weight="bold" aria-hidden />
              <span>{t("Nova proposta")}</span>
            </Link>
          </Button>
        ) : null}
      </header>

      {carregando ? (
        // Skeleton no lugar dos números e da tabela, como a tela pronta.
        <div role="status" aria-label={t("Carregando…")} className="space-y-6">
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
            <Skeleton className="h-[86px] rounded-md" />
            <Skeleton className="h-[86px] rounded-md" />
          </div>
          <div className="space-y-px overflow-hidden rounded-md border border-border bg-surface">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 rounded-none" />
            ))}
          </div>
          <span className="sr-only">{t("Carregando…")}</span>
        </div>
      ) : erro ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md border border-error/30 bg-error-bg px-3.5 py-3 text-sm"
        >
          <p className="flex-1">{t("Falha ao listar propostas.")}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setErro(false);
              setCarregando(true);
              setTentativa((atual) => atual + 1);
            }}
          >
            {t("Tentar novamente")}
          </Button>
        </div>
      ) : propostas.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-md border border-border bg-surface px-6 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-surface-elevated text-text-muted">
            <FileText size={24} weight="duotone" aria-hidden />
          </span>
          <p className="font-display text-lg font-semibold">{t("Nenhuma proposta cadastrada ainda.")}</p>
          {podeCriar ? (
            <Button asChild>
              <Link href="/app/proposals/novo">{t("Nova proposta")}</Link>
            </Button>
          ) : null}
        </div>
      ) : (
        <>
        <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4" data-testid="numeros-das-propostas">
          {numeros.emAberto ? (
            <div className="grid gap-1 rounded-md border border-border bg-surface px-4 py-3.5">
              <dt className="text-xs font-medium text-text-subtle">{t("Em aberto")}</dt>
              <dd className="font-display text-2xl font-semibold leading-tight tracking-tight tabular-nums">
                {formatCents(numeros.emAberto.cents, numeros.emAberto.moeda)}
              </dd>
            </div>
          ) : null}
          <div className="grid gap-1 rounded-md border border-border bg-surface px-4 py-3.5">
            <dt className="text-xs font-medium text-text-subtle">{t("Vencem esta semana")}</dt>
            <dd className="font-display text-2xl font-semibold leading-tight tracking-tight tabular-nums">
              {numeros.vencemNaSemana}
            </dd>
          </div>
        </dl>
        <div className="overflow-x-auto rounded-md border border-border bg-surface">
          <table className="w-full text-sm max-md:block">
            <thead className="max-md:hidden">
              <tr className="border-b border-border text-left text-xs text-text-muted">
                <th scope="col" className="px-4 py-2.5 font-semibold">{t("Número")}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t("Título")}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t("Status")}</th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">{t("Valor")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border max-md:block">
              {propostas.map((p) => (
                <tr
                  key={p.id}
                  className="max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:px-3 max-md:py-2"
                >
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[13px] max-md:p-0 max-md:text-xs">
                    {p.numero !== null && p.ano !== null
                      ? `${String(p.numero).padStart(4, "0")}/${p.ano} v${p.versao}`
                      : t("Rascunho")}
                  </td>
                  <td className="px-4 py-3 max-md:order-first max-md:basis-full max-md:p-0">
                    <Link
                      href={`/app/proposals/${p.id}`}
                      className="font-semibold underline-offset-4 hover:underline max-md:flex max-md:min-h-11 max-md:items-center"
                    >
                      {p.titulo}
                    </Link>
                  </td>
                  <td className="px-4 py-3 max-md:p-0 max-md:text-xs">
                    {aguardaRevisao(p) ? (
                      <Badge variant="neutral" className="border-transparent bg-ouro-fundo text-ouro-texto">
                        {t("Aguardando revisão")}
                      </Badge>
                    ) : (
                      <Badge variant={VARIANTE_DO_STATUS[p.status]}>{statusLabels[p.status]}</Badge>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums max-md:p-0 max-md:text-xs">
                    {formatCents(p.total_cents, p.moeda)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}
