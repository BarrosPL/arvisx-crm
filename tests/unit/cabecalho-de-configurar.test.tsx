// @vitest-environment jsdom
/**
 * O topo das telas de "Configurar" de uma área (`#/<área>/configurar/<item>`):
 * mesma API da peça da agenda-propostas, e as abas podem vir do registro das
 * áreas (`doRegistro`), filtradas pelo catálogo como o botão "Configurar".
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const authRef = {
  user: { is_platform_admin: false, support: false },
  activeOrg: { role: "admin", interface_settings: undefined, modulos_ligados: [], capacidades_ligadas: [] },
};
vi.mock("@/hooks/auth/AuthProvider", () => ({ useAuth: () => authRef }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/settings/tenant/agenda",
  useSearchParams: () => new URLSearchParams(),
}));

import { CabecalhoDeConfigurar, type ItemDeConfigurar } from "@/components/shell/CabecalhoDeConfigurar";

const ITENS: ItemDeConfigurar[] = [
  { href: "/app/settings/tenant/agenda", rotulo: "Tipos de agendamento", minRole: "manager" },
  { href: "/app/agenda/avisos", rotulo: "Aviso de agendamento", minRole: "admin" },
];

describe("CabecalhoDeConfigurar", () => {
  it("título, '<Área> › Configurar', voltar e as abas com a atual marcada", () => {
    render(
      <CabecalhoDeConfigurar
        titulo="Tipos de agendamento"
        area="Agenda"
        voltarHref="/app/agenda"
        itens={ITENS}
        atual="/app/settings/tenant/agenda"
      />,
    );
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Tipos de agendamento");
    expect(screen.getByText(/Agenda › Configurar/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Voltar para Agenda/ }).getAttribute("href")).toBe("/app/agenda");
    const atual = screen.getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page");
    expect(atual.map((a) => a.getAttribute("href"))).toEqual(["/app/settings/tenant/agenda"]);
  });

  it("item acima do papel da pessoa não vira aba", () => {
    authRef.activeOrg.role = "manager";
    render(
      <CabecalhoDeConfigurar
        titulo="Tipos de agendamento"
        area="Agenda"
        voltarHref="/app/agenda"
        itens={ITENS}
        atual="/app/settings/tenant/agenda"
      />,
    );
    // Sobra uma aba só: a faixa de abas não aparece.
    expect(screen.queryByRole("navigation")).toBeNull();
    authRef.activeOrg.role = "admin";
  });

  it("doRegistro tira as abas de CONFIGURAR_DA_AREA", () => {
    render(
      <CabecalhoDeConfigurar
        titulo="Etapas do funil"
        area="Funis"
        voltarHref="/app/kanban"
        atual="/app/settings/tenant/pipelines"
        doRegistro="funil"
      />,
    );
    const nav = screen.getByRole("navigation");
    expect(nav.textContent).toContain("Etapas do funil");
    expect(nav.textContent).toContain("Meta de vendas");
  });
});
