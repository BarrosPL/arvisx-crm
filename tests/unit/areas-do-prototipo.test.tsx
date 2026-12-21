// @vitest-environment jsdom
/**
 * As peças de ÁREA do protótipo (`reorg.js`): o registro (`lib/navigation/areas.ts`)
 * segue o `AREA_CFG`/`TABS` de lá na ordem e no texto, e as peças respeitam a
 * régua do catálogo (quem não alcança o destino não vê o item).
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const authRef = {
  user: { is_platform_admin: false, support: false },
  activeOrg: { role: "admin", interface_settings: undefined, modulos_ligados: [], capacidades_ligadas: [] },
};
vi.mock("@/hooks/auth/AuthProvider", () => ({ useAuth: () => authRef }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/ai/skills",
  useSearchParams: () => new URLSearchParams(),
}));

import { AbasDaArea } from "@/components/shell/AbasDaArea";
import { BotaoConfigurarDaArea } from "@/components/shell/BotaoConfigurarDaArea";
import { ABAS_DA_AREA, CONFIGURAR_DA_AREA, itensVisiveis } from "@/lib/navigation/areas";

describe("registro das áreas", () => {
  it("o Configurar de cada área tem os itens do protótipo, na ordem", () => {
    const rotulos = (a: keyof typeof CONFIGURAR_DA_AREA) => CONFIGURAR_DA_AREA[a].itens.map((i) => i.label);
    expect(rotulos("inbox")).toEqual(["Respostas rápidas", "Respostas prontas", "Tags"]);
    expect(rotulos("funil")).toEqual([
      "Funis",
      "Etapas do funil",
      "Meta de vendas",
      "Conversões",
      "Follow-up por etapa",
    ]);
    expect(rotulos("propostas")).toEqual(["Modelos de proposta", "Propostas", "Financeiro"]);
    expect(rotulos("agenda")).toEqual(["Tipos de agendamento", "Aviso de agendamento"]);
    expect(rotulos("conexoes")).toEqual([
      "WhatsApp oficial (API)",
      "Modelos do WhatsApp oficial",
      "Regras do WhatsApp",
      "Meta Ads",
      "Trunk SIP (telefonia)",
      "Nuvemshop",
      "Integração de dados",
      "Extensões",
    ]);
    expect(rotulos("automacoes")).toEqual(["Automações"]);
    expect(rotulos("agentes")).toEqual(["Credenciais", "Provedores"]);
  });

  it("item cujo destino do catálogo a pessoa não alcança some; o que não é do catálogo fica", () => {
    const itens = [{ href: "/a" }, { href: "/b?x=1" }, { href: "/fora" }, { href: "/c", decidePor: "/a" }];
    const doCatalogo = new Set(["/a", "/b"]);
    expect(itensVisiveis(itens, new Set(["/a"]), doCatalogo).map((i) => i.href)).toEqual(["/a", "/fora", "/c"]);
  });
});

describe("AbasDaArea", () => {
  it("marca a aba do endereço atual", () => {
    render(<AbasDaArea area="agentes" />);
    const atual = screen.getByRole("link", { current: "page" });
    expect(atual.getAttribute("href")).toBe("/app/ai/skills");
    expect(ABAS_DA_AREA.agentes.abas[0]!.label).toBe("Agentes");
  });
});

describe("BotaoConfigurarDaArea", () => {
  it("mostra Configurar; no compacto, só o ícone com o nome da área no rótulo", () => {
    const { unmount } = render(<BotaoConfigurarDaArea area="funil" />);
    expect(screen.getByTestId("configurar-da-area-funil").textContent).toContain("Configurar");
    unmount();
    render(<BotaoConfigurarDaArea area="funil" compacto />);
    expect(screen.getByRole("button", { name: "Configurar Funis" })).toBeTruthy();
  });
});
