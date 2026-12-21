/**
 * O Vix configura funil, respostas rápidas e etiquetas (onda 1): funil_criar,
 * funil_alterar, etapa_alterar, resposta_rapida_editar, etiqueta_criar,
 * etiqueta_renomear.
 *
 * Mede o cartão (o que a pessoa lê antes do clique, sem efeito), a execução pelo
 * MESMO código da tela (simulado aqui), a permissão, o módulo de escritas
 * desligado e a régua do cliente final.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const lerFunis = vi.fn();
const criarFunil = vi.fn();
const alterarFunil = vi.fn();
const lerFunil = vi.fn();
const atualizarEtapa = vi.fn();
const alterarTemplate = vi.fn();
const operar = vi.fn();
const mfa = vi.fn(async () => false);
vi.mock("@/app/api/v1/pipelines/_funis", () => ({ lerFunis: (...a: unknown[]) => lerFunis(...a) }));
vi.mock("@/lib/pipelines/operacoes-do-funil", () => ({
  criarFunil: (...a: unknown[]) => criarFunil(...a),
  alterarFunil: (...a: unknown[]) => alterarFunil(...a),
}));
vi.mock("@/lib/leads/stage-operations", () => ({
  lerFunil: (...a: unknown[]) => lerFunil(...a),
  atualizarEtapa: (...a: unknown[]) => atualizarEtapa(...a),
}));
vi.mock("@/lib/templates/alterar-template", () => ({ alterarTemplate: (...a: unknown[]) => alterarTemplate(...a) }));
vi.mock("@/lib/tags/operar-vocabulario", () => ({ operarVocabularioDeTags: (...a: unknown[]) => operar(...a) }));
vi.mock("@/lib/auth/server", () => ({ mfaEmDivida: () => mfa() }));

import { ESCRITAS_DE_CONFIGURACAO } from "@/lib/assistente/capacidades/configuracao";
import { recusadaPorAlcancarClienteFinal } from "@/lib/assistente/cliente-final";
import { proporEscrita, type DependenciasDoExecutor } from "@/lib/assistente/executor";
import type { Capacidade, ContextoDoAssistente, PapelHumano } from "@/lib/assistente/tipos";
import { ApiError } from "@/lib/api/types";

const ORG = "11111111-1111-4111-8111-111111111111";
const EU = "22222222-2222-4222-8222-222222222222";
const F1 = "33333333-3333-4333-8333-333333333333";
const F2 = "44444444-4444-4444-8444-444444444444";
const E1 = "55555555-5555-4555-8555-555555555555";
const E2 = "66666666-6666-4666-8666-666666666666";
const E3 = "77777777-7777-4777-8777-777777777777";
const R1 = "88888888-8888-4888-8888-888888888888";

const cap = (nome: string) => ESCRITAS_DE_CONFIGURACAO.find((c) => c.nome === nome)!;

const funil = (id: string, name: string, position: number, extra = {}) => ({
  id,
  name,
  slug: name.toLowerCase(),
  description: null,
  position,
  is_default: false,
  is_client_pipeline: false,
  is_archived: false,
  ...extra,
});
const etapa = (id: string, name: string, position: number) => ({ id, name, slug: name, position, is_won: false, is_lost: false, is_archived: false });

/** Banco simulado: uma linha para `message_templates` e a página de etiquetas da função. */
function banco(opcoes: { resposta?: unknown; etiquetas?: string[] } = {}) {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq"]) q[m] = () => q;
  q.maybeSingle = async () => ({ data: opcoes.resposta ?? null, error: null });
  return {
    from: () => q,
    rpc: async () => ({
      data: { items: (opcoes.etiquetas ?? []).map((tag) => ({
        tag,
        uso_em_contatos: 0,
        uso_em_leads: 0,
        uso_em_conversas: 0,
        em_regras: 0,
        cor: null,
        descricao: null,
        no_vocabulario: true,
      })), total: 0 },
      error: null,
    }),
  } as unknown as SupabaseClient;
}

