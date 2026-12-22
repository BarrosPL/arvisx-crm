// app/app/proposals/_client.test.tsx
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", () => ({ apiClient: { get } }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (chave: string) => chave }));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));
vi.mock("@/hooks/auth/AuthProvider", () => ({ useAuth: () => ({ user: { is_platform_admin: false }, activeOrg: { role: "admin" } }) }));

import { ProposalsClient } from "./_client";

const base = { total_cents: 0, moeda: "BRL", numero: null, ano: null, versao: 1 };

describe("lista de propostas", () => {
  it("rascunho da IA vem primeiro e diz que aguarda revisão", async () => {
    get.mockResolvedValue({
      data: [
        { ...base, id: "a", titulo: "Enviada antiga", status: "enviada", drafted_by_agent_id: null, created_at: "2026-09-27T00:00:00Z" },
        { ...base, id: "b", titulo: "Da IA", status: "rascunho", drafted_by_agent_id: "ag-1", created_at: "2026-09-20T00:00:00Z" },
        { ...base, id: "c", titulo: "Manual", status: "rascunho", drafted_by_agent_id: null, created_at: "2026-09-26T00:00:00Z" },
      ],
    });
    render(<ProposalsClient podeCriar={false} />);
    await waitFor(() => expect(screen.getByText("Da IA")).toBeInTheDocument());
    const titulos = screen.getAllByRole("link").map((l) => l.textContent);
    expect(titulos.indexOf("Da IA")).toBeLessThan(titulos.indexOf("Enviada antiga"));
    expect(screen.getByText("Aguardando revisão")).toBeInTheDocument();
    expect(screen.getAllByText("Aguardando revisão")).toHaveLength(1);
  });
});

describe("números do topo", () => {
  it("soma só o que espera o cliente e conta as enviadas que vencem em sete dias", async () => {
    const hoje = new Date();
    const dia = (n: number) => {
      const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    get.mockResolvedValue({
      data: [
        { ...base, id: "a", titulo: "A", status: "enviada", total_cents: 10000, valid_until: dia(3), drafted_by_agent_id: null, created_at: "2026-09-27T00:00:00Z", mensagem: { status: "read" } },
        { ...base, id: "b", titulo: "B", status: "enviada", total_cents: 5000, valid_until: dia(30), drafted_by_agent_id: null, created_at: "2026-09-27T00:00:00Z" },
        { ...base, id: "c", titulo: "C", status: "aceita", total_cents: 99900, valid_until: dia(1), drafted_by_agent_id: null, created_at: "2026-09-27T00:00:00Z", decided_at: new Date().toISOString() },
        { ...base, id: "d", titulo: "D", status: "rascunho", total_cents: 77700, valid_until: null, drafted_by_agent_id: null, created_at: "2026-09-27T00:00:00Z" },
      ],
    });
    render(<ProposalsClient podeCriar={false} />);
    const numeros = await screen.findByTestId("numeros-das-propostas");
    expect(numeros).toHaveTextContent("Em aberto");
    expect(numeros).toHaveTextContent(/R\$\s*150(?![,\d])/); // sem centavos, como o protótipo
    expect(numeros).toHaveTextContent(/Vencem esta semana\s*1/);
    expect(numeros).toHaveTextContent(/Abertas pelo cliente\s*1 de 2/);
    expect(numeros).toHaveTextContent(/R\$\s*999(?![,\d])/);
  });

  it("busca e chips filtram a lista", async () => {
    get.mockResolvedValue({
      data: [
        { ...base, id: "a", titulo: "Cozinha", status: "enviada", drafted_by_agent_id: null, created_at: "2026-09-27T00:00:00Z", cliente: { name: "Ana" } },
        { ...base, id: "b", titulo: "Closet", status: "rascunho", drafted_by_agent_id: null, created_at: "2026-09-27T00:00:00Z", cliente: { name: "Bruno" } },
      ],
    });
    const { fireEvent } = await import("@testing-library/react");
    render(<ProposalsClient podeCriar={false} />);
    await screen.findByText("Cozinha");
    expect(screen.getByText("Bruno")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Rascunhos/ }));
    expect(screen.queryByText("Cozinha")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Todas/ }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "ana" } });
    expect(screen.getByText("Cozinha")).toBeInTheDocument();
    expect(screen.queryByText("Closet")).not.toBeInTheDocument();
  });
});
