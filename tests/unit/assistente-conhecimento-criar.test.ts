/**
 * conhecimento_criar_perguntas: o cartão do Vix para guardar um material de perguntas e respostas.
 * Isolamento no banco real: tests/invariants/assistente-escritas-so-no-clique.test.ts.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const gravar = vi.fn();
vi.mock("@/lib/ai/knowledge/gravar-fonte", () => ({ gravarFonteDeConhecimento: (...a: unknown[]) => gravar(...a) }));
vi.mock("@/lib/ai/embeddings/chave", () => ({ temChaveDeEmbedding: vi.fn(async () => true) }));

import { ESCRITAS_DO_CONSTRUTOR } from "@/lib/assistente/capacidades/construtor";
import type { ContextoDoAssistente } from "@/lib/assistente/tipos";

const ORG = "11111111-1111-4111-8111-111111111111";
const USER = "55555555-5555-4555-8555-555555555555";
const cap = ESCRITAS_DO_CONSTRUTOR.find((c) => c.nome === "conhecimento_criar_perguntas")!;

function db(existentes: unknown[]) {
  const filtros: Record<string, unknown> = {};
  const o: Record<string, unknown> = {};
  o.select = () => o;
  o.limit = () => o;
  o.eq = (c: string, v: unknown) => ((filtros[c] = v), o);
  o.then = (ok: (r: unknown) => unknown) => Promise.resolve({ data: existentes, error: null }).then(ok);
  return { cliente: { from: () => o } as unknown as SupabaseClient, filtros };
}
const ctx = (cliente: SupabaseClient): ContextoDoAssistente => ({
  orgId: ORG,
  userId: USER,
  papel: "manager",
  idioma: "pt-BR",
  requestId: "r1",
  db: cliente,
});
const PEDIDO = {
  nome: "Perguntas frequentes",
  itens: [
    { pergunta: "Qual o horário?", resposta: "Das 9h às 18h, de segunda a sexta." },
    { pergunta: "Aceitam Pix?", resposta: "Sim, Pix e cartão." },
  ],
};

beforeEach(() => gravar.mockReset());

describe("conhecimento_criar_perguntas", () => {
  it("é escrita de gerente, pela rota e pelo código da tela de Conhecimento", () => {
    expect(cap.nivel).toBe("escrever");
    expect(cap.papelMinimo).toBe("manager");
    expect(cap.rotaDaTela).toEqual({ caminho: "/api/v1/ai/knowledge/sources", metodo: "POST" });
    expect(cap.origem).toEqual({ tipo: "tela", handler: "lib/ai/knowledge/gravar-fonte.ts#gravarFonteDeConhecimento" });
  });

  it("limita o tamanho: no máximo 8 pares, resposta de até 800 caracteres, sem par vazio", () => {
    expect(cap.entrada.safeParse(PEDIDO).success).toBe(true);
    expect(cap.entrada.safeParse({ ...PEDIDO, itens: [] }).success).toBe(false);
    expect(cap.entrada.safeParse({ ...PEDIDO, itens: Array(9).fill(PEDIDO.itens[0]) }).success).toBe(false);
    expect(cap.entrada.safeParse({ ...PEDIDO, itens: [{ pergunta: "Qual?", resposta: "a".repeat(801) }] }).success).toBe(false);
    expect(cap.entrada.safeParse({ ...PEDIDO, itens: [{ pergunta: "  ", resposta: "ok ok" }] }).success).toBe(false);
  });

  it("o cartão mostra TODAS as respostas que serão gravadas, filtra pela empresa da sessão e não grava", async () => {
    const { cliente, filtros } = db([]);
    const r = await cap.preparar!(PEDIDO, ctx(cliente));
    expect(r.resumo).toContain("Perguntas frequentes");
    expect(r.resumo).toContain("Das 9h às 18h, de segunda a sexta.");
    expect(r.resumo).toContain("Sim, Pix e cartão.");
    expect(r.itens).toHaveLength(2);
    expect(filtros.organization_id).toBe(ORG);
    expect(gravar).not.toHaveBeenCalled();
  });

  it("nome já usado por material ativo: sem cartão", async () => {
    const { cliente } = db([{ id: "x" }]);
    await expect(cap.preparar!(PEDIDO, ctx(cliente))).rejects.toThrow("material_com_esse_nome");
  });

  it("grava na empresa da sessão, como pergunta/resposta, sem agente e com o usuário como autor", async () => {
    gravar.mockResolvedValue({ ok: true, id: "ks", itens: 2 });
    const r = await cap.executar(PEDIDO, ctx(db([]).cliente));
    expect(gravar).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG,
        userId: USER,
        agentId: null,
        tipo: "faq",
        nome: "Perguntas frequentes",
        itens: [
          { question: "Qual o horário?", answer: "Das 9h às 18h, de segunda a sexta.", tags: [], locale: "pt-BR" },
          { question: "Aceitam Pix?", answer: "Sim, Pix e cartão.", tags: [], locale: "pt-BR" },
        ],
      }),
    );
    expect(r).toEqual({ criado: true, perguntas: 2, indexacao_habilitada: true });
  });

  it("falha ao gravar: aviso em linguagem de gente, sem detalhe", async () => {
    gravar.mockResolvedValue({ ok: false, motivo: "falha_ao_criar" });
    const r = (await cap.executar(PEDIDO, ctx(db([]).cliente))) as { criado: boolean; aviso: string };
    expect(r.criado).toBe(false);
    expect(r.aviso).toMatch(/Não foi possível guardar o material/);
  });
});
