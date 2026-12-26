import { beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RedesSociaisClient } from "./RedesSociaisClient";
const h = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), remove: vi.fn(), query: "" }));
vi.mock("@/lib/api/client", () => ({ apiClient: { get: h.get, post: h.post, delete: h.remove } }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(h.query) }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("./ChannelAiAccess", () => ({ ChannelAiAccess: () => <div>IA pausada</div> }));
// O cartão da conexão direta tem teste próprio; aqui a régua é a porta por parceiro.
vi.mock("./ConexaoDiretaMeta", () => ({ ConexaoDiretaMeta: () => <div>conexão direta</div> }));
beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  h.query = "";
});
// O bloco do parceiro está escondido do cliente desde 12/11/2026 (b22b7a0f2), mas
// o código dele continua no produto. Os casos abaixo o montam À VISTA para a prova
// dele não apodrecer; o primeiro caso mede o que o cliente vê hoje.
function mount() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RedesSociaisClient porParceiroVisivel />
    </QueryClientProvider>,
  );
}
it("como a tela monta hoje: só a conexão direta, sem o bloco do parceiro e sem consultar o parceiro", async () => {
  h.get.mockResolvedValue({ data: { configured: true, label: "Partner", networks: [], accounts: [] } });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RedesSociaisClient />
    </QueryClientProvider>,
  );
  await screen.findByText("conexão direta");
  expect(screen.queryByText("Conexão por parceiro (opcional)")).toBeNull();
  expect(screen.queryByRole("button", { name: "Atualizar" })).toBeNull();
  expect(h.get).not.toHaveBeenCalled();
});
// O desfecho da volta de `/auth/social-return` (`?connected=1` / `?error=1`). O e2e
// `redes-sociais-volta-nao-desloga` media o aviso pela tela; com o bloco escondido a
// tela não o mostra, e a medida dele passa a morar aqui, nos dois sentidos.
it("a volta da autorização do parceiro diz o desfecho no bloco do parceiro, e só nele", async () => {
  h.get.mockResolvedValue({ data: { configured: true, label: "Partner", networks: [], accounts: [] } });
  const concluida = "Autorização concluída. Confira a conta na lista e ative o atendimento, quando disponível.";
  const recusada = "A autorização não foi concluída. Tente conectar novamente e aceite as permissões necessárias.";

  h.query = "aba=sociais&connected=1";
  mount();
  expect((await screen.findByText(concluida)).getAttribute("role")).toBe("status");
  expect(screen.queryByText(recusada)).toBeNull();

  cleanup();
  h.query = "aba=sociais&error=1";
  mount();
  expect((await screen.findByText(recusada)).getAttribute("role")).toBe("alert");
  expect(screen.queryByText(concluida)).toBeNull();

  // Como a tela monta hoje (sem a propriedade): o aviso do parceiro não aparece.
  cleanup();
  h.query = "aba=sociais&connected=1";
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RedesSociaisClient />
    </QueryClientProvider>,
  );
  await screen.findByText("conexão direta");
  expect(screen.queryByText(concluida)).toBeNull();
});
it("shows connected networks and offers inbox only where implemented", async () => {
  h.get.mockResolvedValue({
    data: {
      configured: true,
      label: "Partner",
      networks: [
        { id: "instagram", label: "Instagram" },
        { id: "linkedin", label: "LinkedIn" },
      ],
      accounts: [
        {
          id: "a",
          platform: "instagram",
          username: "brand",
          active: true,
          inbox_supported: true,
          channel: null,
        },
        {
          id: "b",
          platform: "linkedin",
          username: "person",
          active: true,
          inbox_supported: false,
          channel: null,
        },
      ],
    },
  });
  h.post.mockResolvedValue({ data: { channel_id: "c" } });
  mount();
  await screen.findByText("brand");
  expect(screen.getAllByRole("button", { name: "Receber no atendimento" })).toHaveLength(1);
  expect(h.post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Receber no atendimento" }));
  await screen.findByText("person");
  expect(h.post).toHaveBeenCalledWith("/api/v1/channels/social", {
    action: "inbox",
    account_id: "a",
  });
});
it("shows errors rather than a false empty or connected state", async () => {
  h.get.mockRejectedValue(new Error("Credencial recusada"));
  mount();
  expect((await screen.findByRole("alert")).textContent).toContain("Credencial recusada");
});
it("asks before removing an account from support and keeps it linked", async () => {
  h.get.mockResolvedValue({
    data: {
      configured: true,
      label: "Partner",
      networks: [{ id: "instagram", label: "Instagram" }],
      accounts: [
        {
          id: "a",
          platform: "instagram",
          username: "brand",
          active: true,
          inbox_supported: true,
          channel: { id: "c", status: "WORKING", metadata: {} },
        },
      ],
    },
  });
  h.post.mockResolvedValue({ data: { channel_id: "c", account_removed: false } });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Remover do atendimento" }));
  expect(h.post).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: "Remover" }));
  await vi.waitFor(() =>
    expect(h.post).toHaveBeenCalledWith("/api/v1/channels/social", {
      action: "disconnect",
      account_id: "a",
      remove_account: false,
    }),
  );
});
it("shows orphaned channels and removes them through the disconnect action, which deletes the provider webhook", async () => {
  h.get.mockResolvedValue({
    data: {
      configured: true,
      label: "Partner",
      networks: [{ id: "instagram", label: "Instagram" }],
      accounts: [],
      orphaned_channels: [
        { channel_id: "ch-orfa", account_id: "velha", display_name: "Instagram velha", status: "FAILED" },
      ],
    },
  });
  h.post.mockResolvedValue({ data: { channel_id: "ch-orfa", account_removed: false } });
  mount();
  await screen.findByText("Canais sem conta no perfil");
  fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
  fireEvent.click(await screen.findByRole("button", { name: "Excluir canal" }));
  await vi.waitFor(() =>
    expect(h.post).toHaveBeenCalledWith("/api/v1/channels/social", {
      action: "disconnect",
      account_id: "velha",
      remove_account: false,
    }),
  );
  // channel-sessions/[id] não apaga a assinatura no provedor: ela ficaria viva.
  expect(h.remove).not.toHaveBeenCalled();
});
it("asks before unlinking the profile and posts unlink on confirm", async () => {
  h.get.mockResolvedValue({
    data: {
      configured: true,
      label: "Partner",
      networks: [{ id: "instagram", label: "Instagram" }],
      accounts: [],
      orphaned_channels: [],
    },
  });
  h.post.mockResolvedValue({ data: { desvinculado: true } });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Desvincular perfil" }));
  expect(h.post).not.toHaveBeenCalled();
  await screen.findByText("Desvincular o perfil?");
  fireEvent.click(screen.getByRole("button", { name: /^Desvincular$/ }));
  await vi.waitFor(() =>
    expect(h.post).toHaveBeenCalledWith("/api/v1/channels/social", { action: "unlink" }),
  );
});
it("titles the card with the name typed in Renomear, and keeps the username when nobody renamed it", async () => {
  // A conexão nasce com `${rede} · ${usuario}`; esse nome de nascença não troca o
  // título de todo cartão que já existe — só o nome digitado à mão troca.
  const conta = (id: string, username: string, display_name: string) => ({
    id,
    platform: "instagram",
    username,
    active: true,
    inbox_supported: true,
    channel: { id: `c-${id}`, status: "WORKING", display_name, metadata: {} },
  });
  h.get.mockResolvedValue({
    data: {
      configured: true,
      label: "Partner",
      networks: [{ id: "instagram", label: "Instagram" }],
      accounts: [conta("a", "brand", "instagram · brand"), conta("b", "loja", "Loja do centro")],
    },
  });
  mount();
  expect((await screen.findByRole("heading", { name: "brand" })).tagName).toBe("H3");
  expect(screen.queryByText("instagram · brand")).toBeNull();
  expect(screen.getByRole("heading", { name: "Loja do centro" })).toBeTruthy();
  expect(screen.getByText("loja")).toBeTruthy();
});

