import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { ConversationHeader } from "@/components/inbox/ConversationHeader";

// O "Usar como exemplo para a IA" mora no "…" do cabeçalho (rodada de fidelidade).
vi.mock("@/hooks/inbox/useMarcarComoExemplo", () => ({
  useMarcarComoExemplo: () => ({ alternar: vi.fn(), salvando: false }),
}));
// O ícone de ligar do cabeçalho lê a voz da organização; sem voz, ele é um `tel:`.
vi.mock("@/hooks/voice/useVoiceSessionStatus", () => ({
  useVoiceSessionStatus: () => ({ data: undefined }),
}));

/**
 * CATRACA: o header do inbox não pode voltar a travar a largura da tela.
 *
 * ## O defeito, medido
 *
 * A barra de ações deste header era `shrink-0`. Como ela não encolhia nem
 * quebrava, o `min-content` do header inteiro era **707px** — e a coluna do
 * meio do inbox é `1fr`, que é `minmax(auto, 1fr)` e não encolhe abaixo do
 * conteúdo. Resultado: o painel de CRM ficava **311px fora da viewport em
 * 1280px**. Em uma resolução de trabalho comum, o atendente não via contexto
 * nenhum do cliente.
 *
 * ## Por que este teste é o que é (e o que ele NÃO é)
 *
 * Este teste olha CLASSE, não pixel — e isso é uma limitação declarada, não um
 * descuido: `min-content`, quebra de flex e resolução de grid são cálculo de
 * layout, e o jsdom não tem engine de layout. Medir largura aqui devolveria
 * zero em tudo e passaria feliz: verde por ausência de motor.
 *
 * A medição de verdade é `tests/sonda-inbox-cabe-na-tela.ts`, que roda num
 * browser e afere as 5 larguras. Esta catraca existe porque aquela sonda não
 * roda no CI, e a regressão específica — alguém devolver `shrink-0` à barra de
 * ações "para os botões não quebrarem" — é textual e barata de pegar.
 *
 * Se um dia o CI ganhar um passo de browser, este arquivo pode morrer em favor
 * da sonda. Enquanto isso, ele é a única coisa entre a regressão e a main.
 */

vi.mock("@/hooks/inbox/useClaimConversation", () => ({
  useClaimConversation: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/inbox/useCloseConversation", () => ({
  useCloseConversation: () => ({ mutate: vi.fn(), isPending: false }),
  useReopenConversation: () => ({ mutate: vi.fn(), isPending: false }),
  // O header passou a importar `useArchiveConversation` do MESMO módulo (issue
  // #923). Um dublê fechado que não acompanha a nova exportação não falha com
  // "faltou mock": falha com "useArchiveConversation is not a function", que
  // não fala nada do que este arquivo vigia.
  useArchiveConversation: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/inbox/useReleaseConversation", () => ({
  useReleaseConversation: () => ({ mutate: vi.fn(), isPending: false }),
}));
// O nome do módulo importa: a primeira versão deste arquivo mockava
// "useResumeAi", que NÃO EXISTE — o real é `useResumeAiAttendance`. O teste
// passou assim mesmo (o hook verdadeiro rodou sob o provider), ou seja, o mock
// não mockava nada e ninguém era avisado. Mock de caminho inexistente é ruído
// que parece cobertura.
vi.mock("@/hooks/inbox/useResumeAiAttendance", () => ({
  useResumeAiAttendance: () => ({ mutate: vi.fn(), isPending: false }),
}));
// O header monta o discador (`DialButton`), que exige o `VoiceCallProvider` do
// shell autenticado. Aqui só a largura importa: o discador fica fora da conta.
vi.mock("@/components/voice/DialButton", () => ({ DialButton: () => null }));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  usePermission: () => true,
  useAuth: () => ({ user: { id: "u-1" }, activeOrg: { orgId: "org-1", role: "manager" } }),
}));

const conversation = {
  id: "cv-1",
  organization_id: "org-1",
  contact_id: "ct-1",
  status: "open",
  assigned_to_user_id: null,
  assignee_kind: "ai",
  snooze_until: null,
  tags: [],
  contacts: { id: "ct-1", display_name: "Fulana", name: null, phone_number: "5511999" },
} as unknown as React.ComponentProps<typeof ConversationHeader>["conversation"];

