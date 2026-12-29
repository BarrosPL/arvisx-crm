"use client";

import { useLocaleDeData, useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";

import type { Locale } from "date-fns";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CAIXA_DA_TABELA, VazioDoAdmin } from "@/components/admin/kit-do-admin";
import type {
  AdminLgpdRequest,
  AdminLgpdRiskLevel,
  AdminLgpdStatus,
  AdminLgpdRequestType,
} from "@/hooks/useAdminLGPDRequests";
import { contagemDoPrazo, TERMINAIS } from "@/lib/lgpd/contagem-do-prazo";
import { useT } from "@/hooks/i18n/useT";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function shortId(id: string): string {
  return id.slice(0, 8);
}

function dataCurta(iso: string | null | undefined, idioma: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString(idioma, { day: "2-digit", month: "2-digit", year: "numeric" });
}

function relativeDate(iso: string, locale: Locale): string {
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: true, locale: locale });
  } catch {
    return iso;
  }
}

// A frase da coluna "Vence em" é `contagemDoPrazo`, de `lib/lgpd/`: ela decide um
// número de compliance e mora com a aritmética de `due_at`. Aqui ficava, e
// ancorava no INSTANTE — o que fazia a coluna dizer "12h em atraso" às nove da
// manhã do dia em que o prazo vencia. Causa e medição no cabeçalho de lá.

const TYPE_LABELS: Record<AdminLgpdRequestType, string> = {
  redact: "Anonimização cliente",
  data_request: "Solicitação de dados",
  store_redact: "Anonimização tenant",
};

const STATUS_LABELS: Record<AdminLgpdStatus, string> = {
  received: "Recebido",
  processing: "Processando",
  completed: "Concluído",
  failed: "Falhou",
  pending_review: "Revisão",
  refused: "Recusado",
};


const RISK_VARIANT: Record<AdminLgpdRiskLevel, "error" | "warning" | "success"> = {
  expired: "error",
  at_risk: "error",
  warning: "warning",
  ok: "success",
};

const RISK_LABELS: Record<AdminLgpdRiskLevel, string> = {
  expired: "Vencido",
  at_risk: "Crítico",
  warning: "Alerta",
  ok: "OK",
};

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

export function LgpdRequestsTableSkeleton() {
  const t = useT();
  return (
    <div className="rounded-md border">
      <Table className={TABELA_LISTA_NO_CELULAR}>
        <TableHeader>
          <TableRow>
            {["ID", t("Tipo"), "Tenant", t("Recebido em"), t("Vence em"), t("Risco"), t("Status"), ""].map(
              (h) => (
                <TableHead key={h}>{h}</TableHead>
              ),
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: 8 }).map((_, i) => (
            <TableRow key={i}>
              {Array.from({ length: 8 }).map((__, j) => (
                <TableCell key={j}>
                  <Skeleton className="h-4 w-full" />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------

function EmptyState() {
  const t = useT();
  return (
    <div className={CAIXA_DA_TABELA}>
      <VazioDoAdmin
        titulo={t("Nenhuma solicitação encontrada")}
        texto={t("Ajuste os filtros para ver solicitações.")}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------

interface LgpdRequestsTableProps {
  data: AdminLgpdRequest[];
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore?: () => void;
}

export function LgpdRequestsTable({
  data,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
}: LgpdRequestsTableProps) {
  const localeDaData = useLocaleDeData();
  const t = useT();
  const idioma = useTagDeIdioma();
  if (data.length === 0) return <EmptyState />;

  // `X.V.lgpd` do protótipo: ID curto em mono, tipo, tenant e status em texto,
  // as duas datas por extenso, risco em etiqueta e "Ver" secundário. A
  // contagem do prazo ("vence em 3 dias") fica na dica da data de vencimento.
  return (
    <div className="space-y-4">
      <div className={CAIXA_DA_TABELA}>
        <Table className={TABELA_LISTA_NO_CELULAR}>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>{t("Tipo")}</TableHead>
              <TableHead>Tenant</TableHead>
              <TableHead>{t("Recebido em")}</TableHead>
              <TableHead>{t("Vence em")}</TableHead>
              <TableHead>{t("Risco")}</TableHead>
              <TableHead>{t("Status")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-mono text-[13px]" title={row.id}>
                  {shortId(row.id)}
                </TableCell>
                <TableCell className="text-sm">{t(TYPE_LABELS[row.request_type] ?? row.request_type)}</TableCell>
                <TableCell className="text-sm whitespace-nowrap" title={row.tenant_name ?? undefined}>
                  {row.tenant_slug ?? "—"}
                </TableCell>
                <TableCell className="text-sm whitespace-nowrap" title={relativeDate(row.received_at, localeDaData)}>
                  {dataCurta(row.received_at, idioma)}
                </TableCell>
                <TableCell className="text-sm whitespace-nowrap" title={contagemDoPrazo(row.due_at, row.status, t)}>
                  {dataCurta(row.due_at, idioma)}
                </TableCell>
                <TableCell>
                  {/* Pedido encerrado não tem prazo em curso: o `risk_level` da rota
                      ignora o status e marcaria "Vencido" um pedido já concluído ou recusado. */}
                  {TERMINAIS.has(row.status) ? (
                    <span className="text-xs text-muted-foreground">—</span>
                  ) : (
                    <Badge variant={RISK_VARIANT[row.risk_level]}>{t(RISK_LABELS[row.risk_level])}</Badge>
                  )}
                </TableCell>
                <TableCell className="text-sm">{t(STATUS_LABELS[row.status] ?? row.status)}</TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="secondary" size="sm">
                    <Link href={`/admin/lgpd/requests/${row.id}`}>{t("Ver")}</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {hasNextPage && (
        <div className="flex justify-center">
          <Button variant="ghost" size="sm" disabled={isFetchingNextPage} onClick={onLoadMore}>
            {isFetchingNextPage ? t("Carregando...") : t("Carregar mais")}
          </Button>
        </div>
      )}
    </div>
  );
}
