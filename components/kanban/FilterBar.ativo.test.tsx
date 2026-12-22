import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("@/hooks/auth/AuthProvider", () => ({ useUser: () => ({ id: "u-1" }) }));
vi.mock("@/hooks/inbox/useAssignableMembers", () => ({ useAssignableMembers: () => ({ data: [] }) }));
vi.mock("@/hooks/kanban/useAssignableAgents", () => ({ useAssignableAgents: () => ({ data: [] }) }));

import { FilterBar } from "./FilterBar";

/**
 * O FILTRO COM VALOR ESCOLHIDO SE VÊ: o gatilho leva `data-ativo="true"`, e o que está no
 * padrão não leva atributo nenhum. Fidelidade ao protótipo: o padrão do Status é
 * "Abertos" (não "Todos"); "Todos", "Ganhos" e "Perdidos" passam a ser escolha.
 */
function gatilho(nome: RegExp) {
  return screen.getByRole("button", { name: nome });
}

describe("FilterBar: gatilho ativo", () => {
  it("sem filtro nenhum, nenhum gatilho é ativo", () => {
    render(<FilterBar filters={{}} onChange={() => {}} leads={[]} />);
    for (const nome of [/^Responsável:/, /^Status:/]) {
      expect(gatilho(nome).hasAttribute("data-ativo")).toBe(false);
    }
  });

  it("'Todos' do responsável e 'Abertos' do status não contam como filtro", () => {
    render(<FilterBar filters={{ owner: "any", status: "open" }} onChange={() => {}} leads={[]} />);
    expect(gatilho(/^Responsável:/).hasAttribute("data-ativo")).toBe(false);
    expect(gatilho(/^Status:/).hasAttribute("data-ativo")).toBe(false);
  });

  it("responsável escolhido acende o gatilho do responsável e só ele", () => {
    render(<FilterBar filters={{ owner: "u-1", status: "open" }} onChange={() => {}} leads={[]} />);
    expect(gatilho(/^Responsável:/).getAttribute("data-ativo")).toBe("true");
    expect(gatilho(/^Status:/).hasAttribute("data-ativo")).toBe(false);
  });

  it("'Sem responsável' também é um filtro escolhido", () => {
    render(<FilterBar filters={{ owner: "unassigned", status: "open" }} onChange={() => {}} leads={[]} />);
    expect(gatilho(/^Responsável:/).getAttribute("data-ativo")).toBe("true");
  });

  it("status diferente de 'Abertos' acende o gatilho do status", () => {
    render(<FilterBar filters={{ status: "all" }} onChange={() => {}} leads={[]} />);
    expect(gatilho(/^Status:/).getAttribute("data-ativo")).toBe("true");
    expect(gatilho(/^Responsável:/).hasAttribute("data-ativo")).toBe(false);
  });
});
