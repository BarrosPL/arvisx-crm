"use client";

import { useAgentInbox } from "@/hooks/ai/useAgentInbox";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";
import { SELO_DO_MENU, SELO_DO_MENU_COMPACTO } from "@/components/shell/selo-do-menu";

/**
 * Quantos avisos da Central estão em aberto — o selo ao lado de "Alertas" no
 * menu (protótipo: `#/ia/alertas` com o selo `alertas`). É a MESMA consulta do
 * sino (`useAgentInbox("open")`, mesma chave do React Query), então o menu não
 * paga uma leitura a mais.
 */
export function ContadorDeAlertas({ compacto }: { compacto: boolean }) {
  const t = useT();
  const { data } = useAgentInbox("open");
  const abertos = data?.open_count ?? 0;
  if (abertos === 0) return null;
  const rotulo = abertos === 1 ? t("1 aviso em aberto") : `${abertos} ${t("avisos em aberto")}`;
  return (
    <span
      data-testid="contador-de-alertas"
      aria-label={rotulo}
      title={rotulo}
      className={cn(compacto ? SELO_DO_MENU_COMPACTO : SELO_DO_MENU)}
    >
      {compacto ? null : abertos > 99 ? "99+" : abertos}
    </span>
  );
}
