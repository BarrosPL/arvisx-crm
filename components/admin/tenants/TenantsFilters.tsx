"use client";
import { useCallback, useRef, useState } from "react";
import { IconeDoAdmin } from "@/components/admin/IconeDoAdmin";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AdminTenantsFilters } from "@/hooks/useAdminTenants";
import { useT } from "@/hooks/i18n/useT";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface TenantsFiltersProps {
  filters: AdminTenantsFilters;
  onChange: (filters: AdminTenantsFilters) => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function TenantsFilters({ filters, onChange }: TenantsFiltersProps) {
  const t = useT();
  const [inputValue, setInputValue] = useState(filters.q ?? "");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearch = useCallback(
    (value: string) => {
      setInputValue(value);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        onChange({ ...filters, q: value || undefined });
      }, 300);
    },
    [filters, onChange],
  );

  const handleStatus = useCallback(
    (value: string) => {
      onChange({
        ...filters,
        status: value === "all" ? undefined : (value as AdminTenantsFilters["status"]),
      });
    },
    [filters, onChange],
  );

  return (
    // `K.toolbar` do protótipo: a busca `.search.tb-search` (lupa, fundo
    // cinza, sem borda, até 360px) e o filtro de status do tamanho do texto.
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[220px] flex-1 basis-[220px] sm:max-w-[360px]">
        <IconeDoAdmin
          nome="search"
          pequeno
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-subtle"
        />
        <input
          type="search"
          autoComplete="off"
          placeholder={t("Buscar por nome, slug ou CNPJ...")}
          value={inputValue}
          onChange={(e) => handleSearch(e.target.value)}
          aria-label={t("Buscar tenants")}
          className="h-10 w-full rounded-sm border border-transparent bg-surface-elevated pr-3 pl-[38px] text-sm text-text placeholder:text-text-subtle hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:outline-hidden"
        />
      </div>
      <Select
        value={filters.status ?? "all"}
        onValueChange={handleStatus}
      >
        <SelectTrigger className="w-auto gap-3 lg:h-9 lg:text-[15px]" aria-label={t("Filtrar por status")}>
          <SelectValue placeholder={t("Status")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("Todos os status")}</SelectItem>
          <SelectItem value="active">{t("Ativo")}</SelectItem>
          <SelectItem value="onboarding">{t("Onboarding")}</SelectItem>
          <SelectItem value="suspended">{t("Suspenso")}</SelectItem>
          <SelectItem value="redacted">{t("Redigido")}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
