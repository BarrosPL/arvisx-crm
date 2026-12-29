/**
 * O CABEÇALHO DO CELULAR É O `.mhead` DO PROTÓTIPO (rodada de fidelidade).
 *
 * Protótipo (`assets/app.js`, `mhead()`; `assets/app.css`): título da tela à
 * esquerda, uma linha com reticências; a busca e o orbe do Vix à direita; some
 * de 1024px para cima. Organização, sino, conta, idioma e tema moram na tela
 * "Mais". O jsdom não faz layout: o teste prova a REGRA (quem está no topo, o
 * corte `lg:hidden`, o título vindo do `<h1>` da tela e, sem ele, da seção).
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/auth/AuthProvider", () => ({
  useUser: () => ({
    organizations: [
      { organization_id: "a", organization_name: "Studio Mariana Castro" },
      { organization_id: "b", organization_name: "Outra" },
    ],
    is_platform_admin: false,
    support: null,
    full_name: "Mariana Castro",
    email: "mariana@exemplo.com",
    avatar_url: null,
  }),
  useActiveOrg: () => ({ orgId: "a", name: "Studio Mariana Castro" }),
  useAuth: () => ({ signOut: vi.fn() }),
}));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
// ArvisX: com o jsdom 31.3 o `matchMedia` responde pela largura (1024px é tela
// larga). Estes casos medem o desenho do celular, como no jsdom anterior.
vi.mock("@/lib/ui/tela-larga", async (original) => ({
  ...(await original<object>()),
  useTelaLarga: () => false,
}));
vi.mock("./OrganizationTransitionProvider", () => ({
  useOrganizationTransition: () => ({ begin: vi.fn(), cancel: vi.fn() }),
}));
vi.mock("@/app/actions/shell/setActiveOrg", () => ({ setActiveOrg: vi.fn() }));
const rota = vi.hoisted(() => ({ caminho: "/app/contacts" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => rota.caminho }));
vi.mock("@/components/assistente/presenca", () => ({ abrirOVix: vi.fn(), useVixPresente: () => true }));
vi.mock("@/lib/i18n/IdiomaProvider", () => ({
  useIdioma: () => "pt",
  useAplicarIdioma: () => vi.fn(),
}));
vi.mock("@/lib/theme", () => ({
  useTheme: () => ({ theme: "light", setTheme: vi.fn() }),
}));
// Pedido que nunca responde: o ícone de recados existe (ou não) pelo que o
// SERVIDOR disse ao layout, antes de qualquer resposta desta rota.
const pedidos = vi.hoisted(() => ({ get: vi.fn((_rota: string) => new Promise<never>(() => {})) }));
vi.mock("@/lib/api/client", () => ({ apiClient: { get: pedidos.get, post: vi.fn(), patch: vi.fn() } }));
// O jsdom 31 responde `matchMedia` de verdade (janela de 1024px, "larga"):
// este arquivo descreve o CELULAR, então a casca é avisada de que a tela é estreita.
vi.mock("@/lib/ui/tela-larga", () => ({ useTelaLarga: () => false, useTelaDeCelular: () => true }));
vi.mock("react-hotkeys-hook", () => ({ useHotkeys: vi.fn() }));
vi.mock("@/components/shell/CommandPalette", () => ({ CommandPalette: () => null }));
// O seletor de idioma é vizinho do tema no menu do usuário; o que este arquivo
// mede é o ESPAÇO que ele ocupa, então ele entra como a marca de 44px que é.
vi.mock("./SeletorDeIdioma", () => ({
  SeletorDeIdioma: () => (
    <button type="button" data-testid="seletor-de-idioma" className="h-11 w-11">
      PT
    </button>
  ),
}));
vi.mock("./MobileSidebar", () => ({
  MobileSidebar: () => (
    <button type="button" data-testid="menu-lateral" className="h-11 w-11">
      menu
    </button>
  ),
}));
// O sino e o cartão de proposta leem React Query; o que interessa aqui é a
// largura fixa que eles ocupam no grupo da direita.
vi.mock("./AlertsBell", () => ({
  AlertsBell: () => (
    <a
      href="/app/ai/inbox"
      data-testid="alerts-bell"
      aria-label="Central de avisos"
      className="h-11 w-11"
    >
      sino
    </a>
  ),
}));
vi.mock("./AvisoDePropostaEmDestaque", () => ({ AvisoDePropostaEmDestaque: () => null }));
vi.mock("@/components/modulo/PainelDoModulo", () => ({
  PainelDoModuloProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  BotaoDoPainelDoModulo: () => null,
}));

import { TopBar } from "./TopBar";

function classes(el: Element): string[] {
  return (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
}

describe("o cabeçalho do celular (mhead do protótipo)", () => {
  it("some de lg (1024px) para cima, o corte do protótipo", () => {
    render(<TopBar />);
    const header = document.querySelector("header[data-casca='topo']") as HTMLElement;
    expect(classes(header)).toContain("lg:hidden");
    expect(classes(header)).not.toContain("md:hidden");
  });

  it("sem <h1> na tela, o título é o nome da seção pelo endereço", () => {
    render(<TopBar />);
    expect(screen.getByTestId("titulo-do-topo").textContent).toBe("Contatos");
  });

  it("com <h1> na tela, o título é o dele, e o <h1> fica marcado para sair da vista", async () => {
    render(
      <div data-casca="conteudo">
        <TopBar />
        <main>
          <h1>Maria da Silva</h1>
        </main>
      </div>,
    );
    expect(await screen.findByText("Maria da Silva", { selector: "[data-testid='titulo-do-topo']" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).hasAttribute("data-titulo-no-topo")).toBe(true);
  });

  it("à direita só a busca e o orbe do Vix; organização, sino e conta foram para Mais", () => {
    render(<TopBar />);
    const grupo = screen.getByTestId("topo-busca");
    expect(within(grupo).getByRole("button", { name: /Buscar\.\.\./ })).toBeTruthy();
    expect(within(grupo).getByRole("button", { name: "Abrir o Vix, seu assistente" })).toBeTruthy();
    expect(screen.queryByTestId("tenant-switcher")).toBeNull();
    expect(screen.queryByTestId("alerts-bell")).toBeNull();
    expect(screen.queryByTestId("menu-lateral")).toBeNull();
  });

  it("tela de topo aberta pelo Mais tem o voltar para o Mais; as abas e as sub-telas não", () => {
    for (const caminho of ["/app/cadencias", "/app/products", "/app/calls", "/app/comandas", "/app/honorarios"]) {
      rota.caminho = caminho;
      const { unmount } = render(<TopBar />);
      const voltar = screen.getByTestId("voltar-para-o-mais");
      expect(voltar.getAttribute("href"), caminho).toBe("/app/mais");
      expect(voltar.getAttribute("aria-label")).toBe("Voltar para Mais");
      // Os botões da tela e a busca continuam no topo.
      expect(screen.getByTestId("topo-busca")).toBeTruthy();
      unmount();
    }
    for (const caminho of ["/app/contacts", "/app/inbox", "/app/companies", "/app/mais", "/app/products/abc"]) {
      rota.caminho = caminho;
      const { unmount } = render(<TopBar />);
      expect(screen.queryByTestId("voltar-para-o-mais"), caminho).toBeNull();
      unmount();
    }
    rota.caminho = "/app/contacts";
  });

  it("sem recados (quem atende, ou o canal dormente): nenhum ícone, nenhuma gaveta, nenhum pedido", () => {
    render(<TopBar />);
    expect(document.getElementById("icone-de-recados")).toBeNull();
    expect(screen.queryByRole("button", { name: /[Rr]ecados/ })).toBeNull();
    expect(pedidos.get.mock.calls.filter(([rota]) => String(rota).includes("/recados"))).toEqual([]);
  });

  /**
   * COM recados (só o dono da instalação): o ícone entra no topo do celular,
   * ao lado da busca (sino, tema e conta moram em "Mais"), e some abaixo de 360px.
   */
  it("com recados: o ícone fica ao lado da busca e some abaixo de 360px", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TopBar recados />
      </QueryClientProvider>,
    );
    const icone = screen.getByRole("button", { name: "Recados da equipe que mantém este sistema" });
    expect(icone.id).toBe("icone-de-recados");
    const c = classes(icone);
    expect(c).toContain("max-[359px]:hidden");
    expect(c).not.toContain("hidden");
    // Mesmo alvo dos botões do topo: 44px no toque, 36px de `lg` para cima.
    expect(c).toEqual(expect.arrayContaining(["h-11", "w-11", "lg:h-9", "lg:w-9"]));
    // No grupo da direita, junto da busca.
    expect(within(screen.getByTestId("topo-busca")).getByRole("button", { name: /Buscar\.\.\./ })).toBeTruthy();
    expect(screen.getByTestId("topo-busca").contains(icone)).toBe(true);
    expect(pedidos.get).toHaveBeenCalledWith("/api/v1/system/recados");
  });
});
