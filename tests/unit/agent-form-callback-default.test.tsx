import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { vi } from "vitest";
import type * as ModuloDeAuth from "@/hooks/auth/AuthProvider";
import "@testing-library/jest-dom/vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/app/ai/agents/new",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/hooks/auth/AuthProvider", async (original) => ({
  ...(await original<typeof ModuloDeAuth>()),
  useAuth: () => ({ user: { is_platform_admin: false }, activeOrg: { role: "admin" } }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));

import { buildState } from "@/app/app/ai/agents/[id]/_components/AgentForm";
import { AgentForm } from "@/app/app/ai/agents/[id]/_components/AgentForm";

/**
 * O editor com um agente de versão padrão (follow-up desligado). O "Novo agente"
 * virou o formulário curto do protótipo (`#/agentes/novo`); os controles de
 * follow-up moram no editor, então o padrão é medido ali.
 */
function renderizarEditorNovo() {
  window.localStorage.setItem("agente-configuracao-avancada", "true");
  const versao = {
    id: "v1",
    organization_id: "o1",
    agent_id: "a1",
    version_number: 1,
    status: "draft",
    system_prompt: "Você é um atendente. Responda de forma educada e clara.",
    provider: "anthropic",
    model: "claude-sonnet-5",
    credential_id: null,
    tool_ids: [],
    channel_session_id: null,
    max_steps: 10,
    token_budget: 50000,
    cost_budget_cents: 50,
    history_message_window: 20,
    history_token_window: 8000,
    handoff_keywords: [],
    handoff_tool_enabled: true,
    cases_enabled: false,
    split_messages: false,
    split_max_chars: 600,
    followup: { enabled: false, flow_pointer_ids: [] },
    operator_enabled: false,
    operator_model: null,
    operator_tool_ids: [],
    pipeline_ids: [],
    knowledge_source_ids: [],
    trigger_config: null,
    published_at: null,
    superseded_at: null,
    created_at: "2026-01-01T00:00:00Z",
    created_by: null,
  };
  const agente = {
    id: "a1",
    organization_id: "o1",
    name: "Agente",
    description: null,
    priority: 0,
    model: "claude-sonnet-5",
    system_prompt: "x",
    is_active: true,
    is_default: false,
    config: {},
    guardrails: [],
    active_kb_version_id: null,
    kind: "mcp_agent",
    published_version_id: null,
    archived_at: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <AgentForm
        mode="edit"
        agent={agente as never}
        credentials={[] as never}
        channelSessions={[] as never}
        draft={versao as never}
        published={null}
        base={versao as never}
        draftObsoleto={null}
      />
    </QueryClientProvider>,
  );
}

describe("configuração de callbacks do editor de agentes", () => {
  it("abre versões legadas como habilitadas sem mexer nos fluxos normais", () => {
    const state = buildState({
      version: {
        followup: { enabled: true, flow_pointer_ids: ["flow-1"] },
      } as never,
      t: (text) => text,
    });

    expect(state.followup.callback_enabled).toBe(true);
    expect(state.followup.enabled).toBe(true);
    expect(state.followup.flow_pointer_ids).toEqual(["flow-1"]);
  });

  it("carrega callback_enabled=false sem desligar os fluxos normais", () => {
    const state = buildState({
      version: {
        followup: {
          enabled: true,
          flow_pointer_ids: ["flow-1"],
          callback_enabled: false,
        },
      } as never,
      t: (text) => text,
    });

    expect(state.followup.callback_enabled).toBe(false);
    expect(state.followup.enabled).toBe(true);
    expect(state.followup.flow_pointer_ids).toEqual(["flow-1"]);
  });

  it("expõe controles separados na tela de configuração", () => {
    renderizarEditorNovo();

    expect(
      screen.getByRole("switch", {
        name: "Permitir que o agente marque novos retornos por conta própria",
      }),
    ).toBeChecked();
    expect(
      screen.getByRole("switch", { name: "Habilitar gatilhos automáticos de follow-up" }),
    ).not.toBeChecked();
  });
});
