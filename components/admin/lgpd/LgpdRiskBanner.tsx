"use client";
import Link from "next/link";
import { Warning } from "@/lib/ui/icons";
import { AvisoFechavel } from "@/components/ui/AvisoFechavel";
import type { AdminLgpdRequest, AdminLgpdStatus } from "@/hooks/useAdminLGPDRequests";
import { useT } from "@/hooks/i18n/useT";
import { Button } from "@/components/ui/button";
import { STATUS_ENCERRADOS_SET } from "@/lib/lgpd/status-encerrados";

interface LgpdRiskBannerProps {
  requests: AdminLgpdRequest[];
}

/** Derivado de `STATUS_ENCERRADOS` — não é uma segunda lista para divergir. */
export const TERMINAL_STATUSES: ReadonlySet<AdminLgpdStatus> = STATUS_ENCERRADOS_SET;

export function LgpdRiskBanner({ requests }: LgpdRiskBannerProps) {
  const t = useT();
  const active = requests.filter((r) => !TERMINAL_STATUSES.has(r.status));
  const critical = active.filter(
    (r) => r.risk_level === "expired" || r.risk_level === "at_risk",
  );

  if (critical.length === 0) return null;

  const count = critical.length;
  const expiradas = critical.filter((r) => r.risk_level === "expired").length;
  const vencendo = count - expiradas;

  return (
    // `.notice--danger` do protótipo: ícone, o texto e "Ver detalhes" como
    // botão secundário embaixo. Fecha na sessão (#6157) até a contagem mudar;
    // a caixa fica na faixa do `AvisoFechavel`, para o X morar dentro dela.
    <AvisoFechavel
      chave="lgpd-risco"
      versao={`expiradas:${expiradas}:vencendo:${vencendo}`}
      role="alert"
      faixaClassName="items-start gap-3 rounded-md border border-[color-mix(in_srgb,var(--color-error)_35%,var(--color-border))] bg-error-bg px-4 py-3.5 text-[13px] text-text"
      conteudoClassName="items-start gap-3"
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
    </AvisoFechavel>
  );
}
