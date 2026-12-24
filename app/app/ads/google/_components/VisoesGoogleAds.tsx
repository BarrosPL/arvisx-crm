"use client";

import { useState, type ReactNode } from "react";
import { CabecalhoDaTela } from "@/components/operacao/kit";
import { useT } from "@/hooks/i18n/useT";

type Visao = "crm" | "midia";
export function VisoesGoogleAds({ crm, midia, inicial = "crm" }: { crm: ReactNode; midia: ReactNode; inicial?: Visao }) {
  const t = useT();
  const [visao, setVisao] = useState<Visao>(inicial);
  const [midiaVisitada, setMidiaVisitada] = useState(inicial === "midia");
  return (
    // Mesmo respiro e cabeçalho das telas irmãs (Meta Ads): `tela-cheia` +
    // `respiro-da-pagina` e o `CabecalhoDaTela` do kit de operação.
    <section
      className="tela-cheia respiro-da-pagina flex min-h-[calc(100%+var(--respiro-da-pagina-topo)+var(--respiro-da-pagina-fim))] flex-col gap-6 bg-bg text-text"
      data-superficie="clara"
      aria-label="Google Ads"
    >
      <div>
        <p className="mb-2 flex items-center gap-2.5 text-[13px] text-muted-foreground [&_span]:text-text-subtle">
          {t("Análise")} <span aria-hidden="true">/</span> {t("Mídia paga")}
        </p>
        <CabecalhoDaTela titulo="Google Ads" />
        <nav
          className="mt-4 flex gap-[clamp(13px,3vw,28px)] overflow-x-auto border-b border-border [&_button]:cursor-pointer [&_button]:border-b-[3px] [&_button]:border-transparent [&_button]:bg-transparent [&_button]:pt-2.5 [&_button]:pb-3 [&_button]:text-sm [&_button]:font-semibold [&_button]:whitespace-nowrap [&_button]:text-muted-foreground [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-accent [&_button:hover]:text-accent [&_button[aria-pressed=true]]:border-accent [&_button[aria-pressed=true]]:text-accent"
          aria-label={t("Visão do Google Ads")}
        >
          <button type="button" aria-pressed={visao === "crm"} onClick={() => setVisao("crm")}>
            {t("Resultados no CRM")}
          </button>
          <button
            type="button"
            aria-pressed={visao === "midia"}
            onClick={() => {
              setMidiaVisitada(true);
              setVisao("midia");
            }}
          >
            {t("Desempenho no Google")}
          </button>
        </nav>
      </div>
      <div hidden={visao !== "crm"}>{crm}</div>
      <div hidden={visao !== "midia"}>{midiaVisitada && midia}</div>
    </section>
  );
}
