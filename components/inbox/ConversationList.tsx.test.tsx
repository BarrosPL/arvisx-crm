/**
 * A BUSCA DA LISTA PRECISA CABER NA COLUNA PADRÃO (#6051).
 *
 * O campo e os chips moram no `InboxFilters`, montado no topo da lista; o
 * arquivo fica ao lado do `ConversationList` e com o nome que casa com o filtro
 * de suíte da issue.
 *
 * ─── O defeito, como ele foi medido ─────────────────────────────────────────
 * A 1280 px, a coluna da lista tem 272 px. O campo de busca dividia a linha
 * com os chips «Não lidos» e «Grupos» e sobrava com ~92 px de largura total:
 * ~38 px úteis sem texto e ~18 px com o X de limpar do #6047 — «ana» cortava.
 *
 * ─── O que este teste prende ────────────────────────────────────────────────
 * O jsdom não tem motor de layout, então a medida em pixel é feita em browser
 * real (`getBoundingClientRect`) na sonda da issue; aqui fica a ESTRUTURA que
 * produz a linha inteira para a busca no computador:
 *
 *   - a linha da busca aceita quebra (`flex-wrap`);
 *   - o invólucro do campo ocupa a linha inteira a partir de `md`
 *     (`md:basis-full`), então os chips descem para a linha de baixo;
 *   - os chips continuam escondidos abaixo de `md`, onde quem fica ao lado do
 *     campo é o botão «Filtros» — a 390 px o campo segue largo.
 *
 * Sem o conserto (linha `flex` sem quebra e busca `flex-1` dividindo espaço
 * com os chips) as asserções de `flex-wrap` e `md:basis-full` falham.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { InboxFilters, type InboxFiltersValue } from "@/components/inbox/InboxFilters";

vi.mock("@/hooks/inbox/useMinhasNaoLidas", () => ({
  useMinhasNaoLidas: () => ({ data: 0 }),
}));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("@/hooks/channels/useChannelSessions", () => ({
  useChannelSessions: () => ({ data: [] }),
  channelLabel: () => "",
}));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useAuth: () => ({
    activeOrg: { orgId: "org-1", role: "admin", visibility_mode: "all" },
  }),
}));
vi.mock("@/hooks/inbox/useConversationTags", () => ({
  useConversationTagVocabulary: () => ({ data: [] }),
}));
vi.mock("@/hooks/contacts/useContactTagVocabulary", () => ({
  useContactTagVocabulary: () => ({ data: [] }),
}));
vi.mock("@/hooks/inbox/useConversationCounts", () => ({
  useConversationCounts: () => ({ data: undefined }),
}));

const VALUE: InboxFiltersValue = { tab: "all", search: "", onlyUnread: false };

afterEach(cleanup);

function classes(el: Element): string[] {
  return el.className.split(/\s+/).filter(Boolean);
}

describe("busca da lista na coluna padrão (#6051)", () => {
  // ArvisX: a linha da busca segue o `convList` do protótipo aprovado — campo,
  // «Não lidos» e o botão de filtros numa linha só, com «Grupos» e os demais
  // filtros dentro da gaveta. Não há os dois chips do upstream dividindo a
  // linha, então o `flex-wrap`/`md:basis-full` de #6051 não se aplica. A
  // intenção (o campo não ser espremido pelos chips) fica presa assim: o campo
  // é o único item elástico da linha, e ao lado dele só sobra UM chip, de
  // largura própria, que some abaixo de `lg`.
  it("no computador a busca é o item que cresce e os chips não a espremem", () => {
    render(<InboxFilters value={VALUE} onChange={() => {}} />);

    const campo = screen.getByLabelText("Buscar conversas");
    const involucro = campo.parentElement!;
    const linha = involucro.parentElement!;
    const naoLidos = screen.getByRole("button", { name: "Não lidos" });

    // O campo é quem cresce; os vizinhos não roubam largura dele.
    expect(classes(involucro)).toContain("flex-1");
    expect(classes(involucro)).toContain("min-w-0");
    expect(naoLidos.parentElement).toBe(linha);
    expect(classes(naoLidos)).toContain("shrink-0");
    expect(classes(naoLidos)).toContain("max-lg:hidden");

    // «Grupos» não divide a linha com o campo: mora na gaveta de filtros.
    expect(linha.textContent).not.toContain("Grupos");

    // Os irmãos do campo na linha são só «Não lidos» e a porta da gaveta. A vaga do
    // Assistente do CRM (upstream 1.180) é um `span.contents` sem caixa: não ocupa largura.
    const irmaos = Array.from(linha.children).filter(
      (el) => el !== involucro && !el.hasAttribute("data-vaga-do-assistente"),
    );
    expect(irmaos).toHaveLength(2);
    expect(irmaos).toContain(naoLidos);
    expect(irmaos).toContain(screen.getByTestId("abrir-filtros"));
  });

  it("a ação da linha da busca mora ao lado do campo, e não dentro dele", () => {
    render(
      <InboxFilters
        value={VALUE}
        onChange={() => {}}
        acaoDaBusca={<button type="button" data-testid="acao-da-busca">+</button>}
      />,
    );

    const campo = screen.getByLabelText("Buscar conversas");
    const linha = campo.parentElement!.parentElement!;
    const acao = screen.getByTestId("acao-da-busca");

    expect(acao.parentElement).toBe(linha);
    expect(campo.parentElement!.contains(acao)).toBe(false);
  });

  it("com «ana» escrito o X continua presente e com folga para o texto", () => {
    render(<InboxFilters value={{ ...VALUE, search: "ana" }} onChange={() => {}} />);

    const campo = screen.getByLabelText("Buscar conversas") as HTMLInputElement;
    expect(campo.value).toBe("ana");
    expect(screen.getByRole("button", { name: "Limpar busca" })).toBeTruthy();
    expect(
      classes(campo),
      "o campo perdeu o respiro à direita para o X: o texto volta a passar por baixo",
    ).toContain("pr-9");
  });
});