const ctx = (db: SupabaseClient, papel: PapelHumano = "manager"): ContextoDoAssistente => ({
  orgId: ORG,
  userId: EU,
  papel,
  idioma: "pt-BR",
  requestId: "r1",
  db,
});

function deps(escritasLigadas = true): DependenciasDoExecutor {
  return {
    catalogo: ESCRITAS_DE_CONFIGURACAO as Capacidade[],
    foraDoPlano: async () => false,
    modulosLigados: [],
    capacidadesDaEmpresa: [],
    escritasLigadas,
    limiteDeLote: 5,
    auditar: () => undefined,
    gravarCartao: async () => "cartao",
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mfa.mockResolvedValue(false);
});

describe("a régua e as portas", () => {
  it("nenhuma alcança o cliente final; todas são escrita pela tela", () => {
    for (const c of ESCRITAS_DE_CONFIGURACAO) {
      expect(recusadaPorAlcancarClienteFinal(c), c.nome).toBe(false);
      expect(c.nivel, c.nome).toBe("escrever");
      expect(c.origem.tipo, c.nome).toBe("tela");
    }
  });

  it.each([
    ["funil_criar", { nome: "Pós-venda" }],
    ["funil_alterar", { funil_id: F1, nome: "Vendas" }],
    ["etapa_alterar", { funil_id: F1, etapa_id: E1, nome: "Contato" }],
    ["etiqueta_criar", { nome: "vip" }],
    ["etiqueta_renomear", { nome_atual: "vip", nome_novo: "cliente vip" }],
  ])("%s é de gerente: atendente recebe recusa de papel, sem cartão", async (nome, entrada) => {
    const r = await proporEscrita(nome, entrada, "conversa", ctx(banco(), "agent"), deps());
    expect(r).toEqual({ ok: false, motivo: "papel_insuficiente" });
  });

  it("com o módulo de escritas desligado, nenhuma monta cartão", async () => {
    for (const [nome, entrada] of [
      ["funil_criar", { nome: "Pós-venda" }],
      ["resposta_rapida_editar", { resposta_id: R1, titulo: "Oi" }],
      ["etiqueta_criar", { nome: "vip" }],
    ] as const) {
      const r = await proporEscrita(nome, entrada, "conversa", ctx(banco()), deps(false));
      expect(r, nome).toEqual({ ok: false, motivo: "escritas_desligadas" });
    }
  });
});

describe("funil_criar e funil_alterar", () => {
  it("o cartão diz que nasce com as etapas iniciais; não grava", async () => {
    lerFunis.mockResolvedValue([funil(F1, "Vendas", 1000)]);
    const r = await cap("funil_criar").preparar!({ nome: "Pós-venda" }, ctx(banco()));
    expect(r.resumo).toContain("Criar o funil “Pós-venda”");
    expect(r.resumo).toContain("etapas iniciais");
    expect(criarFunil).not.toHaveBeenCalled();
  });

  it("nome repetido: sem cartão", async () => {
    lerFunis.mockResolvedValue([funil(F1, "Vendas", 1000)]);
    await expect(cap("funil_criar").preparar!({ nome: "Vendas" }, ctx(banco()))).rejects.toThrow();
  });

  it("executa pela operação da tela, com a pessoa como autora", async () => {
    criarFunil.mockResolvedValue({ ok: true, pipelineId: F2, funis: [] });
    const db = banco();
    expect(await cap("funil_criar").executar({ nome: "Pós-venda" }, ctx(db))).toEqual({ criado: true, nome: "Pós-venda" });
    expect(criarFunil).toHaveBeenCalledWith(db, expect.objectContaining({ organizationId: ORG, actorUserId: EU }), {
      name: "Pós-venda",
      description: null,
    });
  });

  it("alterar mostra nome e ordem de antes e depois", async () => {
    lerFunis.mockResolvedValue([funil(F1, "Vendas", 1000), funil(F2, "Pós-venda", 2000)]);
    const r = await cap("funil_alterar").preparar!({ funil_id: F2, nome: "Clientes", depois_de_funil_id: null }, ctx(banco()));
    expect(r.resumo).toContain("Nome: Pós-venda → Clientes");
    expect(r.resumo).toContain("Ordem: Vendas, Pós-venda → Clientes, Vendas");
  });

  it("funil arquivado ou de outra empresa: sem cartão", async () => {
    lerFunis.mockResolvedValue([funil(F1, "Vendas", 1000, { is_archived: true })]);
    await expect(cap("funil_alterar").preparar!({ funil_id: F1, nome: "X" }, ctx(banco()))).rejects.toThrow("funil_inexistente");
  });

  it("recusa da tela vira aviso", async () => {
    alterarFunil.mockResolvedValue({ ok: false, code: "state_conflict", status: 409, message: "mudou" });
    expect(await cap("funil_alterar").executar({ funil_id: F1, depois_de_funil_id: F2 }, ctx(banco()))).toEqual({
      alterado: false,
      aviso: "mudou",
    });
    expect(alterarFunil.mock.calls[0]![3]).toEqual({ depois_de: F2 });
  });
});

