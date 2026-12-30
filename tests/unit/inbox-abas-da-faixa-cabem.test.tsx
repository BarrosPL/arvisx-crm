/**
 * CATRACA — nenhuma aba da Inbox fica inalcançável na coluna (#2745).
 *
 * São SETE desde a #4434: a aba "Pessoal" fecha a faixa.
 *
 * ## O defeito, medido
 *
 * A faixa de abas é de gatilhos `shrink-0` e `whitespace-nowrap`: rótulo não
 * encolhe, então quando as sete não cabem na coluna a faixa ROLA. Medido em
 * browser real (`tests/sonda-abas-inbox-1280.test.tsx`), numa coluna de 272px
 * rolavam 191px, e "Fechadas"/"Arquivadas" só existiam para quem rolava a
 * faixa no escuro — a seta só aparecia quando havia rolagem.
 *
 * ## O desenho aprovado, e o que esta catraca cobra agora
 *
 * A #2745 resolveu com `flex-wrap` (duas linhas de abas). O protótipo aprovado
 * pelo dono (`.qtabs` + `INBOX_X.listCtl` do frontend-novo) pede UMA linha que
 * rola de lado, com as setas "Aba anterior"/"Próxima aba" SEMPRE à vista na
 * linha de controles logo abaixo. O que protege a aba da ponta direita deixa
 * de ser a quebra e passa a ser:
 *
 *   1. a faixa ROLA (`overflow-x-auto`) em vez de cortar (`overflow-hidden`);
 *   2. as duas setas existem sempre, e a "Próxima aba" leva a aba seguinte
 *      mesmo que ela esteja fora da área visível;
 *   3. as sete abas continuam na faixa, com o rótulo inteiro.
 *
 * Este teste olha CLASSE e comportamento, não pixel: o jsdom não tem engine de
 * layout. A medição de verdade é a sonda, que roda em Chromium.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import {
  InboxFilters,
  visibleInboxTabs,
  type InboxFiltersValue,
} from "@/components/inbox/InboxFilters";

vi.mock("@/hooks/inbox/useMinhasNaoLidas", () => ({
  useMinhasNaoLidas: () => ({ data: 0 }),
}));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useAuth: () => ({
    activeOrg: { orgId: "org-1", name: "Org", role: "manager", visibility_mode: "all" },
  }),
}));
vi.mock("@/hooks/channels/useChannelSessions", () => ({
  channelLabel: (c: { display_name: string }) => c.display_name,
  useChannelSessions: () => ({ data: [] }),
}));
vi.mock("@/hooks/inbox/useConversationTags", () => ({
  useConversationTagVocabulary: () => ({ data: [] }),
}));
vi.mock("@/hooks/contacts/useContactTagVocabulary", () => ({
  useContactTagVocabulary: () => ({ data: [] }),
}));
// Contagens de 2 dígitos, como numa instalação viva: elas ALARGAM a aba, e é
// com elas que o corte foi medido.
vi.mock("@/hooks/inbox/useConversationCounts", () => ({
  useConversationCounts: () => ({
    data: { fila: 47, automatico: 12, mine: 8, all: 130, closed: 25, archived: 9, pessoal: 3 },
  }),
}));

const VALUE: InboxFiltersValue = { tab: "ai", search: "", onlyUnread: false };

afterEach(cleanup);

function faixa(): HTMLElement {
  const list = screen.getByRole("tablist");
  expect(list, "a faixa de abas não renderizou").toBeTruthy();
  return list;
}

describe("faixa da Inbox — uma linha que rola, com setas, sem esconder aba (#2745)", () => {
  it("a faixa rola de lado (`overflow-x-auto`) — nunca corta a ponta direita", () => {
    render(<InboxFilters value={VALUE} onChange={() => {}} />);
    const classes = faixa().className.split(/\s+/);
    expect(
      classes,
      "a faixa deixou de rolar: as abas da ponta direita ficam inalcançáveis na coluna (#2745)",
    ).toContain("overflow-x-auto");
    expect(classes).not.toContain("overflow-hidden");
  });

  it("as setas existem sempre e andam aba a aba, inclusive para a que está fora da vista", () => {
    const onChange = vi.fn();
    render(<InboxFilters value={{ ...VALUE, tab: "all" }} onChange={onChange} />);
    // "Todas" é a última que cabe na coluna padrão; a seguinte, "Fechadas",
    // fica fora da vista — e a seta tem de alcançá-la.
    fireEvent.click(screen.getByRole("button", { name: "Próxima aba" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...VALUE, tab: "closed" });
    fireEvent.click(screen.getByRole("button", { name: "Aba anterior" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...VALUE, tab: "mine" });
  });

  it("na ponta da faixa a seta desliga em vez de sumir", () => {
    render(<InboxFilters value={VALUE} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Aba anterior" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Próxima aba" })).toBeEnabled();
  });

  it("as SETE abas estão na faixa, com os rótulos inteiros", () => {
    render(<InboxFilters value={VALUE} onChange={() => {}} />);
    // Guarda de vacuidade do caso acima e defesa do outro lado do defeito:
    // a saída fácil para \"não cabe\" é encurtar rótulo ou tirar aba, e aí a
    // catraca de classe continua verde com a tela errada.
    const abas = screen.getAllByRole("tab");
    expect(abas).toHaveLength(7);
    for (const rotulo of [
      "Automático",
      "Fila",
      "Minhas",
      "Todas",
      "Fechadas",
      "Arquivadas",
      "Pessoal",
    ]) {
      expect(
        screen.getByRole("tab", { name: new RegExp(rotulo) }),
        `a aba "${rotulo}" não está na faixa`,
      ).toBeInTheDocument();
    }
  });

  it("a linha única não muda o FILTRO: clicar em Arquivadas manda tab=archived", () => {
    const onChange = vi.fn();
    render(<InboxFilters value={VALUE} onChange={onChange} />);
    // A faixa é layout; o valor continua o MESMO contrato de antes.
    // O Radix `TabsTrigger` aciona no `mousedown`, não no `click`.
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Arquivadas/ }));
    expect(onChange).toHaveBeenCalledWith({ ...VALUE, tab: "archived" });
  });

  it("a ordem e os valores das abas não mudaram (#2498)", () => {
    render(<InboxFilters value={VALUE} onChange={() => {}} />);
    // `visibleInboxTabs` é a fonte da ORDEM do trabalho; a largura não se paga
    // reordenando nem renomeando.
    // #4434 acrescentou "pessoal" no FIM — as seis de trabalho mantêm ordem e
    // nome, e é isso que a catraca de #2498 continua cobrando.
    expect(visibleInboxTabs("manager", "all")).toEqual([
      "ai",
      "unassigned",
      "mine",
      "all",
      "closed",
      "archived",
      "pessoal",
    ]);
    expect(screen.getAllByRole("tab").map((a) => a.textContent?.replace(/\s+/g, ""))).toEqual([
      "Automático12",
      "Fila47",
      "Minhas8",
      "Todas130",
      "Fechadas25",
      "Arquivadas9",
      "Pessoal3",
    ]);
  });
});
