/**
 * AS ETIQUETAS AO LADO DO NOME (decisão de 21/12/2026): o contrato do
 * cabeçalho. O jsdom não mede layout (scrollWidth = 0), então o recolher em
 * "+N" por falta de espaço é prova de browser; aqui fica o que é estrutura:
 * quais chips aparecem, de que caixa, e para onde vai cada gesto.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const patch = vi.fn(async () => ({ data: {} }));
vi.mock("@/lib/api/client", () => ({
  apiClient: {
    patch: (...a: unknown[]) => patch(...(a as [])),
    get: vi.fn(async (url: string) =>
      url.startsWith("/api/v1/conversation-tags") ? { data: ["urgente", "orçamento"] } : { data: ["vip", "cozinha"] },
    ),
  },
}));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));

import { EtiquetasNoCabecalho, chipsVisiveis } from "./EtiquetasNoCabecalho";

afterEach(() => {
  cleanup();
  patch.mockClear();
});

function Montar(props: { contato?: string[]; conversa?: string[]; contactId?: string | null }) {
  const linha = useRef<HTMLSpanElement | null>(null);
  const nome = useRef<HTMLHeadingElement | null>(null);
  return (
    <span ref={linha}>
      <h2 ref={nome}>Mariana</h2>
      <EtiquetasNoCabecalho
        conversationId="conv-1"
        orgId="org-1"
        contactId={props.contactId === undefined ? "ct-1" : props.contactId}
        tagsDoContato={props.contato ?? []}
        tagsDaConversa={props.conversa ?? []}
        primeiroNome="Mariana"
        linhaRef={linha}
        nomeRef={nome}
      />
    </span>
  );
}

function montar(props: Parameters<typeof Montar>[0]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <Montar {...props} />
    </QueryClientProvider>,
  );
}

describe("chipsVisiveis — alterna contato e conversa", () => {
  it("com 3 vagas, nenhuma das duas caixas some", () => {
    expect(chipsVisiveis(["a", "b", "c"], ["x", "y"], 3)).toEqual([
      ["a", "contato"],
      ["b", "contato"],
      ["x", "conversa"],
    ]);
  });
  it("sem etiqueta do contato, só as da conversa", () => {
    expect(chipsVisiveis([], ["x", "y"], 3)).toEqual([
      ["x", "conversa"],
      ["y", "conversa"],
    ]);
  });
  it("zero vagas, zero chips", () => {
    expect(chipsVisiveis(["a"], ["x"], 0)).toEqual([]);
  });
});

describe("EtiquetasNoCabecalho", () => {
  it("chip do contato é cheio; o da conversa, tracejado; o resto vira +N", () => {
    montar({ contato: ["vip", "cozinha", "indicação"], conversa: ["urgente", "sábado"] });
    const grupo = screen.getByTestId("etiquetas-no-cabecalho");
    const doContato = within(grupo).getByText("vip").closest("[data-caixa]") as HTMLElement;
    const daConversa = within(grupo).getByText("urgente").closest("[data-caixa]") as HTMLElement;
    expect(doContato.dataset.caixa).toBe("contato");
    expect(doContato.className).not.toContain("border-dashed");
    expect(daConversa.dataset.caixa).toBe("conversa");
    expect(daConversa.className).toContain("border-dashed");
    // 5 etiquetas, 3 à vista: o "+2" abre a lista inteira.
    expect(screen.getByTestId("etiquetas-mais").textContent).toBe("+2");
    expect(screen.getByTestId("etiquetas-adicionar")).toBeTruthy();
  });

  it("tirar pelo x do chip grava a caixa certa (contato)", async () => {
    montar({ contato: ["vip", "cozinha"], conversa: [] });
    fireEvent.click(screen.getByRole("button", { name: "Tirar etiqueta vip" }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/api/v1/contacts/ct-1", { tags: ["cozinha"] }));
  });

  it("tirar uma da conversa vai para a conversa, não para o contato", async () => {
    montar({ contato: ["vip"], conversa: ["urgente"] });
    fireEvent.click(screen.getByRole("button", { name: "Tirar etiqueta urgente" }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/api/v1/conversations/conv-1", { tags: [] }));
  });

  it('o "+" abre a busca com "Contato" / "Só esta conversa" e cria na caixa escolhida', async () => {
    montar({ contato: [], conversa: [] });
    fireEvent.click(screen.getByTestId("etiquetas-adicionar"));
    const pop = await screen.findByTestId("etiquetas-popover");
    expect(within(pop).getByRole("button", { name: "Contato" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(within(pop).getByRole("button", { name: "Só esta conversa" }));
    const campo = within(pop).getByTestId("etiquetas-busca");
    fireEvent.change(campo, { target: { value: "Retorno" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/api/v1/conversations/conv-1", { tags: ["retorno"] }));
  });

  it("em grupo (sem contato) só existe a caixa da conversa", async () => {
    montar({ contactId: null, contato: ["vip"], conversa: ["urgente"] });
    expect(screen.queryByText("vip")).toBeNull();
    fireEvent.click(screen.getByTestId("etiquetas-adicionar"));
    const pop = await screen.findByTestId("etiquetas-popover");
    expect(within(pop).queryByRole("button", { name: "Contato" })).toBeNull();
  });
});