describe("etapa_alterar", () => {
  const etapas = [etapa(E1, "Novo", 1000), etapa(E2, "Proposta", 2000), etapa(E3, "Ganho", 3000)];

  it("o cartão mostra a ordem das colunas antes e depois e diz que os negócios ficam", async () => {
    lerFunil.mockResolvedValue(etapas);
    const r = await cap("etapa_alterar").preparar!({ funil_id: F1, etapa_id: E3, depois_de_etapa_id: E1 }, ctx(banco()));
    expect(r.resumo).toContain("Ordem das colunas: Novo, Proposta, Ganho → Novo, Ganho, Proposta");
    expect(r.resumo).toContain("Os negócios continuam na mesma etapa.");
    expect(atualizarEtapa).not.toHaveBeenCalled();
  });

  it("vizinho que não existe: sem cartão", async () => {
    lerFunil.mockResolvedValue(etapas);
    await expect(
      cap("etapa_alterar").preparar!({ funil_id: F1, etapa_id: E3, depois_de_etapa_id: R1 }, ctx(banco())),
    ).rejects.toThrow("vizinho_inexistente");
  });

  it("executa pela operação da tela; recusa da tela vira aviso", async () => {
    atualizarEtapa.mockRejectedValueOnce(new ApiError(422, "unprocessable_entity", undefined, "r1", "Nome repetido."));
    expect(await cap("etapa_alterar").executar({ funil_id: F1, etapa_id: E2, nome: "Novo" }, ctx(banco()))).toEqual({
      alterada: false,
      aviso: "Nome repetido.",
    });
    atualizarEtapa.mockResolvedValueOnce({ funil: { etapas: [] }, updates: [] });
    expect(await cap("etapa_alterar").executar({ funil_id: F1, etapa_id: E2, nome: "Orçamento" }, ctx(banco()))).toEqual({
      alterada: true,
    });
    expect(atualizarEtapa.mock.calls[1]![1]).toEqual({ pipelineId: F1, stageId: E2, pedido: { name: "Orçamento" } });
  });
});

