/**
 * Sidebar agrupado por objetivo. O que estes testes protegem:
 *
 *  - a hierarquia existe (o usuário reclamou de 17 itens no mesmo peso visual);
 *  - Funis é alcançável sem passar por Configurações — o achado que originou tudo;
 *  - agrupar não criou cabeçalho órfão (grupo cujos filhos a permissão filtrou);
 *  - colapsado não renderiza título nenhum: 6 rótulos em 64px seria ilegível.
 *
 * A regra de quem-vê-o-quê é do registro e está coberta em
 * `navegacao-registry.test.ts`; aqui é a superfície.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { Sidebar } from "@/components/shell/Sidebar";
import type { ActiveOrg, AuthUser } from "@/lib/auth/types";
import { validarCssPersonalizado } from "@/lib/branding/css-personalizado";
import { NAV_GROUPS } from "@/lib/navigation/catalogo";

const authRef: { user: Pick<AuthUser, "is_platform_admin">; activeOrg: ActiveOrg | null } = {
  user: { is_platform_admin: false },
  activeOrg: null,
};

// O jsdom 31.3 responde `matchMedia` pela largura (1024px casa `min-width: 64rem`),
// e a casca montaria o seletor de organizacao do computador. Estes casos medem
// o menu sem esse seletor, como no jsdom anterior.
vi.mock("@/lib/ui/tela-larga", async (original) => ({
  ...(await original<object>()),
  useTelaLarga: () => false,
}));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useAuth: () => authRef,
  usePermission: () => false,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ prefetch: vi.fn() }),
  usePathname: () => "/app/inbox",
}));
vi.mock("@/components/connections/ConnectionHealthDot", () => ({
  ConnectionHealthDot: () => null,
}));
// Os contadores leem pelo React Query; aqui não há provider, e o NÚMERO não é
// o objeto destes casos (mora em contador-de-casos/contador-da-fila.test.tsx).
// O dublê desenha um marcador vazio: o que se mede aqui é ONDE o Sidebar o põe.
vi.mock("@/components/shell/ContadorDeAlertas", () => ({
  ContadorDeAlertas: ({ compacto }: { compacto: boolean }) => (
    <span data-testid="marcador-alertas" data-compacto={String(compacto)} />
  ),
}));
vi.mock("@/components/shell/ContadorDeCasos", () => ({
  ContadorDeCasos: ({ compacto }: { compacto: boolean }) => (
    <span data-testid="marcador-casos" data-compacto={String(compacto)} />
  ),
}));
vi.mock("@/components/shell/ContadorDaFila", () => ({
  ContadorDaFila: ({ compacto }: { compacto: boolean }) => (
    <span data-testid="marcador-fila" data-compacto={String(compacto)} />
  ),
}));
vi.mock("@/components/shell/ContadorDeTarefas", () => ({
  ContadorDeTarefas: ({ compacto }: { compacto: boolean }) => (
    <span data-testid="marcador-tarefas" data-compacto={String(compacto)} />
  ),
}));
// O item Comentários (PR 5) só entra com conexão direta com a Meta, que consulta a rota: fora do teste.
vi.mock("@/hooks/comentarios/useMostrarItemDosComentarios", () => ({ useMostrarItemDosComentarios: () => false }));
vi.mock("@/app/actions/shell/toggleSidebar", () => ({
  toggleSidebar: vi.fn(),
}));
// Busca a versão via react-query; sem QueryClientProvider ele lança, e o
// rodapé de versão não é o que estes testes examinam.
vi.mock("@/components/shell/VersionFooter", () => ({
  VersionFooter: () => null,
}));

function comoPapel(role: ActiveOrg["role"]) {
  authRef.user = { is_platform_admin: false };
  authRef.activeOrg = { orgId: "org-1", name: "Org", role };
}

afterEach(cleanup);

describe("Sidebar agrupado", () => {
  // RODADA DE FIDELIDADE (21/12/2026): o menu é o do protótipo aprovado
  // (`reorg.js`, NAVMAP) — grupos, nomes, ordem e ícones de
  // `lib/navigation/menu-lateral.ts`. Os testes abaixo prendem ESSE menu.
  it("renderiza os grupos do protótipo, na ordem dele", () => {
    comoPapel("admin");
    render(<Sidebar collapsed={false} />);
    const titulos = screen
      .getAllByRole("heading")
      .map((el) => el.textContent?.trim())
      .filter(Boolean);
    expect(titulos.slice(0, 3)).toEqual(["Atendimento", "Vendas e CRM", "Agentes de IA"]);
    expect(titulos.at(-1)).toBe("Organização");
    expect(titulos.indexOf("Automações")).toBeGreaterThan(titulos.indexOf("Agentes de IA"));
  });

  it("leva às Etapas do funil pelo CRM, e não pelo menu", () => {
    comoPapel("admin");
    render(<Sidebar collapsed={false} />);
    const hub = screen.getByRole("link", { name: /Ver tudo em CRM/ });
    expect(hub).toHaveAttribute("href", "/app/crm");
    expect(screen.queryByRole("link", { name: "Etapas do funil" })).toBeNull();
  });

  it("o selo da Fila mora em Conversas, o de Tarefas em Tarefas e o de Alertas em Alertas", () => {
    comoPapel("admin");
    render(<Sidebar collapsed={false} />);
    const fila = screen.getAllByTestId("marcador-fila");
    const tarefas = screen.getAllByTestId("marcador-tarefas");
    const alertas = screen.getAllByTestId("marcador-alertas");
    expect(fila).toHaveLength(1);
    expect(tarefas).toHaveLength(1);
    expect(alertas).toHaveLength(1);
    expect(fila[0]!.closest("a")).toHaveAttribute("href", "/app/inbox");
    expect(tarefas[0]!.closest("a")).toHaveAttribute("href", "/app/tasks");
    expect(alertas[0]!.closest("a")).toHaveAttribute("href", "/app/ai/inbox");
    cleanup();
    render(<Sidebar collapsed />);
    expect(screen.getByTestId("marcador-tarefas")).toHaveAttribute("data-compacto", "true");
  });

  it("os nomes são os do protótipo: Conversas, Funis, Setores e distribuição", () => {
    comoPapel("admin");
    render(<Sidebar collapsed={false} />);
    expect(screen.getByRole("link", { name: /Conversas/ })).toHaveAttribute("href", "/app/inbox");
    expect(screen.getByRole("link", { name: "Funis" })).toHaveAttribute("href", "/app/kanban");
    expect(screen.getByRole("link", { name: /Setores e distribuição/ })).toHaveAttribute(
      "href",
      "/app/settings/atendimento",
    );
  });

  it("Análise tem o hub e a Auditoria, como no protótipo", () => {
    comoPapel("admin");
    render(<Sidebar collapsed={false} />);
    expect(screen.getByRole("link", { name: /Ver tudo em Análise/, hidden: true })).toHaveAttribute(
      "href",
      "/app/analise",
    );
    expect(screen.getByRole("link", { name: /Auditoria/, hidden: true })).toHaveAttribute("href", "/app/audit");
  });

  it("Configurações é o primeiro item de Organização", () => {
    comoPapel("admin");
    render(<Sidebar collapsed={false} />);
    const config = screen.getByRole("link", { name: /Configurações/, hidden: true });
    expect(config).toHaveAttribute("href", "/app/settings");
    expect(config.closest(".nav-grupo-organizacao")).not.toBeNull();
  });

  it("não deixa cabeçalho órfão quando a permissão esvazia o grupo", () => {
    comoPapel("agent");
    const { container } = render(<Sidebar collapsed={false} />);
    for (const grupo of Array.from(container.querySelectorAll(".nav-grupo"))) {
      expect(grupo.querySelectorAll("a").length, grupo.className).toBeGreaterThan(0);
    }
    const titulos = screen.getAllByRole("heading").map((el) => el.textContent?.trim());
    expect(titulos).toContain("Atendimento");
  });

  it("oferece o hub dos grupos que têm um", () => {
    comoPapel("admin");
    render(<Sidebar collapsed={false} />);
    expect(screen.getByRole("link", { name: /Ver tudo em IA/, hidden: true })).toHaveAttribute("href", "/app/ai");
  });

  it("abre por padrão só Atendimento, Vendas e CRM e o grupo da tela atual (protótipo Órbita)", () => {
    comoPapel("admin");
    render(<Sidebar collapsed={false} />);
    const aberto = (nome: string) =>
      screen.getByRole("button", { name: nome }).getAttribute("aria-expanded");
    expect(aberto("Atendimento")).toBe("true");
    expect(aberto("Vendas e CRM")).toBe("true");
    expect(aberto("Agentes de IA")).toBe("false");
    expect(aberto("Análise")).toBe("false");
  });

  it("colapsado esconde os títulos mas mantém os links", () => {
    comoPapel("admin");
    render(<Sidebar collapsed />);
    expect(screen.queryAllByRole("heading")).toHaveLength(0);
    expect(screen.getByRole("link", { name: /Conversas/ })).toBeTruthy();
  });

  it("marca a rota atual com aria-current", () => {
    comoPapel("admin");
    render(<Sidebar collapsed={false} />);
    expect(screen.getByRole("link", { name: /Conversas/ })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Funis" })).not.toHaveAttribute("aria-current");
  });

  /**
   * CLASSE POR GRUPO É CONTRATO DO CSS PERSONALIZADO (#4463). O validador de
   * /admin/marca só aceita seletor de classe, e o título do grupo só tinha `id`:
   * não havia como dar cor a uma seção do menu. O que se prende aqui é que cada
   * grupo desenhado (o rodapé inclusive) carrega `nav-grupo` e `nav-grupo-<id>`,
   * aberto e recolhido, e que a classe de QUALQUER grupo do catálogo (inclusive
   * um que nascer depois) passa no validador — um id com ponto ou espaço viraria classe inalcançável.
   */
  it("cada grupo leva uma classe estável que o CSS personalizado alcança", () => {
    comoPapel("admin");
    const { container, unmount } = render(<Sidebar collapsed={false} />);
    const grupos = Array.from(container.querySelectorAll(".nav-grupo"));
    expect(grupos.length).toBeGreaterThanOrEqual(6);
    for (const grupo of grupos) {
      const id = Array.from(grupo.classList).find((c) => c.startsWith("nav-grupo-"))!.slice("nav-grupo-".length);
      expect(grupo.querySelector(`h2#nav-grupo-${id}`)).not.toBeNull();
    }
    expect(container.querySelector(".nav-grupo-organizacao")).not.toBeNull();
    expect(
      container.querySelector(".nav-grupo-crm")?.querySelector('a[href="/app/kanban"]'),
    ).not.toBeNull();
    expect(container.querySelector('.nav-grupo [aria-current="page"]')).not.toBeNull();
    expect(container.querySelector('[aria-current="page"].text-muted-foreground')).toBeNull();
    unmount();

    const recolhido = render(<Sidebar collapsed />);
    expect(recolhido.container.querySelectorAll(".nav-grupo")).toHaveLength(grupos.length);
    expect(recolhido.container.querySelector(".nav-grupo-atendimento")).not.toBeNull();

    for (const { id } of NAV_GROUPS) {
      const folha = validarCssPersonalizado(
        `.nav-grupo-${id} .rounded-md:hover { color: var(--color-accent); }`,
      );
      expect(folha.erro, id).toBeNull();
      expect(folha.css).toContain(`:root:root .nav-grupo-${id} .rounded-md:hover`);
    }
  });
});