it("ressincroniza o webhook do canal social pela origem atual, sem desconectar", async () => {
  h.get.mockResolvedValue({
    data: {
      configured: true,
      label: "Partner",
      networks: [{ id: "instagram", label: "Instagram" }],
      accounts: [
        {
          id: "a",
          platform: "instagram",
          username: "brand",
          active: true,
          inbox_supported: true,
          channel: { id: "c", status: "WORKING", metadata: {} },
        },
      ],
    },
  });
  h.post.mockResolvedValue({ data: { channel_id: "c", resynced: true } });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Ressincronizar webhook" }));
  await vi.waitFor(() =>
    expect(h.post).toHaveBeenCalledWith("/api/v1/channels/social", {
      action: "resync",
      account_id: "a",
    }),
  );
});
it("celular: na conta com canal ficam Renomear e Verificar conexão; as outras 5 vão para 'Mais ações (5)' e chamam o mesmo", async () => {
  h.get.mockResolvedValue({
    data: {
      configured: true,
      label: "Partner",
      networks: [{ id: "instagram", label: "Instagram" }],
      accounts: [
        {
          id: "a",
          platform: "instagram",
          username: "brand",
          active: true,
          inbox_supported: true,
          channel: { id: "c", status: "WORKING", metadata: {} },
        },
      ],
    },
  });
  h.post.mockResolvedValue({ data: { channel_id: "c", resynced: true } });
  mount();
  const mais = await screen.findByTestId("conta-social-mais-acoes-a");
  expect(mais).toHaveTextContent("Mais ações (5)");
  expect(screen.getByRole("button", { name: "Verificar conexão" }).className).not.toContain("max-lg:hidden");
  for (const nome of ["Pausar", "Ressincronizar webhook", "Remover do atendimento", "Desconectar conta"]) {
    expect(screen.getByRole("button", { name: nome }).className).toContain("max-lg:hidden");
  }
  fireEvent.click(mais);
  const folha = await screen.findByTestId("conta-social-mais-acoes-a-folha");
  expect(Array.from(folha.querySelectorAll("a, button")).map((e) => e.textContent)).toEqual(
    expect.arrayContaining(["Pausar", "Abrir atendimento", "Ressincronizar webhook", "Remover do atendimento", "Desconectar conta"]),
  );
  fireEvent.click(Array.from(folha.querySelectorAll("button")).find((b) => b.textContent === "Ressincronizar webhook")!);
  await vi.waitFor(() =>
    expect(h.post).toHaveBeenCalledWith("/api/v1/channels/social", { action: "resync", account_id: "a" }),
  );
});
it("celular: conta sem canal tem poucos botões e nenhum 'Mais ações'", async () => {
  h.get.mockResolvedValue({
    data: {
      configured: true,
      label: "Partner",
      networks: [{ id: "instagram", label: "Instagram" }],
      accounts: [{ id: "b", platform: "instagram", username: "brand", active: true, inbox_supported: true, channel: null }],
    },
  });
  mount();
  expect(await screen.findByRole("button", { name: "Desconectar conta" })).toBeTruthy();
  expect(screen.queryByTestId("conta-social-mais-acoes-b")).toBeNull();
  expect(screen.getByRole("button", { name: "Desconectar conta" }).className).not.toContain("max-lg:hidden");
});

