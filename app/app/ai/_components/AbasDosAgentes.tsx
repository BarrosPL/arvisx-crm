"use client";
import { AbasDaArea } from "@/components/shell/AbasDaArea";
import { BotaoConfigurarDaArea } from "@/components/shell/BotaoConfigurarDaArea";
import { useAuthOpcional } from "@/hooks/auth/AuthProvider";

/**
 * Abas da área "Agentes de IA" e o "Configurar" do topo, nas telas da IA.
 *
 * São os componentes da casca (`AbasDaArea area="agentes"`,
 * `BotaoConfigurarDaArea area="agentes"`, registro em `lib/navigation/areas.ts`).
 * Este invólucro só existe porque as telas também são desenhadas em teste de
 * página sem o provider de autenticação, e a régua de visibilidade da casca lê
 * o provider: fora dele, nada aparece (oferecer a menos é o lado seguro).
 */
export type AbaDosAgentes =
  | "/app/ai/agents"
  | "/app/ai/knowledge/sources"
  | "/app/ai/skills"
  | "/app/ai/memory"
  | "/app/ai/routers"
  | "/app/ai/followups"
  | "/app/ai/credentials"
  | "/app/ai/providers"
  | "/app/ai/cases"
  | "/app/ai/runs";

/** `atual` fica por documentação de quem chama: a casca marca a aba pelo endereço. */
export function AbasDosAgentes(_props: { atual: AbaDosAgentes }) {
  if (!useAuthOpcional()) return null;
  return <AbasDaArea area="agentes" className="mb-0" />;
}

export function ConfigurarAgentes() {
  if (!useAuthOpcional()) return null;
  return <BotaoConfigurarDaArea area="agentes" />;
}

/** O "Configurar" da área Automações (protótipo `#/ia/followups`). */
export function ConfigurarAutomacoes() {
  if (!useAuthOpcional()) return null;
  return <BotaoConfigurarDaArea area="automacoes" />;
}