function renderHeader(conv = conversation) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ConversationHeader conversation={conv} />
    </QueryClientProvider>,
  );
}

// Desde o cabeçalho "Órbita" (protótipo `frontend-novo`, `.chat__head`) a
// "barra de ações" é a ponta direita da faixa de 64px: só ícones e o ⋯. A
// âncora continua o gatilho do menu — ele existe em TODO estado do cabeçalho.
function barraDeAcoes() {
  const barra = screen.getByTestId("menu-de-acoes").parentElement;
  expect(barra, "a barra de ações não renderizou").toBeTruthy();
  return barra as HTMLElement;
}

/** Abre o ⋯ (Radix abre no `pointerdown`) e devolve o conteúdo portalizado. */
function abrirOMenu(): HTMLElement {
  fireEvent.pointerDown(screen.getByTestId("menu-de-acoes"), {
    button: 0,
    ctrlKey: false,
    pointerId: 1,
  });
  const conteudo = screen.getByTestId("menu-de-acoes-conteudo");
  expect(conteudo, "o menu ⋯ não abriu").toBeTruthy();
  return conteudo;
}

describe("header do inbox — não trava a largura da tela", () => {
  // ─── A RÉGUA MUDOU DE FORMA, NÃO DE OBJETIVO ─────────────────────────────
  //
  // O defeito medido continua o mesmo: um `min-content` de 707px no header
  // empurrava o painel de CRM 311px para fora da tela em 1280px. O conserto
  // antigo era deixar a barra de botões de TEXTO quebrar em fileiras. O
  // desenho "Órbita" (escolhido pelo dono) tira o texto da barra: a faixa
  // tem 64px fixos, a identidade encolhe e trunca, e à direita só sobram
  // ícones — cujo `min-content` é pequeno e não cresce com o idioma.
  it("a identidade encolhe e trunca; a ponta direita só tem ícones, sem rótulo de texto", () => {
    renderHeader();
    const faixa = screen.getByTestId("cabecalho-da-conversa");
    const classes = faixa.className.split(/\s+/);
    expect(classes, "a faixa do cabeçalho deixou de ter altura fixa").toContain("h-16");
    expect(classes, "a faixa voltou a quebrar em fileiras").not.toContain("flex-wrap");
    expect(classes).toContain("overflow-hidden");

    const nome = screen.getByRole("heading", { name: "Fulana" });
    expect(nome.className.split(/\s+/), "o nome deixou de truncar").toContain("truncate");
    // A porta (link do contato aqui) é o NOME, e é ele quem cede espaço: desde
    // as etiquetas ao lado do nome (21/12/2026) ela encolhe até um piso de
    // 48px, e a identidade inteira ocupa o que sobra da faixa.
    const porta = nome.closest("a") as HTMLElement;
    expect(porta, "a identidade deixou de ser uma porta").toBeTruthy();
    expect(porta.className.split(/\s+/)).toContain("shrink");
    expect(porta.className.split(/\s+/)).toContain("min-w-12");
    expect(screen.getByTestId("identidade-da-conversa").className.split(/\s+/)).toContain("flex-1");

    // Nenhum botão de TEXTO na ponta direita: botão de texto é o que fazia o
    // `min-content` crescer (e crescer mais em espanhol).
    const botoes = within(barraDeAcoes()).queryAllByRole("button");
    expect(botoes.length, "a ponta direita não tem nem o ⋯").toBeGreaterThan(0);
    for (const b of botoes) {
      expect(b.getAttribute("aria-label"), "ícone sem nome acessível").toBeTruthy();
      expect(b.textContent?.trim() ?? "", `botão de texto na faixa: "${b.textContent}"`).toBe("");
    }
  });

  it("as ações continuam TODAS no cabeçalho — no ⋯, que é o menu do protótipo", () => {
    renderHeader();
    // Se uma ação some do componente, este caso reprova: o ⋯ é a casa dela.
    const menu = abrirOMenu();
    for (const rotulo of ["Assumir conversa", "Transferir…", "Lembrar", "Fechar conversa", "Arquivar"]) {
      expect(within(menu).queryAllByText(rotulo).length, `a ação "${rotulo}" sumiu do cabeçalho`).toBeGreaterThan(0);
    }
  });

  it("com o selo do automático, nenhuma ação some e o selo não divide linha com o nome (#1625)", () => {
    renderHeader({
      ...conversation,
      assigned_to_user_id: "u-1",
      assigned_to_user_name: "Eu",
      assignee_kind: "user",
      bot_silenced_until: new Date(Date.now() + 10 * 60_000).toISOString(),
    } as typeof conversation);

    const selo = screen.getByTestId("badge-atendimento-humano");
    expect(selo.textContent).toBe("Automático volta em instantes");
    expect(barraDeAcoes().contains(selo), "o selo foi para a ponta das ações").toBe(false);
    const linhaDoNome = screen.getByRole("heading", { name: "Fulana" }).closest("a")?.parentElement as HTMLElement;
    expect(linhaDoNome.contains(selo), "o selo voltou para a linha do nome").toBe(false);

    // NENHUMA AÇÃO SOME (doc de decisão 251): as seis do estado "minha, com o
    // automático calado" estão no ⋯, com nome.
    const menu = abrirOMenu();
    for (const rotulo of [
      "Liberar conversa",
      "Devolver ao automático",
      "Transferir…",
      "Lembrar",
      "Fechar conversa",
      "Arquivar",
    ]) {
      expect(within(menu).queryAllByText(rotulo).length, `a ação "${rotulo}" sumiu do cabeçalho`).toBeGreaterThan(0);
    }
  });

  it("com o teclado aberto no celular as faixas saem e a de 64px fica (F2)", () => {
    // Antes a coluna das ações sumia com o teclado. Agora o que come altura do
    // fio são as faixas de baixo (estado, janela, carteira) — elas saem; o
    // cabeçalho de 64px fica, porque é dele o ⋯ e o caminho de volta.
    renderHeader();
    const faixas = screen.getByTestId("faixas-da-conversa");
    expect(faixas.className.split(/\s+/)).toContain("max-md:group-data-[teclado-aberto]/conversa:hidden");
    // `max-md:` é obrigatório: no computador encolher a janela não é teclado.
    expect(faixas.className).not.toMatch(/(?:^|\s)group-data-\[teclado-aberto\]/);
    expect(faixas.contains(screen.getByTestId("cabecalho-da-conversa"))).toBe(false);
  });

  it("a sublinha (responsável · telefone) é UMA linha que não quebra", () => {
    renderHeader();
    // O telefone aparece também na faixa "A resposta sai por"; a sublinha é a
    // linha do `comando-da-conversa`.
    const linha = screen.getByTestId("comando-da-conversa").parentElement as HTMLElement;
    expect(linha.className.split(/\s+/), "a sublinha voltou a quebrar").toContain("whitespace-nowrap");
    expect(linha.className).toContain("min-w-0");
  });

  it('"Ver contato" existe no DOM — agora no menu ⋯, em qualquer largura', () => {
    renderHeader();
    // Ele NÃO sai do markup, e a razão original continua valendo: abaixo de
    // 1280px o painel lateral não existe, e esta é a única porta para o contato.
    //
    // O que mudou (#3003) é ONDE ele mora. Era um botão `xl:hidden` na barra,
    // escondido por CSS a partir de 1280px para não duplicar o "Ver contato" do
    // painel. No menu a duplicata não custa fileira nenhuma, então o item
    // aparece em qualquer largura — e deixou de precisar de `xl:hidden`. O que
    // este caso vigia agora é o que de fato importa: a porta existe, abre a
    // ficha certa, e tem guia.
    const menu = abrirOMenu();
    const link = within(menu).getByText("Ver contato").closest("a") as HTMLElement;
    expect(link, "o link para o contato sumiu do markup").toBeTruthy();
    expect(link.getAttribute("href")).toBe("/app/contacts/ct-1");
    expect(link.getAttribute("title")?.trim(), "a porta para o contato está sem guia").toBeTruthy();
  });
});
