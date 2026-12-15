/**
 * GET /api/v1/conversations/[id]/numero-de-envio — o aviso do compositor numa
 * conversa de número excluído. A decisão é mockada (medida em
 * `lib/channels/conversa-de-numero-excluido.test.ts`); aqui se mede a porta:
 * quem não vê a conversa recebe 404, e a resposta diz o que a tela mostra.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/require-role", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({})) }));
vi.mock("@/lib/channels/conversa-de-numero-excluido", () => ({ numeroDaConversaExcluida: vi.fn() }));

import { requireRole } from "@/lib/auth/require-role";
import { numeroDaConversaExcluida } from "@/lib/channels/conversa-de-numero-excluido";
import { createClient } from "@/lib/supabase/server";

import { GET } from "./route";

const ORG = "22222222-2222-4222-8222-222222222222";
const USER = "11111111-1111-4111-8111-111111111111";
const CONVERSA = "33333333-3333-4333-8333-333333333333";

function sessao(linha: unknown) {
  const q: Record<string, unknown> = {};
  q.select = () => q;
  q.eq = () => q;
  q.maybeSingle = async () => ({ data: linha, error: null });
  vi.mocked(createClient).mockResolvedValue({ from: () => q } as never);
}

const chamar = (id = CONVERSA) =>
  GET(new NextRequest(`http://localhost/api/v1/conversations/${id}/numero-de-envio`), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireRole).mockResolvedValue({
    ok: true,
    user: { id: USER, idioma: "pt-BR" },
    org: { orgId: ORG, role: "agent" },
  } as never);
});

describe("GET numero-de-envio", () => {
  it("conversa que a sessão não vê: 404, sem decidir nada", async () => {
    sessao(null);
    const res = await chamar();
    expect(res.status).toBe(404);
    expect(numeroDaConversaExcluida).not.toHaveBeenCalled();
  });

  it("contato pessoal de outra pessoa: 404", async () => {
    sessao({ id: CONVERSA, contacts: { is_personal: true, personal_owner_user_id: "outra" } });
    expect((await chamar()).status).toBe(404);
  });

  it("conversa de número vivo: arquivada false", async () => {
    sessao({ id: CONVERSA, contacts: null });
    vi.mocked(numeroDaConversaExcluida).mockResolvedValue({ arquivada: false });
    expect((await (await chamar()).json()).data).toEqual({ arquivada: false });
  });

  it("conversa de número excluído: o número do histórico, o destino e se há escolha", async () => {
    sessao({ id: CONVERSA, contacts: null });
    vi.mocked(numeroDaConversaExcluida).mockResolvedValue({
      arquivada: true,
      numeroExcluido: { id: "h", display_name: "Histórico importado" },
      contactId: "c",
      decisao: { tipo: "numero", canalId: "n", regra: "funil_do_negocio" },
      opcoes: [],
      destino: { id: "n", display_name: "Atendimento", phone_number: "+551190000", tipo: null, regra: "funil_do_negocio", conversation_id: null },
    });
    const corpo = (await (await chamar()).json()).data;
    expect(vi.mocked(numeroDaConversaExcluida)).toHaveBeenCalledWith(expect.anything(), ORG, CONVERSA);
    expect(corpo).toMatchObject({
      arquivada: true,
      numero_excluido: { display_name: "Histórico importado" },
      destino: { id: "n", conversation_id: null },
      escolher: false,
    });
  });

  it("id que não é UUID: 404", async () => {
    expect((await chamar("x")).status).toBe(404);
  });
});
