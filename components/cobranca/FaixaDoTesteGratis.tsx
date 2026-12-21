"use client";

import Link from "next/link";

import { Aviso } from "@/components/ui/aviso";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { fraseDaFaixa } from "@/lib/cobranca/faixa";

/**
 * A faixa de teste grátis em `/app` (spec da cobrança §9): só para o admin da
 * empresa, só com a cobrança ligada, nos últimos 7 dias. É porta, não trava:
 * leva ao painel do plano.
 */
export function FaixaDoTesteGratis({ dias }: { dias: number }) {
  const t = useT();
  // Desenho do protótipo (`#/estados`): `.notice` de aviso com o título e o
  // botão principal "Pagar agora", que leva ao painel do plano.
  return (
    <div className="bg-bg px-4 pt-3 last:pb-3">
      <Aviso
        tipo="warning"
        role="status"
        titulo={t(fraseDaFaixa(dias)).replace("{n}", String(dias)).replace(/\.$/, "")}
        acoes={
          <Button asChild size="sm">
            <Link href="/app/settings/billing">{t("Pagar agora")}</Link>
          </Button>
        }
      />
    </div>
  );
}
