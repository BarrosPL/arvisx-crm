/**
 * O PAINEL DO CONTATO EM SEÇÕES RECOLHÍVEIS — o `contactPanel` do protótipo
 * aprovado (docs/arvisx/prototipo/frontend-novo).
 *
 * ─── O que este arquivo prende ──────────────────────────────────────────────
 *
 * As quatro abas (#5472) saíram: o painel é o topo centralizado do protótipo
 * (avatar, nome, "Tags do contato" com o "+", "Personalizar lateral" e o
 * recolher) seguido de uma pilha de seções, cada uma com a seta, o título e a
 * ação à direita. O alvo é CASCA e ORDEM — nenhum bloco se perde no caminho:
 *
 *   1. **Sem abas**: nenhum `tablist`, nenhum `data-aba`;
 *   2. **Topo** com avatar, nome, as tags do contato e "Personalizar lateral";
 *   3. **Todo módulo do catálogo aparece uma vez**, a carteira DENTRO da seção
 *      Contato (linha "Carteira" + "Trocar") e os pedidos dentro das compras;
 *   4. **Lead em destaque** com valor, "etapa N de M" e o "Mover para" pelo
 *      caminho que já existe (`/api/v1/leads/bulk`, ação `move`);
 *   5. **Recolher uma seção** esconde só o corpo dela (o bloco continua
 *      montado) e a escolha fica lembrada no navegador;
 *   6. **Nada escondido de saída**: nenhum módulo nasce dentro de `[hidden]`.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ConversationWithContact } from "@/hooks/inbox/useConversationsRealtime";
import { phoneForDisplay } from "@/lib/channels/phone-variants";
import { CHAVE_DAS_SECOES_FECHADAS } from "@/components/inbox/SecaoDoPainel";
import { MODULOS_DA_LATERAL } from "@/lib/inbox/modulos-da-lateral";

const ORG = "00000000-0000-4000-8000-0000000005aa";
const CONTATO = "c0000000-0000-4000-8000-000000000001";
const CONVERSA = "cv-1";
const MARIA = "d0000000-0000-4000-8000-00000000000a";

const h = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));

vi.mock("@/components/inbox/TarefasDaDemanda", () => ({ TarefasDaDemanda: () => null }));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useAuth: () => ({
    user: { id: "u-eu", support: null, is_platform_admin: false },
    activeOrg: { orgId: ORG, name: "Org", role: "manager", currency: "BRL" },
  }),
  usePermission: () => true,
  // As cobranças do cliente (1.180) leem os módulos ligados; nenhum aqui.
  useModulosLigados: () => [],
}));
vi.mock("@/lib/api/client", () => ({
  apiClient: {
    get: (...args: unknown[]) => h.get(...args),
    post: (...args: unknown[]) => h.post(...args),
    patch: (...args: unknown[]) => h.patch(...args),
  },
}));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/inbox",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock("@/hooks/pipelines/useDefaultPipeline", () => ({
  useDefaultPipeline: () => ({ data: null, isError: false, isLoading: false }),
}));
vi.mock("@/hooks/inbox/useConversationTags", () => ({
  useUpdateConversationTags: () => ({ mutate: vi.fn(), isPending: false }),
  useConversationTagVocabulary: () => ({ data: [] }),
}));
vi.mock("@/hooks/contacts/useContactTagVocabulary", () => ({ useContactTagVocabulary: () => ({ data: [] }) }));
vi.mock("@/hooks/contacts/useUpdateContact", () => ({ useUpdateContact: () => ({ mutate: vi.fn(), isPending: false }) }));
vi.mock("@/components/contacts/RoteirosDoContato", () => ({ RoteirosDoContato: () => null }));

// O `Select` do Radix pede estas APIs do navegador, que o jsdom não implementa.
window.HTMLElement.prototype.scrollIntoView = vi.fn();
window.HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
window.HTMLElement.prototype.setPointerCapture = vi.fn();
window.HTMLElement.prototype.releasePointerCapture = vi.fn();

import { CRMSidePanel } from "./CRMSidePanel";

const conversa = {
  id: CONVERSA,
  organization_id: ORG,
  contact_id: CONTATO,
  status: "open",
  tags: [],
  assigned_to_user_id: null,
  bot_silenced_until: null,
  service_revision: 1,
  current_demanda_id: null,
  channel_sessions: null,
  contacts: {
    id: CONTATO,
    display_name: "Fulana de Tal",
    name: null,
    phone_number: "5511999887766",
    tags: [],
    is_anonymized: false,
  },
} as unknown as ConversationWithContact;

/** Um negócio em aberto: sem ele não há cartão em destaque nem "Vendas". */
const NEGOCIO = {
  id: "l-1",
  title: "Empreendimento Aurora",
  status: "open",
  value_cents: 250000,
  currency: "BRL",
  updated_at: "2026-12-01T12:00:00Z",
  pipeline_id: "p-1",
  stage_id: "s-1",
  custom_fields: {},
  field_defs: [],
  funil_nome: "Vendas",
  etapa_nome: "Proposta",
  etapas_do_funil: [
    { id: "s-1", name: "Proposta", is_won: false, is_lost: false },
    { id: "s-2", name: "Fechamento", is_won: false, is_lost: false },
  ],
};

