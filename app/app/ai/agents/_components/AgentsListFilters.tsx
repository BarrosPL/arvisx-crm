"use client";
import { Input } from "@/components/ui/input";
import { MagnifyingGlass } from "@/lib/ui/icons";
import { Chip } from "@/components/ui/chip";
import { useT } from "@/hooks/i18n/useT";
import type { AgentStatus } from "./AgentStatusBadge";

export type StatusFilter = AgentStatus | "all";

interface Props {
  status: StatusFilter;
  onStatusChange: (s: StatusFilter) => void;
  query: string;
  onQueryChange: (q: string) => void;
  showArchived: boolean;
  onShowArchivedChange: (v: boolean) => void;
}

const STATUS: StatusFilter[] = ["all", "published", "paused", "archived"];

export function AgentsListFilters({
  status,
  onStatusChange,
  query,
  onQueryChange,
  showArchived,
  onShowArchivedChange,
}: Props) {
  const t = useT();
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      {/* #4593: o filtro já casa com a DESCRIÇÃO (`lib/ai/agents/filtrar-agentes`).
          O rótulo dizia só «nome» e escondia o recurso de quem o tinha na mão. */}
      <div className="relative min-w-[min(100%,300px)] flex-[1_1_220px] sm:max-w-[360px]">
        <MagnifyingGlass
          size={16}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-subtle"
        />
        <Input
          placeholder={t("Buscar por nome ou descrição…")}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          // `.search .input` do protótipo: fundo surface-2, sem borda até o hover.
          className="h-10 border-transparent bg-surface-elevated pl-[38px] shadow-none hover:border-border-strong"
          aria-label={t("Buscar agentes")}
        />
      </div>
      {/* O protótipo troca o seletor de status por pílulas (uma só ligada). */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Filtrar por status")}>
        {STATUS.map((valor) => (
          <Chip key={valor} ligado={status === valor} onClick={() => onStatusChange(valor)}>
            {valor === "all"
              ? t("Todos")
              : valor === "published"
                ? t("Publicado")
                : valor === "paused"
                  ? t("Pausado")
                  : t("Arquivado")}
          </Chip>
        ))}
      </div>
      <label className="flex min-h-9 items-center gap-2.5 text-sm">
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(e) => onShowArchivedChange(e.target.checked)}
          className="size-[18px]"
        />
        {t("Incluir arquivados")}
      </label>
    </div>
  );
}
