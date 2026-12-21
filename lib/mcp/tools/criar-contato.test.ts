/**
 * crm_create_contact (21/12/2026): o escopo `contacts:write` cria contato de
 * verdade pelo MCP, pela MESMA regra da rota (`createContactHandler`), sem
 * enviar mensagem.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/types";
import { McpAuthError } from "@/lib/mcp/auth";
import type { McpContext } from "@/lib/mcp/types";

const h = vi.hoisted(() => ({ criar: vi.fn(), chave: vi.fn() }));

vi.mock("@/app/api/v1/contacts/_handler", () => ({
  createContactHandler: (...a: unknown[]) => h.criar(...a),
}));
vi.mock("@/lib/legal/perfil-do-pais", async () => {
  const actual = await vi.importActual<typeof import("@/lib/legal/perfil-do-pais")>(
    "@/lib/legal/perfil-do-pais",
  );
  return { ...actual, perfilDaOrganizacao: vi.fn(async () => actual.perfilDoPais("BR")) };
});
vi.mock("../idempotencia", () => ({
  comChaveDoPedido: (...a: unknown[]) => {
    h.chave(...a);
    return (a[3] as () => Promise<unknown>)();
  },
}));

import { allTools } from "./index";
import { catalogEntry } from "./catalog";
import { crmCreateContact } from "./criar-contato";

const ORG = "22222222-2222-4222-8222-222222222222";

function ctx(over: Partial<McpContext> = {}): McpContext {
  return {
    organizationId: ORG,
    role: "agent",
    actor: { type: "api_token", id: "tok-1" },
    apiTokenId: "tok-1",
    tokenScopes: ["mcp:read", "mcp:write", "contacts:write"],
    requestId: "req-1",
    supabase: {} as never,
    ...over,
  };
}

beforeEach(() => {
  h.chave.mockReset();
  h.criar.mockReset().mockResolvedValue({
    contact: {
      id: "contato-novo",
      name: "TESTE",
      display_name: null,
      email: null,
      phone_number: "+5511999998888",
      cpf_available: true,
      tags: [],
    },
    action: "created",
    conversa: { aberta: false, motivo: "sem_sessao" },
  });
});

describe("crm_create_contact", () => {
  it("está registrada, com catálogo, papel agent e escopo de escrita", () => {
    expect(allTools.some((t) => t.name === "crm_create_contact")).toBe(true);
    expect(catalogEntry("crm_create_contact")).toBeTruthy();
    expect(crmCreateContact.requiresRole).toBe("agent");
    expect(crmCreateContact.requiresScope).toBe("mcp:write");
  });

  it("com contacts:write cria pela regra da rota, org do CONTEXTO, sem mensagem e sem devolver o CPF", async () => {
    const r = (await crmCreateContact.handler(
      { name: "TESTE", phone_number: "(11) 99999-8888", cpf: "529.982.247-25" },
      ctx(),
    )) as Record<string, unknown>;

    expect(r).toMatchObject({ criado: true, contact_id: "contato-novo", mensagem_enviada: false });
    expect(JSON.stringify(r)).not.toContain("529");
    const [, contexto, input] = h.criar.mock.calls[0]!;
    expect(contexto).toMatchObject({ organization_id: ORG, actor: { type: "api_token", id: "tok-1" }, via: "token" });
    // A régua do país normaliza o telefone para o formato canônico.
    expect(input).toMatchObject({ name: "TESTE", phone_number: "+5511999998888", source: "manual" });
    expect(h.chave.mock.calls[0]?.[1]).toBe("crm_create_contact");
  });

  it("token SEM contacts:write → 403 nomeado, nada criado", async () => {
    await expect(
      crmCreateContact.handler({ name: "TESTE" }, ctx({ tokenScopes: ["mcp:read", "mcp:write"] })),
    ).rejects.toBeInstanceOf(McpAuthError);
    expect(h.criar).not.toHaveBeenCalled();
  });

  it("telefone já cadastrado → contact_exists com o id do existente, nada criado", async () => {
    h.criar.mockRejectedValueOnce(
      new ApiError(409, "contact_exists", { contact_id: "contato-antigo" }, "req-1", "Já existe um contato com este telefone."),
    );
    const r = (await crmCreateContact.handler({ name: "TESTE", phone_number: "+5511999998888" }, ctx())) as Record<
      string,
      unknown
    >;

    expect(r).toMatchObject({ permitido: false, motivo: "contact_exists", contact_id: "contato-antigo" });
  });

  it("documento inválido → dados_invalidos, nada criado", async () => {
    const r = (await crmCreateContact.handler({ name: "TESTE", cpf: "123.456.789-00" }, ctx())) as Record<
      string,
      unknown
    >;
    expect(r).toMatchObject({ permitido: false, motivo: "dados_invalidos" });
    expect(h.criar).not.toHaveBeenCalled();
  });

  it("dentro de um turno de atendimento recusa (o cliente da conversa já tem cadastro)", async () => {
    const r = (await crmCreateContact.handler(
      { name: "TESTE" },
      ctx({ contatoDoTurno: "33333333-3333-4333-8333-333333333333" }),
    )) as Record<string, unknown>;
    expect(r).toMatchObject({ permitido: false, motivo: "contato_ja_existe_na_conversa" });
    expect(h.criar).not.toHaveBeenCalled();
  });

  it("sem nome, telefone nem e-mail recusa", async () => {
    const r = (await crmCreateContact.handler({ city: "São Paulo" }, ctx())) as Record<string, unknown>;
    expect(r).toMatchObject({ permitido: false, motivo: "sem_identificacao" });
    expect(h.criar).not.toHaveBeenCalled();
  });

  it("o CPF não entra na auditoria da chamada", () => {
    expect(crmCreateContact.redigirParaAuditoria?.({ name: "A", cpf: "529.982.247-25" })).toEqual({
      name: "A",
      cpf: "[protegido]",
    });
  });
});
