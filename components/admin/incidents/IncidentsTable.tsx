"use client";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";

import type { Locale } from "date-fns";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import type {
  IncidentOrder,
  AdminIncidentRow,
  IncidentSeverity,
  IncidentStatus,
} from "@/hooks/useAdminIncidents";
import { useT } from "@/hooks/i18n/useT";
import { CAIXA_DA_TABELA, VazioDoAdmin } from "@/components/admin/kit-do-admin";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
// ---------------------------------------------------------------------------
// Badge helpers
// ---------------------------------------------------------------------------

const SEVERITY_VARIANTS: Record<IncidentSeverity, "error" | "warning" | "neutral"> = {
  critical: "error",
  warning: "warning",
  info: "neutral",
};

const SEVERITY_LABELS: Record<IncidentSeverity, string> = {
  critical: "Crítico",
  warning: "Atenção",
  info: "Info",
};

const STATUS_VARIANTS: Record<IncidentStatus, "neutral" | "info" | "success"> = {
  open: "neutral",
  acknowledged: "neutral",
  resolved: "success",
};

const STATUS_LABELS: Record<IncidentStatus, string> = {
  open: "Aberto",
  acknowledged: "Reconhecido",
  resolved: "Resolvido",
};

function SeverityBadge({ severity }: { severity: IncidentSeverity }) {
  const t = useT();
  return <Badge variant={SEVERITY_VARIANTS[severity]}>{t(SEVERITY_LABELS[severity])}</Badge>;
}

function StatusBadge({ status }: { status: IncidentStatus }) {
  const t = useT();
  return <Badge variant={STATUS_VARIANTS[status]}>{t(STATUS_LABELS[status])}</Badge>;
}

function relativeDate(iso: string, locale: Locale): string {
  // date-fns lança RangeError em data inválida, e isso derrubava a página
  // inteira no error boundary — o usuário via só um digest no lugar da tabela.
  // Uma célula com "—" é melhor do que perder a tela por um timestamp ausente.
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return formatDistanceToNow(d, { addSuffix: true, locale: locale });
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

export function IncidentsTableSkeleton() {
  const t = useT();
  return (
    <div className={CAIXA_DA_TABELA}>
      <Table className={`text-sm ${TABELA_LISTA_NO_CELULAR}`}>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[140px]">{t("Quando")}</TableHead>
            <TableHead>{t("Tipo")}</TableHead>
            <TableHead className="w-[160px]">Tenant</TableHead>
            <TableHead className="w-[110px]">{t("Severidade")}</TableHead>
            <TableHead className="w-[120px]">{t("Status")}</TableHead>
            <TableHead className="w-[60px]" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: 5 }).map((_, i) => (
            <TableRow key={i}>
              {Array.from({ length: 6 }).map((_, j) => (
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
// Table
// ---------------------------------------------------------------------------

interface IncidentsTableProps {
  data: AdminIncidentRow[];
  pagina: number;
  tamanho: number;
  total: number;
  totalDePaginas: number;
  carregando: boolean;
  ordem?: IncidentOrder;
  direcao: "asc" | "desc";
  onOrdenar: (campo: IncidentOrder) => void;
  onPagina: (pagina: number) => void;
  onTamanho: (tamanho: number) => void;
}

export function IncidentsTable({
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
}: IncidentsTableProps) {
  const localeDaData = useLocaleDeData();
  const t = useT();
  const cabecalho = (campo: IncidentOrder, label: string, className?: string) => (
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
      // O vazio do protótipo (`vazio()` + `APP.empty`): a arte da órbita, o
      // título e o texto, num cartão como a tabela.
      <div className={CAIXA_DA_TABELA}>
        <VazioDoAdmin
          titulo={t("Nenhum incidente encontrado")}
          texto={t("Ajuste os filtros para ver outros incidentes.")}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className={CAIXA_DA_TABELA}>
        <Table className={`text-sm ${TABELA_LISTA_NO_CELULAR}`}>
          <TableHeader>
            <TableRow>
              {cabecalho("created_at", t("Quando"), "w-[140px]")}
              {cabecalho("type", t("Tipo"))}
              <TableHead className="w-[160px]">Tenant</TableHead>
              {cabecalho("severity", t("Severidade"), "w-[110px]")}
              <TableHead className="w-[120px]">{t("Status")}</TableHead>
              <TableHead className="w-[60px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="whitespace-nowrap text-sm">
                  {relativeDate(row.created_at, localeDaData)}
                </TableCell>
                <TableCell className="font-mono text-sm">{row.type}</TableCell>
                <TableCell>
                  {row.tenant_name ? (
                    <span className="text-sm font-medium">{row.tenant_name}</span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <SeverityBadge severity={row.severity as IncidentSeverity} />
                </TableCell>
                <TableCell>
                  <StatusBadge status={row.status as IncidentStatus} />
                </TableCell>
                <TableCell>
                  <Button variant="secondary" size="sm" asChild>
                    <Link href={`/admin/incidents/${row.id}`}>{t("Ver")}</Link>
                  </Button>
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
