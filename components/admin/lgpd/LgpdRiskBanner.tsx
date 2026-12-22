"use client";
import Link from "next/link";
import { Warning } from "@/lib/ui/icons";
import type { AdminLgpdRequest } from "@/hooks/useAdminLGPDRequests";
import { useT } from "@/hooks/i18n/useT";
import { Button } from "@/components/ui/button";

interface LgpdRiskBannerProps {
  requests: AdminLgpdRequest[];
}

const TERMINAL_STATUSES = new Set(["completed", "failed"]);

export function LgpdRiskBanner({ requests }: LgpdRiskBannerProps) {
  const t = useT();
  const active = requests.filter((r) => !TERMINAL_STATUSES.has(r.status));
  const critical = active.filter(
    (r) => r.risk_level === "expired" || r.risk_level === "at_risk",
  );

  if (critical.length === 0) return null;

  const count = critical.length;

  return (
    // `.notice--danger` do protótipo: ícone, o texto e "Ver detalhes" como
    // botão secundário embaixo.
    <div
      role="alert"
      className="flex items-start gap-3 rounded-md border border-[color-mix(in_srgb,var(--color-error)_35%,var(--color-border))] bg-error-bg px-4 py-3.5 text-[13px] text-text"
    >
      <Warning size={18} className="mt-px shrink-0 text-error" aria-hidden />
      <div className="space-y-2">
        <p>
          <strong>{count}</strong>{" "}
          {count === 1
            ? t("solicitação vencendo em menos de 24h ou já vencida")
            : t("solicitações vencendo em menos de 24h ou já vencidas")}
          {" — "}
          {t("ação imediata requerida.")}
        </p>
        <Button asChild variant="secondary" size="sm">
          <Link href="/admin/lgpd?risk_level=expired">{t("Ver detalhes")}</Link>
        </Button>
      </div>
    </div>
  );
}
