"use client";
import { Aviso } from "@/components/ui/aviso";
import { useT } from "@/hooks/i18n/useT";
import type { LgpdRequest } from "@/hooks/useLgpdRequests";
import { STATUS_ENCERRADOS } from "@/lib/lgpd/types";

interface SlaBannerProps {
  requests: LgpdRequest[];
}

export function SlaBanner({ requests }: SlaBannerProps) {
  const t = useT();
  // Encerrados vêm de `STATUS_ENCERRADOS` (#6738), que inclui o `refused`.
  const active = requests.filter((r) => !STATUS_ENCERRADOS.includes(r.status));

  const critical = active.filter(
    (r) => r.sla_bucket === "overdue" || r.sla_bucket === "critical",
  );
  const warning = active.filter((r) => r.sla_bucket === "warning");

  if (critical.length === 0 && warning.length === 0) return null;

  // Os dois avisos do protótipo (`#/lgpd`), um embaixo do outro: o de perigo
  // com título e o de aviso só com a frase.
  return (
    <>
      {critical.length > 0 ? (
        <Aviso
          tipo="danger"
          role="alert"
          titulo={t(critical.length === 1 ? "{n} solicitação com prazo vencido" : "{n} solicitações com prazo vencido").replace("{n}", String(critical.length))}
        >
          {t("SLA vencido ou inferior a 2 dias. Ação imediata requerida.")}
        </Aviso>
      ) : null}
      {warning.length > 0 ? (
        <Aviso tipo="warning" role="alert">
          {t(warning.length === 1 ? "{n} solicitação com mais de 50% do prazo consumido." : "{n} solicitações com mais de 50% do prazo consumido.").replace("{n}", String(warning.length))}
        </Aviso>
      ) : null}
    </>
  );
}
