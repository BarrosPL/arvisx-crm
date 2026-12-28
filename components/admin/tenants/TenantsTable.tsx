"use client";

import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { Badge } from "@/components/ui/badge";
import { Paginacao } from "@/components/ui/paginacao";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import Link from "next/link";
import { Buildings } from "@/lib/ui/icons";
import type { AdminTenantRow, AdminTenantsOrder } from "@/hooks/useAdminTenants";
import { TenantRowActions } from "./TenantRowActions";
import { useT } from "@/hooks/i18n/useT";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
// ---------------------------------------------------------------------------
// Status badge
// ---------------------------------------------------------------------------

const STATUS_VARIANTS: Record<string, "success" | "info" | "warning" | "error" | "neutral"> = {
  active: "success",
  onboarding: "info",
  suspended: "error",
  redacted: "neutral",
};

const STATUS_LABELS: Record<string, string> = {
  active: "Ativo",
  onboarding: "Onboarding",
  suspended: "Suspenso",
  redacted: "Redigido",
};

function StatusBadge({ status, onboardedAt }: { status: string; onboardedAt: string | null }) {
  const t = useT();
  // 'onboarding' não existe no banco — é derivado: ativo sem onboarding concluído.
  const effective = status === "active" && !onboardedAt ? "onboarding" : status;
  return (
    <Badge variant={STATUS_VARIANTS[effective] ?? "neutral"}>
      {t(STATUS_LABELS[effective] ?? effective)}
    </Badge>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDate(iso: string | null, idioma: string): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(idioma, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
}

function extractCount(arr: Array<{ count: number }> | null | undefined): number {
  if (!arr || arr.length === 0) return 0;
  return arr[0]?.count ?? 0;
}

/** CNPJ inteiro e formatado, como a coluna do protótipo aprovado. */
function cnpjFormatado(cnpj: string | null): string {
  if (!cnpj) return "—";
  const d = cnpj.replace(/\D/g, "");
  if (d.length !== 14) return cnpj;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

// ---------------------------------------------------------------------------
// Loading skeleton
// ---------------------------------------------------------------------------

export function TenantsTableSkeleton() {
  const t = useT();
  return (
    <div className="rounded-md border">
      <Table className={TABELA_LISTA_NO_CELULAR}>
        <TableHeader>
          <TableRow>
            {[
              "Slug",
              t("Nome"),
              "CNPJ",
              t("Status"),
              t("Users"),
              t("Conversas"),
              t("Criado em"),
              "",
            ].map((h) => (
              <TableHead key={h}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: 5 }).map((_, i) => (
            <TableRow key={i}>
              {Array.from({ length: 8 }).map((__, j) => (
                <TableCell key={j}>
                  <Skeleton className="h-4 w-full max-w-[120px]" />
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
// Main component
// ---------------------------------------------------------------------------

interface TenantsTableProps {
  data: AdminTenantRow[];
  pagina: number;
  tamanho: number;
  total: number;
  totalDePaginas: number;
  carregando: boolean;
  ordem?: AdminTenantsOrder;
  direcao: "asc" | "desc";
  onOrdenar: (campo: AdminTenantsOrder) => void;
  onPagina: (pagina: number) => void;
  onTamanho: (tamanho: number) => void;
}

export function TenantsTable({
  data,
  pagina,
  tamanho,
  total,
  totalDePaginas,
  carregando,
  ordem,
  direcao,
  onOrdenar,
  onPagina,
  onTamanho,
}: TenantsTableProps) {
  const tagDoIdioma = useTagDeIdioma();
  const t = useT();
  const cabecalho = (campo: AdminTenantsOrder, label: string, className?: string) => (
    <TableHead
      className={className}
      aria-sort={ordem === campo ? (direcao === "asc" ? "ascending" : "descending") : "none"}
    >
      <button type="button" onClick={() => onOrdenar(campo)}>
        {label} {ordem === campo ? (direcao === "asc" ? "↑" : "↓") : "↕"}
      </button>
    </TableHead>
  );
  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-md border py-16 text-center text-muted-foreground">
        <Buildings size={36} weight="duotone" className="opacity-40" aria-hidden />
        <p className="text-sm font-medium">{t("Nenhum tenant encontrado")}</p>
        <p className="max-w-xs text-xs opacity-70">
          {t("Ajuste os filtros ou crie um novo tenant.")}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-border bg-surface">
        <Table className={`text-sm ${TABELA_LISTA_NO_CELULAR}`}>
          <TableHeader>
            <TableRow>
              {cabecalho("slug", "Slug", "w-[140px]")}
              {cabecalho("display_name", t("Nome"))}
              <TableHead className="w-[130px]">CNPJ</TableHead>
              <TableHead className="w-[110px]">{t("Status")}</TableHead>
              <TableHead className="w-[70px] text-right">{t("Users")}</TableHead>
              <TableHead className="w-[90px] text-right">{t("Conversas")}</TableHead>
              {cabecalho("created_at", t("Criado em"), "w-[90px]")}
              <TableHead className="w-[124px]">
                <span className="sr-only">{t("Ações")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((row) => (
              <TableRow key={row.id} className="relative">
                <TableCell className="font-mono text-[13px] whitespace-nowrap">{row.slug}</TableCell>
                <TableCell className="text-sm">
                  {/* `.row-link` do protótipo: o nome abre a ficha e a linha toda é clicável. */}
                  <Link
                    href={`/admin/tenants/${row.id}`}
                    className="font-semibold text-text no-underline after:absolute after:inset-0 after:content-['']"
                  >
                    {row.display_name}
                  </Link>
                </TableCell>
                <TableCell className="text-sm">{cnpjFormatado(row.cnpj)}</TableCell>
                <TableCell>
                  <StatusBadge status={row.status} onboardedAt={row.onboarded_at} />
                </TableCell>
                <TableCell className="text-right text-sm tabular-nums">
                  {extractCount(row.user_count)}
                </TableCell>
                <TableCell className="text-right text-sm tabular-nums">
                  {extractCount(row.conversations_count)}
                </TableCell>
                <TableCell className="text-sm">
                  {formatDate(row.created_at, tagDoIdioma)}
                </TableCell>
                <TableCell className="relative z-10">
                  <TenantRowActions row={row} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Paginacao
        pagina={pagina}
        totalDePaginas={totalDePaginas}
        total={total}
        tamanho={tamanho}
        carregando={carregando}
        onPagina={onPagina}
        onTamanho={onTamanho}
      />
    </div>
  );
}