const RESUMO = {
  data: {
    leads: [NEGOCIO],
    orders: [],
    activities: [],
    demandas: [],
    fatos: [],
    historico: [],
    recusa_de_ofertas: null,
  },
};

beforeEach(() => {
  window.localStorage.clear();
  h.get.mockReset();
  h.post.mockReset();
  h.patch.mockReset();
  h.get.mockImplementation(async (url?: string) => {
    const bruto = String(url ?? "");
    if (bruto.includes("/carteira")) {
      return { data: { contact_id: CONTATO, dono_user_id: MARIA, qualificado: true, pode_alterar: true } };
    }
    if (bruto.includes("team/assignable")) {
      return { data: [{ user_id: MARIA, role: "agent", full_name: "Maria Vendas" }] };
    }
    if (bruto.includes("crm-summary")) return RESUMO;
    return { data: [] };
  });
  h.post.mockResolvedValue({ data: { updated_count: 1 } });
});

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CRMSidePanel conversation={conversa} />
    </QueryClientProvider>,
  );
}

const SECOES_DO_PROTOTIPO: Array<{ titulo: string; modulo: string }> = [
  { titulo: "Contato", modulo: "contato" },
  { titulo: "Tags da conversa", modulo: "tags" },
  { titulo: "Lead em destaque", modulo: "leads" },
  { titulo: "Demandas abertas", modulo: "demandas" },
  { titulo: "Memória do contato", modulo: "memoria" },
  { titulo: "Últimas compras e pedidos", modulo: "compras" },
  { titulo: "Atividade", modulo: "atividade" },
  { titulo: "Perguntar ao acervo", modulo: "acervo" },
];

const botaoDaSecao = (titulo: string) => screen.getByRole("button", { name: titulo, expanded: true });

