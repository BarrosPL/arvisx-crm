import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "date-fns";

import { DetalheDoCompromisso } from "./DetalheDoCompromisso";
import type { Pessoa } from "./tipos";

vi.mock("@/lib/api/client", () => ({
  apiClient: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));
vi.mock("@/hooks/agenda/usePessoasDaAgenda", () => ({
  usePessoasDaAgenda: vi.fn(),
}));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("@/hooks/i18n/useLocaleDeData", () => ({
  useLocaleDeData: () => ({} as Locale),
  useTagDeIdioma: () => "pt-BR",
}));
vi.mock("@/components/feedback/ApiErrorToast", () => ({
  showApiError: vi.fn(),
}));

import { apiClient } from "@/lib/api/client";
import { usePessoasDaAgenda } from "@/hooks/agenda/usePessoasDaAgenda";

const get = vi.mocked(apiClient.get);
const pessoasHook = vi.mocked(usePessoasDaAgenda);

const PESSOAS: Pessoa[] = [
  { id: "p-1", nome: "Ana", trilha: 1 },
  { id: "p-2", nome: "Bruno", trilha: 2 },
  { id: "p-3", nome: "Carla", trilha: 3 },
];

const DETALHE = {
  id: "comp-1",
  title: "Consulta",
  description: null,
  notes: null,
  location_kind: null,
  location_details: null,
  service_space_id: null,
  calendar_resources: null,
  starts_at: "2026-10-07T13:00:00.000Z",
  ends_at: "2026-10-07T14:00:00.000Z",
  time_zone: "America/Sao_Paulo",
  status: "confirmed",
  revision: 5,
  contact_id: "c-1",
  conversation_id: null,
  outcome_source_kind: null,
  outcome_recorded_at: null,
  recovery: null,
  evidence_messages: [],
  principal_user_id: "p-1",
  responsaveis: ["p-2"],
  equipe_travada: false,
};

afterEach(cleanup);

function renderizar(detalhe: Record<string, unknown>) {
  get.mockResolvedValue({ data: detalhe });
  pessoasHook.mockReturnValue({ data: PESSOAS } as unknown as ReturnType<typeof usePessoasDaAgenda>);
  const qc = new QueryClient();
  qc.setQueryData(["agenda", "pessoas"], PESSOAS);
  return render(
    <QueryClientProvider client={qc}>
      <DetalheDoCompromisso id="comp-1" onClose={vi.fn()} podeEditar />
    </QueryClientProvider>,
  );
}

describe("detalhe: atalhos do contato e faixa do lembrete (fidelidade 22/12)", () => {
  it("atalho só aparece com o dado: telefone liga, conversa abre, e-mail escreve", async () => {
    renderizar({
      ...DETALHE,
      conversation_id: "conv-9",
      contato: { nome: "Mariana", telefone: "+5541999990000", email: "m@ex.com" },
    });
    expect(await screen.findByTestId("contato-ligar")).toHaveAttribute("href", "tel:+5541999990000");
    expect(screen.getByTestId("contato-conversa")).toHaveAttribute("href", "/app/inbox?id=conv-9");
    expect(screen.getByTestId("contato-email")).toHaveAttribute("href", "mailto:m@ex.com");
    expect(screen.getByTestId("compromisso-contato")).toHaveTextContent("Mariana");
  });

  it("sem telefone, sem conversa e sem e-mail: nenhum atalho", async () => {
    renderizar({ ...DETALHE, contato: { nome: "Mariana", telefone: null, email: null } });
    await screen.findByTestId("compromisso-contato");
    expect(screen.queryByTestId("contato-ligar")).toBeNull();
    expect(screen.queryByTestId("contato-conversa")).toBeNull();
    expect(screen.queryByTestId("contato-email")).toBeNull();
  });

  it("a faixa do lembrete só aparece com o envio registrado", async () => {
    renderizar({ ...DETALHE, lembrete_enviado: null });
    await screen.findByTestId("compromisso-contato");
    expect(screen.queryByTestId("lembrete-enviado")).toBeNull();
    cleanup();
    renderizar({ ...DETALHE, lembrete_enviado: { sent_at: "2026-10-06T12:00:00.000Z", status: "delivered" } });
    expect(await screen.findByTestId("lembrete-enviado")).toHaveTextContent("Lembrete enviado ao cliente em");
  });
});
