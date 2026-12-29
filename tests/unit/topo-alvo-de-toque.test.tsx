/**
 * OS ALVOS DO CABEÇALHO DO CELULAR TÊM 44px.
 *
 * O cabeçalho virou o `.mhead` do protótipo (rodada de fidelidade): o
 * hambúrguer da issue #5332 saiu (a navegação do celular é a barra de baixo e a
 * tela "Mais"). O que sobra de toque no topo é a busca e o orbe do Vix, e os
 * dois precisam do piso de 44px. No protótipo `mobile-novo` os botões do
 * cabeçalho desenham 40x40; a área de toque passa a 44 pelo `::before`.
 *
 * O jsdom não faz layout: o arquivo prova a REGRA (quem carrega qual classe).
 */
import { render, screen } from "@testing-library/react";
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
// larga) e o cabeçalho do celular não desenharia o orbe. Estes casos medem o
// celular, como no jsdom anterior.
vi.mock("@/lib/ui/tela-larga", async (original) => ({
  ...(await original<object>()),
  useTelaLarga: () => false,
}));
vi.mock("@/components/shell/OrganizationTransitionProvider", () => ({
  useOrganizationTransition: () => ({ begin: vi.fn(), cancel: vi.fn() }),
}));
vi.mock("@/app/actions/shell/setActiveOrg", () => ({ setActiveOrg: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/app",
}));
vi.mock("@/lib/i18n/IdiomaProvider", () => ({
  useIdioma: () => "pt",
  useAplicarIdioma: () => vi.fn(),
}));
vi.mock("@/lib/theme", () => ({
  useTheme: () => ({ theme: "light", setTheme: vi.fn() }),
}));
vi.mock("@/components/assistente/presenca", () => ({ abrirOVix: vi.fn(), useVixPresente: () => true }));
vi.mock("react-hotkeys-hook", () => ({ useHotkeys: vi.fn() }));
vi.mock("@/components/shell/CommandPalette", () => ({ CommandPalette: () => null }));
vi.mock("@/components/shell/SeletorDeIdioma", () => ({
  SeletorDeIdioma: () => (
    <button type="button" data-testid="seletor-de-idioma" className="h-11 w-11">
      PT
    </button>
  ),
}));
vi.mock("@/components/shell/AlertsBell", () => ({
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
vi.mock("@/components/shell/AvisoDePropostaEmDestaque", () => ({
  AvisoDePropostaEmDestaque: () => null,
}));
vi.mock("@/components/modulo/PainelDoModulo", () => ({
  PainelDoModuloProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  BotaoDoPainelDoModulo: () => null,
}));

import { TopBar } from "@/components/shell/TopBar";

function classes(el: Element): string[] {
  return (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
}

describe("os alvos do cabeçalho do celular", () => {
  it("o orbe do Vix é um alvo de 44x44 que não encolhe", () => {
    // Protótipo `mobile-novo` (`.top__row .vixbtn`). A CAIXA é de 44x44: as
    // réguas do e2e medem o alvo pelo `getBoundingClientRect`, e um `::before`
    // maior que a caixa (o desenho de 40px de antes) não entra nessa medida.
    render(<TopBar />);
    const orbe = screen.getByRole("button", { name: "Abrir o Vix, seu assistente" });
    const c = classes(orbe);
    expect(c).toContain("h-11");
    expect(c).toContain("w-11");
    expect(c).toContain("relative");
    expect(classes(orbe.parentElement as HTMLElement)).toContain("shrink-0");
  });

  it("não há mais hambúrguer no topo", () => {
    render(<TopBar />);
    expect(screen.queryByRole("button", { name: "Abrir navegação" })).toBeNull();
  });
});
