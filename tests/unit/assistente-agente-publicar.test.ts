/**
 * agente_publicar: a ÚNICA ação do Vix cujo efeito chega ao cliente final.
 *
 * Mede a exceção da régua (só pelo nome, com cartão reforçado), o cartão (diz
 * que o agente vai responder clientes reais e mostra o canal), a permissão
 * (administrador), o módulo de escritas desligado e a execução pelo MESMO
 * código do botão Publicar (simulado aqui).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const publicar = vi.fn();
vi.mock("@/lib/ai/agents/publicar-pela-tela", () => ({ publicarVersaoDoAgente: (...a: unknown[]) => publicar(...a) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({ admin: true })) }));

import { ESCRITAS_DA_PUBLICACAO, trocarDependenciasDaPublicacao } from "@/lib/assistente/capacidades/publicacao";
import { alcancaClienteFinal, recusadaPorAlcancarClienteFinal } from "@/lib/assistente/cliente-final";
import { proporEscrita, type DependenciasDoExecutor } from "@/lib/assistente/executor";
import type { Capacidade, ContextoDoAssistente, PapelHumano } from "@/lib/assistente/tipos";

const ORG = "11111111-1111-4111-8111-111111111111";
const EU = "22222222-2222-4222-8222-222222222222";
const AGENTE = "33333333-3333-4333-8333-333333333333";
const V1 = "44444444-4444-4444-8444-444444444444";
const V2 = "55555555-5555-4555-8555-555555555555";
const CANAL = "66666666-6666-4666-8666-666666666666";
const cap = ESCRITAS_DA_PUBLICACAO[0]!;

function banco(opcoes: { agente?: unknown; versoes?: unknown[]; canal?: unknown } = {}) {
  const filtros: string[] = [];
  const q = (tabela: string): Record<string, unknown> => {
    const o: Record<string, unknown> = {};
    for (const m of ["select", "is"]) o[m] = () => o;
    o.eq = (c: string, v: unknown) => (filtros.push(`${tabela}.${c}=${String(v)}`), o);
    o.maybeSingle = async () => ({
      data: tabela === "ai_agents" ? (opcoes.agente ?? null) : tabela === "channel_sessions" ? (opcoes.canal ?? null) : null,
      error: null,
    });
    o.then = (ok: (x: unknown) => unknown) => Promise.resolve({ data: opcoes.versoes ?? [], error: null }).then(ok);
    return o;
  };
  return { cliente: { from: (t: string) => q(t) } as unknown as SupabaseClient, filtros };
}

const agente = { id: AGENTE, name: "Atendente da loja", published_version_id: V1 };
const versoes = [
  { id: V1, version_number: 1, status: "published", channel_session_id: CANAL },
  { id: V2, version_number: 2, status: "draft", channel_session_id: CANAL },
];
const canal = { id: CANAL, display_name: "WhatsApp da loja", phone_number: "+5511999990000", status: "WORKING" };

const ctx = (db: SupabaseClient, papel: PapelHumano = "admin"): ContextoDoAssistente => ({
  orgId: ORG,
  userId: EU,
  papel,
  idioma: "pt-BR",
  requestId: "r1",
  db,
});

function deps(escritasLigadas = true): DependenciasDoExecutor {
  return {
    catalogo: ESCRITAS_DA_PUBLICACAO as Capacidade[],
    foraDoPlano: async () => false,
    modulosLigados: [],
    capacidadesDaEmpresa: [],
    escritasLigadas,
    limiteDeLote: 5,
    auditar: () => undefined,
    gravarCartao: async () => "cartao",
  };
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => trocarDependenciasDaPublicacao(null));

describe("a exceção da régua", () => {
  it("alcança o cliente final, mas é liberada: nome listado, cartão reforçado, declarada", () => {
    expect(alcancaClienteFinal(cap)).toBe(true);
    expect(cap.nivel).toBe("sensivel");
    expect(cap.alcanceNoClienteFinal).toBe("liga_agente");
    expect(recusadaPorAlcancarClienteFinal(cap)).toBe(false);
  });

  it("a mesma capacidade sem o cartão reforçado é recusada pelo executor", async () => {
    const fraca = { ...cap, nivel: "escrever" as const };
    const r = await proporEscrita("agente_publicar", { agente_id: AGENTE }, "conversa", ctx(banco().cliente), {
      ...deps(),
      catalogo: [fraca],
    });
    expect(r).toEqual({ ok: false, motivo: "alcanca_cliente_final" });
  });

  it("só administrador", async () => {
    const r = await proporEscrita("agente_publicar", { agente_id: AGENTE }, "conversa", ctx(banco().cliente, "manager"), deps());
    expect(r).toEqual({ ok: false, motivo: "papel_insuficiente" });
  });

  it("com o módulo de escritas desligado, não monta cartão", async () => {
    const r = await proporEscrita("agente_publicar", { agente_id: AGENTE }, "conversa", ctx(banco().cliente), deps(false));
    expect(r).toEqual({ ok: false, motivo: "escritas_desligadas" });
  });
});

describe("o cartão reforçado", () => {
  it("diz que o agente vai responder clientes reais, mostra o canal e pede a palavra; não publica", async () => {
    const { cliente, filtros } = banco({ agente, versoes, canal });
    const r = await cap.preparar!({ agente_id: AGENTE }, ctx(cliente));
    expect(r.resumo).toContain("Publicar o agente “Atendente da loja” (v2, no lugar da versão que está no ar).");
    expect(r.resumo).toContain("passa a responder clientes reais");
    expect(r.resumo).toContain("- WhatsApp da loja (conectado)");
    expect(r.resumo).toContain("digite a palavra confirmar");
    expect(publicar).not.toHaveBeenCalled();
    expect(filtros).toContain(`ai_agents.organization_id=${ORG}`);
    expect(filtros).toContain(`channel_sessions.organization_id=${ORG}`);
  });

  it("sem canal ligado, o cartão avisa", async () => {
    const r = await cap.preparar!(
      { agente_id: AGENTE },
      ctx(banco({ agente: { ...agente, published_version_id: null }, versoes: [{ ...versoes[1], channel_session_id: null }] }).cliente),
    );
    expect(r.resumo).toContain("Nenhum canal ligado a esta versão");
    expect(r.resumo).not.toContain("no lugar da versão");
  });

  it("sem rascunho (o que está no ar já é o último) ou agente que a sessão não vê: sem cartão", async () => {
    await expect(cap.preparar!({ agente_id: AGENTE }, ctx(banco({ agente, versoes: [versoes[0]] }).cliente))).rejects.toThrow(
      "nada_para_publicar",
    );
    await expect(cap.preparar!({ agente_id: AGENTE }, ctx(banco().cliente))).rejects.toThrow("agente_inexistente");
  });
});

describe("a execução", () => {
  it("publica o rascunho pelo código do botão Publicar, com a pessoa como autora", async () => {
    publicar.mockResolvedValue({ ok: true, data: { agent_id: AGENTE, version_id: V2 } });
    const r = await cap.executar({ agente_id: AGENTE }, ctx(banco({ agente, versoes, canal }).cliente));
    expect(r).toEqual({ publicado: true, versao: 2 });
    const [cliente, quem, agenteId, versaoId] = publicar.mock.calls[0]!;
    expect(cliente).toEqual({ admin: true });
    expect(quem).toMatchObject({ organizationId: ORG, actorUserId: EU });
    expect([agenteId, versaoId]).toEqual([AGENTE, V2]);
  });

  it("recusa da publicação vira aviso em palavras da pessoa", async () => {
    publicar.mockResolvedValue({ ok: false, code: "credential_missing", status: 422, message: "Validação de publish falhou." });
    const r = await cap.executar({ agente_id: AGENTE }, ctx(banco({ agente, versoes, canal }).cliente));
    expect(r).toMatchObject({ publicado: false, codigo: "credential_missing" });
    expect((r as { aviso: string }).aviso).toMatch(/chave de IA/);
  });
});
