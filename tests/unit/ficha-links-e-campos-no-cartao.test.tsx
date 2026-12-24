/**
 * OS CARTÕES "LINKS" E "CAMPOS PERSONALIZADOS" DA FICHA (fidelidade, 22/12/2026).
 *
 * Decisões do dono: o cartão Links mostra só os tipos que têm valor, com a
 * linha "Adicionar link" que abre um modal com os 9 tipos (nada some); os
 * Campos personalizados se editam no próprio cartão, com a MESMA gravação do
 * "Editar contato".
 *
 * O que este arquivo protege, nos dois cartões: salvar RELÊ a ficha e toca só
 * o que a pessoa mudou — o diagnóstico, os outros links e os outros campos
 * gravados por outro caminho voltam como estão no servidor.
 *
 * ─── SABOTAGEM ──────────────────────────────────────────────────────────────
 * - Gravar a partir do contato da tela em vez do relido: o caso "relê" cai.
 * - Voltar a mostrar os 9 campos de link: o caso "só os com valor" cai.
 * - Tirar o portão do padrão: o caso "padrão recusa" cai.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CamposDaFicha } from "@/app/app/contacts/[id]/CamposDaFicha";
import { LinksDaFicha } from "@/app/app/contacts/[id]/LinksDaFicha";
import type { CustomFieldDef } from "@/lib/schemas/settings";
import type { Contact } from "@/lib/types/contacts";

const deps = vi.hoisted(() => ({ get: vi.fn(), mutateAsync: vi.fn() }));

vi.mock("@/hooks/auth/AuthProvider", () => ({
  useActiveOrg: () => ({ orgId: "org-1", role: "agent", currency: "BRL" }),
  useAuth: () => ({ activeOrg: { orgId: "org-1", role: "agent", currency: "BRL" } }),
}));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/api/client", () => ({ apiClient: { get: deps.get } }));
vi.mock("@/hooks/contacts/useUpdateContact", () => ({
  useUpdateContact: () => ({ mutateAsync: deps.mutateAsync, isPending: false }),
}));

const NA_TELA = {
  id: "c-1",
  name: "Joana",
  custom_fields: { link_instagram: "https://instagram.com/joana", cor: "azul" },
} as unknown as Contact;

/** O que o servidor tem AGORA: outro caminho gravou o diagnóstico e o site. */
const NO_SERVIDOR = {
  ...NA_TELA,
  custom_fields: {
    link_instagram: "https://instagram.com/joana",
    link_site: "https://joana.exemplo.com",
    diag_resumo: "Gravado por outro caminho",
    cor: "azul",
  },
} as unknown as Contact;

beforeEach(() => {
  vi.clearAllMocks();
  deps.get.mockResolvedValue({ data: NO_SERVIDOR });
  deps.mutateAsync.mockResolvedValue({});
});

