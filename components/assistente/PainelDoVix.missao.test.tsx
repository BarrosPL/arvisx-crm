/**
 * A MISSÃO E O FECHAMENTO (protótipo aprovado em 07/12/2026, cenas 2, 4 e 5):
 * o passo feito com o painel fechado faz o cartão engatar o próximo; o último
 * obrigatório abre o fechamento UMA vez, só para quem acompanhou a implantação.
 */
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (texto: string) => texto }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/connections",
  useRouter: () => ({ push() {}, replace() {}, refresh() {}, prefetch() {} }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...resto }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));

import { PainelDoVix } from "./PainelDoVix";
import { PerguntarAoVix } from "@/components/shell/PerguntarAoVix";

const json = (dados: unknown) =>
  new Response(JSON.stringify(dados), { status: 200, headers: { "content-type": "application/json" } });

type Situ = "feito" | "pendente";
let passos: { passo: string; situacao: Situ }[];
let conversasRecentes: { id: string; titulo: string; updated_at: string }[] = [];

function implantacao() {
  const obrig = passos.filter((p) => ["agente", "canal", "agente_publicado"].includes(p.passo));
  const feitos = obrig.filter((p) => p.situacao === "feito").length;
  const completa = feitos === obrig.length;
  return {
    completa,
    feitos,
    total: obrig.length,
    passos,
    equipe_pronta: "ativo",
    pronto: completa ? { agentes: ["Sofia", "Leo"], numero: "+55 67 99812-4410", contatos: 12, minutos: 14 } : null,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  conversasRecentes = [];
  window.localStorage.setItem("vix:boas-vindas:-", JSON.stringify({ dias: ["2000-01-01", "2000-01-02"] }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (String(url).endsWith("/estado")) {
        return json({
          data: {
            ligado: true,
            mensagens_no_mes: 0,
            acoes_ligadas: false,
            primeira_vez: false,
            implantacao: implantacao(),
            empresa: { nome: "Clínica Vitalis", o_que_faz: "estética" },
          },
        });
      }
      if (String(url).endsWith("/conversas")) return json({ data: { conversas: conversasRecentes } });
      if (String(url).includes("/conversas/")) {
        return json({ data: { conversa: { id: "c-velha" }, mensagens: [{ id: "m1", autor: "usuario", corpo: "Travei no passo" }], cartoes: [] } });
      }
      return json({ data: { conversas: [] } });
    }),
  );
});

describe("missão", () => {
  it("o WhatsApp conecta com o painel fechado: o cartão comemora e oferece o próximo passo", async () => {
    passos = [
      { passo: "agente", situacao: "feito" },
      { passo: "canal", situacao: "pendente" },
      { passo: "agente_publicado", situacao: "pendente" },
      { passo: "equipe", situacao: "pendente" },
    ];
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(await screen.findByTestId("menu-perguntar-ao-vix"));
    await user.click(screen.getByRole("button", { name: /Me leva até lá/ }));
    expect(screen.getByTestId("vix-cartao-guia").getAttribute("data-passo")).toBe("canal");

    passos[1] = { passo: "canal", situacao: "feito" };
    await act(async () => {
      vi.advanceTimersByTime(8100);
    });
    vi.useRealTimers();
    await waitFor(() => expect(screen.getByTestId("vix-cartao-guia").getAttribute("data-passo")).toBe("agente_publicado"));
    expect(screen.getByTestId("vix-cartao-guia").textContent).toMatch(/Boa! Agora: publicar o agente/);
    expect(screen.getByTestId("vix-faixa-feito").textContent).toMatch(/Implantação 2 de 3/);
  });
});

describe("fechamento", () => {
  it("quem acompanhou a implantação vê o pronto uma vez, com os nomes reais", async () => {
    window.localStorage.setItem("vix:implantacao-vista:-", "1");
    passos = [
      { passo: "agente", situacao: "feito" },
      { passo: "canal", situacao: "feito" },
      { passo: "agente_publicado", situacao: "feito" },
      { passo: "equipe", situacao: "pendente" },
    ];
    const { unmount } = render(<><PainelDoVix /><PerguntarAoVix /></>);
    const pronto = await screen.findByTestId("vix-pronto");
    expect(pronto.textContent).toMatch(/A Clínica Vitalis está atendendo com IA/);
    expect(pronto.textContent).toMatch(/Sofia, Leo/);
    expect(pronto.textContent).toMatch(/\+55 67 99812-4410/);
    expect(within(pronto).getByRole("button", { name: /Convidar a equipe/ })).toBeTruthy();
    unmount();

    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("vix-pronto")).toBeNull();
    expect(screen.queryByTestId("vix-painel")).toBeNull();
  });

  it("com uma conversa de minutos atrás, o fechamento aparece no lugar dela (não é retomada)", async () => {
    window.localStorage.setItem("vix:implantacao-vista:-", "1");
    conversasRecentes = [{ id: "c-velha", titulo: "Travei", updated_at: new Date().toISOString() }];
    passos = [
      { passo: "agente", situacao: "feito" },
      { passo: "canal", situacao: "feito" },
      { passo: "agente_publicado", situacao: "feito" },
    ];
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    expect(await screen.findByTestId("vix-pronto")).toBeTruthy();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId("vix-pergunta")).toBeNull();
    expect(screen.getByTestId("vix-pronto")).toBeTruthy();
  });

  it("conta montada antes do Vix (nunca vista incompleta): nenhum fechamento", async () => {
    passos = [
      { passo: "agente", situacao: "feito" },
      { passo: "canal", situacao: "feito" },
      { passo: "agente_publicado", situacao: "feito" },
    ];
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("vix-pronto")).toBeNull();
  });
});
