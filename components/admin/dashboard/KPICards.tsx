"use client";
import type { DashboardKPIs } from "@/app/api/v1/admin/dashboard/kpis/route";
import { cn } from "@/lib/utils";
import { useT } from "@/hooks/i18n/useT";

/**
 * RODADA DE FIDELIDADE (21/12/2026): os cinco números como o `kpi()` do
 * protótipo aprovado (`.stats--auto` + `.stat`): rótulo, número e nota, sem
 * ícone; o tom (atenção/perigo) vai na BORDA do cartão quando o número pede.
 */
function KPICard({
  label,
  value,
  subtitle,
  tom,
}: {
  label: string;
  value: number;
  subtitle: string;
  tom?: "warning" | "danger";
}) {
  return (
    <div
      className={cn(
        "grid content-start gap-1 rounded-md border bg-surface px-4 py-3.5",
        tom === "warning"
          ? "border-[color-mix(in_srgb,var(--color-warning)_45%,var(--color-border))]"
          : tom === "danger"
            ? "border-[color-mix(in_srgb,var(--color-error)_45%,var(--color-border))]"
            : "border-border",
      )}
    >
      <span className="text-xs font-medium text-text-subtle">{label}</span>
      <b className="font-display text-[1.375rem] leading-[1.05] lg:text-[1.75rem] font-semibold tracking-tight tabular-nums">{value}</b>
      <span className="text-xs font-medium text-text-subtle">{subtitle}</span>
    </div>
  );
}

export function KPICards({ kpis }: { kpis: DashboardKPIs }) {
  const t = useT();
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(150px,100%),1fr))] gap-2.5 lg:gap-4">
      <KPICard label={t("Tenants Ativos")} value={kpis.tenants_active} subtitle={t("organizações ativas")} />
      <KPICard
        label={t("Pendentes >10min")}
        value={kpis.conv_pending_10min}
        subtitle={t("conversas sem resposta")}
        tom={kpis.conv_pending_10min > 0 ? "warning" : undefined}
      />
      <KPICard
        label="Alertas WAHA"
        value={kpis.waha_ban_alerts}
        subtitle={t("sessões com problema")}
        tom={kpis.waha_ban_alerts > 0 ? "danger" : undefined}
      />
      <KPICard
        label={t("LGPD em Risco")}
        value={kpis.lgpd_at_risk}
        subtitle={t("requisições próximas do prazo")}
        tom={kpis.lgpd_at_risk > 0 ? "warning" : undefined}
      />
      {/* "acumulado": o número vem de `ai_budgets.current_month_consumed_cents`,
          que nada zera — ver `app/api/v1/admin/dashboard/kpis/route.ts`. */}
      <KPICard
        label={t("Budgets IA")}
        value={kpis.ai_budget_warnings}
        subtitle={t("tenants com gasto acumulado ≥80% do teto")}
      />
    </div>
  );
}
