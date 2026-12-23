/**
 * A aba de Planos de /admin/cobranca (spec da cobrança §9): criar, editar,
 * arquivar e marcar o plano do cadastro, pelas rotas das Tasks 23 e 24. O
 * formulário recusa antes da rota o que o banco recusaria (preço < R$ 5).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ post: vi.fn(), patch: vi.fn(), refresh: vi.fn(), erro: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: h.erro } }));
vi.mock("@/lib/api/client", () => ({ apiClient: { post: h.post, patch: h.patch } }));

import { PlanosDaInstalacao, type PlanoDaTela } from "@/app/admin/(protected)/cobranca/_planos";

const PLANO: PlanoDaTela = {
  id: "cccccccc-0000-4000-8000-000000000001", nome: "Básico", preco_cents: 4990, moeda: "BRL", intervalo: "mes", trial_dias: 14,
  max_assentos: 3, max_canais: null, teto_ia_usd_cents: null, franquia_conversas_ia: null, padrao_no_cadastro: false, oferecido_ao_cliente: true, interface_settings: { preset: "completa" },
  descricao_curta: null, para_quem: null, destaques: null, limites: null, como_funciona: null, inclui_agentes_arvisx: false, fora_do_managed_payments: false, arquivado_em: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  h.post.mockResolvedValue({ data: PLANO });
  h.patch.mockResolvedValue({ data: PLANO });
});
afterEach(cleanup);

async function preencher(u: ReturnType<typeof userEvent.setup>, preco: string) {
  await u.type(screen.getByLabelText("Nome do plano"), "Pro");
  await u.type(screen.getByLabelText("Preço (R$)"), preco);
  await u.clear(screen.getByLabelText("Dias de teste grátis"));
  await u.type(screen.getByLabelText("Dias de teste grátis"), "7");
  await u.type(screen.getByLabelText("Máximo de pessoas"), "5");
}

describe("Planos da instalação", () => {
  it("criar manda centavos e limites vazios como nulos, e recarrega a tela", async () => {
    const u = userEvent.setup();
    render(<PlanosDaInstalacao planos={[]} />);
    await preencher(u, "99,90");
    await u.click(screen.getByRole("button", { name: "Salvar plano" }));
    await waitFor(() => expect(h.post).toHaveBeenCalledTimes(1));
    expect(h.post).toHaveBeenCalledWith("/api/v1/admin/cobranca/planos", {
      nome: "Pro", preco_cents: 9990, moeda: "BRL", intervalo: "mes", trial_dias: 7,
      max_assentos: 5, max_canais: null,
      // IA do plano (migration 9825): vazios vão nulos — sem franquia e sem teto.
      franquia_conversas_ia: null, teto_ia_usd_cents: null,
      // Telas do plano (migration 9802): sem mexer no editor, a completa.
      interface_settings: { preset: "completa" },
      // Textos do plano (migration 9803): vazios vão nulos, nenhum texto inventado.
      descricao_curta: null, para_quem: null, destaques: null, limites: null, como_funciona: null, inclui_agentes_arvisx: false,
      // Migration 9807: o plano nasce dentro do Managed Payments.
      fora_do_managed_payments: false,
    });
    expect(h.refresh).toHaveBeenCalled();
  });

  it("⭐ IA do plano: franquia e teto (em dólar) vão no corpo, em centavos; a lista mostra os dois", async () => {
    const u = userEvent.setup();
    render(<PlanosDaInstalacao planos={[]} />);
    await preencher(u, "199,90");
    await u.selectOptions(screen.getByLabelText("Intervalo de cobrança"), "ano");
    await u.type(screen.getByLabelText("Conversas com IA por mês (franquia)"), "800");
    await u.type(screen.getByLabelText("Teto de gasto de IA por ciclo (US$)"), "32,50");
    // Com teto preenchido, o aviso âmbar some.
    expect(screen.queryByText(/a IA incluída neste plano fica bloqueada/)).toBeNull();
    await u.click(screen.getByRole("button", { name: "Salvar plano" }));
    await waitFor(() => expect(h.post).toHaveBeenCalledTimes(1));
    expect(h.post.mock.calls[0]![1]).toMatchObject({ intervalo: "ano", franquia_conversas_ia: 800, teto_ia_usd_cents: 3250 });
  });

  it("⭐ teto vazio = sem teto: o aviso âmbar diz que a IA do plano fica bloqueada, e o corpo manda null", async () => {
    const u = userEvent.setup();
    render(<PlanosDaInstalacao planos={[]} />);
    expect(screen.getByText(/Sem teto de gasto, a IA incluída neste plano fica bloqueada/)).toBeTruthy();
    await preencher(u, "99,90");
    await u.type(screen.getByLabelText("Conversas com IA por mês (franquia)"), "300");
    await u.click(screen.getByRole("button", { name: "Salvar plano" }));
    await waitFor(() => expect(h.post).toHaveBeenCalledTimes(1));
    expect(h.post.mock.calls[0]![1]).toMatchObject({ franquia_conversas_ia: 300, teto_ia_usd_cents: null });
  });

  it("teto de IA abaixo de US$ 1 ou franquia 0 não chegam à rota", async () => {
    const u = userEvent.setup();
    render(<PlanosDaInstalacao planos={[]} />);
    await preencher(u, "99,90");
    await u.type(screen.getByLabelText("Teto de gasto de IA por ciclo (US$)"), "0,99");
    await u.click(screen.getByRole("button", { name: "Salvar plano" }));
    expect(h.post).not.toHaveBeenCalled();
    expect(h.erro).toHaveBeenCalledWith(expect.stringMatching(/teto de IA a partir de US\$ 1,00/));
    await u.clear(screen.getByLabelText("Teto de gasto de IA por ciclo (US$)"));
    await u.type(screen.getByLabelText("Teto de gasto de IA por ciclo (US$)"), "12");
    await u.type(screen.getByLabelText("Conversas com IA por mês (franquia)"), "0");
    await u.click(screen.getByRole("button", { name: "Salvar plano" }));
    expect(h.post).not.toHaveBeenCalled();
  });

  it("⭐ editar traz teto e franquia gravados e os devolve no PATCH; a lista escreve \"IA: US$ x · N conversas\"", async () => {
    const u = userEvent.setup();
    render(<PlanosDaInstalacao planos={[{ ...PLANO, teto_ia_usd_cents: 1200, franquia_conversas_ia: 300 }]} />);
    expect(screen.getByText(/IA:\s*US\$\s?12[.,]00 · 300 conversas/)).toBeTruthy();
    await u.click(screen.getByRole("button", { name: "Editar" }));
    expect((screen.getByLabelText("Teto de gasto de IA por ciclo (US$)") as HTMLInputElement).value).toBe("12,00");
    expect((screen.getByLabelText("Conversas com IA por mês (franquia)") as HTMLInputElement).value).toBe("300");
    await u.clear(screen.getByLabelText("Conversas com IA por mês (franquia)"));
    await u.type(screen.getByLabelText("Conversas com IA por mês (franquia)"), "500");
    await u.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(h.patch).toHaveBeenCalledTimes(1));
    expect(h.patch.mock.calls[0]![1]).toMatchObject({ teto_ia_usd_cents: 1200, franquia_conversas_ia: 500 });
  });

  it("a lista avisa o plano sem teto e a franquia vazia", () => {
    render(
      <PlanosDaInstalacao
        planos={[PLANO, { ...PLANO, id: "cccccccc-0000-4000-8000-000000000003", nome: "Só teto", teto_ia_usd_cents: 600 }]}
      />,
    );
    expect(screen.getByText(/sem teto \(IA do plano bloqueada\)/)).toBeTruthy();
    expect(screen.getByText(/US\$\s?6[.,]00 · conversas sem limite/)).toBeTruthy();
  });

  it("⭐ telas do plano (migration 9802): o InterfaceEditor manda preset e destinos, e a edição traz o que estava gravado", async () => {
    const u = userEvent.setup();
    const { unmount } = render(<PlanosDaInstalacao planos={[]} />);
    await preencher(u, "59,90");
    await u.selectOptions(screen.getByLabelText("Perfil de interface"), "simplificada");
    await u.click(screen.getByRole("button", { name: "Salvar plano" }));
    await waitFor(() => expect(h.post).toHaveBeenCalledTimes(1));
    expect(h.post.mock.calls[0]![1]).toMatchObject({ interface_settings: { preset: "simplificada" } });
    unmount();

    const standard = { ...PLANO, interface_settings: { preset: "simplificada", destinos: ["/app/inbox", "/app/ai/agents"] } };
    render(<PlanosDaInstalacao planos={[standard]} />);
    expect(screen.getByText(/Personalizada \(2 áreas\)/)).toBeTruthy();
    await u.click(screen.getByRole("button", { name: "Editar" }));
    await u.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(h.patch).toHaveBeenCalledTimes(1));
    expect(h.patch.mock.calls[0]![1]).toMatchObject({
      interface_settings: { preset: "simplificada", destinos: ["/app/inbox", "/app/ai/agents"] },
    });
  });

  it("⭐ plano em euro (migration 9801): a moeda vai no corpo e o rótulo do preço vira €", async () => {
    const u = userEvent.setup();
    render(<PlanosDaInstalacao planos={[]} />);
    await u.selectOptions(screen.getByLabelText("Moeda"), "EUR");
    expect(screen.getByLabelText("Preço (€)")).toBeTruthy();
    await u.type(screen.getByLabelText("Nome do plano"), "Essencial");
    await u.type(screen.getByLabelText("Preço (€)"), "59,90");
    await u.click(screen.getByRole("button", { name: "Salvar plano" }));
    await waitFor(() => expect(h.post).toHaveBeenCalledTimes(1));
    expect(h.post.mock.calls[0]![1]).toMatchObject({ nome: "Essencial", preco_cents: 5990, moeda: "EUR" });
  });

  it("preço abaixo de € 5 em euro: o aviso fala em euro", async () => {
    const u = userEvent.setup();
    render(<PlanosDaInstalacao planos={[]} />);
    await u.selectOptions(screen.getByLabelText("Moeda"), "EUR");
    await u.type(screen.getByLabelText("Nome do plano"), "Essencial");
    await u.type(screen.getByLabelText("Preço (€)"), "4,99");
    await u.click(screen.getByRole("button", { name: "Salvar plano" }));
    expect(h.post).not.toHaveBeenCalled();
    expect(h.erro).toHaveBeenCalledWith(expect.stringMatching(/preço a partir de 5,00\s€/));
  });

  it("a lista escreve o preço na moeda de cada plano", () => {
    render(<PlanosDaInstalacao planos={[PLANO, { ...PLANO, id: "cccccccc-0000-4000-8000-000000000002", nome: "Euro", preco_cents: 5990, moeda: "EUR" }]} />);
    expect(screen.getByText(/R\$\s49,90/)).toBeTruthy();
    expect(screen.getByText(/59,90\s€/)).toBeTruthy();
  });

  it("⭐ criar em dólar (migration 9332): a moeda escolhida vai no corpo e dá o símbolo ao campo de preço", async () => {
    const u = userEvent.setup();
    render(<PlanosDaInstalacao planos={[]} />);
    await u.selectOptions(screen.getByLabelText("Moeda"), "USD");
    await u.type(screen.getByLabelText("Nome do plano"), "Pro");
    // O rótulo do preço leva o SÍMBOLO da moeda (`simboloDaMoeda`, ArvisX), não o código.
    await u.type(screen.getByLabelText(/^Preço \((US)?\$\)$/), "500");
    await u.click(screen.getByRole("button", { name: "Salvar plano" }));
    await waitFor(() => expect(h.post).toHaveBeenCalledTimes(1));
    expect(h.post.mock.calls[0]![1]).toMatchObject({ preco_cents: 50000, moeda: "USD" });
  });

  it("preço abaixo de R$ 5 não chega à rota", async () => {
    const u = userEvent.setup();
    render(<PlanosDaInstalacao planos={[]} />);
    await preencher(u, "4,99");
    await u.click(screen.getByRole("button", { name: "Salvar plano" }));
    expect(h.post).not.toHaveBeenCalled();
    expect(h.erro).toHaveBeenCalled();
  });

  it("arquivar e usar no cadastro são PATCH do plano", async () => {
    const u = userEvent.setup();
    render(<PlanosDaInstalacao planos={[PLANO]} />);
    await u.click(screen.getByRole("button", { name: "Arquivar" }));
    await waitFor(() => expect(h.patch).toHaveBeenCalledWith(`/api/v1/admin/cobranca/planos/${PLANO.id}`, { arquivado: true }));
    await u.click(screen.getByRole("button", { name: "Usar no cadastro" }));
    await waitFor(() => expect(h.patch).toHaveBeenCalledWith(`/api/v1/admin/cobranca/planos/${PLANO.id}`, { padrao_no_cadastro: true }));
  });

  it("editar carrega o plano no formulário e salva por PATCH", async () => {
    const u = userEvent.setup();
    render(<PlanosDaInstalacao planos={[PLANO]} />);
    await u.click(screen.getByRole("button", { name: "Editar" }));
    expect((screen.getByLabelText("Nome do plano") as HTMLInputElement).value).toBe("Básico");
    expect((screen.getByLabelText("Preço (R$)") as HTMLInputElement).value).toBe("49,90");
    await u.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(h.patch).toHaveBeenCalledTimes(1));
    expect(h.patch.mock.calls[0]![0]).toBe(`/api/v1/admin/cobranca/planos/${PLANO.id}`);
    expect(h.patch.mock.calls[0]![1]).toMatchObject({ nome: "Básico", preco_cents: 4990, max_assentos: 3 });
  });
  it("⭐ esconder um plano das empresas é PATCH, e o plano escondido mostra que só o dono o atribui", async () => {
    const u = userEvent.setup();
    const { rerender } = render(<PlanosDaInstalacao planos={[PLANO]} />);
    await u.click(screen.getByRole("button", { name: "Esconder das empresas" }));
    await waitFor(() =>
      expect(h.patch).toHaveBeenCalledWith(`/api/v1/admin/cobranca/planos/${PLANO.id}`, { oferecido_ao_cliente: false }),
    );
    rerender(<PlanosDaInstalacao planos={[{ ...PLANO, oferecido_ao_cliente: false }]} />);
    expect(screen.getByText("Só você atribui")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mostrar às empresas" })).toBeTruthy();
  });

  it("⭐ textos do plano (migration 9803): uma frase por linha, linha vazia não conta, e a edição traz o que estava gravado", async () => {
    const u = userEvent.setup();
    const { unmount } = render(<PlanosDaInstalacao planos={[]} />);
    await preencher(u, "499,90");
    await u.type(screen.getByLabelText("Descrição curta"), "O CRM completo e uma equipe de IA.");
    await u.type(screen.getByLabelText("Para quem é"), "Quem quer agentes prontos.");
    await u.type(screen.getByLabelText("O que tem"), "Tudo do Premium{Enter}{Enter}4 agentes sob medida");
    await u.type(screen.getByLabelText("Como funciona (em destaque no card)"), "Nossa equipe entra em contato.");
    await u.click(screen.getByLabelText(/Inclui os 4 agentes de IA/));
    await u.click(screen.getByRole("button", { name: "Salvar plano" }));
    await waitFor(() => expect(h.post).toHaveBeenCalledTimes(1));
    expect(h.post.mock.calls[0]![1]).toMatchObject({
      descricao_curta: "O CRM completo e uma equipe de IA.",
      para_quem: "Quem quer agentes prontos.",
      destaques: ["Tudo do Premium", "4 agentes sob medida"],
      limites: null,
      como_funciona: "Nossa equipe entra em contato.",
      inclui_agentes_arvisx: true,
    });
    unmount();

    const equipe = { ...PLANO, nome: "Equipe Completa", descricao_curta: "Frase curta.", limites: ["Sem X", "Sem Y"], inclui_agentes_arvisx: true };
    render(<PlanosDaInstalacao planos={[equipe]} />);
    expect(screen.getByText("Agentes sob medida")).toBeTruthy();
    expect(screen.getByText("Frase curta.")).toBeTruthy();
    await u.click(screen.getByRole("button", { name: "Editar" }));
    expect((screen.getByLabelText("O que não tem") as HTMLTextAreaElement).value).toBe("Sem X\nSem Y");
    expect((screen.getByLabelText(/Inclui os 4 agentes de IA/) as HTMLInputElement).checked).toBe(true);
  });
});

describe("Managed Payments na aba de Planos (migration 9807)", () => {
  it("⭐ a marca 'Fora do Managed Payments' é editável: marcada vai no corpo, e o plano marcado mostra o selo e volta marcado na edição", async () => {
    const u = userEvent.setup();
    const { unmount } = render(<PlanosDaInstalacao planos={[]} />);
    await preencher(u, "499,90");
    await u.click(screen.getByLabelText(/^Fora do Managed Payments/));
    await u.click(screen.getByRole("button", { name: "Salvar plano" }));
    await waitFor(() => expect(h.post).toHaveBeenCalledTimes(1));
    expect(h.post.mock.calls[0]![1]).toMatchObject({ fora_do_managed_payments: true });
    unmount();

    render(<PlanosDaInstalacao planos={[{ ...PLANO, nome: "Equipe Completa", fora_do_managed_payments: true }]} />);
    expect(screen.getAllByText("Fora do Managed Payments").length).toBe(2);
    await u.click(screen.getByRole("button", { name: "Editar" }));
    const marca = screen.getByLabelText(/^Fora do Managed Payments/) as HTMLInputElement;
    expect(marca.checked).toBe(true);
    await u.click(marca);
    await u.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(h.patch).toHaveBeenCalledTimes(1));
    expect(h.patch.mock.calls[0]![1]).toMatchObject({ fora_do_managed_payments: false });
  });

  it("⭐ 'Sincronizar produtos na Stripe' só aparece com a Stripe conectada, chama a rota e mostra o resultado por plano", async () => {
    const u = userEvent.setup();
    const { unmount } = render(<PlanosDaInstalacao planos={[PLANO]} />);
    expect(screen.queryByRole("button", { name: "Sincronizar produtos na Stripe" })).toBeNull();
    unmount();

    h.post.mockResolvedValueOnce({
      data: {
        modo: "teste", criados: 1, atualizados: 1, erros: 1,
        resultados: [
          { plano_id: "p1", nome: "Essencial", resultado: "criado" },
          { plano_id: "p2", nome: "Premium", resultado: "atualizado" },
          { plano_id: "p3", nome: "Equipe Completa", resultado: "erro", erro: "permission_error" },
        ],
      },
    });
    render(<PlanosDaInstalacao planos={[PLANO]} stripeConectada />);
    await u.click(screen.getByRole("button", { name: "Sincronizar produtos na Stripe" }));
    await waitFor(() => expect(h.post).toHaveBeenCalledWith("/api/v1/admin/cobranca/planos/sincronizar", {}));
    expect(await screen.findByText("Essencial: criado")).toBeTruthy();
    expect(screen.getByText("Premium: atualizado")).toBeTruthy();
    expect(screen.getByText("Equipe Completa: erro (permission_error)")).toBeTruthy();
    expect(screen.getByText(/Conta Stripe de teste\./)).toBeTruthy();
    // Algum plano falhou: o aviso é de erro, não de sucesso.
    expect(h.erro).toHaveBeenCalled();
  });
});
