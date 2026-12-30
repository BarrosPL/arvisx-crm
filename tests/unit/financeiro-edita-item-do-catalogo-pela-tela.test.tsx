import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * EDITAR UM ITEM DO CATÁLOGO SEM DESATIVAR E CRIAR OUTRO (#2641).
 *
 * No catálogo financeiro (hoje Financeiro › Ajustes, fase 1 do Módulo
 * Financeiro) cada item só tinha "Desativar": para corrigir
 * um nome digitado errado ou uma conta de destino errada era preciso
 * desativar e cadastrar de novo, e o catálogo acumulava duplicata inativa.
 * A rota PATCH `/api/v1/financeiro/catalogo/[tipo]` já existia — quem não a
 * chamava era a TELA.
 *
 * O que este arquivo mede, cada caso com a mesma régua da criação:
 *
 *   1. clicar em Editar num item existente abre o modal da SEÇÃO preenchido com
 *      o item e o Salvar chama o PATCH com o mesmo corpo da criação + o id;
 *   2. nada de DELETE nem POST — a edição não pode virar desativar-e-recriar;
 *   3. a validação da edição é a da criação: nome de 1 letra deixa o Salvar
 *      desabilitado;
 *   4. controle: sem papel manager (podeEditar=false) não há Editar — como
 *      não há Desativar. Ele passa também no código anterior, de propósito:
 *      é a régua de permissão, não a do defeito;
 *   5. as seis listas (contas, formas de pagamento, plano de contas, regras
 *      de comissão, recorrências e o cadastro novo de fornecedores).
 */

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));
vi.mock("@/lib/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

import { apiClient } from "@/lib/api/client";
import { AjustesDoFinanceiro } from "@/app/app/financeiro/ajustes/_catalogo";

const CONTA_CAIXA = "11111111-1111-4111-8111-111111111111";
const CONTA_BANCO = "22222222-2222-4222-8222-222222222222";
const FORMA_PIX = "33333333-3333-4333-8333-333333333333";
const PLANO_SERVICOS = "44444444-4444-4444-8444-444444444444";
const REGRA_ANA = "55555555-5555-4555-8555-555555555555";
const RECORRENCIA_ALUGUEL = "66666666-6666-4666-8666-666666666666";

/** O que o servidor devolveria para cada `/api/v1/financeiro/catalogo/<tipo>`. */
const DADOS: Record<string, unknown[]> = {
  contas: [
    {
      id: CONTA_CAIXA,
      name: "Caixa principal",
      kind: "cash",
      opening_balance_cents: 0,
      currency: "BRL",
    },
    {
      id: CONTA_BANCO,
      name: "Banco do dia",
      kind: "bank",
      opening_balance_cents: 0,
      currency: "BRL",
    },
  ],
  formas_de_pagamento: [{ id: FORMA_PIX, name: "Pix", account_id: CONTA_CAIXA }],
  planos_de_conta: [{ id: PLANO_SERVICOS, name: "Serviços", direction: "in" }],
  regras_de_comissao: [
    {
      id: REGRA_ANA,
      name: "Ana",
      attendant_user_id: "u-ana",
      event_type_id: null,
      percent: 30,
    },
  ],
  recorrencias: [
    {
      id: RECORRENCIA_ALUGUEL,
      name: "Aluguel",
      account_id: CONTA_CAIXA,
      direction: "out",
      amount_cents: 250000,
      currency: "BRL",
      day_of_month: 5,
    },
  ],
  // `/api/v1/team/assignable` e `/api/v1/agenda/tipos` terminam em outros nomes.
  assignable: [{ user_id: "u-ana", full_name: "Ana Souza", role: "agent" }],
  tipos: [{ id: "s-1", name: "Manicure" }],
};

const FORNECEDOR = "77777777-7777-4777-8777-777777777777";
const PLANO_ALUGUEL = "88888888-8888-4888-8888-888888888888";
DADOS.planos_de_conta = [
  { id: PLANO_SERVICOS, name: "Serviços", direction: "in" },
  { id: PLANO_ALUGUEL, name: "Aluguel", direction: "out" },
];
DADOS.fornecedores = [
  {
    id: FORNECEDOR,
    name: "Imobiliária Exemplo",
    document: null,
    email: null,
    phone: null,
    default_account_plan_id: null,
    notes: null,
  },
];

type Secao = "contas" | "formas" | "plano" | "comissao" | "recorrencias" | "fornecedores";

async function montar(secao: Secao, podeEditar = true) {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  render(
    <QueryClientProvider client={cliente}>
      <AjustesDoFinanceiro secao={secao} podeEditar={podeEditar} comissaoDisponivel />
    </QueryClientProvider>,
  );
  return await screen.findByTestId("tabela-do-catalogo");
}

/** "Editar" mora NA linha do item; abre o modal com o item preenchido. */
async function editar(tabela: HTMLElement, texto: string) {
  const linha = (await within(tabela).findByText(texto, { exact: false })).closest("tr") as HTMLElement;
  fireEvent.click(within(linha).getByRole("button", { name: "Editar" }));
  return within(await screen.findByRole("dialog"));
}

const salvar = () => screen.getByTestId("salvar-do-catalogo") as HTMLButtonElement;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(apiClient.get).mockImplementation(async (caminho: string) => {
    const tipo = caminho.split("/").pop() ?? "";
    return { data: DADOS[tipo] ?? [] } as never;
  });
  vi.mocked(apiClient.post).mockResolvedValue({ data: {} } as never);
  vi.mocked(apiClient.patch).mockResolvedValue({ data: {} } as never);
  vi.mocked(apiClient.delete).mockResolvedValue({ data: {} } as never);
});

