/**
 * A fila de aprovação do agente de comentários (PR 5): o que a pessoa vê e o
 * que a tela pede às rotas `/api/v1/social-comments/sugestoes`. A regra
 * (revisão, prazo, ações ligadas, avisos) é do servidor e é medida lá; aqui se
 * mede que a tela manda a revisão que viu, só oferece na edição as ações que o
 * agente tem ligadas, mostra os avisos do texto com "Aprovar assim mesmo",
 * bloqueia o Aprovar direto quando a privada venceu e mostra a falha de uma
 * ação no cartão (não só num toast).
 */
import { beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  sucesso: vi.fn(),
  erro: vi.fn(),
  push: vi.fn(),
}));
vi.mock("@/lib/api/client", () => ({ apiClient: { get: h.get, post: h.post } }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("@/lib/i18n/IdiomaProvider", () => ({ useIdioma: () => "pt-BR" }));
vi.mock("sonner", () => ({ toast: { success: h.sucesso, error: h.erro } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock("@/hooks/channels/useChannelSessions", () => ({
  useChannelSessions: () => ({ data: [] }),
  channelLabel: () => "Instagram da loja",
}));

import type { Sugestao } from "@/lib/comentarios/agentes/fila";

import { FilaDeSugestoes } from "./FilaDeSugestoes";

const ID = "dddddddd-0000-4000-8000-000000000001";
const CANAL = "eeeeeeee-0000-4000-8000-000000000001";

function sugestao(extra: Partial<Sugestao> = {}): Sugestao {
  return {
    id: ID,
    revision: 3,
    estado: "aguardando",
    classe: "duvida",
    acoes: ["chamar_no_privado", "responder_publico"],
    texto_publico: "Te chamei no direct!",
    texto_privado: "Oi Maria, o preço é R$ 90.",
    motivo: "Pergunta de preço",
    veto: null,
    criada_em: "2026-12-15T10:00:00.000Z",
    agente: { id: "a1", nome: "Agente da loja" },
    acoes_permitidas: ["responder_publico", "chamar_no_privado", "passar_para_equipe", "sem_acao"],
    privada_vencida: false,
    prazo_da_privada: "2026-12-22T10:00:00.000Z",
    comentario: {
      id: "c1",
      rede: "instagram",
      channel_session_id: CANAL,
      autor: "maria",
      texto: "Quanto custa?",
      comentado_em: "2026-12-15T10:00:00.000Z",
      estado: "sugerido",
      motivo_da_equipe: null,
      anuncio: null,
      apagado_na_rede: false,
    },
    publicacao: { legenda: "Promoção de dezembro", link: "https://instagram.com/p/1" },
    ...extra,
  };
}

function montar(modo: "aprovar" | "equipe" = "aprovar") {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <FilaDeSugestoes modo={modo} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  cleanup();
  for (const f of Object.values(h)) f.mockReset();
});

it("mostra o cartão inteiro e aprova mandando a revisão que viu", async () => {
  h.get.mockResolvedValue({ data: [sugestao()], meta: { has_more: false } });
  h.post.mockResolvedValue({ data: { resultados: [{ acao: "responder_publico", ok: true, simulada: false }] } });
  montar();
  const cartao = await screen.findByTestId("sugestao");
  expect(h.get).toHaveBeenCalledWith("/api/v1/social-comments/sugestoes?fila=aprovar&limite=50");
  for (const texto of ["maria", "Quanto custa?", "Promoção de dezembro", "Pergunta de preço", "Te chamei no direct!", "Oi Maria, o preço é R$ 90."]) {
    expect(cartao.textContent).toContain(texto);
  }
  expect(within(cartao).getAllByTestId("acao-sugerida").map((e) => e.textContent)).toEqual(["Chamar no privado", "Responder em público"]);
  expect(within(cartao).getByTestId("prazo-da-privada")).toBeTruthy();

  fireEvent.click(within(cartao).getByRole("button", { name: "Aprovar" }));
  await waitFor(() => expect(h.post).toHaveBeenCalledWith(`/api/v1/social-comments/sugestoes/${ID}/aprovar`, { revision: 3 }));
  await waitFor(() => expect(h.sucesso).toHaveBeenCalledWith("Aprovada e executada."));
});

it("a edição só oferece as ações ligadas e manda acoes e textos", async () => {
  h.get.mockResolvedValue({ data: [sugestao()], meta: {} });
  h.post.mockResolvedValue({ data: { resultados: [{ acao: "responder_publico", ok: true, simulada: true }] } });
  montar();
  const cartao = await screen.findByTestId("sugestao");
  fireEvent.click(within(cartao).getByRole("button", { name: "Editar" }));
  const edicao = within(cartao).getByTestId("edicao-da-sugestao");
  expect(within(edicao).queryByLabelText("Criar contato e negócio")).toBeNull();
  expect(within(edicao).queryByLabelText("Ocultar")).toBeNull();
  fireEvent.click(within(edicao).getByLabelText("Chamar no privado"));
  fireEvent.change(within(edicao).getByLabelText("Resposta pública"), { target: { value: "Custa R$ 90!" } });
  fireEvent.click(within(cartao).getByRole("button", { name: "Salvar e aprovar" }));
  await waitFor(() =>
    expect(h.post).toHaveBeenCalledWith(`/api/v1/social-comments/sugestoes/${ID}/aprovar`, {
      revision: 3,
      edicao: { acoes: ["responder_publico"], texto_publico: "Custa R$ 90!", texto_privado: null },
    }),
  );
  await waitFor(() => expect(h.sucesso).toHaveBeenCalledWith("Aprovada. A conexão está em modo de registro: nada foi publicado."));
});

it("avisos do texto editado aparecem e 'Aprovar assim mesmo' confirma (P10)", async () => {
  h.get.mockResolvedValue({ data: [sugestao()], meta: {} });
  h.post
    .mockRejectedValueOnce(
      Object.assign(new Error("Confira o texto antes de aprovar."), {
        code: "avisos_na_edicao",
        details: { avisos: [{ campo: "texto_publico", tipo: "dado_pessoal", detalhe: "telefone" }] },
      }),
    )
    .mockResolvedValueOnce({ data: { resultados: [{ acao: "responder_publico", ok: true }] } });
  montar();
  const cartao = await screen.findByTestId("sugestao");
  fireEvent.click(within(cartao).getByRole("button", { name: "Editar" }));
  fireEvent.click(within(cartao).getByRole("button", { name: "Salvar e aprovar" }));
  const avisos = await within(cartao).findByTestId("avisos-da-edicao");
  expect(avisos.textContent).toContain("dado pessoal");
  fireEvent.click(within(avisos).getByRole("button", { name: "Aprovar assim mesmo" }));
  await waitFor(() => expect(h.post).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ confirmar_avisos: true })));
});

it("privada vencida: o Aprovar direto fica bloqueado e a edição abre sem a privada", async () => {
  h.get.mockResolvedValue({
    data: [sugestao({ estado: "vencida", privada_vencida: true, acoes_permitidas: ["responder_publico", "passar_para_equipe", "sem_acao"] })],
    meta: {},
  });
  montar();
  const cartao = await screen.findByTestId("sugestao");
  expect(within(cartao).getByTestId("privada-vencida")).toBeTruthy();
  expect((within(cartao).getByRole("button", { name: "Aprovar" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(within(cartao).getByRole("button", { name: "Editar" }));
  expect(within(cartao).queryByLabelText("Mensagem privada")).toBeNull();
  expect((within(cartao).getByLabelText("Responder em público") as HTMLInputElement).checked).toBe(true);
});

it("falha de uma ação fica no cartão, com o que saiu e o que não saiu", async () => {
  h.get.mockResolvedValue({ data: [sugestao()], meta: {} });
  h.post.mockResolvedValue({
    data: {
      resultados: [
        { acao: "chamar_no_privado", ok: false, code: "contato_bloqueado", mensagem: "Esta pessoa pediu para não receber mensagens." },
        { acao: "responder_publico", ok: false, pulada: true, code: "pulada" },
      ],
    },
  });
  montar();
  const cartao = await screen.findByTestId("sugestao");
  fireEvent.click(within(cartao).getByRole("button", { name: "Aprovar" }));
  const lista = await within(cartao).findByTestId("resultados-da-aprovacao");
  expect(lista.textContent).toContain("Esta pessoa pediu para não receber mensagens.");
  expect(lista.textContent).toContain("não executada");
  expect(h.erro).toHaveBeenCalled();
});

it("descartar manda a revisão; 'Responder eu mesmo' descarta e leva à lista da conexão", async () => {
  h.get.mockResolvedValue({ data: [sugestao()], meta: {} });
  h.post.mockResolvedValue({ data: { estado: "descartada" } });
  montar();
  const cartao = await screen.findByTestId("sugestao");
  fireEvent.click(within(cartao).getByRole("button", { name: "Responder eu mesmo" }));
  await waitFor(() => expect(h.post).toHaveBeenCalledWith(`/api/v1/social-comments/sugestoes/${ID}/descartar`, { revision: 3 }));
  await waitFor(() => expect(h.push).toHaveBeenCalledWith(`/app/inbox/comentarios?canal=${CANAL}`));
});

it("fila vazia e sub-tela 'Com a equipe' com o motivo", async () => {
  h.get.mockResolvedValueOnce({ data: [], meta: {} });
  montar();
  expect(await screen.findByTestId("fila-vazia")).toBeTruthy();
  cleanup();
  h.get.mockResolvedValueOnce({
    data: [sugestao({ estado: "executada", comentario: { ...sugestao().comentario, estado: "com_a_equipe", motivo_da_equipe: "Reclamação de entrega" } })],
    meta: {},
  });
  montar("equipe");
  const cartao = await screen.findByTestId("sugestao");
  expect(h.get).toHaveBeenLastCalledWith("/api/v1/social-comments/sugestoes?fila=equipe&limite=50");
  expect(within(cartao).getByText("Reclamação de entrega")).toBeTruthy();
  expect(within(cartao).queryByRole("button", { name: "Aprovar" })).toBeNull();
  expect(within(cartao).getByRole("link", { name: "Responder na lista de comentários" })).toBeTruthy();
});
