"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { useT } from "@/hooks/i18n/useT";
import { useFollowupQueue } from "@/hooks/followup/useFollowupQueue";

/**
 * Abas da área Automações no protótipo (`#/ia/followups`, `#/automacoes/followups`):
 * Automações · Webhooks · Leads recebidos · Atividade · Follow-ups · Fila (N).
 *
 * As quatro primeiras são as telas que já existem em Webhooks (cada uma com o
 * seu `?aba=`); Follow-ups e Fila são as duas sub-telas desta página, com
 * endereço próprio (`?aba=fila`): a sub-tela abre direto pelo link, e voltar ou
 * recarregar mantém a aba.
 *
 * O contador da Fila é o total da fila "em andamento" (o mesmo filtro com que a
 * aba Fila abre), lido da mesma rota da lista (`/api/v1/ai/followups/queue`).
 */
const CLASSE_DA_ABA =
  "relative inline-flex min-h-11 items-center justify-center gap-1.5 rounded-sm px-3 py-1 text-[13px] font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-fast hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:after:absolute data-[state=active]:after:inset-x-2 data-[state=active]:after:-bottom-px data-[state=active]:after:h-0.5 data-[state=active]:after:bg-ouro lg:min-h-0 lg:py-2.5";

export function AbasDosFollowups({ fluxos, fila }: { fluxos: ReactNode; fila: ReactNode }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const busca = useSearchParams();
  const [aba, setAba] = useState(busca?.get("aba") === "fila" ? "fila" : "fluxos");
  const { data: naFila } = useFollowupQueue({ status: "live", page: 1, page_size: 1 });
  const totalNaFila = naFila?.meta?.total;

  function trocar(nova: "fluxos" | "fila") {
    setAba(nova);
    const qs = new URLSearchParams(busca?.toString() ?? "");
    if (nova === "fila") qs.set("aba", "fila");
    else qs.delete("aba");
    const sufixo = qs.toString();
    router.replace(`${pathname}${sufixo ? `?${sufixo}` : ""}`, { scroll: false });
  }

  const links: Array<[string, string]> = [
    ["/app/webhooks?aba=automacoes", t("Automações")],
    ["/app/webhooks", t("Webhooks")],
    ["/app/webhooks?aba=leads", t("Leads recebidos")],
    ["/app/webhooks?aba=atividade", t("Atividade")],
  ];

  return (
    <div className="flex flex-1 flex-col gap-4">
      <nav
        aria-label={t("Automações")}
        data-testid="abas-das-automacoes"
        className="flex max-w-full items-center justify-start gap-1 overflow-x-auto border-b border-border text-muted-foreground"
      >
        {links.map(([href, rotulo]) => (
          <Link key={href} href={href} data-state="inactive" className={CLASSE_DA_ABA}>
            {rotulo}
          </Link>
        ))}
        <button
          type="button"
          role="tab"
          aria-selected={aba === "fluxos"}
          data-state={aba === "fluxos" ? "active" : "inactive"}
          aria-current={aba === "fluxos" ? "page" : undefined}
          className={CLASSE_DA_ABA}
          onClick={() => trocar("fluxos")}
        >
          {t("Follow-ups")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={aba === "fila"}
          data-state={aba === "fila" ? "active" : "inactive"}
          aria-current={aba === "fila" ? "page" : undefined}
          className={CLASSE_DA_ABA}
          onClick={() => trocar("fila")}
          data-testid="aba-fila"
        >
          {t("Fila")}
          {typeof totalNaFila === "number" ? (
            <span
              data-testid="contador-da-fila"
              className="inline-flex min-w-5 items-center justify-center rounded-full bg-surface-elevated px-1.5 text-[11px] font-semibold text-text-muted tabular-nums"
            >
              {totalNaFila}
            </span>
          ) : null}
        </button>
      </nav>
      {aba === "fluxos" ? fluxos : fila}
    </div>
  );
}
