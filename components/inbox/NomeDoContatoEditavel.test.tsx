import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NomeDoContatoEditavel } from "./NomeDoContatoEditavel";

/**
 * A edição do nome no painel do inbox (21/12/2026).
 *
 * ─── SABOTAGEM ─────────────────────────────────────────────────────────────
 * - Começar o campo com o rótulo em vez de `name`: "começa com o nome cru" cai.
 * - Gravar no blur: "sair do campo com mudança não grava" cai.
 * - Tirar a recusa do vazio: o PATCH aparece no caso "só espaços".
 * - Esquecer `sincronizar_negocios`: o corpo do PATCH não bate.
 */

const h = vi.hoisted(() => ({ patch: vi.fn(), success: vi.fn() }));

vi.mock("@/lib/api/client", () => ({
  apiClient: { patch: (...a: unknown[]) => h.patch(...a), get: vi.fn(), post: vi.fn() },
}));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: h.success, error: vi.fn() } }));

const CONTATO = "c0000000-0000-4000-8000-000000000001";

function montar(props: Partial<Parameters<typeof NomeDoContatoEditavel>[0]> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onSalvo = vi.fn();
  render(
    <QueryClientProvider client={qc}>
      <NomeDoContatoEditavel
        contactId={CONTATO}
        nome="Maria"
        rotulo="Maria"
        podeEditar
        onSalvo={onSalvo}
        {...props}
      />
    </QueryClientProvider>,
  );
  return { onSalvo, qc };
}

beforeEach(() => {
  h.patch.mockReset();
  h.patch.mockResolvedValue({ data: { id: CONTATO, name: "Maria Souza" } });
  h.success.mockReset();
});

describe("NomeDoContatoEditavel", () => {
  it("clicar no nome abre o campo com o nome cru; Enter grava aparado, pede a sincronia do funil e avisa", async () => {
    const { onSalvo } = montar();
    await userEvent.click(screen.getByTestId("inbox-nome-editar"));
    const campo = screen.getByTestId("inbox-nome-input") as HTMLInputElement;
    expect(campo.value).toBe("Maria");
    expect(campo.maxLength).toBe(200);
    expect(document.activeElement).toBe(campo);

    await userEvent.clear(campo);
    await userEvent.type(campo, "  Maria Souza  {Enter}");

    await waitFor(() => expect(h.patch).toHaveBeenCalledTimes(1));
    expect(h.patch).toHaveBeenCalledWith(`/api/v1/contacts/${CONTATO}`, {
      name: "Maria Souza",
      sincronizar_negocios: true,
    });
    await waitFor(() => expect(h.success).toHaveBeenCalledWith("Nome atualizado."));
    expect(onSalvo).toHaveBeenCalled();
    expect(screen.queryByTestId("inbox-nome-input")).toBeNull();
  });

  it("o botão salvar também grava", async () => {
    montar();
    await userEvent.click(screen.getByTestId("inbox-nome-editar"));
    await userEvent.type(screen.getByTestId("inbox-nome-input"), " Souza");
    await userEvent.click(screen.getByTestId("inbox-nome-salvar"));
    await waitFor(() => expect(h.patch).toHaveBeenCalledTimes(1));
  });

  it("sem nome cadastrado, o campo começa vazio e o rótulo vira placeholder", async () => {
    montar({ nome: null, rotulo: "+55 11 99999-8888" });
    await userEvent.click(screen.getByTestId("inbox-nome-editar"));
    const campo = screen.getByTestId("inbox-nome-input") as HTMLInputElement;
    expect(campo.value).toBe("");
    expect(campo.placeholder).toBe("+55 11 99999-8888");
  });

  it("Esc cancela sem gravar", async () => {
    montar();
    await userEvent.click(screen.getByTestId("inbox-nome-editar"));
    await userEvent.type(screen.getByTestId("inbox-nome-input"), "xyz{Escape}");
    expect(screen.queryByTestId("inbox-nome-input")).toBeNull();
    expect(h.patch).not.toHaveBeenCalled();
    expect(screen.getByText("Maria")).toBeInTheDocument();
  });

  it("vazio (só espaços) não grava e mostra a recusa", async () => {
    montar();
    await userEvent.click(screen.getByTestId("inbox-nome-editar"));
    const campo = screen.getByTestId("inbox-nome-input");
    await userEvent.clear(campo);
    await userEvent.type(campo, "   {Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("Informe o nome.");
    expect(h.patch).not.toHaveBeenCalled();
  });

  it("sair do campo sem mudar fecha; com mudança, o texto fica e nada é gravado", async () => {
    montar();
    await userEvent.click(screen.getByTestId("inbox-nome-editar"));
    await userEvent.tab();
    expect(screen.queryByTestId("inbox-nome-input")).toBeNull();

    await userEvent.click(screen.getByTestId("inbox-nome-editar"));
    await userEvent.type(screen.getByTestId("inbox-nome-input"), " Souza");
    (screen.getByTestId("inbox-nome-input") as HTMLInputElement).blur();
    expect((screen.getByTestId("inbox-nome-input") as HTMLInputElement).value).toBe("Maria Souza");
    expect(h.patch).not.toHaveBeenCalled();
  });

  it("sem permissão: só o texto, sem lápis nem botão", () => {
    montar({ podeEditar: false });
    expect(screen.getByText("Maria")).toBeInTheDocument();
    expect(screen.queryByTestId("inbox-nome-lapis")).toBeNull();
    expect(screen.queryByTestId("inbox-nome-editar")).toBeNull();
  });

  it("como título, o nome acessível do heading é o nome da pessoa", () => {
    montar({ elemento: "h2" });
    expect(screen.getByRole("heading", { level: 2, name: "Maria" })).toBeInTheDocument();
  });
});
