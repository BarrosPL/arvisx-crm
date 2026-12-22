// components/kanban/gaveta-do-lead.test.tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LeadDossier } from "./LeadDossier";
import type { Lead } from "@/lib/types/leads";

/**
 * A GAVETA DO LEAD como o protótipo (`openDealDrawer` + `dealBody` + `DEAL_EXTRA`):
 * a ordem dos blocos, o título "Lead", o próximo passo com "Feito", as ações
 * rápidas e o pé com Perdido/Ganho. O que saiu da gaveta mora no "Dossiê
 * completo" (variante `pagina`), coberto em LeadDossier.test.tsx.
 */
const alternar = vi.hoisted(() => vi.fn());

// A seção de vendas tem consulta própria (TanStack Query); aqui ela não é o assunto.
vi.mock("@/components/vendas/VendasDoNegocio", () => ({ VendasDoNegocio: () => null }));
vi.mock("./ClassificacaoComercial", () => ({ ClassificacaoComercial: () => null }));
vi.mock("@/hooks/tasks/useTasks", () => ({
  useTasks: () => ({
    tarefas: [
      {
        id: "t-1",
        title: "Ligar para confirmar medidas",
        due_date: "2099-01-02T16:00:00.000Z",
        status: "pending",
        assigned_to: null,
      },
    ],
    alternarConcluida: alternar,
  }),
}));
vi.mock("@/hooks/inbox/useAssignableMembers", () => ({ useAssignableMembers: () => ({ data: [] }) }));
vi.mock("@/hooks/kanban/useAssignableAgents", () => ({ useAssignableAgents: () => ({ data: [] }) }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (chave: string) => chave }));
vi.mock("@/hooks/i18n/useLocaleDeData", () => ({ useTagDeIdioma: () => "pt-BR" }));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useUser: () => ({ id: "u1", is_platform_admin: false, support: false }),
  useActiveOrg: () => ({ role: "agent" }),
  // O seletor de etapa do cabeçalho lê a régua de mover card.
  usePermission: () => true,
}));
vi.mock("@/hooks/leads/useLeadTimeline", () => ({
  useLeadTimeline: () => ({
    itens: [],
    chegouAoVivo: new Set<string>(),
    isLoading: false,
    isError: false,
    realtimeStatus: "connected",
    seguranca: { divergencias: 0 },
  }),
}));

// A seção dos números (#3669) lê as pessoas relacionadas por react-query; aqui
// o negócio não tem relacionado, que é o caso em que a seção nem é montada.
vi.mock("@/hooks/leads/useContatosRelacionados", () => ({
  chaveDosContatosRelacionados: (leadId: string | null) => ["contatos-relacionados", leadId],
  useContatosRelacionados: () => ({ data: { data: [] }, isLoading: false, isError: false }),
}));
vi.mock("./ContatoDoNegocio", () => ({ ContatoDoNegocio: () => <div data-peca="contato" /> }));
vi.mock("@/components/inbox/AnotacoesDoCliente", () => ({
  AnotacoesDoCliente: () => <div data-peca="anotacoes" />,
}));
vi.mock("./LeadFieldsForm", () => ({ LeadFieldsForm: () => <div data-peca="campos" /> }));
vi.mock("./RevisaoDoDocumento", () => ({ RevisaoDoDocumento: () => null }));
vi.mock("./TarefasDoNegocio", () => ({ TarefasDoNegocio: () => <div data-peca="tarefas" /> }));
vi.mock("./PropostasDoNegocio", () => ({ PropostasDoNegocio: () => null }));
vi.mock("./ConversaNoDossie", () => ({ ConversaNoDossie: () => null }));
vi.mock("./ScoreSlot", () => ({ ScoreSlot: () => null }));
vi.mock("./OwnerBadge", () => ({ OwnerBadge: () => null }));
vi.mock("./LeadTimeline", () => ({
  LeadTimeline: () => <ul data-peca="linha-do-tempo" />,
}));

const LEAD = {
  id: "lead-1",
  title: "Viagem Rio",
  contact_id: "contato-1",
  contact_phone: "+552199999999",
  value_cents: 250000,
  currency: "BRL",
  stage_id: "etapa-1",
  status: "open",
  score: null,
  conversa: null,
  owner_kind: null,
  owner_user_id: null,
  owner_agent_id: null,
  owner_agent: null,
  updated_at: "2026-11-08T12:00:00.000Z",
} as unknown as Lead;


function montar(lead: Lead = LEAD) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <LeadDossier
        open
        onOpenChange={() => undefined}
        lead={lead}
        pipelineId="funil-1"
        fieldDefs={[]}
        stageName="Novo"
        etapas={[
          { id: "etapa-1", name: "Novo" },
          { id: "etapa-2", name: "Fechado" },
        ]}
        onMudarEtapa={() => undefined}
        expandirHref="/app/leads/lead-1/pagina"
      />
    </QueryClientProvider>,
  );
}

describe("a gaveta do lead segue o protótipo", () => {
  it("título 'Lead', e os blocos na ordem do dealBody", async () => {
    montar({ ...LEAD, contact_label: "Ana Souza", conversa: { id: "conv-1", unread: 0 } } as unknown as Lead);
    const painel = await screen.findByRole("dialog");
    expect(screen.getByRole("heading", { name: "Lead" })).toBeInTheDocument();
    expect(screen.getByTestId("gaveta-contato")).toHaveTextContent("Ana Souza");
    expect(screen.getByTestId("gaveta-contato")).toHaveTextContent("Viagem Rio");

    const ordem = [
      "gaveta-contato",
      "dossie-valor",
      "gaveta-proximo-passo",
      "gaveta-acoes-rapidas",
      "acoes-da-gaveta",
      "desfecho-da-gaveta",
    ].map((id) => screen.getByTestId(id));
    for (let i = 1; i < ordem.length; i++) {
      expect(ordem[i - 1]!.compareDocumentPosition(ordem[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(painel).toHaveTextContent("Histórico");
    expect(painel).not.toHaveTextContent("Dados do negócio");
  });

  it("Conversar leva à conversa; Marcar à agenda do contato; Proposta à proposta nova do lead", () => {
    montar({ ...LEAD, conversa: { id: "conv-1", unread: 0 } } as unknown as Lead);
    expect(screen.getByRole("link", { name: /Conversar/ })).toHaveAttribute("href", "/app/inbox?id=conv-1");
    expect(screen.getByRole("link", { name: /Marcar/ })).toHaveAttribute("href", "/app/agenda?contato=contato-1");
    expect(screen.getByRole("link", { name: /Proposta/ })).toHaveAttribute(
      "href",
      "/app/proposals/novo?lead_id=lead-1",
    );
  });

  it("o próximo passo é a tarefa aberta, e 'Feito' a conclui", async () => {
    montar();
    expect(screen.getByTestId("gaveta-proximo-passo")).toHaveTextContent("Ligar para confirmar medidas");
    await userEvent.click(screen.getByRole("button", { name: "Feito" }));
    expect(alternar).toHaveBeenCalledWith(expect.objectContaining({ id: "t-1" }));
  });

  it("Editar, Responsável, Outro funil e Dossiê completo, com o ⋯", () => {
    montar();
    const acoes = screen.getByTestId("acoes-da-gaveta");
    for (const nome of ["Editar", "Responsável", "Outro funil", "Dossiê completo"]) {
      expect(acoes).toHaveTextContent(nome);
    }
    expect(screen.getByTestId("dossie-expandir")).toHaveAttribute("href", "/app/leads/lead-1/pagina");
    expect(screen.getByRole("button", { name: "Mais ações do lead" })).toBeInTheDocument();
  });
});