describe("painel do contato — seções do protótipo, sem abas", () => {
  it("não há abas: nenhum tablist e nenhum data-aba", async () => {
    montar();
    await screen.findByTestId("inbox-topo-do-contato");
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(document.querySelector("[data-aba]")).toBeNull();
  });

  it("o topo traz avatar, nome, as tags do contato com o + e o Personalizar lateral", async () => {
    montar();
    const topo = await screen.findByTestId("inbox-topo-do-contato");
    expect(within(topo).getByRole("heading", { name: "Fulana de Tal" })).toBeInTheDocument();
    expect(topo.querySelector('[data-testid="inbox-avatar-do-contato"]')).not.toBeNull();
    expect(within(topo).getByText("Tags do contato")).toBeInTheDocument();
    expect(within(topo).getByRole("button", { name: "Adicionar tag ao contato" })).toBeInTheDocument();
    expect(within(topo).getByRole("button", { name: "Personalizar lateral" })).toBeInTheDocument();
  });

  it("as seções do protótipo existem com o título de cada uma, na ordem do protótipo", async () => {
    montar();
    await screen.findByTestId("inbox-topo-do-contato");
    await waitFor(() => expect(screen.queryByTestId("inbox-vendas")).not.toBeNull());

    const titulos = Array.from(document.querySelectorAll<HTMLElement>("[data-secao-botao]")).map(
      (b) => b.textContent,
    );
    let ultima = -1;
    for (const { titulo, modulo } of SECOES_DO_PROTOTIPO) {
      const posicao = titulos.indexOf(titulo);
      expect(posicao, `a seção "${titulo}" não está no painel`).toBeGreaterThanOrEqual(0);
      expect(posicao, `a seção "${titulo}" saiu da ordem do protótipo`).toBeGreaterThan(ultima);
      ultima = posicao;
      const botao = botaoDaSecao(titulo);
      expect(botao.closest(`[data-modulo="${modulo}"]`), `"${titulo}" não está no módulo ${modulo}`).not.toBeNull();
    }
  });

  it("nenhum módulo do catálogo se perde: cada um aparece uma vez", async () => {
    montar();
    await screen.findByTestId("inbox-topo-do-contato");
    for (const id of MODULOS_DA_LATERAL) {
      const elementos = Array.from(document.querySelectorAll(`[data-modulo="${id}"]`));
      expect(elementos.length, `o módulo "${id}" sumiu do painel`).toBe(1);
    }
  });

  it("a carteira mora na seção Contato: o dono na linha e o seletor atrás do Trocar", async () => {
    montar();
    const contato = await screen.findByTestId("inbox-contato");
    // O telefone é o MESMO formatador da conversa (`phoneForDisplay`).
    expect(within(contato).getByText(phoneForDisplay("5511999887766"))).toBeInTheDocument();
    const carteira = within(contato).getByTestId("inbox-bloco-carteira");
    await waitFor(() => expect(within(carteira).getByTestId("carteira-seletor")).toBeInTheDocument());
    // O texto explicativo do cartão da ficha não vem para o painel.
    expect(within(carteira).queryByText(/O vendedor dono deste cliente/)).toBeNull();

    const trocar = within(carteira).getByRole("button", { name: "Trocar" });
    expect(carteira.dataset.trocando).toBe("nao");
    await userEvent.setup().click(trocar);
    expect(carteira.dataset.trocando).toBe("sim");
    expect(within(carteira).getByRole("button", { name: "Cancelar" })).toHaveAttribute("aria-expanded", "true");
  });

  it("Lead em destaque: título, valor, etapa N de M e o Mover para pelo caminho de sempre", async () => {
    montar();
    await screen.findByTestId("inbox-topo-do-contato");

    const destaque = await screen.findByTestId("inbox-negocio-em-destaque");
    expect(destaque.closest('[data-modulo="leads"]')).not.toBeNull();
    expect(within(destaque).getByText("Empreendimento Aurora")).toBeInTheDocument();
    expect(within(destaque).getByTestId("inbox-barra-de-etapas")).toHaveTextContent("etapa 1 de 2");

    // Um seletor de etapa só na tela — o `EtapaDoNegocio` de sempre.
    expect(document.querySelectorAll('[data-testid="inbox-etapa-do-negocio"]').length).toBe(1);
    const seletor = within(destaque).getByTestId("inbox-etapa-do-negocio");
    const u = userEvent.setup();
    await u.click(within(seletor).getByRole("combobox", { name: "Mover para" }));
    await u.click(await screen.findByRole("option", { name: "Fechamento" }));

    await waitFor(() =>
      expect(h.post).toHaveBeenCalledWith("/api/v1/leads/bulk", {
        action: "move",
        lead_ids: ["l-1"],
        params: { stage_id: "s-2" },
      }),
    );
  });

  it("recolher uma seção esconde só o corpo dela, sem desmontar, e a escolha fica lembrada", async () => {
    const tela = montar();
    await screen.findByTestId("inbox-topo-do-contato");
    const u = userEvent.setup();

    await u.click(botaoDaSecao("Memória do contato"));
    const recolhido = screen.getByRole("button", { name: "Memória do contato", expanded: false });
    const corpo = document.getElementById(recolhido.getAttribute("aria-controls")!)!;
    expect(corpo).toHaveAttribute("hidden");
    // O bloco continua montado: um rascunho não se perde ao recolher.
    expect(screen.getByTestId("inbox-memoria")).toBeInTheDocument();
    // Só aquela: a vizinha continua aberta.
    expect(botaoDaSecao("Demandas abertas")).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(CHAVE_DAS_SECOES_FECHADAS) ?? "[]")).toContain("memoria");

    // Recarregar a tela: a seção volta recolhida.
    tela.unmount();
    montar();
    await screen.findByTestId("inbox-topo-do-contato");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Memória do contato", expanded: false })).toBeInTheDocument(),
    );
  });

  it("CONTROLE — nada escondido de saída: nenhum módulo nasce dentro de [hidden]", async () => {
    montar();
    await screen.findByTestId("inbox-topo-do-contato");
    const escondidos = document.querySelectorAll("[hidden] [data-modulo], [data-modulo][hidden]");
    expect(escondidos.length).toBe(0);
  });
});

describe("as etiquetas: as do contato no topo, as da conversa na seção dela", () => {
  it("o + do topo abre o editor do contato; a seção da conversa abre o campo pelo Adicionar tag", async () => {
    montar();
    const topo = await screen.findByTestId("inbox-topo-do-contato");
    const u = userEvent.setup();

    await u.click(within(topo).getByRole("button", { name: "Adicionar tag ao contato" }));
    expect(within(topo).getByRole("button", { name: "Fechar tags do contato" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(within(topo).getByLabelText("Adicionar tag ao contato")).toBeInTheDocument();

    const secao = document.querySelector<HTMLElement>('[data-modulo="tags"]')!;
    expect(within(secao).queryByLabelText("Adicionar tag à conversa")).toBeNull();
    await u.click(within(secao).getByRole("button", { name: "Adicionar tag" }));
    expect(within(secao).getByLabelText("Adicionar tag à conversa")).toBeInTheDocument();
  });
});
