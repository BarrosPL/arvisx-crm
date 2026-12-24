"use client";

import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { dataDoAdmin } from "@/components/admin/kit-do-admin";

import Link from "next/link";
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
import type { AdminAuditRow } from "@/hooks/useAdminAuditLog";
import { useT } from "@/hooks/i18n/useT";
import { CAIXA_DA_TABELA } from "@/components/admin/kit-do-admin";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function shortId(id: string | null | undefined): string {
  if (!id) return "—";
  if (id.length <= 8) return id;
  return `${id.slice(0, 8)}…`;
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

export function AuditTableSkeleton() {
  const t = useT();
  return (
    <div className={CAIXA_DA_TABELA}>
      <Table className={`text-sm ${TABELA_LISTA_NO_CELULAR}`}>
        <TableHeader>
          <TableRow>
            {[t("Quando"), t("Ação"), "Tenant", t("Quem fez"), t("Recurso"), ""].map((h) => (
              <TableHead key={h}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: 8 }).map((_, i) => (
            <TableRow key={i}>
              {Array.from({ length: 6 }).map((__, j) => (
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
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16 text-center">
      <p className="text-sm font-medium text-muted-foreground">
        {t("Nenhum evento encontrado")}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {t("Ajuste os filtros para ver entradas do audit log.")}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------

interface AuditTableProps {
  data: AdminAuditRow[];
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore?: () => void;
}

export function AuditTable({
  data,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
}: AuditTableProps) {
  const tagDoIdioma = useTagDeIdioma();
  const t = useT();
  if (data.length === 0) {
    return <EmptyState />;
  }

  return (
    <div className="space-y-3">
      <div className={CAIXA_DA_TABELA}>
        <Table className={`text-sm ${TABELA_LISTA_NO_CELULAR}`}>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[130px]">{t("Quando")}</TableHead>
              <TableHead>{t("Ação")}</TableHead>
              <TableHead className="w-[130px]">Tenant</TableHead>
              <TableHead className="w-[160px]">{t("Quem fez")}</TableHead>
              <TableHead className="w-[180px]">{t("Recurso")}</TableHead>
              <TableHead className="w-[60px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="whitespace-nowrap text-sm">
                  {dataDoAdmin(row.created_at, tagDoIdioma, t("hoje"), t("ontem"))}
                </TableCell>
                <TableCell className="font-mono text-sm">{row.action}</TableCell>
                <TableCell className="text-sm">{row.organizations?.slug ?? "—"}</TableCell>
                <TableCell className="font-mono text-sm" title={row.actor_user_id ?? undefined}>
                  {shortId(row.actor_user_id)}
                </TableCell>
                <TableCell className="text-sm whitespace-nowrap">
                  {row.resource_type ? `${row.resource_type} · ${shortId(row.resource_id)}` : "—"}
                </TableCell>
                <TableCell>
                  <Button asChild variant="secondary" size="sm">
                    <Link href={`/admin/audit/${row.id}`}>{t("Ver")}</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {hasNextPage && (
        <div className="flex justify-center">
          <Button
            variant="ghost"
            size="sm"
            disabled={isFetchingNextPage}
            onClick={onLoadMore}
          >
            {isFetchingNextPage ? t("Carregando...") : t("Carregar mais")}
          </Button>
        </div>
      )}
    </div>
  );
}
