"use client";
import { AlertItem } from "./AlertItem";
import type { AlertItem as AlertItemType } from "@/app/api/v1/admin/dashboard/kpis/route";
import { useT } from "@/hooks/i18n/useT";

/**
 * "Alertas ativos" como o cartão do protótipo aprovado: título com o selo
 * vermelho "N alertas" e a lista (ícone em caixa, nome, etiquetas de
 * gravidade e tipo, mensagem e a seta). Sem alerta, o mesmo cartão diz
 * "Nenhum alerta crítico no momento. Tudo certo!" (estado do protótipo).
 */
export function AlertsBanner({ alerts }: { alerts: AlertItemType[] }) {
  const t = useT();
  return (
    <section className="rounded-md border border-border bg-surface p-5" aria-labelledby="alertas-ativos">
      <h2 id="alertas-ativos" className="flex items-center gap-1 font-display text-lg leading-tight font-semibold">
        {t("Alertas ativos")}
        {alerts.length > 0 ? (
          <span className="inline-grid h-5 min-w-5 place-items-center rounded-full bg-error px-1.5 font-sans text-[11px] leading-none font-bold text-white tabular-nums">
            {alerts.length} {alerts.length === 1 ? t("alerta") : t("alertas")}
          </span>
        ) : null}
      </h2>
      {alerts.length === 0 ? (
        <p className="mt-3 text-sm text-text-muted">{t("Nenhum alerta crítico no momento. Tudo certo!")}</p>
      ) : (
        // Upstream 1.178: todos os alertas, com rolagem (antes só os 10 primeiros).
        <ul className="mt-3 max-h-80 overflow-y-auto">
          {alerts.map((alert) => (
            <li key={alert.id}>
              <AlertItem alert={alert} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