describe("resposta_rapida_editar", () => {
  const minha = { id: R1, title: "Boas-vindas", body: "Olá! Como posso ajudar?", shortcut: "/oi", owner_user_id: EU };
  const daEquipe = { ...minha, owner_user_id: null };

  it("o cartão mostra antes e depois e diz que nada é enviado", async () => {
    const r = await cap("resposta_rapida_editar").preparar!(
      { resposta_id: R1, mensagem: "Oi! Em que posso ajudar hoje?", atalho: null },
      ctx(banco({ resposta: minha }), "agent"),
    );
    expect(r.resumo).toContain("Atalho: /oi → —");
    expect(r.resumo).toContain("Texto antes: “Olá! Como posso ajudar?”");
    expect(r.resumo).toContain("Texto depois: “Oi! Em que posso ajudar hoje?”");
    expect(r.resumo).toContain("nada é enviado a ninguém");
    expect(alterarTemplate).not.toHaveBeenCalled();
  });

  it("a da equipe só gerente altera; a de outra pessoa, ninguém pelo Vix", async () => {
    await expect(
      cap("resposta_rapida_editar").preparar!({ resposta_id: R1, titulo: "X" }, ctx(banco({ resposta: daEquipe }), "agent")),
    ).rejects.toThrow("so_gerente_altera_resposta_da_equipe");
    await expect(
      cap("resposta_rapida_editar").preparar!(
        { resposta_id: R1, titulo: "X" },
        ctx(banco({ resposta: { ...minha, owner_user_id: R1 } }), "manager"),
      ),
    ).rejects.toThrow("resposta_de_outra_pessoa");
  });

  it("executa pela gravação da tela, só com os campos pedidos e sem mídia", async () => {
    alterarTemplate.mockResolvedValue({ ok: true, data: { id: R1 } });
    const db = banco({ resposta: daEquipe });
    expect(await cap("resposta_rapida_editar").executar({ resposta_id: R1, titulo: "Oi" }, ctx(db))).toEqual({ alterada: true });
    const [cliente, quem, id, campos] = alterarTemplate.mock.calls[0]!;
    expect(cliente).toBe(db);
    expect(quem).toMatchObject({ organizationId: ORG, autor: EU, viaToken: false });
    expect(id).toBe(R1);
    expect(campos).toEqual({ title: "Oi" });
  });
});

describe("etiquetas", () => {
  it("criar: cartão diz a cor e que ninguém é marcado; executa definir_cor com o hex da paleta", async () => {
    const r = await cap("etiqueta_criar").preparar!({ nome: "VIP", cor: "roxo" }, ctx(banco()));
    expect(r.resumo).toContain("Criar a etiqueta “VIP” (cor: Roxo).");
    expect(r.resumo).toContain("Nenhum contato ou negócio é marcado");
    expect(operar).not.toHaveBeenCalled();
    operar.mockResolvedValue({ ok: true, data: {} });
    expect(await cap("etiqueta_criar").executar({ nome: "VIP" }, ctx(banco()))).toEqual({ criada: true });
    expect(operar.mock.calls[0]![2]).toEqual({ acao: "definir_cor", tag: "VIP", cor: "#6f6f6f" });
  });

  it("criar: nome que já existe não vira cartão", async () => {
    await expect(cap("etiqueta_criar").preparar!({ nome: "vip" }, ctx(banco({ etiquetas: ["VIP"] })))).rejects.toThrow(
      "etiqueta_ja_existe",
    );
  });

  it("renomear: cartão avisa que muda em tudo; nome novo existente é juntar (só pela tela)", async () => {
    const r = await cap("etiqueta_renomear").preparar!({ nome_atual: "vip", nome_novo: "cliente vip" }, ctx(banco({ etiquetas: ["vip"] })));
    expect(r.resumo).toContain("Renomear a etiqueta “vip” → “cliente vip”.");
    expect(r.resumo).toContain("regras automáticas");
    await expect(
      cap("etiqueta_renomear").preparar!({ nome_atual: "vip", nome_novo: "vip2" }, ctx(banco({ etiquetas: ["vip", "vip2"] }))),
    ).rejects.toThrow("nome_novo_ja_existe_use_juntar_na_tela");
  });

  it("verificação em duas etapas vencida: não executa, como na tela", async () => {
    mfa.mockResolvedValue(true);
    await expect(cap("etiqueta_renomear").executar({ nome_atual: "vip", nome_novo: "x" }, ctx(banco()))).rejects.toThrow(
      "confirme_a_verificacao_em_duas_etapas",
    );
    expect(operar).not.toHaveBeenCalled();
  });
});
