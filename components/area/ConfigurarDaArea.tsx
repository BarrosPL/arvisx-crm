"use client";
/**
 * "Configurar" de uma área (protótipo aprovado, `reorg.js` › `cfgButton`).
 *
 * O protótipo tirou de Configurações as telas que configuram uma área (Tipos de
 * agendamento, Aviso de agendamento, Propostas, Modelos de proposta,
 * Financeiro) e pôs no topo de cada área um botão "Configurar" que abre um menu
 * com elas. As telas são as mesmas de hoje: aqui só mora a porta.
 *
 * `CabecalhoDeConfigurar` é o topo dessas telas no protótipo: título da tela,
 * "<Área> › Configurar" embaixo, "Voltar para <Área>" à direita e as abas com
 * as irmãs.
 */
import Link from "next/link";

import { BotaoConfigurarDaArea } from "@/components/shell/BotaoConfigurarDaArea";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { roleAtLeast, type Role } from "@/lib/auth/types";
import { CaretLeft } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

export type ItemDeConfigurar = { href: string; rotulo: string; minRole?: Role };

export const CONFIGURAR_PROPOSTAS: ItemDeConfigurar[] = [
  { href: "/app/settings/tenant/proposals/modelos", rotulo: "Modelos de proposta", minRole: "manager" },
  { href: "/app/settings/tenant/proposals", rotulo: "Propostas", minRole: "manager" },
  { href: "/app/settings/tenant/financeiro", rotulo: "Financeiro" },
];

export const CONFIGURAR_AGENDA: ItemDeConfigurar[] = [
  { href: "/app/settings/tenant/agenda", rotulo: "Tipos de agendamento", minRole: "manager" },
  { href: "/app/agenda/avisos", rotulo: "Aviso de agendamento", minRole: "admin" },
];

function useItensVisiveis(itens: ItemDeConfigurar[]) {
  const { activeOrg } = useAuth();
  return itens.filter((i) => !i.minRole || roleAtLeast(activeOrg?.role, i.minRole));
}

/**
 * O botão "Configurar" do topo da área. Desde a casca (fidelidade/casca) ele é
 * o `BotaoConfigurarDaArea` compartilhado, com o registro em
 * `lib/navigation/areas.ts`; aqui só fica o nome da área desta frente.
 */
export function ConfigurarDaArea({
  area,
  compacto,
}: {
  /** Mantido para os chamadores; o registro da casca decide os itens. */
  itens?: ItemDeConfigurar[];
  area: "Agenda" | "Propostas";
  testId?: string;
  compacto?: boolean;
}) {
  return <BotaoConfigurarDaArea area={area === "Agenda" ? "agenda" : "propostas"} compacto={compacto} />;
}

/** Topo das telas de configuração de uma área: título, "<Área> › Configurar", voltar e abas. */
export function CabecalhoDeConfigurar({
  titulo,
  area,
  voltarHref,
  itens,
  atual,
}: {
  titulo: string;
  area: string;
  voltarHref: string;
  itens: ItemDeConfigurar[];
  atual: string;
}) {
  const t = useT();
  const visiveis = useItensVisiveis(itens);
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-[240px] flex-1">
          <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">{t(titulo)}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground lg:text-lg">
            {t(area)} › {t("Configurar")}
          </p>
        </div>
        <Button asChild variant="ghost">
          <Link href={voltarHref}>
            <CaretLeft size={16} aria-hidden />
            <span>
              {t("Voltar para")} {t(area)}
            </span>
          </Link>
        </Button>
      </header>
      {visiveis.length > 1 ? (
        <nav aria-label={`${t("Configurações de")} ${t(area)}`} className="flex gap-1 overflow-x-auto border-b border-border">
          {visiveis.map((item) => {
            const ativo = item.href === atual;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={ativo ? "page" : undefined}
                className={cn(
                  "-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                  ativo ? "border-text text-text" : "border-transparent text-text-muted hover:text-text",
                )}
              >
                {t(item.rotulo)}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