describe("editar item do catálogo financeiro pela tela (#2641)", () => {
  it("edita uma conta existente pelo PATCH, sem desativar e sem recriar", async () => {
    const modal = await editar(await montar("contas"), "Caixa principal");
    const nome = modal.getByLabelText("Nome da conta") as HTMLInputElement;
    expect(nome.value).toBe("Caixa principal");
    fireEvent.change(nome, { target: { value: "Caixa da loja" } });
    fireEvent.click(salvar());
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith(
        "/api/v1/financeiro/catalogo/contas",
        expect.objectContaining({ id: CONTA_CAIXA, name: "Caixa da loja", kind: "cash" }),
      ),
    );
    // A moeda não vai na edição: ela não muda depois de criada.
    expect(vi.mocked(apiClient.patch).mock.calls[0]![1]).not.toHaveProperty("currency");
    expect(apiClient.delete).not.toHaveBeenCalled();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("edita a conta de destino de uma forma de pagamento", async () => {
    const modal = await editar(await montar("formas"), "Pix");
    await modal.findByRole("option", { name: "Banco do dia" });
    fireEvent.change(modal.getByLabelText("Conta de destino"), { target: { value: CONTA_BANCO } });
    fireEvent.click(salvar());
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/financeiro/catalogo/formas_de_pagamento", {
        id: FORMA_PIX,
        name: "Pix",
        account_id: CONTA_BANCO,
      }),
    );
  });

  it("na edição, 'Decidir depois' TIRA a conta da forma de pagamento", async () => {
    const modal = await editar(await montar("formas"), "Pix");
    fireEvent.change(modal.getByLabelText("Conta de destino"), { target: { value: "" } });
    fireEvent.click(salvar());
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/financeiro/catalogo/formas_de_pagamento", {
        id: FORMA_PIX,
        name: "Pix",
        account_id: null,
      }),
    );
  });

  it("edita a direção de um plano de contas", async () => {
    const modal = await editar(await montar("plano"), "Serviços");
    fireEvent.change(modal.getByLabelText("Entrada ou saída"), { target: { value: "out" } });
    fireEvent.click(salvar());
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith("/api/v1/financeiro/catalogo/planos_de_conta", {
        id: PLANO_SERVICOS,
        name: "Serviços",
        direction: "out",
      }),
    );
  });

  it("edita uma regra de comissão com os mesmos campos da criação", async () => {
    const modal = await editar(await montar("comissao"), "Ana Souza");
    fireEvent.change(modal.getByLabelText("Percentual"), { target: { value: "35" } });
    fireEvent.click(salvar());
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith(
        "/api/v1/financeiro/catalogo/regras_de_comissao",
        expect.objectContaining({ id: REGRA_ANA, attendant_user_id: "u-ana", event_type_id: null, percent: 35 }),
      ),
    );
  });

  it("edita um lançamento recorrente com os mesmos campos da criação", async () => {
    const modal = await editar(await montar("recorrencias"), "Aluguel");
    const valor = modal.getByLabelText("Valor") as HTMLInputElement;
    expect(valor.value).toBe("2500,00");
    fireEvent.change(modal.getByLabelText("Dia do mês"), { target: { value: "10" } });
    fireEvent.click(salvar());
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith(
        "/api/v1/financeiro/catalogo/recorrencias",
        expect.objectContaining({
          id: RECORRENCIA_ALUGUEL,
          account_id: CONTA_CAIXA,
          amount_cents: 250000,
          day_of_month: 10,
          direction: "out",
        }),
      ),
    );
  });

  it("edita um fornecedor e escolhe a categoria padrão de saída", async () => {
    const modal = await editar(await montar("fornecedores"), "Imobiliária Exemplo");
    // Só plano de SAÍDA serve de categoria padrão (o banco recusa o resto).
    await modal.findByRole("option", { name: "Aluguel" });
    expect(modal.queryByRole("option", { name: "Serviços" })).toBeNull();
    fireEvent.change(modal.getByLabelText("Categoria padrão (opcional)"), { target: { value: PLANO_ALUGUEL } });
    fireEvent.change(modal.getByLabelText("Observação"), { target: { value: "Boleto até o dia 5" } });
    fireEvent.click(salvar());
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith(
        "/api/v1/financeiro/catalogo/fornecedores",
        expect.objectContaining({
          id: FORNECEDOR,
          name: "Imobiliária Exemplo",
          default_account_plan_id: PLANO_ALUGUEL,
          notes: "Boleto até o dia 5",
        }),
      ),
    );
  });

  it("cria um fornecedor pelo POST, no modal do \"Adicionar fornecedor\"", async () => {
    await montar("fornecedores");
    fireEvent.click(screen.getByTestId("abrir-adicionar"));
    const modal = within(await screen.findByRole("dialog"));
    fireEvent.change(modal.getByLabelText("Nome"), { target: { value: "Distribuidora Modelo" } });
    fireEvent.change(modal.getByLabelText("E-mail"), { target: { value: "vendas@distribuidora.exemplo" } });
    fireEvent.click(salvar());
    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/api/v1/financeiro/catalogo/fornecedores", {
        name: "Distribuidora Modelo",
        document: null,
        email: "vendas@distribuidora.exemplo",
        phone: null,
        default_account_plan_id: null,
        notes: null,
      }),
    );
  });

  it("a validação da edição é a da criação: nome de 1 letra não salva", async () => {
    const modal = await editar(await montar("contas"), "Caixa principal");
    fireEvent.change(modal.getByLabelText("Nome da conta"), { target: { value: "C" } });
    expect(salvar().disabled).toBe(true);
  });

  it("sem papel manager não há Editar — nem Desativar, nem Adicionar (controle)", async () => {
    const tabela = await montar("contas", false);
    await within(tabela).findByText("Caixa principal");
    expect(within(tabela).queryByRole("button", { name: "Editar" })).toBeNull();
    expect(within(tabela).queryByRole("button", { name: "Desativar" })).toBeNull();
    expect(screen.queryByTestId("abrir-adicionar")).toBeNull();
  });
});