describe("cartão Links", () => {
  it("só os tipos com valor aparecem como campo", () => {
    render(<LinksDaFicha contato={NA_TELA} podeEditar />);
    const cartao = screen.getByTestId("links-da-ficha");
    expect(within(cartao).getByLabelText("Instagram")).toBeInTheDocument();
    expect(within(cartao).queryByLabelText("Site")).toBeNull();
    expect(within(cartao).queryByLabelText("TikTok")).toBeNull();
  });

  it("Adicionar link: o modal tem os 9 tipos, relê a ficha e grava só o novo", async () => {
    render(<LinksDaFicha contato={NA_TELA} podeEditar />);
    fireEvent.click(screen.getByTestId("ficha-adicionar-link"));
    const modal = screen.getByRole("dialog");
    const tipo = within(modal).getByLabelText("Tipo") as HTMLSelectElement;
    expect(tipo.options).toHaveLength(9);
    fireEvent.change(tipo, { target: { value: "tiktok" } });
    fireEvent.change(within(modal).getByLabelText("Endereço"), {
      target: { value: "https://tiktok.com/@joana" },
    });
    fireEvent.click(within(modal).getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(deps.mutateAsync).toHaveBeenCalledTimes(1));
    expect(deps.get).toHaveBeenCalledWith("/api/v1/contacts/c-1");
    const enviado = deps.mutateAsync.mock.calls[0]![0].custom_fields as Record<string, unknown>;
    expect(enviado.link_tiktok).toBe("https://tiktok.com/@joana");
    // O que outro caminho gravou volta como está no servidor.
    expect(enviado.link_site).toBe("https://joana.exemplo.com");
    expect(enviado.diag_resumo).toBe("Gravado por outro caminho");
    expect(enviado.link_instagram).toBe("https://instagram.com/joana");
  });

  it("endereço inválido no modal: não grava e diz por quê", () => {
    render(<LinksDaFicha contato={NA_TELA} podeEditar />);
    fireEvent.click(screen.getByTestId("ficha-adicionar-link"));
    const modal = screen.getByRole("dialog");
    fireEvent.change(within(modal).getByLabelText("Endereço"), { target: { value: "joana" } });
    fireEvent.click(within(modal).getByRole("button", { name: "Salvar" }));
    expect(within(modal).getByRole("alert")).toHaveTextContent("Endereço inválido.");
    expect(deps.mutateAsync).not.toHaveBeenCalled();
  });

  it("quem só lê não vê campo nem Adicionar link", () => {
    render(<LinksDaFicha contato={NA_TELA} podeEditar={false} />);
    expect(screen.queryByTestId("ficha-adicionar-link")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

const CAMPOS = [
  { key: "cor", label: "Cor preferida", type: "text", escopo: "contato" },
  {
    key: "codigo",
    label: "Código",
    type: "text",
    escopo: "contato",
    padrao: "^[0-9]+$",
    mensagem_padrao: "Só números.",
  },
] as unknown as CustomFieldDef[];

describe("cartão Campos personalizados", () => {
  it("edita no cartão, relê a ficha e grava só a chave mudada", async () => {
    render(
      <CamposDaFicha contato={NA_TELA} campos={CAMPOS} moeda="BRL" podeEditar nomeDoFunilParaCriar={null} />,
    );
    const cartao = screen.getByTestId("campos-personalizados");
    expect(within(cartao).queryByRole("button", { name: "Salvar" })).toBeNull();
    fireEvent.change(within(cartao).getByLabelText(/Cor preferida/), { target: { value: "verde" } });
    fireEvent.click(within(cartao).getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(deps.mutateAsync).toHaveBeenCalledTimes(1));
    const enviado = deps.mutateAsync.mock.calls[0]![0].custom_fields as Record<string, unknown>;
    expect(enviado.cor).toBe("verde");
    expect(enviado.diag_resumo).toBe("Gravado por outro caminho");
    expect(enviado.link_site).toBe("https://joana.exemplo.com");
  });

  it("o padrão do campo recusa antes de gravar, com a frase do campo", () => {
    render(
      <CamposDaFicha contato={NA_TELA} campos={CAMPOS} moeda="BRL" podeEditar nomeDoFunilParaCriar={null} />,
    );
    const cartao = screen.getByTestId("campos-personalizados");
    fireEvent.change(within(cartao).getByLabelText(/Código/), { target: { value: "abc" } });
    fireEvent.click(within(cartao).getByRole("button", { name: "Salvar" }));
    expect(within(cartao).getAllByText("Só números.").length).toBeGreaterThan(0);
    expect(deps.mutateAsync).not.toHaveBeenCalled();
  });

  it("quem só lê vê a leitura, sem campo", () => {
    render(
      <CamposDaFicha
        contato={NA_TELA}
        campos={CAMPOS}
        moeda="BRL"
        podeEditar={false}
        nomeDoFunilParaCriar={null}
      />,
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("azul")).toBeInTheDocument();
  });
});
