"use client";

import Link from "next/link";

import { Aviso } from "@/components/ui/aviso";
import { Button } from "@/components/ui/button";
import { AvisoFechavel } from "@/components/ui/AvisoFechavel";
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
    // Fecha na sessão (#6157); a caixa do `.notice` fica na faixa do
    // `AvisoFechavel`, para o X morar dentro dela.
    <AvisoFechavel
      chave="teste-gratis"
      versao={`teste-gratis:${dias}`}
      role="status"
      className="bg-bg px-4 pt-3 last:pb-3"
      faixaClassName="items-start rounded-md border border-warning/30 bg-warning-bg px-3.5 py-3"
      conteudoClassName="block"
    >
      <Aviso
        tipo="warning"
        className="rounded-none border-0 bg-transparent p-0"
        titulo={t(fraseDaFaixa(dias)).replace("{n}", String(dias)).replace(/\.$/, "")}
        acoes={
          <Button asChild size="sm">
            <Link href="/app/settings/billing">{t("Pagar agora")}</Link>
          </Button>
        }
      />
    </AvisoFechavel>
  );
}
