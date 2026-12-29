/**
 * POST /api/v1/messages numa conversa de número EXCLUÍDO — a resposta de uma
 * pessoa vai pela conversa do mesmo contato no número vivo, e nunca falha com
 * `channel_archived` quando há para onde ir.
 *
 * A REGRA de qual número é medida em
 * `lib/channels/conversa-de-numero-excluido.test.ts`; aqui se mede a PORTA:
 * quem é redirecionado, para qual conversa o handler recebe o envio, e o que
 * acontece quando ninguém decide (409 com as opções) ou a leitura falha
 * (segue como antes).
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: vi.fn(async () => null) }));
vi.mock("@/lib/api/auth-dual", () => ({ resolveAuthDual: vi.fn() }));
vi.mock("@/lib/ai/dispatcher/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({})) }));
vi.mock("@/lib/messaging/ritmo-do-envio-por-token", () => ({
  depsDoRitmo: vi.fn(async () => ({})),
  segurarEnvioPorToken: vi.fn(async () => null),
  registrarEnvioPorToken: vi.fn(async () => {}),
}));
vi.mock("@/lib/inbox/assumir-conversa-apos-envio", () => ({ assumirConversaAposEnvio: vi.fn(async () => {}) }));
vi.mock("@/lib/messaging/open-shared-contact-conversation", () => ({ openSharedContactConversation: vi.fn() }));
vi.mock("@/lib/channels/conversa-de-numero-excluido", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  numeroDaConversaExcluida: vi.fn(),
  conversaEmNumeroExcluido: vi.fn(async () => true),
}));
vi.mock("./_handler", () => ({ sendMessageHandler: vi.fn() }));

import { resolveAuthDual } from "@/lib/api/auth-dual";
import { conversaEmNumeroExcluido, numeroDaConversaExcluida } from "@/lib/channels/conversa-de-numero-excluido";
import { openSharedContactConversation } from "@/lib/messaging/open-shared-contact-conversation";

import { sendMessageHandler } from "./_handler";
import { POST } from "./route";

const ORG = "11111111-1111-4111-8111-111111111111";
const HISTORICO = "44444444-4444-4444-8444-444444444444";
const NOVA = "55555555-5555-4555-8555-555555555555";
const CONTATO = "66666666-6666-4666-8666-666666666666";
const NUMERO_A = "77777777-7777-4777-8777-777777777777";
const NUMERO_B = "88888888-8888-4888-8888-888888888888";
const EXCLUIDO = "33333333-3333-4333-8333-333333333333";

const mockedAuth = vi.mocked(resolveAuthDual);
const mockedLeitura = vi.mocked(numeroDaConversaExcluida);
const mockedAbrir = vi.mocked(openSharedContactConversation);
const mockedSend = vi.mocked(sendMessageHandler);

function autenticado(actor: { type: "user" | "api_token"; id: string }) {
  mockedAuth.mockResolvedValue({
    ok: true,
    organizationId: ORG,
    actor,
    supabase: {} as never,
    via: actor.type === "user" ? "session" : "token",
    ...(actor.type === "api_token" ? { scopes: ["mcp:write"], apiTokenId: actor.id } : {}),
  } as never);
}

function pedido(corpo: Record<string, unknown> = {}): NextRequest {
  return new NextRequest("http://localhost/api/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ conversation_id: HISTORICO, type: "text", body: "Oi!", ...corpo }),
  });
}

const opcao = (id: string, nome: string) => ({ id, display_name: nome, phone_number: "+5511999990000", tipo: null });

function arquivada(decisao: unknown) {
  return {
    arquivada: true as const,
    numeroExcluido: { id: EXCLUIDO, display_name: "Histórico importado" },
    contactId: CONTATO,
    decisao,
    opcoes: [opcao(NUMERO_A, "Vendas"), opcao(NUMERO_B, "Atendimento")],
    destino: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedSend.mockImplementation(async (_db, _ctx, input) => ({ id: "m1", status: "sent", conversation_id: input.conversation_id }) as never);
  mockedAbrir.mockResolvedValue({ conversation_id: NOVA, contact_id: CONTATO });
});

describe("POST /api/v1/messages — conversa de número excluído", () => {
  it("a resposta de uma pessoa sai pela conversa do mesmo contato no número decidido", async () => {
    autenticado({ type: "user", id: "u1" });
    mockedLeitura.mockResolvedValue(arquivada({ tipo: "numero", canalId: NUMERO_B, regra: "funil_do_negocio" }) as never);

    const res = await POST(pedido());

    expect(res.status).toBe(201);
    // O 4º argumento é a régua de alcance da sessão (`podeAbrirConversa`): a
    // conversa do contato no número vivo só é reaberta por quem a alcança.
    expect(mockedAbrir).toHaveBeenCalledWith(expect.anything(), ORG, {
      contact_id: CONTATO,
      channel_session_id: NUMERO_B,
    }, expect.any(Function));
    expect(mockedSend).toHaveBeenCalledTimes(1);
    expect(mockedSend.mock.calls[0]![2].conversation_id).toBe(NOVA);
    expect((await res.json()).data.conversation_id).toBe(NOVA);
  });

  it("o número escolhido no seletor chega à decisão", async () => {
    autenticado({ type: "user", id: "u1" });
    mockedLeitura.mockResolvedValue(arquivada({ tipo: "numero", canalId: NUMERO_A, regra: "escolhido" }) as never);

    await POST(pedido({ channel_session_id: NUMERO_A }));

    expect(mockedLeitura).toHaveBeenCalledWith(expect.anything(), ORG, HISTORICO, NUMERO_A);
    expect(mockedAbrir).toHaveBeenCalledWith(expect.anything(), ORG, {
      contact_id: CONTATO,
      channel_session_id: NUMERO_A,
    }, expect.any(Function));
  });

  it("sem regra que decida entre dois números: 409 com as opções, e nada é enviado", async () => {
    autenticado({ type: "user", id: "u1" });
    mockedLeitura.mockResolvedValue(arquivada({ tipo: "escolher", opcoes: [NUMERO_A, NUMERO_B] }) as never);

    const res = await POST(pedido());
    const corpo = await res.json();

    expect(res.status).toBe(409);
    expect(corpo.error.code).toBe("numero_de_envio_a_escolher");
    expect(corpo.error.details.opcoes.map((o: { id: string }) => o.id)).toEqual([NUMERO_A, NUMERO_B]);
    expect(mockedSend).not.toHaveBeenCalled();
    expect(mockedAbrir).not.toHaveBeenCalled();
  });

  it("sem número vivo nenhum: segue para o handler, que recusa como antes", async () => {
    autenticado({ type: "user", id: "u1" });
    mockedLeitura.mockResolvedValue(arquivada({ tipo: "sem_numero" }) as never);

    await POST(pedido());

    expect(mockedAbrir).not.toHaveBeenCalled();
    expect(mockedSend.mock.calls[0]![2].conversation_id).toBe(HISTORICO);
  });

  it("conversa de número vivo: nada muda, e a leitura completa nem acontece", async () => {
    autenticado({ type: "user", id: "u1" });
    vi.mocked(conversaEmNumeroExcluido).mockResolvedValueOnce(false);

    await POST(pedido());

    expect(mockedLeitura).not.toHaveBeenCalled();
    expect(mockedAbrir).not.toHaveBeenCalled();
    expect(mockedSend.mock.calls[0]![2].conversation_id).toBe(HISTORICO);
  });

  it("falha de leitura não trava o envio: a conversa pedida segue para o handler", async () => {
    autenticado({ type: "user", id: "u1" });
    mockedLeitura.mockRejectedValue(new Error("boom"));

    const res = await POST(pedido());

    expect(res.status).toBe(201);
    expect(mockedSend.mock.calls[0]![2].conversation_id).toBe(HISTORICO);
  });

  it("token (integração, automação) não é redirecionado: abrir conversa em outro número não é decisão dele", async () => {
    autenticado({ type: "api_token", id: "tok-1" });

    await POST(pedido());

    expect(mockedLeitura).not.toHaveBeenCalled();
    expect(mockedAbrir).not.toHaveBeenCalled();
    expect(mockedSend.mock.calls[0]![2].conversation_id).toBe(HISTORICO);
  });

  it("o número decidido recusa a conversa (contato sem WhatsApp): a recusa nomeada sobe", async () => {
    autenticado({ type: "user", id: "u1" });
    mockedLeitura.mockResolvedValue(arquivada({ tipo: "numero", canalId: NUMERO_B, regra: "unico_numero" }) as never);
    mockedAbrir.mockRejectedValue(new Error("numero_sem_whatsapp"));

    const res = await POST(pedido());

    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe("numero_sem_whatsapp");
    expect(mockedSend).not.toHaveBeenCalled();
  });
});
