"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  IncidentsTable,
  IncidentsTableSkeleton,
} from "@/components/admin/incidents/IncidentsTable";
import {
  useAdminIncidents,
  type AdminIncidentsFilters,
  type IncidentStatus,
  type IncidentSeverity,
} from "@/hooks/useAdminIncidents";
import { useT } from "@/hooks/i18n/useT";
import { CabecalhoDoAdmin } from "@/components/admin/CabecalhoDoAdmin";

const STATUS_OPTIONS: { value: IncidentStatus; label: string }[] = [
  { value: "open", label: "Abertos" },
  { value: "acknowledged", label: "Reconhecidos" },
  { value: "resolved", label: "Resolvidos" },
];

const SEVERITY_OPTIONS: { value: IncidentSeverity; label: string }[] = [
  { value: "critical", label: "Crítico" },
  { value: "warning", label: "Atenção" },
  { value: "info", label: "Info" },
];

export function IncidentsClient() {
  const t = useT();
  const [filters, setFilters] = useState<AdminIncidentsFilters>({
    status: "open",
  });

  const { data, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useAdminIncidents(filters);

  const rows = data?.pages.flatMap((p) => p.data ?? []) ?? [];
  const total = rows.length;

  return (
    <div className="space-y-6">
      <CabecalhoDoAdmin
        titulo={t("Incidentes")}
        sub={
          isLoading
            ? t("Carregando...")
            : `${total} ${total !== 1 ? t("incidentes") : t("incidente")}${hasNextPage ? "+" : ""}`
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={filters.status ?? "open"}
          onValueChange={(v) =>
            setFilters((f) => ({ ...f, status: v as IncidentStatus }))
          }
        >
          <SelectTrigger className="w-auto min-w-[142px] justify-between gap-3 lg:h-9 lg:text-[15px]" aria-label={t("Filtrar por status")}>
            <SelectValue placeholder={t("Status")} />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {t(opt.label)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.severity ?? "all"}
          onValueChange={(v) =>
            setFilters((f) => ({
              ...f,
              severity: v === "all" ? undefined : (v as IncidentSeverity),
            }))
          }
        >
          <SelectTrigger className="w-auto gap-3 lg:h-9 lg:text-[15px]" aria-label={t("Filtrar por severidade")}>
            <SelectValue placeholder={t("Severidade")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("Todas severidades")}</SelectItem>
            {SEVERITY_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {t(opt.label)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* No protótipo "Limpar filtros" fica sempre à direita da barra. */}
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          onClick={() => setFilters({})}
        >
          {t("Limpar filtros")}
        </Button>
      </div>

      {/* Table */}
      {isLoading ? (
        <IncidentsTableSkeleton />
      ) : (
        <IncidentsTable
          data={rows}
          hasNextPage={hasNextPage}
          isFetchingNextPage={isFetchingNextPage}
          onLoadMore={() => void fetchNextPage()}
        />
      )}
    </div>
  );
}
