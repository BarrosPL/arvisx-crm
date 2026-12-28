/**
 * A TRAVA DE AFIRMAÇÃO, do lado do painel: o servidor manda `correcao` quando a
 * fala afirmava uma ação sem cartão executado, e o painel troca o texto que já
 * tinha mostrado da última fala do Vix pelo corrigido.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (texto: string) => texto }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/inbox",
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
const sse = (eventos: Record<string, unknown>[]) =>
  new Response(eventos.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""), {
    status: 200,
    headers: { "content-type": "text/event-stream; charset=utf-8" },
  });

function comResposta(eventos: Record<string, unknown>[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (String(url).endsWith("/estado")) {
        return json({ data: { ligado: true, mensagens_no_mes: 1, acoes_ligadas: true, primeira_vez: false, implantacao: null, avisos: null } });
      }
      if (String(url).endsWith("/conversas")) return json({ data: { conversas: [] } });
      if (String(url).endsWith("/resumo")) return json({ data: { ligado: false } });
      if (String(url).endsWith("/painel")) return json({ data: { teste: null, saude: null, agentes: null, pedidos: null } });
      return sse(eventos);
    }),
  );
}

async function perguntar(texto: string) {
  window.localStorage.clear();
  window.sessionStorage.clear();
  const user = userEvent.setup();
  render(<><PainelDoVix /><PerguntarAoVix /></>);
  await user.click(await screen.findByTestId("menu-perguntar-ao-vix"));
  await user.type(screen.getByLabelText("Mensagem para o assistente"), texto);
  await user.click(screen.getByRole("button", { name: "Enviar" }));
}

describe("evento correcao do Vix", () => {
  it("troca o texto da última fala pelo corrigido", async () => {
    const corrigido = "Ainda não fiz essa mudança: ela só acontece quando você confirmar o cartão acima.";
    comResposta([
      { tipo: "inicio", conversa_id: "c1" },
      { tipo: "texto", texto: "Montei o funil." },
      { tipo: "correcao", texto: corrigido },
      { tipo: "fim" },
    ]);
    await perguntar("monta o funil");
    await waitFor(() => expect(screen.getAllByTestId("vix-resposta").at(-1)?.textContent).toContain(corrigido));
    expect(screen.getAllByTestId("vix-resposta").at(-1)?.textContent).not.toContain("Montei o funil.");
  });

  it("sem correcao, o texto fica como chegou", async () => {
    comResposta([{ tipo: "inicio", conversa_id: "c1" }, { tipo: "texto", texto: "Vamos ver." }, { tipo: "fim" }]);
    await perguntar("oi");
    await waitFor(() => expect(screen.getAllByTestId("vix-resposta").at(-1)?.textContent).toContain("Vamos ver."));
  });
});
