/**
 * AVISOS DISCRETOS DO PAINEL: canal fora do ar e regra que falhou aparecem como UMA
 * linha pequena no alto do painel. Não abrem o painel, não entram na conversa sozinhos
 * e a pessoa pode dispensar. Ao pedir ajuda, a pergunta sai como se ela tivesse digitado.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (texto: string) => texto }));
const navegacao = vi.hoisted(() => ({ empurrados: [] as string[] }));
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
const sse = (eventos: Record<string, unknown>[]) =>
  new Response(eventos.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""), {
    status: 200,
    headers: { "content-type": "text/event-stream; charset=utf-8" },
  });

let enviados: Record<string, unknown>[];

function comAvisos(avisos: unknown) {
  enviados = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith("/estado")) {
        return json({
          data: { ligado: true, mensagens_no_mes: 1, acoes_ligadas: false, primeira_vez: false, implantacao: null, avisos },
        });
      }
      if (String(url).endsWith("/conversas")) return json({ data: { conversas: [] } });
      if (String(url).endsWith("/resumo")) return json({ data: { ligado: false } });
      // Os cartões do HUD (leitura): não são mensagem ao Vix.
      if (String(url).endsWith("/painel")) return json({ data: { teste: null, saude: null, agentes: null, pedidos: null } });
      enviados.push(init?.body ? JSON.parse(String(init.body)) : {});
      return sse([{ tipo: "inicio", conversa_id: "c1" }, { tipo: "texto", texto: "Vamos ver." }, { tipo: "fim" }]);
    }),
  );
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

async function abrir() {
  const user = userEvent.setup();
  render(<><PainelDoVix /><PerguntarAoVix /></>);
  await user.click(await screen.findByTestId("menu-perguntar-ao-vix"));
  return user;
}

describe("avisos discretos do painel", () => {
  it("canal fora do ar: uma linha no alto, sem abrir o painel sozinho", async () => {
    comAvisos({ canais_fora: 1, regras_com_falha: 0 });
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(screen.getByTestId("menu-perguntar-ao-vix")).toBeTruthy());
    expect(screen.queryByTestId("vix-avisos")).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    expect(screen.getByTestId("vix-avisos").textContent).toContain("Um canal de atendimento está desconectado.");
  });

  it("no plural, diz quantos; canal e regra juntos viram uma linha só", async () => {
    comAvisos({ canais_fora: 2, regras_com_falha: 3 });
    await abrir();
    const texto = screen.getByTestId("vix-avisos").textContent ?? "";
    expect(texto).toContain("2 canais de atendimento estão desconectados.");
    expect(texto).toContain("3 regras de automação falharam nas últimas 24 horas.");
    expect(screen.getAllByTestId("vix-avisos")).toHaveLength(1);
  });

  it("tudo bem na conta (ou conta sem permissão): nenhuma linha", async () => {
    comAvisos({ canais_fora: 0, regras_com_falha: 0 });
    await abrir();
    expect(screen.queryByTestId("vix-avisos")).toBeNull();
  });

  it("sem o campo (viewer/agente): nenhuma linha", async () => {
    comAvisos(null);
    await abrir();
    expect(screen.queryByTestId("vix-avisos")).toBeNull();
  });

  it("“Ver com o Vix” pergunta sobre o problema, como se a pessoa tivesse digitado", async () => {
    comAvisos({ canais_fora: 1, regras_com_falha: 0 });
    const user = await abrir();
    await user.click(screen.getByRole("button", { name: "Ver com o Vix" }));
    await waitFor(() => expect(enviados.length).toBe(1));
    expect(enviados[0]?.texto).toBe("Meu canal de atendimento está desconectado. Me ajuda a resolver?");
    expect(enviados[0]?.origem_da_entrada).toBe("texto");
  });

  it("só regra falhou: a pergunta é sobre a regra", async () => {
    comAvisos({ canais_fora: 0, regras_com_falha: 1 });
    const user = await abrir();
    await user.click(screen.getByRole("button", { name: "Ver com o Vix" }));
    await waitFor(() => expect(enviados.length).toBe(1));
    expect(enviados[0]?.texto).toBe("Uma regra de automação falhou. O que aconteceu e como resolvo?");
  });

  it("dispensar esconde a linha e lembra na aba", async () => {
    comAvisos({ canais_fora: 1, regras_com_falha: 0 });
    const user = await abrir();
    await user.click(screen.getByRole("button", { name: "Dispensar o aviso" }));
    expect(screen.queryByTestId("vix-avisos")).toBeNull();
    // Uma chave da linha dispensada (a outra é a do balão do botão, que já apareceu uma vez nesta aba).
    expect(Object.keys(window.sessionStorage).filter((k) => k.startsWith("vix:avisos")).length).toBe(1);
  });
});

describe("o Vix com o painel fechado", () => {
  // Sem lançador flutuante desde 21/12/2026: o ponto âmbar e o "Resposta pronta"
  // moravam nele. O balão continua; a resposta pronta aparece ao abrir pelo menu.
  it("aviso da conta: um balão uma vez por aba, sem abrir o painel", async () => {
    comAvisos({ canais_fora: 1, regras_com_falha: 0 });
    const { unmount } = render(<><PainelDoVix /><PerguntarAoVix /></>);
    const balao = await screen.findByTestId("vix-balao-aviso");
    expect(balao.textContent).toMatch(/Um canal de atendimento está desconectado/);
    expect(screen.queryByTestId("vix-painel")).toBeNull();
    unmount();
    // mesma aba, outra tela: o balão não volta
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(screen.getByTestId("menu-perguntar-ao-vix")).toBeTruthy());
    expect(screen.queryByTestId("vix-balao-aviso")).toBeNull();
  });

  it("“Ver com o Vix” no balão abre o painel e pergunta sobre o problema", async () => {
    comAvisos({ canais_fora: 1, regras_com_falha: 0 });
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await screen.findByTestId("vix-balao-aviso");
    await user.click(screen.getByRole("button", { name: "Ver com o Vix" }));
    expect(screen.getByTestId("vix-painel")).toBeTruthy();
    await waitFor(() => expect(enviados.length).toBe(1));
    expect(enviados[0]?.texto).toBe("Meu canal de atendimento está desconectado. Me ajuda a resolver?");
  });

  it("a resposta que termina com o painel fechado está lá quando a pessoa reabre pelo menu", async () => {
    let soltar: () => void = () => undefined;
    const segura = new Promise<void>((ok) => (soltar = ok));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).endsWith("/estado")) return json({ data: { ligado: true, implantacao: null } });
        if (String(url).endsWith("/conversas")) return json({ data: { conversas: [] } });
        await segura; // a resposta só chega depois que a pessoa fechou o painel
        return sse([{ tipo: "inicio", conversa_id: "c1" }, { tipo: "texto", texto: "Pronto." }, { tipo: "fim" }]);
      }),
    );
    const user = await abrir();
    await user.type(screen.getByLabelText("Mensagem para o assistente"), "oi");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await user.click(screen.getByRole("button", { name: "Fechar o assistente" }));
    expect(screen.queryByTestId("vix-painel")).toBeNull();
    soltar();
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await waitFor(() => expect(screen.getByTestId("vix-resposta").textContent).toContain("Pronto."));
  });
});
