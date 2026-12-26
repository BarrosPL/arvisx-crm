import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { Honorarios } from "./_client";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), report: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ apiClient: api }));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: api.report }));
vi.mock("@/hooks/auth/AuthProvider", () => ({ useMoedaDaOrgAtiva: () => "BRL" }));

function mount() {
  const rows = [{ id: "first", numero: 1, vencimento: "2027-01-01", valor_cents: 1000, currency: "BRL" }];
  api.get.mockImplementation(async (url: string) => {
    if (url.includes("/contratos?")) {
      return { data: ["a", "b"].map((id) => ({ id, modelo: "fixo", created_at: "2026-12-01" })) };
    }
    if (url.endsWith("/contas")) return { data: [{ id: "cash", name: "Cash" }] };
    return { data: url.endsWith("/a/parcelas") ? [...rows] : [] };
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Honorarios podeGerenciar titulo="Honorários" subtitulo="" />
    </QueryClientProvider>,
  );
  return rows;
}

// ArvisX: a tela segue o protótipo `#/honorarios` — o formulário da parcela abre
// no modal "Adicionar parcela" (e fecha ao salvar), e a conta do pagamento é
// escolhida no modal "Pagar com conta" de cada parcela. Os casos abaixo mantêm as
// intenções do upstream nesse fluxo.
const field = (name: string) => screen.getByTestId(`parcela-${name}`);
const fill = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });

async function abrirAdicionar() {
  fireEvent.click(await screen.findByTestId("abrir-adicionar-parcela"));
  await screen.findByTestId("parcela-numero");
}

async function edit() {
  fireEvent.click(await screen.findByTestId("contrato-a"));
  await screen.findByTestId("parcela-first");
  await abrirAdicionar();
  fill("valor", "123,45");
  fill("vencimento", "2027-02-01");
}

it("suggests the next number after the contract loads and follows the saved number", async () => {
  const rows = mount();
  await edit();
  expect(field("numero")).toHaveValue(2);
  fill("numero", "7");
  api.post.mockImplementationOnce(async (_, body) => {
    rows.push({ ...rows[0], ...body, id: "new" });
    return { data: rows[1] };
  });
  fireEvent.click(screen.getByTestId("criar-parcela"));
  // Salvou: o modal fecha e a lista relê.
  await waitFor(() => expect(screen.queryByTestId("parcela-numero")).not.toBeInTheDocument());
  fireEvent.click(await screen.findByTestId("ver-todas-as-parcelas"));
  await screen.findByTestId("parcela-new");
  await abrirAdicionar();
  expect(field("numero")).toHaveValue(8);
  expect(field("valor")).toHaveValue("");
  expect(field("vencimento")).toHaveValue("");
});

it("keeps the draft when the server rejects a duplicate number", async () => {
  mount();
  await edit();
  fill("numero", "1");
  api.post.mockRejectedValueOnce(new Error("duplicate"));
  fireEvent.click(screen.getByTestId("criar-parcela"));
  await waitFor(() => expect(api.report).toHaveBeenCalled());
  expect(field("numero")).toHaveValue(1);
  expect(field("valor")).toHaveValue("123,45");
  expect(field("vencimento")).toHaveValue("2027-02-01");
});

it("does not carry a draft or payment account into another contract", async () => {
  mount();
  fireEvent.click(await screen.findByTestId("contrato-a"));
  // A conta escolhida no pagamento da parcela do contrato A…
  fireEvent.click(await screen.findByTestId("pagar-parcela-first"));
  await screen.findByRole("option", { name: "Cash" });
  fill("conta", "cash");
  expect(field("conta")).toHaveValue("cash");
  // …e o rascunho de uma parcela nova não seguem para o contrato B.
  fireEvent.click(screen.getByTestId("contrato-b"));
  await screen.findByText("Nenhuma parcela ainda.");
  expect(screen.queryByTestId("parcela-conta")).not.toBeInTheDocument();
  await abrirAdicionar();
  expect(field("valor")).toHaveValue("");
  expect(field("vencimento")).toHaveValue("");
  expect(field("numero")).toHaveValue(1);
  expect(screen.getByTestId("criar-parcela")).toBeDisabled();
});

it("waits for a successful read before offering a number, including after retry", async () => {
  mount();
  const contract = await screen.findByTestId("contrato-a");
  const get = api.get.getMockImplementation()!;
  api.get.mockImplementationOnce((url: string) => {
    if (url.endsWith("/a/parcelas")) return Promise.reject(new Error("offline"));
    return get(url);
  });
  fireEvent.click(contract);
  const retry = await screen.findByRole("button", { name: "Tentar novamente" });
  expect(screen.queryByTestId("abrir-adicionar-parcela")).not.toBeInTheDocument();
  expect(screen.queryByTestId("criar-parcela")).not.toBeInTheDocument();
  fireEvent.click(retry);
  await abrirAdicionar();
  expect(field("numero")).toHaveValue(2);
});
