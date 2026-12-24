/**
 * Os itens do "Configurar" de cada área (protótipo aprovado, `reorg.js` ›
 * `cfgButton`). Moram fora de `ConfigurarDaArea.tsx` porque aquele módulo é
 * "use client": página de servidor que importasse dali uma constante receberia
 * uma referência de cliente, não a lista (cerca
 * `tests/unit/servidor-nao-importa-valor-de-modulo-cliente.test.ts`).
 */
import type { ItemDeConfigurar } from "@/components/shell/CabecalhoDeConfigurar";

export const CONFIGURAR_PROPOSTAS: ItemDeConfigurar[] = [
  { href: "/app/settings/tenant/proposals/modelos", rotulo: "Modelos de proposta", minRole: "manager" },
  { href: "/app/settings/tenant/proposals", rotulo: "Propostas", minRole: "manager" },
  { href: "/app/settings/tenant/financeiro", rotulo: "Financeiro" },
];

export const CONFIGURAR_AGENDA: ItemDeConfigurar[] = [
  { href: "/app/settings/tenant/agenda", rotulo: "Tipos de agendamento", minRole: "manager" },
  { href: "/app/agenda/avisos", rotulo: "Aviso de agendamento", minRole: "admin" },
];
