/**
 * A PÁGINA DO FUNIL ARQUIVADO (protótipo `#/funil/arquivado`, fidelidade 22/12/2026).
 *
 * Abrir um funil arquivado é OLHAR: "‹ Funis", "Funil arquivado · somente
 * leitura", o aviso com o caminho para Funis e a tabela Lead · Etapa · Valor ·
 * Última atividade com os leads reais do quadro. Nada que grava aparece.
 */
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

import { FunilArquivado } from "@/components/kanban/FunilArquivado";

const estado = vi.hoisted(() => ({ erro: null as Error | null, carregando: false }));

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (texto: string) => texto }));
vi.mock("@/components/shell/BotaoConfigurarDaArea", () => ({ BotaoConfigurarDaArea: () => null }));
vi.mock("@/hooks/kanban/useBoard", () => ({
  useBoard: () => ({
    data:
      estado.carregando || estado.erro
        ? undefined
        : {
            pipeline: { id: "p-1", name: "Funil antigo", is_archived: true, settings: {} },
            stages: [{ id: "e-1", name: "Proposta" }],
            leads: [
              { id: "l-1", title: "Reforma da fachada", stage_id: "e-1", status: "open", value_cents: 1_800_000, currency: "BRL", last_activity_at: "2026-11-12T12:00:00Z", updated_at: "2026-11-12T12:00:00Z" },
              { id: "l-2", title: "Manutenção anual", stage_id: "e-1", status: "lost", value_cents: 650_000, currency: "BRL", last_activity_at: null, updated_at: "2026-10-08T12:00:00Z" },
            ],
          },
    isLoading: estado.carregando,
    error: estado.erro,
  }),
}));

beforeEach(() => {
  estado.erro = null;
  estado.carregando = false;
});

describe("página do funil arquivado", () => {
  it("diz que é leitura e leva para Funis", () => {
    render(<FunilArquivado pipelineId="p-1" nome="Funil antigo" />);
    expect(screen.getByRole("heading", { name: "Funil antigo" })).toBeInTheDocument();
    expect(screen.getByText("Funil arquivado · somente leitura")).toBeInTheDocument();
    expect(screen.getByTestId("funil-arquivado-ir-para-funis")).toHaveAttribute("href", "/app/kanban?lista=1");
    expect(screen.getByRole("link", { name: "Funis" })).toHaveAttribute("href", "/app/kanban?lista=1");
  });

  it("lista os leads reais com etapa, valor e perdido", () => {
    render(<FunilArquivado pipelineId="p-1" nome="Funil antigo" />);
    expect(screen.getByRole("cell", { name: "Reforma da fachada" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Proposta" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Perdido" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: /18\.000/ })).toBeInTheDocument();
  });

  it("não oferece nada que grava", () => {
    render(<FunilArquivado pipelineId="p-1" nome="Funil antigo" />);
    expect(screen.queryByRole("button", { name: /Novo lead/ })).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("falha da leitura mostra o erro com Tentar novamente", () => {
    estado.erro = new Error("rede");
    render(<FunilArquivado pipelineId="p-1" nome="Funil antigo" />);
    expect(screen.getByText("Não consegui carregar este funil")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tentar novamente" })).toBeInTheDocument();
  });
});
