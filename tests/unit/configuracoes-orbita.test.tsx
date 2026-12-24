/**
 * Configurações no desenho "Órbita" (2ª passada): o índice e o menu lateral das
 * subtelas mostram os grupos do protótipo ("Você", "Empresa"), na ordem dele,
 * sem perder nenhuma porta do registro.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { caminho } = vi.hoisted(() => ({ caminho: { atual: "/app/settings/tenant/financeiro" } }));
vi.mock("next/navigation", () => ({ usePathname: () => caminho.atual }));

import { HubDasConfiguracoes } from "@/components/settings/HubDasConfiguracoes";
import { MolduraDasConfiguracoes } from "@/components/settings/MolduraDasConfiguracoes";
import {
  itemAtivo,
  rotuloDoItem,
  secoesDasConfiguracoes,
} from "@/components/settings/secoes-das-configuracoes";
import { MODULOS_OPCIONAIS } from "@/lib/instalacao/modulos";
import { hrefsDoMenuLateral } from "@/lib/navigation/menu-lateral";
import { hubSections } from "@/lib/navigation/registry";

afterEach(cleanup);

const args = [false, "admin", undefined, [...MODULOS_OPCIONAIS], []] as const;

describe("secoesDasConfiguracoes", () => {
  // Versão A aprovada em 24/12/2026 (docs/superpowers/specs/2026-12-24-configuracoes-cartoes-design.md):
  // as 13 telas de "Outras configurações" e as de "Acesso por sistemas" ganharam grupos com nome.
  it("grupos da versão A, nesta ordem, sem sobra em 'Outras configurações'", () => {
    const secoes = secoesDasConfiguracoes(...args);
    expect(secoes.map((s) => s.titulo)).toEqual([
      "Você",
      "Empresa",
      "Vendas e propostas",
      "Agenda",
      "Atendimento e contatos",
      "Integrações",
      "Ajuda",
    ]);
    expect(secoes[0]!.itens.map((i) => i.label)).toEqual([
      "Meu perfil",
      "Segurança",
      "Notificações",
      "App no celular",
    ]);
    expect(secoes[1]!.itens[0]!.href).toBe("/app/settings/tenant");
    expect(rotuloDoItem(secoes[0]!.itens[0]!)).toBe("Meu perfil");
    const integracoes = secoes.find((s) => s.titulo === "Integrações")!;
    expect(integracoes.itens.map((i) => i.label)).toContain("API Tokens");
    expect(integracoes.itens.map((i) => i.label)).toContain("Servidor MCP externo");
  });

  it("todo item tem frase curta (texto do protótipo)", () => {
    const secoes = secoesDasConfiguracoes(...args, true, true);
    expect(secoes[0]!.itens[1]!.frase).toBe("Senha e verificação em duas etapas");
    for (const i of secoes.flatMap((s) => s.itens)) expect(i.frase, i.href).toBeTruthy();
  });

  it("nenhuma porta do registro some: ou está nas Configurações ou no menu lateral", () => {
    const doRegistro = hubSections("organizacao", ...args).flatMap((s) =>
      s.items.map((i) => i.href),
    );
    const mostradas = new Set(
      secoesDasConfiguracoes(...args).flatMap((s) => s.itens.map((i) => i.href)),
    );
    const noMenu = new Set(hrefsDoMenuLateral());
    expect(doRegistro.filter((h) => !mostradas.has(h) && !noMenu.has(h))).toEqual([]);
    for (const h of mostradas) expect(doRegistro).toContain(h);
  });

  it("Atualização do sistema só quando a tela deixa entrar", () => {
    const hrefs = (a: boolean) =>
      secoesDasConfiguracoes(...args, false, a).flatMap((s) => s.itens.map((i) => i.href));
    expect(hrefs(false)).not.toContain("/app/settings/atualizacao");
    expect(hrefs(true)).toContain("/app/settings/atualizacao");
  });

  it("Organizações clientes só para a agência, no fim da Empresa", () => {
    expect(
      secoesDasConfiguracoes(...args).flatMap((s) => s.itens.map((i) => i.href)),
    ).not.toContain("/app/settings/organizacoes");
    const empresa = secoesDasConfiguracoes(...args, true).find((s) => s.titulo === "Empresa")!;
    expect(empresa.itens.at(-1)!.href).toBe("/app/settings/organizacoes");
  });

  it("o item ativo é o de prefixo mais longo", () => {
    const secoes = secoesDasConfiguracoes(...args);
    expect(itemAtivo(secoes, "/app/settings/tenant/financeiro")).toBe(
      "/app/settings/tenant/financeiro",
    );
    expect(itemAtivo(secoes, "/app/settings/tenant")).toBe("/app/settings/tenant");
    // Etapas do funil mora debaixo de /app/settings/tenant, mas é do grupo CRM.
    expect(itemAtivo(secoes, "/app/settings/tenant/pipelines")).toBeNull();
    expect(itemAtivo(secoes, "/app/settings/tenantx")).toBeNull();
  });
});

describe("MolduraDasConfiguracoes", () => {
  const props = {
    isPlatformAdmin: false,
    role: "admin" as const,
    modulosLigados: [...MODULOS_OPCIONAIS],
    capacidadesLigadas: [],
    nomeDaEmpresa: "Empresa Exemplo",
  };

  it("na subtela, mostra o menu das seções com a atual marcada", () => {
    caminho.atual = "/app/settings/profile";
    render(
      <MolduraDasConfiguracoes {...props}>
        <p>conteúdo</p>
      </MolduraDasConfiguracoes>,
    );
    const menu = screen.getByTestId("menu-das-configuracoes");
    const atual = within(menu)
      .getAllByRole("link")
      .filter((a) => a.getAttribute("aria-current") === "page");
    expect(atual.map((a) => a.getAttribute("href"))).toEqual(["/app/settings/profile"]);
    expect(screen.getByRole("link", { name: /Todas as configurações/ }).getAttribute("href")).toBe(
      "/app/settings",
    );
    expect(screen.getByText("conteúdo")).toBeTruthy();
  });

  it("no índice, não desenha moldura", () => {
    caminho.atual = "/app/settings";
    render(
      <MolduraDasConfiguracoes {...props}>
        <p>índice</p>
      </MolduraDasConfiguracoes>,
    );
    expect(screen.queryByTestId("moldura-das-configuracoes")).toBeNull();
    expect(screen.getByText("índice")).toBeTruthy();
  });
  it("nas telas de Configurar da área (agenda, propostas, financeiro), não desenha moldura", () => {
    for (const rota of [
      "/app/settings/tenant/agenda",
      "/app/settings/tenant/proposals",
      "/app/settings/tenant/proposals/modelos",
      "/app/settings/tenant/financeiro",
    ]) {
      caminho.atual = rota;
      const { unmount } = render(
        <MolduraDasConfiguracoes {...props}>
          <p>configurar</p>
        </MolduraDasConfiguracoes>,
      );
      expect(screen.queryByTestId("moldura-das-configuracoes"), rota).toBeNull();
      expect(screen.getByText("configurar")).toBeTruthy();
      unmount();
    }
  });

  it("subtela de Configurações com nome parecido continua com moldura", () => {
    caminho.atual = "/app/settings/tenant/agenda-extra";
    render(
      <MolduraDasConfiguracoes {...props}>
        <p>outra</p>
      </MolduraDasConfiguracoes>,
    );
    expect(screen.getByTestId("moldura-das-configuracoes")).toBeTruthy();
  });
});

describe("HubDasConfiguracoes (versão A: cartões com frase)", () => {
  it("cada cartão mostra nome e frase, e a busca acha pela frase", () => {
    render(
      <HubDasConfiguracoes
        secoes={secoesDasConfiguracoes(...args)}
        nomeDaEmpresa="Empresa Exemplo"
      />,
    );
    const seguranca = screen.getByRole("link", { name: /Segurança/ });
    expect(seguranca.getAttribute("href")).toBe("/app/settings/security");
    expect(within(seguranca).getByText("Senha e verificação em duas etapas")).toBeTruthy();

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "senha" } });
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([
      "/app/settings/security",
    ]);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz nada" } });
    expect(screen.queryAllByRole("link")).toEqual([]);
    expect(screen.getByText("Nenhuma configuração com esse nome.")).toBeTruthy();
  });
});
