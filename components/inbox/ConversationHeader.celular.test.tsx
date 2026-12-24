import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ConversationHeader } from "./ConversationHeader";
import type { ConversationWithContact } from "@/hooks/inbox/useConversationsRealtime";

/**
 * O CABEÇALHO DA CONVERSA NO CELULAR (protótipo `mobile-novo`, `.chat__head` e
 * `MX.SHEETS.acoes`).
 *
 * No celular o cabeçalho é: voltar, quem (avatar + nome + selo "Aberta" e, na
 * linha de baixo, canal e telefone), o telefone e o "…". O "…" é o MESMO menu
 * do computador, mas vira a folha "Ações da conversa": título, a grade de
 * atalhos do topo (Marcar horário, Abrir lead, Videochamada, Buscar), os
 * grupos Atendimento / Organizar / Encerrar e a sub-linha de cada opção. O
 * "Atalhos de teclado" fica fora (só teclado físico, PARIDADE item 80).
 *
 * `useTelaDeCelular` é forçado a `true` aqui: no jsdom ele responde `false`,
 * e é assim que os outros arquivos do cabeçalho seguem medindo o computador.
 */
vi.mock("@/lib/ui/tela-larga", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useTelaDeCelular: () => true,
}));
vi.mock("@/hooks/inbox/useMarcarComoExemplo", () => ({
  useMarcarComoExemplo: () => ({ alternar: vi.fn(), salvando: false }),
}));
vi.mock("@/hooks/voice/useVoiceSessionStatus", () => ({
  useVoiceSessionStatus: () => ({ data: undefined }),
}));
vi.mock("@/components/inbox/EtiquetasNoCabecalho", () => ({
  EtiquetasNoCabecalho: () => <span data-testid="etiquetas-dublê" />,
}));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useAuth: () => ({ user: { id: "u1", support: null, is_platform_admin: true } }),
  usePermission: () => true,
}));
vi.mock("@/hooks/inbox/useClaimConversation", () => ({
  useClaimConversation: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/inbox/useReleaseConversation", () => ({
  useReleaseConversation: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/inbox/useCloseConversation", () => ({
  useCloseConversation: () => ({ mutate: vi.fn(), isPending: false }),
  useReopenConversation: () => ({ mutate: vi.fn(), isPending: false }),
  useArchiveConversation: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/inbox/useResumeAiAttendance", () => ({
  useResumeAiAttendance: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/inbox/usePauseAiAttendance", () => ({
  usePauseAiAttendance: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/inbox/useIaComDono", () => ({
  useIaComDono: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/contacts/usePersonalContact", () => ({
  useMarkPersonalContact: () => ({ mutate: vi.fn(), isPending: false }),
  useUnmarkPersonalContact: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/ai/useAutomaticoAtivo", () => ({
  useAutomaticoAtivo: () => ({ data: true }),
}));
vi.mock("@/hooks/inbox/useEnderecoDaResposta", () => ({
  useEnderecoDaResposta: () => ({ data: undefined }),
}));
vi.mock("@/components/inbox/FaixaDaCarteira", () => ({ FaixaDaCarteira: () => null }));
vi.mock("@/components/inbox/ReassignDialog", () => ({ ReassignDialog: () => null }));
vi.mock("@/components/inbox/JanelaSelo", () => ({ JanelaSelo: () => null }));
vi.mock("@/components/inbox/ChannelLogo", () => ({ ChannelLogo: () => null }));
vi.mock("@/components/voice/DialButton", () => ({ DialButton: () => null }));
vi.mock("@/components/inbox/VideoCallButton", () => ({ VideoCallButton: () => null }));
vi.mock("@/components/inbox/ParticipantesDaConversa", () => ({
  ParticipantesDaConversa: () => null,
  DialogoDeConvite: () => null,
}));
vi.mock("@/components/inbox/SnoozeButton", () => ({
  SnoozeButton: () => <button type="button">Lembrar</button>,
}));

function montar(onVoltar = vi.fn(), extra: Record<string, unknown> = {}) {
  const conversa = {
    id: "conv-1",
    organization_id: "org-1",
    contact_id: "contato-1",
    status: "open",
    assigned_to_user_id: "u1",
    assigned_to_user_name: "Paula",
    assignee_kind: "human",
    bot_silenced_until: null,
    snooze_until: null,
    service_revision: 3,
    is_group: false,
    tags: [],
    contacts: {
      id: "contato-1",
      display_name: "Fulana",
      name: null,
      phone_number: "5511999",
      tags: [],
      is_blocked: false,
      is_personal: false,
      is_anonymized: false,
      force_human: false,
    },
    channel_sessions: null,
    ...extra,
  } as unknown as ConversationWithContact;
  render(
    <ConversationHeader
      conversation={conversa}
      onBuscar={() => {}}
      onVoltar={onVoltar}
      onAtalhos={() => {}}
      onAbrirFicha={() => {}}
    />,
  );
  return { onVoltar };
}

