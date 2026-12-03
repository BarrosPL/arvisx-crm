/**
 * agente_testar: o cartão do Vix para testar um agente com uma mensagem de exemplo (sem WhatsApp).
 * O isolamento no banco real fica em tests/invariants/assistente-escritas-so-no-clique.test.ts;
 * aqui, o desenho do cartão e o que volta da execução, com o motor do teste simulado.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const executar = vi.fn();
vi.mock("@/lib/ai/agents/executar-teste-da-versao", () => ({ executarTesteDaVersao: (...a: unknown[]) => executar(...a) }));

import { ESCRITAS_DO_CONSTRUTOR } from "@/lib/assistente/capacidades/construtor";
import type { ContextoDoAssistente } from "@/lib/assistente/tipos";

const ORG = "11111111-1111-4111-8111-111111111111";
const AGENTE = "22222222-2222-4222-8222-222222222222";
const VERSAO_RASCUNHO = "33333333-3333-4333-8333-333333333333";
const VERSAO_PUBLICADA = "44444444-4444-4444-8444-444444444444";
const cap = ESCRITAS_DO_CONSTRUTOR.find((c) => c.nome === "agente_testar")!;

function db(versoes: { id: string; version_number: number; status: string }[], agente: unknown = { id: AGENTE, name: "Atendente da loja", published_version_id: VERSAO_PUBLICADA }) {
  const filtros: Record<string, unknown[]> = {};
  const q = (tabela: string): Record<string, unknown> => {
    const o: Record<string, unknown> = {};
    for (const m of ["select", "is"]) o[m] = () => o;
    o.eq = (c: string, v: unknown) => ((filtros[`${tabela}.${c}`] ??= []).push(v), o);
    o.maybeSingle = async () => ({ data: agente, error: null });
    o.then = (ok: (r: unknown) => unknown) => Promise.resolve({ data: versoes, error: null }).then(ok);
    return o;
  };
  return { cliente: { from: (t: string) => q(t) } as unknown as SupabaseClient, filtros };
}

const ctx = (cliente: SupabaseClient): ContextoDoAssistente => ({
  orgId: ORG,
  userId: "55555555-5555-4555-8555-555555555555",
  papel: "admin",
  idioma: "pt-BR",
  requestId: "r1",
  db: cliente,
});

beforeEach(() => executar.mockReset());

describe("agente_testar", () => {
  it("é só do administrador, é escrita, e aponta para o código que a aba Teste executa", () => {
    expect(cap.nivel).toBe("escrever");
    expect(cap.papelMinimo).toBe("admin");
    expect(cap.origem).toEqual({ tipo: "tela", handler: "lib/ai/agents/executar-teste-da-versao.ts#executarTesteDaVersao" });
  });

  it("recusa agente sem id válido ou mensagem vazia/gigante", () => {
    expect(cap.entrada.safeParse({ agente_id: "x", mensagem: "oi" }).success).toBe(false);
    expect(cap.entrada.safeParse({ agente_id: AGENTE, mensagem: "  " }).success).toBe(false);
    expect(cap.entrada.safeParse({ agente_id: AGENTE, mensagem: "a".repeat(1001) }).success).toBe(false);
  });

  it("o cartão mostra o agente, a versão que a aba Teste usaria (rascunho antes da publicada) e a mensagem; não executa nada", async () => {
    const { cliente, filtros } = db([
      { id: VERSAO_PUBLICADA, version_number: 1, status: "published" },
      { id: VERSAO_RASCUNHO, version_number: 2, status: "draft" },
    ]);
    const rascunho = await cap.preparar!({ agente_id: AGENTE, mensagem: "Quanto custa?" }, ctx(cliente));
    expect(rascunho.resumo).toContain("Atendente da loja");
    expect(rascunho.resumo).toContain("v2 rascunho");
    expect(rascunho.resumo).toContain("Quanto custa?");
    expect(rascunho.itens).toEqual([{ id: AGENTE, rotulo: "Atendente da loja" }]);
    expect(executar).not.toHaveBeenCalled();
    expect(filtros["ai_agents.organization_id"]).toEqual([ORG]);
    expect(filtros["ai_agent_versions.organization_id"]).toEqual([ORG]);
  });

  it("agente que a sessão não enxerga: sem cartão", async () => {
    const { cliente } = db([], null);
    await expect(cap.preparar!({ agente_id: AGENTE, mensagem: "oi" }, ctx(cliente))).rejects.toThrow("agente_inexistente");
  });

  it("executa a versão certa, na empresa da sessão, e devolve só texto e a conferência", async () => {
    const { cliente } = db([{ id: VERSAO_PUBLICADA, version_number: 3, status: "published" }]);
    executar.mockResolvedValue({
      ok: true,
      payload: { status: "ok", final_text: "Custa R$ 50.", guardrails: { passou: true }, run_id: "segredo-interno" },
    });
    const r = await cap.executar({ agente_id: AGENTE, mensagem: "Quanto custa?" }, ctx(cliente));
    expect(executar).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG,
        agentId: AGENTE,
        versionId: VERSAO_PUBLICADA,
        amostra: { sample_message: "Quanto custa?" },
        ator: { userId: "55555555-5555-4555-8555-555555555555", apiTokenId: null },
      }),
    );
    expect(r).toEqual({ testado: true, situacao: "respondeu", conferencia_de_texto: "passou", resposta_do_agente: "Custa R$ 50." });
  });

  it("falha do teste: aviso sem detalhe do provedor", async () => {
    const { cliente } = db([{ id: VERSAO_PUBLICADA, version_number: 1, status: "published" }]);
    executar.mockResolvedValue({ ok: false, motivo: "falha_do_teste" });
    const r = (await cap.executar({ agente_id: AGENTE, mensagem: "oi" }, ctx(cliente))) as { testado: boolean; aviso: string };
    expect(r.testado).toBe(false);
    expect(r.aviso).toMatch(/Não foi possível executar o teste/);
  });
});
