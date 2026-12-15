/**
 * TELA DO AGENTE DE COMENTÁRIOS — prova de componente (entrega 4).
 *
 * O que cada peça desenha e manda, com rede e roteador em dublê:
 *  - "Novo agente" pergunta o tipo e, em comentários, cria com o nome e abre o editor;
 *  - a lista filtra por tipo e põe o selo "Comentários" no cartão;
 *  - a aba Ações não deixa salvar "Criar contato e negócio" sem funil;
 *  - a linha do agente no cartão de Conexões (seção 9.3).
 * A prova pela tela de verdade é `tests/e2e/agente-de-comentarios-tela.spec.ts`.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AgentRow } from "@/hooks/ai/useAgent";

const dubles = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  agentes: [] as unknown[],
}));

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (chave: string) => chave }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: dubles.push, refresh: dubles.refresh }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api/client", () => ({ apiClient: { post: dubles.post, patch: dubles.patch } }));
vi.mock("@/app/app/ai/agents/_components/AgentRowMenu", () => ({ AgentRowMenu: () => null }));
vi.mock("@/hooks/ai/useAgents", () => ({
  useAgentsList: () => ({ data: dubles.agentes, isLoading: false }),
}));

import { LinhaDoAgenteDeComentarios } from "@/components/connections/ConexaoDiretaMeta";
import { AgentsList } from "@/app/app/ai/agents/_components/AgentsList";
import { NovoAgenteDialog } from "@/app/app/ai/agents/_components/NovoAgenteDialog";

import { AbaAcoes } from "./AbaAcoes";

const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function agente(id: string, name: string, channel: AgentRow["channel"]): AgentRow {
  return {
    id,
    organization_id: "00000000-0000-4000-8000-000000000002",
    name,
    description: null,
    model: "anthropic/claude-sonnet-4-6",
    system_prompt: "",
    is_active: true,
    is_default: false,
    channel,
    config: {},
    guardrails: null,
    active_kb_version_id: null,
    published_version_id: null,
    archived_at: null,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
  } as AgentRow;
}

beforeEach(() => {
  dubles.push.mockReset();
  dubles.post.mockReset();
  dubles.patch.mockReset();
});
afterEach(cleanup);

describe("Novo agente pergunta o tipo", () => {
  it("atendimento segue para a criação que já existe", () => {
    render(<NovoAgenteDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByTestId("tipo-atendimento"));
    fireEvent.click(screen.getByTestId("continuar-novo-agente"));
    expect(dubles.push).toHaveBeenCalledWith("/app/ai/agents/new");
    expect(dubles.post).not.toHaveBeenCalled();
  });

  it("comentários pede o nome, cria com channel comments e abre a aba Instruções", async () => {
    dubles.post.mockResolvedValue({ data: { id: ID } });
    render(<NovoAgenteDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByTestId("tipo-comentarios"));
    expect(screen.getByTestId("continuar-novo-agente")).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByTestId("nome-do-novo-agente"), { target: { value: "  Promoções  " } });
    fireEvent.click(screen.getByTestId("continuar-novo-agente"));
    await waitFor(() => expect(dubles.push).toHaveBeenCalledWith(`/app/ai/agents/${ID}/comentarios/instrucoes`));
    expect(dubles.post).toHaveBeenCalledWith("/api/v1/ai/agents", { channel: "comments", name: "Promoções" });
  });

  it("o atalho de Conexões abre já no tipo comentários", () => {
    render(<NovoAgenteDialog open onOpenChange={() => {}} tipoInicial="comentarios" />);
    expect(screen.getByTestId("tipo-comentarios").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("nome-do-novo-agente")).toBeTruthy();
  });
});

describe("lista de agentes com os dois tipos", () => {
  it("filtra por tipo e marca o de comentários", () => {
    const lista = [agente("a1", "Vendas WhatsApp", "whatsapp"), agente("a2", "Comentários da loja", "comments")];
    dubles.agentes = lista;
    render(<AgentsList initialData={lista} canWrite />);
    expect(screen.getAllByTestId("tipo-comentarios")).toHaveLength(1);
    fireEvent.change(screen.getByTestId("filtro-tipo-do-agente"), { target: { value: "comentarios" } });
    expect(screen.queryByText("Vendas WhatsApp")).toBeNull();
    expect(screen.getByText("Comentários da loja")).toBeTruthy();
    fireEvent.change(screen.getByTestId("filtro-tipo-do-agente"), { target: { value: "atendimento" } });
    expect(screen.getByText("Vendas WhatsApp")).toBeTruthy();
    expect(screen.queryByText("Comentários da loja")).toBeNull();
  });
});

describe("aba Ações", () => {
  const OPERACAO = {
    agent_id: ID,
    autonomia: "sugerir" as const,
    responder_publico: true,
    chamar_no_privado: true,
    criar_lead: false,
    ocultar_ofensivo: true,
    passar_para_equipe: true,
    responder_respostas: false,
    preco_em_publico: false,
    tambem_em_anuncios: false,
    pipeline_id: null,
    stage_id: null,
    teto_por_hora: 30,
    revision: 3,
  };
  const FUNIS = [{ id: "f1", nome: "Vendas", etapas: [{ id: "e1", nome: "Novo" }] }];

  it("criar contato e negócio sem funil não salva; com funil manda a revisão vista", async () => {
    dubles.patch.mockResolvedValue({ data: { ...OPERACAO, criar_lead: true, pipeline_id: "f1", revision: 4 } });
    render(<AbaAcoes agentId={ID} operacao={OPERACAO} funis={FUNIS} somenteLeitura={false} />);
    fireEvent.click(screen.getByTestId("interruptor-criar_lead"));
    expect(screen.getByText("Para criar contato e negócio, escolha o funil.")).toBeTruthy();
    expect(screen.getByTestId("salvar-acoes")).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByTestId("funil-do-lead"), { target: { value: "f1" } });
    fireEvent.click(screen.getByTestId("salvar-acoes"));
    await waitFor(() => expect(dubles.patch).toHaveBeenCalled());
    const [url, corpo] = dubles.patch.mock.calls[0]!;
    expect(url).toBe(`/api/v1/ai/agents/${ID}/comentarios`);
    expect(corpo).toMatchObject({ revision: 3, criar_lead: true, pipeline_id: "f1" });
  });

  it("somente leitura não deixa mexer", () => {
    render(<AbaAcoes agentId={ID} operacao={OPERACAO} funis={FUNIS} somenteLeitura />);
    expect(screen.getByTestId("interruptor-criar_lead")).toHaveProperty("disabled", true);
  });
});

describe("linha do agente no cartão da conexão (seção 9.3)", () => {
  it("mostra nome, autonomia, fora do ar e os outros", () => {
    render(
      <LinhaDoAgenteDeComentarios
        agente={{ agent_id: ID, nome: "Promoções", autonomia: "sugerir", no_ar: false, outros: 2 }}
      />,
    );
    const linha = screen.getByTestId("agente-de-comentarios-da-conexao");
    expect(linha.textContent).toContain("Promoções");
    expect(linha.textContent).toContain("Só sugerir");
    expect(linha.textContent).toContain("fora do ar");
    expect(linha.textContent).toContain("e mais 2 agentes");
  });

  it("sem agente, oferece criar já no tipo comentários", () => {
    render(<LinhaDoAgenteDeComentarios agente={null} />);
    expect(screen.getByRole("link", { name: "Criar" }).getAttribute("href")).toBe("/app/ai/agents?novo=comentarios");
  });
});
