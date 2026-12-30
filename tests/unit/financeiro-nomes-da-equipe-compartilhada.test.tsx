import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ apiClient: { get } }));

import { ResumoDoPeriodo } from "@/app/app/financeiro/relatorios/_resumo";
import { AjustesDoFinanceiro } from "@/app/app/financeiro/ajustes/_catalogo";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";

// O contrato real não oferece e-mail: o nome permitido vem em full_name.
const equipe = [
  { user_id: "pessoa-azul", full_name: "Técnica Azul", role: "agent" },
  { user_id: "pessoa-sem-nome", full_name: null, role: "agent" },
];
const responsaveis = ["pessoa-azul", "pessoa-sem-nome", "pessoa-desconhecida", null];

function InboxComEquipe() {
  const membros = useAssignableMembers(true);
  return <p>{membros.isSuccess ? "Equipe carregada no atendimento" : "Carregando equipe"}</p>;
}

async function atendimentoNoMesmoCache() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const view = render(<InboxComEquipe />, { wrapper });
  await screen.findByText("Equipe carregada no atendimento");
  return view;
}

beforeEach(() => {
  get.mockReset();
  get.mockImplementation(async (url: string) => {
    if (url === "/api/v1/team/assignable") return { data: equipe };
    if (url.endsWith("/regras_de_comissao"))
      return {
        data: responsaveis
          .filter((id) => id !== null)
          .map((id, i) => ({
            id: `regra-${i}`,
            name: "Rótulo anterior",
            attendant_user_id: id,
            event_type_id: null,
            percent: 10,
          })),
      };
    // Os rankings de negócios ganhos (#4280) moram em Relatórios › Resumo do período; aqui, sem venda.
    if (url.startsWith("/api/v1/reports/comercial")) return { data: { sem_dados: true } };
    if (url.startsWith("/api/v1/reports/financeiro?"))
      return {
        data: {
          de: "2026-10-01",
          ate: "2026-10-27",
          entradas_cents: 0,
          saidas_cents: 0,
          saldo_cents: 0,
          comandas_finalizadas: 0,
          comandas_estornadas: 0,
          faturado_cents: 0,
          ticket_medio_cents: 0,
          por_forma: [],
          por_servico: [],
          por_cliente: [],
          por_profissional: responsaveis.map((id) => ({
            attendant_user_id: id,
            itens: 1,
            comissao_cents: 100,
          })),
        },
      };
    return { data: [] };
  });
});

describe("nomes financeiros no contrato compartilhado com o atendimento", () => {
  it("Comissão mostra full_name nas opções e regras, com a régua única para quem não tem nome (#3023)", async () => {
    const view = await atendimentoNoMesmoCache();
    view.rerender(<AjustesDoFinanceiro secao="comissao" podeEditar comissaoDisponivel />);
    // Financeiro › Ajustes › Comissão (fase 1): a lista é a tabela, e o
    // formulário abre num modal pelo "Adicionar regra".
    const tabela = await screen.findByTestId("tabela-do-catalogo");
    expect(await within(tabela).findByText("Técnica Azul")).toBeVisible();
    // A regra da pessoa sem nome mostra o rótulo do helper; só o id DESCONHECIDO
    // (que não está na equipe) cai em "alguém".
    expect(within(tabela).getAllByText("alguém")).toHaveLength(1);
    expect(within(tabela).getAllByText("Atendente CIHS")).toHaveLength(1);

    fireEvent.click(screen.getByTestId("abrir-adicionar"));
    const pessoas = await screen.findByRole("combobox", { name: "Pessoa" });
    expect(await within(pessoas).findByRole("option", { name: "Técnica Azul" })).toHaveValue(
      "pessoa-azul",
    );
    // Membro conhecido sem nome não vira "Sem nome": a régua do #3023 dá
    // `Atendente <sufixo do hash do id>` — estável e sem uuid na tela.
    expect(within(pessoas).getByRole("option", { name: "Atendente CIHS" })).toHaveValue(
      "pessoa-sem-nome",
    );
  });

  it("Relatórios › Resumo do período nomeia a pessoa pelo full_name; null e desconhecido seguem «Sem responsável»", async () => {
    const view = await atendimentoNoMesmoCache();
    view.rerender(<ResumoDoPeriodo moedaDaOrg="BRL" />);
    // Comissão por pessoa é a lista de barras do protótipo (`.bars`): nome,
    // barra e valor em cada item.
    const nome = await screen.findByText("Técnica Azul", { selector: "span" });
    const lista = nome.closest("ul")!;
    // `null` e id fora da equipe continuam "Sem responsável" (2 linhas); a
    // pessoa CONHECIDA sem nome ganha o rótulo do helper, não o genérico.
    expect(within(lista).getAllByText("Sem responsável", { selector: "span" })).toHaveLength(2);
    expect(within(lista).getAllByText("Atendente CIHS", { selector: "span" })).toHaveLength(1);
  });
});
