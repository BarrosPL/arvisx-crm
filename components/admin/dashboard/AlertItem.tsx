"use client";
import Link from "next/link";
import type { AlertItem as AlertItemType, AlertKind } from "@/app/api/v1/admin/dashboard/kpis/route";
import { cn } from "@/lib/utils";
import { useT } from "@/hooks/i18n/useT";
import { IconeDoAdmin } from "../IconeDoAdmin";

/* Ícones do protótipo (`alerta()` em assets/completo-admin.js). */
const KIND_ICONS: Record<AlertKind, string> = {
  waha_ban: "alert",
  lgpd_at_risk: "shield",
  ai_budget: "wallet",
  tenant_pending_overflow: "inbox",
};

const KIND_LABELS: Record<AlertKind, string> = {
  waha_ban: "WAHA",
  lgpd_at_risk: "LGPD",
  ai_budget: "IA Budget",
  tenant_pending_overflow: "Overflow",
};

const TAG = "inline-flex h-6 shrink-0 items-center rounded-[5px] px-2 text-xs font-semibold whitespace-nowrap";

export function AlertItem({ alert }: { alert: AlertItemType }) {
  const t = useT();
  const kindLabel = t(KIND_LABELS[alert.kind] ?? alert.kind);
  const [rotulo, tom] =
    alert.severity === "critical"
      ? [t("Crítico"), "bg-error-bg text-error-fg"]
      : alert.severity === "warning"
        ? [t("Atenção"), "bg-warning-bg text-warning-fg"]
        : [t("Info"), "bg-surface-elevated text-text-muted"];

  return (
    <Link
      href={alert.link}
      className="flex min-h-14 items-center gap-3 border-b border-border px-4 py-3 text-inherit no-underline hover:bg-surface-elevated"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-surface-elevated text-text-muted" aria-hidden>
        <IconeDoAdmin nome={KIND_ICONS[alert.kind] ?? "alert"} pequeno />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1">
          <span className="font-semibold">{alert.tenant_name}</span> <span className={cn(TAG, tom)}>{rotulo}</span>{" "}
          <span className={cn(TAG, "bg-surface-elevated text-text-muted")}>{kindLabel}</span>
        </span>
        <span className="block text-sm text-text-subtle">{alert.message}</span>
      </span>
      <IconeDoAdmin nome="right" className="text-text-muted" />
    </Link>
  );
}