it("canal de comentários lê um vídeo do YouTube e pede a gravação na Inbox", async () => {
  const conta = "a".repeat(24);
  h.get.mockResolvedValue({
    data: {
      configured: true,
      label: "Partner",
      networks: [{ id: "youtube", label: "YouTube", inbox: false }],
      accounts: [
        {
          id: conta,
          platform: "youtube",
          username: "@canal",
          active: true,
          inbox_supported: false,
          comentarios_supported: true,
          channel: {
            id: "ch-youtube",
            status: "WORKING",
            display_name: "youtube · @canal",
            canal_de_comentarios: true,
            metadata: {},
          },
        },
      ],
      orphaned_channels: [],
    },
  });
  h.post.mockResolvedValue({ data: { status: "lido", total: 2, novas: 1, duplicadas: 1 } });
  mount();

  const campo = await screen.findByLabelText("Link ou id do vídeo do YouTube");
  fireEvent.change(campo, { target: { value: "https://youtu.be/dQw4w9WgXcQ" } });
  fireEvent.click(screen.getByRole("button", { name: "Ler comentários do vídeo" }));

  await vi.waitFor(() =>
    expect(h.post).toHaveBeenCalledWith("/api/v1/channels/social", {
      action: "comments",
      account_id: conta,
      video_id: "https://youtu.be/dQw4w9WgXcQ",
    }),
  );
});
