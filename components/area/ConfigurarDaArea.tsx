"use client";
/**
 * "Configurar" de uma área (protótipo aprovado, `reorg.js` › `cfgButton`).
 *
 * O protótipo tirou de Configurações as telas que configuram uma área (Tipos de
 * agendamento, Aviso de agendamento, Propostas, Modelos de proposta,
 * Financeiro) e pôs no topo de cada área um botão "Configurar" que abre um menu
 * com elas. As telas são as mesmas de hoje: aqui só mora a porta.
 *
 * O topo dessas telas (`CabecalhoDeConfigurar`) é da casca:
 * `components/shell/CabecalhoDeConfigurar.tsx`. Aqui ficam as abas de cada área.
 */
import { BotaoConfigurarDaArea } from "@/components/shell/BotaoConfigurarDaArea";
import type { ItemDeConfigurar } from "@/components/shell/CabecalhoDeConfigurar";

export type { ItemDeConfigurar };

export const CONFIGURAR_PROPOSTAS: ItemDeConfigurar[] = [
  { href: "/app/settings/tenant/proposals/modelos", rotulo: "Modelos de proposta", minRole: "manager" },
  { href: "/app/settings/tenant/proposals", rotulo: "Propostas", minRole: "manager" },
  { href: "/app/settings/tenant/financeiro", rotulo: "Financeiro" },
];

export const CONFIGURAR_AGENDA: ItemDeConfigurar[] = [
  { href: "/app/settings/tenant/agenda", rotulo: "Tipos de agendamento", minRole: "manager" },
  { href: "/app/agenda/avisos", rotulo: "Aviso de agendamento", minRole: "admin" },
];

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
