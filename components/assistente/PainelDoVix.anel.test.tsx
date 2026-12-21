/**
 * O ANEL DO VIX, do lado do navegador: o Vix aponta um botão e o painel acende o
 * contorno nele (ou no item do menu, se a pessoa ainda não está na tela).
 * Nunca clica: o teste confere que o botão não foi acionado.
 */
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (texto: string) => texto }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...resto }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));
let caminho = "/app/ai/credentials";
vi.mock("next/navigation", () => ({ usePathname: () => caminho, useRouter: () => ({ push() {}, replace() {}, refresh() {}, prefetch() {} }) }));

import { PainelDoVix } from "./PainelDoVix";
import { PerguntarAoVix } from "@/components/shell/PerguntarAoVix";

const sse = (eventos: Record<string, unknown>[]) =>
  new Response(eventos.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""), {
    status: 200,
    headers: { "content-type": "text/event-stream; charset=utf-8" },
  });

function preparar(eventos: Record<string, unknown>[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      String(url).endsWith("/estado")
        ? new Response(JSON.stringify({ data: { ligado: true, mensagens_no_mes: 0, acoes_ligadas: true } }), {
            status: 200,
            headers: { "content-type": "application/json" },
          })
        : sse(eventos),
    ),
  );
}

const tela = () => (
  <>
    <nav>
      <a href="/app/ai/credentials">Credenciais de IA</a>
    </nav>
    <main>
      <button onClick={clicado}>Adicionar credencial</button>
    </main>
    <><PainelDoVix /><PerguntarAoVix /></>
  </>
);

async function perguntar() {
  const user = userEvent.setup();
  const { rerender } = render(tela());
  await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
  await user.type(screen.getByLabelText("Mensagem para o assistente"), "como adiciono?");
  await user.click(screen.getByRole("button", { name: "Enviar" }));
  return Object.assign(user, { rerender });
}

const clicado = vi.fn();

beforeEach(() => {
  clicado.mockClear();
  caminho = "/app/ai/credentials";
  // jsdom não calcula layout: sem isto o botão "não tem caixa" e o anel o trataria como escondido.
  Element.prototype.getClientRects = function () {
    return [{ x: 10, y: 100, width: 120, height: 32 }] as unknown as DOMRectList;
  };
  Element.prototype.getBoundingClientRect = function () {
    return { x: 10, y: 100, left: 10, top: 100, right: 130, bottom: 132, width: 120, height: 32, toJSON() {} } as DOMRect;
  };
  Element.prototype.scrollIntoView = vi.fn();
});

describe("o anel do Vix", () => {
  it("na tela certa, acende o anel no botão apontado e não clica nele", async () => {
    preparar([
      { tipo: "inicio", conversa_id: "c1" },
      { tipo: "tela", nome: "Credenciais de IA", abrir: "/app/ai/credentials", botao: "Adicionar credencial" },
      { tipo: "texto", texto: "É o botão ali." },
      { tipo: "fim" },
    ]);
    await perguntar();
    const anel = await screen.findByTestId("vix-destaque");
    expect(anel).toHaveAttribute("data-alvo", "botao");
    expect(anel).toHaveAttribute("aria-hidden", "true");
    expect(anel.textContent).toBe("Adicionar credencial");
    expect(clicado).not.toHaveBeenCalled();
  });

  it("fora da tela, acende o item do menu e, ao chegar na tela, passa para o botão", async () => {
    caminho = "/app/contacts";
    preparar([
      { tipo: "inicio", conversa_id: "c1" },
      { tipo: "tela", nome: "Credenciais de IA", abrir: "/app/ai/credentials", botao: "Adicionar credencial" },
      { tipo: "texto", texto: "Abra Credenciais." },
      { tipo: "fim" },
    ]);
    const { rerender } = await perguntar();
    const noMenu = await screen.findByTestId("vix-destaque");
    expect(noMenu).toHaveAttribute("data-alvo", "menu");
    expect(noMenu.textContent).toBe("Credenciais de IA");
    caminho = "/app/ai/credentials";
    rerender(tela());
    await waitFor(() => expect(screen.getByTestId("vix-destaque")).toHaveAttribute("data-alvo", "botao"));
    expect(screen.getByTestId("vix-destaque").textContent).toBe("Adicionar credencial");
    expect(clicado).not.toHaveBeenCalled();
  });

  it("botão que sumiu da tela: desiste sem anel e deixa o botão de abrir a tela", async () => {
    let agora = 0;
    vi.spyOn(performance, "now").mockImplementation(() => (agora += 1500));
    preparar([
      { tipo: "inicio", conversa_id: "c1" },
      { tipo: "tela", nome: "Credenciais de IA", abrir: "/app/ai/credentials", botao: "Botão que não existe" },
      { tipo: "texto", texto: "Abra a tela." },
      { tipo: "fim" },
    ]);
    await perguntar();
    expect(await screen.findByTestId("vix-abrir-tela")).toBeTruthy();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 100));
    });
    expect(screen.queryByTestId("vix-destaque")).toBeNull();
    vi.restoreAllMocks();
  });

  it("Esc apaga o anel", async () => {
    preparar([
      { tipo: "inicio", conversa_id: "c1" },
      { tipo: "tela", nome: "Credenciais de IA", abrir: "/app/ai/credentials", botao: "Adicionar credencial" },
      { tipo: "texto", texto: "Ali." },
      { tipo: "fim" },
    ]);
    const user = await perguntar();
    await screen.findByTestId("vix-destaque");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByTestId("vix-destaque")).toBeNull());
  });
});
