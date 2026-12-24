/**
 * "ONDE ACONTECE" TAMBÉM NA EDIÇÃO — e a troca chega ao servidor.
 *
 * Queixa de uma cliente: queria passar tudo para online e não achou como mudar
 * a consulta de presencial para online. O campo só existia na criação, e o
 * PATCH da tela nunca mandava `location_kind`, embora a API aceitasse. Esta
 * suíte prende os dois lados: o campo aparece em "Editar" com o valor gravado,
 * e o "Salvar" leva a modalidade e o detalhe no corpo do PATCH.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TiposDeAgendamentoClient, type TipoRow } from "@/app/app/settings/tenant/agenda/_client";
import { apiClient } from "@/lib/api/client";

/** Editar mora no menu "⋯" da linha (fidelidade ao protótipo, 22/12). */
async function abrirEdicao() {
  await userEvent.click(screen.getByRole("button", { name: "Ações do tipo" }));
  await userEvent.click(await screen.findByTestId(`editar-${ID}`));
}

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/components/agenda/AgendasConectadas", () => ({ AgendasConectadas: () => null }));
vi.mock("@/components/agenda/PrazosDePresenca", () => ({ PrazosDePresenca: () => null }));
vi.mock("@/components/agenda/ClientePelaAgenda", () => ({ ClientePelaAgenda: () => null }));
vi.mock("@/components/agenda/DiasBloqueados", () => ({ DiasBloqueados: () => null }));
vi.mock("@/lib/api/client", () => ({
  apiClient: {
    patch: vi.fn(async () => ({})),
    post: vi.fn(async () => ({})),
    delete: vi.fn(async () => ({})),
    get: vi.fn(async () => ({})),
  },
}));

const ID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

const PRESENCIAL: TipoRow = {
  id: ID,
  name: "Consulta",
  slug: "consulta",
  description: null,
  category: "consulta",
  duration_minutes: 30,
  location_kind: "in_person",
  location_details: "Rua A, 10, sala 2",
  default_owner_user_id: "user-1",
  requires_confirmation: false,
  is_active: true,
  default_price_cents: null,
  reminder_enabled: true,
  reminder_minutes_before: 1440,
  reminder_extra_offsets_minutes: [],
  reminder_body: null,
  reminder_bodies: null,
};

function renderizar(tipo: TipoRow) {
  return render(
    <TiposDeAgendamentoClient
      tiposIniciais={[tipo]}
      pessoas={[{ id: "user-1", papel: "admin", nome: "Secretária" }]}
      podeEditar
      usuarioAtualId="user-1"
      podeConfigurarGoogle={false}
      clientePelaAgendaLigado={false}
      colegasPodemMexerNaAgendaLigado={true}
      podeMudarAgendaDosColegas={false}
      podeLigarClientePelaAgenda={false}
      meetAbertoLigado={false}
      podeMudarMeetAberto={false}
    />,
  );
}

beforeEach(() => {
  vi.mocked(apiClient.patch).mockClear();
});

afterEach(() => {
  cleanup();
});

describe("Editar tipo — Onde acontece", () => {
  it("o formulário Editar mostra a modalidade e o endereço gravados", async () => {
    renderizar(PRESENCIAL);
    await abrirEdicao();

    const bloco = screen.getByTestId(`editar-onde-${ID}`);
    expect(bloco).toHaveTextContent("Onde acontece");
    expect(screen.getByTestId(`editar-${ID}-local`)).toHaveValue("in_person");
    expect(screen.getByTestId(`editar-${ID}-local-detalhes`)).toHaveValue("Rua A, 10, sala 2");
    expect(bloco).toHaveTextContent("Endereço");
  });

  it("presencial para Google Meet: limpa o endereço e o PATCH leva a troca", async () => {
    renderizar(PRESENCIAL);
    await abrirEdicao();

    await userEvent.selectOptions(screen.getByTestId(`editar-${ID}-local`), "google_meet");
    expect(screen.getByTestId(`editar-${ID}-local-detalhes`)).toHaveValue("");
    expect(screen.getByTestId(`editar-onde-${ID}`)).toHaveTextContent(
      "O link do Meet só é criado com a agenda do Google conectada.",
    );

    await userEvent.click(screen.getByTestId(`salvar-${ID}`));

    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(apiClient.patch).toHaveBeenCalledWith(
      "/api/v1/agenda/tipos",
      expect.objectContaining({ id: ID, location_kind: "google_meet", location_details: null }),
    );
  });

  it("a troca para online já mostra a opção do link no lembrete, antes de salvar", async () => {
    renderizar(PRESENCIAL);
    await abrirEdicao();
    expect(screen.queryByTestId(`editar-lembrete-link-${ID}`)).toBeNull();

    await userEvent.selectOptions(screen.getByTestId(`editar-${ID}-local`), "google_meet");

    expect(screen.getByTestId(`editar-lembrete-link-${ID}`)).toBeChecked();
  });

  it("Link de vídeo pede o link da sala, e ele vai no PATCH", async () => {
    renderizar(PRESENCIAL);
    await abrirEdicao();

    await userEvent.selectOptions(screen.getByTestId(`editar-${ID}-local`), "video_link");
    expect(screen.getByTestId(`editar-onde-${ID}`)).toHaveTextContent("Link da sala");
    await userEvent.type(screen.getByTestId(`editar-${ID}-local-detalhes`), "https://sala.exemplo/abc");
    await userEvent.click(screen.getByTestId(`salvar-${ID}`));

    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(apiClient.patch).toHaveBeenCalledWith(
      "/api/v1/agenda/tipos",
      expect.objectContaining({ location_kind: "video_link", location_details: "https://sala.exemplo/abc" }),
    );
  });

  it("salvar sem mexer no local devolve o que já estava gravado", async () => {
    renderizar(PRESENCIAL);
    await abrirEdicao();
    await userEvent.click(screen.getByTestId(`salvar-${ID}`));

    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(apiClient.patch).toHaveBeenCalledWith(
      "/api/v1/agenda/tipos",
      expect.objectContaining({ location_kind: "in_person", location_details: "Rua A, 10, sala 2" }),
    );
  });

  it("criar também leva o endereço quando preenchido", async () => {
    renderizar(PRESENCIAL);
    await userEvent.click(screen.getByTestId("abrir-novo-tipo"));
    await userEvent.type(screen.getByTestId("novo-tipo-nome"), "Retorno");
    await userEvent.type(screen.getByTestId("novo-tipo-local-detalhes"), "Rua B, 5");
    await userEvent.click(screen.getByTestId("salvar-novo-tipo"));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));
    expect(apiClient.post).toHaveBeenCalledWith(
      "/api/v1/agenda/tipos",
      expect.objectContaining({ name: "Retorno", location_kind: "in_person", location_details: "Rua B, 5" }),
    );
  });
});
