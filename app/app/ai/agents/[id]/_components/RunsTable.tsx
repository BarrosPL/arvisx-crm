"use client";
/**
 * RunsTable — tabela de execuções com Realtime (S-13.12).
 *
 * Abre na página mais recente (25 por página) e navega para as anteriores pelo
 * cursor da rota — sem total, que a rota não conhece. Click numa row → drawer
 * com trace.
 */
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PaginacaoPorCursor } from "@/components/ui/paginacao-por-cursor";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { CaretRight } from "@/lib/ui/icons";
import { useAgentRuns, type AgentRunRow } from "@/hooks/ai/useAgentRuns";
import { useT } from "@/hooks/i18n/useT";
import { RunDetailDrawer } from "./RunDetailDrawer";

interface Props {
  agentId: string;
  active: boolean;
}

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pending: "outline",
  running: "secondary",
  completed: "default",
  failed: "destructive",
  aborted: "destructive",
  timeout: "destructive",
};

function fmtLatency(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function fmtCost(cents: number | null): string {
  if (cents == null) return "—";
  return `US$ ${(cents / 100).toFixed(4)}`;
}

export function RunsTable({ agentId, active }: Props) {
  const t = useT();
  // cursores[i] abre a página i + 1; a primeira é a mais recente (sem cursor).
  const [cursores, setCursores] = React.useState<Array<string | null>>([null]);
  const [pagina, setPagina] = React.useState(1);
  const { data, isLoading, error, refetch, isFetching } = useAgentRuns(agentId, {
    enabled: active,
    realtime: active,
    cursor: cursores[pagina - 1] ?? null,
  });
  const proximoCursor = data?.meta?.has_more ? (data.meta.cursor ?? null) : null;

  function irParaProxima() {
    if (!proximoCursor) return;
    setCursores((atual) => {
      const novo = atual.slice(0, pagina);
      novo[pagina] = proximoCursor;
      return novo;
    });
    setPagina(pagina + 1);
  }
  const [selected, setSelected] = React.useState<AgentRunRow | null>(null);
  const [open, setOpen] = React.useState(false);

  const rows = data?.data ?? [];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {isLoading
            ? t("Carregando…")
            : pagina === 1
              ? `${rows.length} ${t("execuções recentes")}`
              : t("página {atual}").replace("{atual}", String(pagina))}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          {isFetching ? t("Atualizando…") : t("Atualizar")}
        </Button>
      </div>

      {error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          {t("Erro ao carregar execuções.")}
        </p>
      ) : null}

      <div className="rounded-md border border-border/60">
        <Table className="max-lg:block">
          <TableHeader className="max-lg:hidden">
            <TableRow>
              <TableHead className="w-[170px]">{t("Início")}</TableHead>
              <TableHead>{t("Status")}</TableHead>
              <TableHead>{t("Tipo")}</TableHead>
              <TableHead>{t("Tokens (in/out)")}</TableHead>
              <TableHead>{t("Custo")}</TableHead>
              <TableHead>{t("Latência")}</TableHead>
              <TableHead>{t("Steps")}</TableHead>
              <TableHead className="text-right">{t("Ações")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="max-lg:block">
            {rows.length === 0 && !isLoading ? (
              <TableRow className="max-lg:block">
                <TableCell colSpan={8} className="text-center text-sm text-muted-foreground max-lg:block">
                  {t("Nenhuma execução ainda.")}
                </TableCell>
              </TableRow>
            ) : null}

            {rows.map((r) => (
              <TableRow
                key={r.id}
                className="cursor-pointer max-lg:relative max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-1.5 max-lg:gap-y-1 max-lg:border-b max-lg:border-border max-lg:py-3 max-lg:pr-8 max-lg:last:border-b-0"
                onClick={() => {
                  setSelected(r);
                  setOpen(true);
                }}
              >
                <TableCell className="font-mono text-xs max-lg:order-1 max-lg:min-w-0 max-lg:flex-1 max-lg:p-0 max-lg:font-sans max-lg:text-[15px] max-lg:font-semibold">
                  {new Date(r.started_at).toLocaleString()}
                </TableCell>
                <TableCell className="max-lg:order-2 max-lg:p-0">
                  <Badge variant={STATUS_VARIANT[r.status] ?? "outline"} className="text-xs">
                    {r.status}
                  </Badge>
                </TableCell>
                {/* Celular: quebra de linha entre o título e a linha de meta. */}
                <TableCell aria-hidden className="hidden max-lg:order-3 max-lg:block max-lg:h-0 max-lg:basis-full max-lg:p-0" />
                <TableCell className="text-xs max-lg:order-4 max-lg:p-0 max-lg:font-sans max-lg:text-[13px] max-lg:text-muted-foreground">
                  {r.is_dry_run ? (
                    <Badge variant="outline" className="text-xs">
                      {t("teste")}
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground">{t("produção")}</span>
                  )}
                </TableCell>
                <TableCell className="font-mono text-xs max-lg:order-5 max-lg:p-0 max-lg:font-sans max-lg:text-[13px] max-lg:text-muted-foreground max-lg:before:mr-1.5 max-lg:before:content-['·']">
                  {(r.tokens_in ?? 0).toLocaleString()} /{" "}
                  {(r.tokens_out ?? 0).toLocaleString()}
                </TableCell>
                <TableCell className="font-mono text-xs max-lg:order-6 max-lg:p-0 max-lg:font-sans max-lg:text-[13px] max-lg:text-muted-foreground max-lg:before:mr-1.5 max-lg:before:content-['·']" data-rotulo={t("Custo")}>
                  {/* Celular: sem o cabeçalho da tabela, o número leva o nome para leitor de tela. */}
                  <span className="sr-only lg:hidden">{t("Custo")}: </span>
                  {fmtCost(r.cost_cents)}
                </TableCell>
                <TableCell className="font-mono text-xs max-lg:order-7 max-lg:p-0 max-lg:font-sans max-lg:text-[13px] max-lg:text-muted-foreground max-lg:before:mr-1.5 max-lg:before:content-['·']" data-rotulo={t("Latência")}>
                  <span className="sr-only lg:hidden">{t("Latência")}: </span>
                  {fmtLatency(r.latency_ms)}
                </TableCell>
                <TableCell className="font-mono text-xs max-lg:order-8 max-lg:p-0 max-lg:font-sans max-lg:text-[13px] max-lg:text-muted-foreground max-lg:before:mr-1.5 max-lg:before:content-['·']">{r.steps_count ?? 0}</TableCell>
                {/* Celular: "Detalhes" vira a seta da linha (a linha inteira abre). */}
                <TableCell className="text-right max-lg:absolute max-lg:top-1/2 max-lg:right-0 max-lg:-translate-y-1/2 max-lg:p-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelected(r);
                      setOpen(true);
                    }}
                  >
                    <span className="max-lg:sr-only">{t("Detalhes")}</span>
                    <CaretRight size={18} aria-hidden className="text-text-subtle lg:hidden" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {!isLoading && (pagina > 1 || (!error && Boolean(proximoCursor))) && (
        <PaginacaoPorCursor
          pagina={pagina}
          temProxima={!error && Boolean(proximoCursor)}
          carregando={isFetching}
          onPagina={setPagina}
          onProxima={irParaProxima}
        />
      )}

      <RunDetailDrawer run={selected} open={open} onOpenChange={setOpen} />
    </div>
  );
}
