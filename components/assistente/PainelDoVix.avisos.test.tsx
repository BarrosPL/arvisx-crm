/**
 * AVISOS DISCRETOS DO PAINEL: canal fora do ar e regra que falhou aparecem como UMA
 * linha pequena no alto do painel. Não abrem o painel, não entram na conversa sozinhos
 * e a pessoa pode dispensar. Ao pedir ajuda, a pergunta sai como se ela tivesse digitado.
 */
import { render, screen, waitFor } from "@testing-library/react";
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

import { PainelDoVix } from "./PainelDoVix";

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
  render(<PainelDoVix />);
  await user.click(await screen.findByTestId("vix-botao"));
  return user;
}

describe("avisos discretos do painel", () => {
  it("canal fora do ar: uma linha no alto, sem abrir o painel sozinho", async () => {
    comAvisos({ canais_fora: 1, regras_com_falha: 0 });
    render(<PainelDoVix />);
    await waitFor(() => expect(screen.getByTestId("vix-botao")).toBeTruthy());
    expect(screen.queryByTestId("vix-avisos")).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByTestId("vix-botao"));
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
    expect(window.sessionStorage.length).toBe(1);
  });
});