async function abrirAFolha(): Promise<HTMLElement> {
  fireEvent.pointerDown(screen.getByTestId("menu-de-acoes"), { button: 0, ctrlKey: false, pointerId: 1 });
  return screen.findByTestId("menu-de-acoes-conteudo");
}

describe("cabeçalho da conversa no celular (.chat__head)", () => {
  it("voltar à esquerda devolve à lista", () => {
    const { onVoltar } = montar();
    fireEvent.click(screen.getByRole("button", { name: "Voltar para a lista" }));
    expect(onVoltar).toHaveBeenCalledTimes(1);
  });

  it("o selo do ciclo de vida fica colado ao nome e a porta da ficha é a identidade", () => {
    montar();
    const linhaDoNome = screen.getByTestId("acao-abrir-ficha").parentElement as HTMLElement;
    expect(within(linhaDoNome).getByTestId("status-da-conversa-no-celular").textContent).toBe("Aberta");
    expect(screen.getByTestId("acao-abrir-ficha").textContent).toContain("Fulana");
  });

  it("as etiquetas descem para a linha própria embaixo do cabeçalho", () => {
    montar();
    const linha = screen.getByTestId("etiquetas-no-celular");
    expect(within(linha).getByTestId("etiquetas-dublê")).toBeTruthy();
    // Um componente de etiquetas só: o do lado do nome não é montado.
    expect(screen.getAllByTestId("etiquetas-dublê")).toHaveLength(1);
  });

  it("o telefone fica no cabeçalho", () => {
    montar();
    expect(screen.getByTestId("acao-ligar")).toBeTruthy();
  });
});

describe("folha 'Ações da conversa' no celular", () => {
  it("tem título, a grade de atalhos e os grupos na ordem do protótipo", async () => {
    montar();
    const folha = await abrirAFolha();
    expect(folha.hasAttribute("data-folha-no-celular")).toBe(true);
    expect(within(folha).getByText("Ações da conversa")).toBeTruthy();

    const atalhos = within(folha).getByTestId("atalhos-da-folha");
    expect(within(atalhos).getByText("Marcar horário")).toBeTruthy();
    expect(within(atalhos).getByText("Abrir lead")).toBeTruthy();
    expect(within(atalhos).getByText("Buscar nesta conversa")).toBeTruthy();
    // A busca e o Marcar horário existem UMA vez só (no atalho, não na lista).
    expect(within(folha).getAllByText("Buscar nesta conversa")).toHaveLength(1);
    expect(within(folha).getAllByText("Marcar horário")).toHaveLength(1);

    const texto = folha.textContent ?? "";
    const ordem = ["Ver contato", "Atendimento", "Liberar conversa", "Transferir…", "Organizar", "Exportar conversa", "Encerrar", "Fechar conversa", "Arquivar"];
    const posicoes = ordem.map((rotulo) => texto.indexOf(rotulo));
    expect(posicoes.every((p) => p >= 0), JSON.stringify(posicoes)).toBe(true);
    expect([...posicoes].sort((a, b) => a - b)).toEqual(posicoes);
  });

  it("cada opção mostra a sub-linha da guia, sem mudar o nome acessível", async () => {
    montar();
    const folha = await abrirAFolha();
    expect(within(folha).getByText("Encerra o atendimento. Depois você pode reabrir a conversa.")).toBeTruthy();
    expect(within(folha).getByRole("menuitem", { name: "Fechar conversa" })).toBeTruthy();
    expect(within(folha).getByRole("menuitem", { name: "Transferir…" })).toBeTruthy();
  });

  it("'Atalhos de teclado' fica fora da folha do celular", async () => {
    montar();
    const folha = await abrirAFolha();
    expect(within(folha).queryByText("Atalhos de teclado")).toBeNull();
  });

  it("conversa encerrada: Reabrir no lugar de Fechar, com a sub-linha", async () => {
    montar(vi.fn(), { status: "closed" });
    const folha = await abrirAFolha();
    expect(within(folha).getByRole("menuitem", { name: "Reabrir conversa" })).toBeTruthy();
    expect(within(folha).queryByRole("menuitem", { name: "Fechar conversa" })).toBeNull();
  });
});
