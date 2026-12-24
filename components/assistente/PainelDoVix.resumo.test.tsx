/**
 * O RESUMO DO DIA (protótipo aprovado em 07/12/2026, cenas 6 e 7): o balão
 * aparece na primeira entrada do dia, só depois da implantação; "Ver o resumo"
 * abre o panorama; "Mais tarde" adia para a próxima entrada; dá para desligar.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const navegacao = vi.hoisted(() => ({ empurrados: [] as string[] }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (texto: string) => texto }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/inbox",
  useRouter: () => ({ push: (h: string) => void navegacao.empurrados.push(h), replace() {}, refresh() {}, prefetch() {} }),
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

const RESUMO = {
  ligado: true,
  papel: "dono",
  dia: "2026-12-07",
  numeros: [
    { chave: "fila", valor: 6, apoio: { tipo: "minutos", valor: 42 }, alerta: true, href: "/app/inbox?filter=unassigned" },
    { chave: "parados", valor: 3, apoio: { tipo: "centavos", valor: 457000, moeda: "BRL" }, alerta: true, href: "/app/kanban" },
    { chave: "fechado_semana", valor: 1240000, moeda: "BRL", apoio: { tipo: "percentual", valor: 18 }, alerta: false, href: "/app/kanban" },
    { chave: "tarefas_atrasadas", valor: 0, alerta: false, href: "/app/tasks" },
  ],
  foco: { tipo: "negocio_parado", titulo: "Carla Souza", etapa: "Proposta", dias: 9, centavos: 89000, moeda: "BRL", href: "/app/leads/l1" },
};

let implantacao: unknown;
let pedidosDoResumo = 0;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.localStorage.setItem("vix:boas-vindas:-", JSON.stringify({ dias: ["2000-01-01", "2000-01-02"] }));
  navegacao.empurrados.splice(0);
  pedidosDoResumo = 0;
  implantacao = { completa: true, feitos: 3, total: 3, passos: [] };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (String(url).endsWith("/estado")) {
        return json({ data: { ligado: true, mensagens_no_mes: 0, acoes_ligadas: false, primeira_vez: false, implantacao } });
      }
      if (String(url).endsWith("/resumo")) {
        pedidosDoResumo++;
        return json({ data: RESUMO });
      }
      return json({ data: { conversas: [] } });
    }),
  );
});

describe("balão da manhã", () => {
  it("mostra 3 números e “Ver o resumo” abre o panorama com por onde começar", async () => {
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    const balao = await screen.findByTestId("vix-balao-resumo");
    const numeros = within(balao).getAllByRole("listitem").map((li) => li.textContent);
    expect(numeros).toEqual(["6esperando resposta", "3negócios parados há mais de 7 dias", expect.stringMatching(/12\.400,00fechado na semana/)]);
    await user.click(within(balao).getByRole("button", { name: "Ver o resumo" }));

    const painel = screen.getByTestId("vix-resumo");
    expect(painel.getAttribute("data-papel")).toBe("dono");
    expect(within(painel).getByTestId("vix-resumo-foco").textContent).toMatch(/Carla Souza está em Proposta há 9 dias/);
    expect(painel.textContent).toMatch(/a mais antiga: 42 min/);
    expect(painel.textContent).toMatch(/\+18% sobre a semana passada/);
    expect(window.localStorage.getItem("vix:resumo-visto:-")).toBe("2026-12-07");

    await user.click(within(painel).getByRole("button", { name: /Abrir o negócio/ }));
    expect(navegacao.empurrados).toEqual(["/app/leads/l1"]);
    expect(screen.queryByTestId("vix-painel")).toBeNull();
  });

  it("já visto hoje: sem balão, mas o resumo segue no cabeçalho do painel", async () => {
    window.localStorage.setItem("vix:resumo-visto:-", "2026-12-07");
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(pedidosDoResumo).toBe(1));
    expect(screen.queryByTestId("vix-balao-resumo")).toBeNull();
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await user.click(screen.getByTestId("vix-abrir-resumo"));
    expect(screen.getByTestId("vix-resumo")).toBeTruthy();
  });

  it("“Mais tarde” some nesta aba sem marcar como visto", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(within(await screen.findByTestId("vix-balao-resumo")).getByRole("button", { name: "Mais tarde" }));
    expect(screen.queryByTestId("vix-balao-resumo")).toBeNull();
    expect(window.localStorage.getItem("vix:resumo-visto:-")).toBeNull();
    unmount();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(pedidosDoResumo).toBe(2));
    expect(screen.queryByTestId("vix-balao-resumo")).toBeNull();
  });

  it("desligado no painel: o balão não volta", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(within(await screen.findByTestId("vix-balao-resumo")).getByRole("button", { name: "Ver o resumo" }));
    await user.click(screen.getByTestId("vix-resumo-alternar"));
    expect(window.localStorage.getItem("vix:resumo-desligado:-")).toBe("1");
    unmount();
    window.localStorage.removeItem("vix:resumo-visto:-");
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(pedidosDoResumo).toBe(2));
    expect(screen.queryByTestId("vix-balao-resumo")).toBeNull();
  });

  it("implantação em curso: nem pede o resumo", async () => {
    implantacao = { completa: false, feitos: 1, total: 3, passos: [{ passo: "canal", situacao: "pendente" }] };
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await new Promise((r) => setTimeout(r, 40));
    expect(pedidosDoResumo).toBe(0);
  });
});
