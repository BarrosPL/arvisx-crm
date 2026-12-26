"use client";
import { Badge } from "@/components/ui/badge";
import { estadoDoAgente } from "@/lib/ai/agents/no-ar";
import { estadoDoAgenteDeVoz } from "@/lib/ai/agents/regua-do-agente-de-voz";
import type { AgentRow } from "@/hooks/ai/useAgent";
import { useT } from "@/hooks/i18n/useT";

export type AgentStatus = "published" | "draft" | "paused" | "archived" | "invalid";

/** Voice runs from the active registration. Messaging requires a published version. */
export function deriveAgentStatus(agent: AgentRow): AgentStatus {
  const facts = { ...agent, paused_at: agent.paused_at ?? null };
  switch (agent.channel === "voice" ? estadoDoAgenteDeVoz(facts) : estadoDoAgente(facts)) {
    case "pausado":
      return "paused";
    case "arquivado":
      return "archived";
    case "no_ar":
    case "no_ar_legado":
      return "published";
    case "parado":
      return "draft";
  }
}

const LABEL: Record<AgentStatus, string> = {
  published: "Publicado",
  draft: "Rascunho",
  paused: "Pausado",
  archived: "Arquivado",
  invalid: "Inválido",
};

// Cores do protótipo (`.tag`): Publicado verde com ponto, Rascunho azul com ponto.
const VARIANT: Record<AgentStatus, "success" | "info" | "neutral" | "error"> = {
  published: "success",
  draft: "info",
  paused: "neutral",
  archived: "neutral",
  invalid: "error",
};

const COM_PONTO: Record<AgentStatus, boolean> = {
  published: true,
  draft: true,
  // Protótipo: toda etiqueta de estado do agente tem o ponto (`T(s, tom, 1)`).
  paused: true,
  archived: false,
  invalid: false,
};

export function AgentStatusBadge({ status }: { status: AgentStatus }) {
  const t = useT();
  return (
    <Badge variant={VARIANT[status]} aria-label={`status: ${t(LABEL[status])}`}>
      {COM_PONTO[status] ? <span aria-hidden className="size-1.5 rounded-full bg-current" /> : null}
      {t(LABEL[status])}
    </Badge>
  );
}
