/**
 * Editar o nome no inbox renomeia o título dos negócios ABERTOS que levavam o
 * nome antigo (pedido do dono do produto, 21/12/2026).
 *
 * Chama o handler real (`patchContactHandler`) com um cliente fake que APLICA os
 * filtros `eq` sobre uma tabela em memória: um negócio de outro contato ou de
 * outra organização só fica de fora se o handler filtrar.
 *
 * ─── SABOTAGEM (o que faz este arquivo ficar vermelho) ─────────────────────
 * - Tirar `.eq("status", "open")`: o negócio ganho é renomeado.
 * - Tirar `.eq("organization_id", ...)` ou `.eq("contact_id", ...)`: o negócio
 *   de outra organização / de outro contato é renomeado.
 * - Trocar a igualdade por "contém": "Maria — implante" é renomeado.
 * - Sincronizar sem o pedido (`sincronizar_negocios`): o caso "sem pedido" cai.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { updateLeadHandler } from "@/app/api/v1/leads/_handler";
import { phoneForDisplay } from "@/lib/channels/phone-variants";
import { contactPatchSchema } from "@/lib/schemas/contacts";

import { patchContactHandler } from "../_handler";

vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => undefined) }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc: () => Promise.resolve({ error: null }) }),
}));
vi.mock("@/lib/atendimento/origem", () => ({ observeServiceOrigin: vi.fn(async () => null) }));
vi.mock("@/app/api/v1/leads/_handler", () => ({
  updateLeadHandler: vi.fn(async () => ({})),
}));

const ORG = "22222222-2222-4222-8222-222222222222";
const OUTRA_ORG = "33333333-3333-4333-8333-333333333333";
const CONTATO = "44444444-4444-4444-8444-444444444444";
const OUTRO_CONTATO = "55555555-5555-4555-8555-555555555555";

const CTX = {
  organization_id: ORG,
  actor: { type: "user" as const, id: "11111111-1111-4111-8111-111111111111" },
  requestId: "req-1",
  idioma: "pt-BR" as const,
};

type Linha = Record<string, unknown>;

function fakeSupabase(ficha: Linha, negocios: Linha[]) {
  const cliente = {
    from: (tabela: string) => {
      const filtros: Array<[string, unknown]> = [];
      let gravado: Linha | null = null;
      const linhas = () =>
        (tabela === "crm_leads" ? negocios : tabela === "contacts" ? [ficha] : []).filter((l) =>
          filtros.every(([c, v]) => l[c] === v),
        );
      const q: Record<string, unknown> = {
        select: () => q,
        eq: (c: string, v: unknown) => {
          filtros.push([c, v]);
          return q;
        },
        limit: () => q,
        update: (v: Linha) => {
          gravado = v;
          return q;
        },
        maybeSingle: async () => {
          const l = linhas()[0] ?? null;
          return { data: l && gravado ? { ...l, ...gravado } : l, error: null };
        },
        then: (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) =>
          Promise.resolve({ data: linhas(), error: null }).then(ok, ko),
      };
      return q;
    },
    rpc: () => Promise.resolve({ data: null, error: null }),
  };
  return cliente;
}

const FICHA: Linha = {
  id: CONTATO,
  organization_id: ORG,
  is_anonymized: false,
  tags: [],
  email: null,
  phone_number: "+5511999998888",
  name: "Maria",
  display_name: "Mari do Zap",
  address_book_name: null,
  consent: {},
  custom_fields: {},
};

function negocio(id: string, extra: Linha): Linha {
  return {
    id,
    organization_id: ORG,
    contact_id: CONTATO,
    status: "open",
    title: "Maria",
    ...extra,
  };
}

function renomeados(): Array<{ id: string; title: unknown }> {
  return vi
    .mocked(updateLeadHandler)
    .mock.calls.map((c) => ({ id: c[2], title: (c[3] as Linha).title }));
}

beforeEach(() => {
  vi.mocked(updateLeadHandler).mockReset();
  vi.mocked(updateLeadHandler).mockResolvedValue({});
});

describe("PATCH de contato — o nome novo chega ao título dos negócios", () => {
  it("renomeia só os ABERTOS deste contato e desta organização cujo título é o nome antigo (ou vazio)", async () => {
    const supabase = fakeSupabase(FICHA, [
      negocio("aberto-igual", {}),
      negocio("aberto-caixa-diferente", { title: "  maria " }),
      negocio("aberto-vazio", { title: "" }),
      negocio("aberto-do-canal", { title: "Novo contato pelo WhatsApp" }),
      negocio("aberto-pushname", { title: "Mari do Zap" }),
      negocio("ganho", { status: "won" }),
      negocio("perdido", { status: "lost" }),
      negocio("titulo-proprio", { title: "Maria — implante" }),
      negocio("outro-contato", { contact_id: OUTRO_CONTATO }),
      negocio("outra-org", { organization_id: OUTRA_ORG }),
    ]);

    await patchContactHandler(supabase as never, CTX, CONTATO, {
      name: "Maria Souza",
      sincronizar_negocios: true,
    } as never);

    expect(renomeados()).toEqual([
      { id: "aberto-igual", title: "Maria Souza" },
      { id: "aberto-caixa-diferente", title: "Maria Souza" },
      { id: "aberto-vazio", title: "Maria Souza" },
      { id: "aberto-do-canal", title: "Maria Souza" },
      { id: "aberto-pushname", title: "Maria Souza" },
    ]);
    // A gravação é a do PATCH de negócio: mesmo contexto (organização, ator, request).
    expect(vi.mocked(updateLeadHandler).mock.calls[0]?.[1]).toMatchObject({ organization_id: ORG });
  });

  it("sem nome antes, o título que era o rótulo (telefone formatado) acompanha", async () => {
    const supabase = fakeSupabase({ ...FICHA, name: null, display_name: null }, [
      negocio("pelo-telefone", { title: phoneForDisplay("+5511999998888") }),
      negocio("telefone-cru", { title: "+5511999998888" }),
      negocio("outro-titulo", { title: "Orçamento" }),
    ]);

    await patchContactHandler(supabase as never, CTX, CONTATO, {
      name: "João",
      sincronizar_negocios: true,
    } as never);

    const ids = renomeados().map((r) => r.id);
    expect(ids).toContain("pelo-telefone");
    expect(ids).toContain("telefone-cru");
    expect(ids).not.toContain("outro-titulo");
  });

  it("sem o pedido (`sincronizar_negocios`), o PATCH de nome não toca em negócio nenhum", async () => {
    const supabase = fakeSupabase(FICHA, [negocio("aberto-igual", {})]);

    await patchContactHandler(supabase as never, CTX, CONTATO, { name: "Maria Souza" } as never);

    expect(updateLeadHandler).not.toHaveBeenCalled();
  });

  it("nome igual ao de antes não renomeia nada", async () => {
    const supabase = fakeSupabase(FICHA, [negocio("aberto-vazio", { title: "" })]);

    await patchContactHandler(supabase as never, CTX, CONTATO, {
      name: "Maria",
      sincronizar_negocios: true,
    } as never);

    expect(updateLeadHandler).not.toHaveBeenCalled();
  });

  it("a falha num negócio não derruba o nome já gravado", async () => {
    vi.mocked(updateLeadHandler).mockRejectedValueOnce(new Error("boom"));
    const supabase = fakeSupabase(FICHA, [negocio("a", {}), negocio("b", {})]);

    const contato = await patchContactHandler(supabase as never, CTX, CONTATO, {
      name: "Maria Souza",
      sincronizar_negocios: true,
    } as never);

    expect(contato.name).toBe("Maria Souza");
    expect(updateLeadHandler).toHaveBeenCalledTimes(2);
  });
});

describe("contactPatchSchema — nome aparado", () => {
  it("apara as pontas do nome", () => {
    expect(contactPatchSchema.parse({ name: "  Ana Lima  " }).name).toBe("Ana Lima");
  });

  it("recusa nome só com espaços", () => {
    expect(contactPatchSchema.safeParse({ name: "   " }).success).toBe(false);
  });

  it("aceita o pedido de sincronizar os negócios", () => {
    expect(
      contactPatchSchema.parse({ name: "Ana", sincronizar_negocios: true }).sincronizar_negocios,
    ).toBe(true);
  });
});
