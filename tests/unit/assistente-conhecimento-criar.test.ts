/**
 * O Vix e a base de conhecimento (`lib/assistente/capacidades/conhecimento.ts`):
 * conhecimento_criar_perguntas (com DESTINO), conhecimento_desativar e conhecimento_modo.
 * Isolamento no banco real: tests/invariants/assistente-escritas-so-no-clique.test.ts.
 * O material chegando aos agentes da equipe: tests/invariants/vix-material-chega-ao-agente.test.ts.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const gravar = vi.fn();
vi.mock("@/lib/ai/knowledge/gravar-fonte", () => ({ gravarFonteDeConhecimento: (...a: unknown[]) => gravar(...a) }));
const temChave = vi.fn(async () => true);
vi.mock("@/lib/ai/embeddings/chave", () => ({ temChaveDeEmbedding: () => temChave() }));
const ligar = vi.fn();
const lerAgentes = vi.fn();
vi.mock("@/lib/ai/agents/material-no-rascunho", () => ({
  MAXIMO_DE_AGENTES_POR_MATERIAL: 10,
  ligarMaterialAoRascunho: (...a: unknown[]) => ligar(...a),
  lerAgentesParaMaterial: (...a: unknown[]) => lerAgentes(...a),
}));
const arquivar = vi.fn();
vi.mock("@/lib/ai/knowledge/arquivar-material", () => ({ arquivarMaterial: (...a: unknown[]) => arquivar(...a) }));
const auditado = vi.fn();
vi.mock("@/lib/audit", () => ({ audit: (...a: unknown[]) => auditado(...a) }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    throw new Error("o teste usa trocarDependenciasDoConhecimento");
  },
}));

import { ESCRITAS_DO_CONHECIMENTO, metadataDoMaterial, trocarDependenciasDoConhecimento } from "@/lib/assistente/capacidades/conhecimento";
import type { ContextoDoAssistente } from "@/lib/assistente/tipos";

const ORG = "11111111-1111-4111-8111-111111111111";
const USER = "55555555-5555-4555-8555-555555555555";
const cap = ESCRITAS_DO_CONHECIMENTO.find((c) => c.nome === "conhecimento_criar_perguntas")!;
const desativar = ESCRITAS_DO_CONHECIMENTO.find((c) => c.nome === "conhecimento_desativar")!;
const modo = ESCRITAS_DO_CONHECIMENTO.find((c) => c.nome === "conhecimento_modo")!;
const AGENTE = "66666666-6666-4666-8666-666666666666";
const MATERIAL = "77777777-7777-4777-8777-777777777777";

/**
 * Um cliente falso que responde por TABELA e guarda os filtros de cada consulta.
 * `maybeSingle` devolve a primeira linha; o `await` direto devolve a lista.
 */
type Linhas = unknown[] | ((filtros: Record<string, unknown>) => unknown[]);
function banco(linhas: Record<string, Linhas>) {
  const consultas: { tabela: string; filtros: Record<string, unknown>; update?: unknown }[] = [];
  const cliente = {
    from: (tabela: string) => {
      const q: { tabela: string; filtros: Record<string, unknown>; update?: unknown } = { tabela, filtros: {} };
      consultas.push(q);
      const o: Record<string, unknown> = {};
      const ler = () => {
        const l = linhas[tabela] ?? [];
        return typeof l === "function" ? l(q.filtros) : l;
      };
      const fim = () => ({ data: ler(), error: null });
      o.select = () => o;
      o.limit = () => o;
      o.in = (c: string, v: unknown) => ((q.filtros[c] = v), o);
      o.is = (c: string, v: unknown) => ((q.filtros[c] = v), o);
      o.eq = (c: string, v: unknown) => ((q.filtros[c] = v), o);
      o.update = (v: unknown) => ((q.update = v), o);
      o.maybeSingle = async () => ({ data: ler()[0] ?? null, error: null });
      o.then = (ok: (r: unknown) => unknown) => Promise.resolve(fim()).then(ok);
      return o;
    },
  } as unknown as SupabaseClient;
  return { cliente, consultas };
}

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

beforeEach(() => {
  for (const f of [gravar, ligar, lerAgentes, arquivar, auditado]) f.mockReset();
  temChave.mockReset();
  temChave.mockResolvedValue(true);
  trocarDependenciasDoConhecimento(null);
});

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
    expect(r).toEqual({ criado: true, material_id: "ks", perguntas: 2, destino: "nenhum" });
    expect(gravar.mock.calls[0]![0].metadata).toEqual({ origem: "vix" });
  });

  it("falha ao gravar: aviso em linguagem de gente, sem detalhe", async () => {
    gravar.mockResolvedValue({ ok: false, motivo: "falha_ao_criar" });
    const r = (await cap.executar(PEDIDO, ctx(db([]).cliente))) as { criado: boolean; aviso: string };
    expect(r.criado).toBe(false);
    expect(r.aviso).toMatch(/Não foi possível guardar o material/);
  });
});

describe("conhecimento_criar_perguntas: o DESTINO do material", () => {
  it("o metadado diz a quem o material é ligado (é por ele que o instalador acha os da equipe)", () => {
    expect(metadataDoMaterial("equipe")).toEqual({ origem: "vix", vinculo: "equipe" });
    expect(metadataDoMaterial("agentes")).toEqual({ origem: "vix", vinculo: "agentes" });
    expect(metadataDoMaterial("nenhum")).toEqual({ origem: "vix" });
    expect(metadataDoMaterial(undefined)).toEqual({ origem: "vix" });
  });

  it("a entrada aceita destino e no máximo 10 agentes; nada de organization_id", () => {
    expect(cap.entrada.safeParse({ ...PEDIDO, destino: "equipe" }).success).toBe(true);
    expect(cap.entrada.safeParse({ ...PEDIDO, destino: "agentes", agentes: [AGENTE] }).success).toBe(true);
    expect(cap.entrada.safeParse({ ...PEDIDO, destino: "outro" }).success).toBe(false);
    expect(cap.entrada.safeParse({ ...PEDIDO, destino: "agentes", agentes: Array(11).fill(AGENTE) }).success).toBe(false);
    expect(cap.entrada.strict().safeParse({ ...PEDIDO, organization_id: ORG }).success).toBe(false);
  });

  it("agentes sem destino \"agentes\" (ou o contrário): sem cartão", async () => {
    const { cliente } = banco({});
    await expect(cap.preparar!({ ...PEDIDO, agentes: [AGENTE] }, ctx(cliente))).rejects.toThrow("agentes_so_com_destino_agentes");
    await expect(cap.preparar!({ ...PEDIDO, destino: "agentes" }, ctx(cliente))).rejects.toThrow("agentes_so_com_destino_agentes");
  });

  it("destino equipe: só com a Equipe pronta instalada, e o cartão diz que nada muda antes de atualizar", async () => {
    const sem = banco({ equipe_pronta_perfis: [{ estado: "rascunho" }] });
    await expect(cap.preparar!({ ...PEDIDO, destino: "equipe" }, ctx(sem.cliente))).rejects.toThrow("equipe_nao_instalada");

    const com = banco({ equipe_pronta_perfis: [{ estado: "instalado" }], ai_knowledge_sources: [] });
    const r = await cap.preparar!({ ...PEDIDO, destino: "equipe" }, ctx(com.cliente));
    expect(r.resumo).toMatch(/Equipe pronta/);
    expect(r.resumo).toMatch(/nada muda para os seus clientes/);
    for (const q of com.consultas) expect(q.filtros.organization_id).toBe(ORG);
  });

  it("destino equipe com 19 materiais já ligados: recusa (o teto da lista do agente é 20)", async () => {
    const { cliente } = banco({
      equipe_pronta_perfis: [{ estado: "instalado" }],
      // A leitura do nome repetido filtra por `name`; a dos materiais da equipe, pelo vínculo.
      ai_knowledge_sources: (f) => (f.name ? [] : Array(19).fill({ id: "x" })),
    });
    await expect(cap.preparar!({ ...PEDIDO, destino: "equipe" }, ctx(cliente))).rejects.toThrow("limite_de_materiais_da_equipe");
  });

  it("destino equipe: grava com o vínculo e pede equipe_atualizar como próximo passo", async () => {
    gravar.mockResolvedValue({ ok: true, id: MATERIAL, itens: 2 });
    const r = await cap.executar({ ...PEDIDO, destino: "equipe" }, ctx(banco({}).cliente));
    expect(gravar.mock.calls[0]![0]).toMatchObject({ agentId: null, metadata: { origem: "vix", vinculo: "equipe" } });
    expect(r).toMatchObject({ criado: true, destino: "equipe", equipe_precisa_atualizar: true, proximo_passo: "equipe_atualizar" });
    expect(ligar).not.toHaveBeenCalled();
  });

  it("destino agentes: só administrador; gerente recebe recusa antes do cartão", async () => {
    const { cliente } = banco({});
    await expect(
      cap.preparar!({ ...PEDIDO, destino: "agentes", agentes: [AGENTE] }, ctx(cliente)),
    ).rejects.toThrow("papel_insuficiente_para_ligar_agentes");
  });

  it("destino agentes: agente da Equipe pronta é recusado e o erro aponta o destino equipe", async () => {
    lerAgentes.mockResolvedValue([{ id: AGENTE, nome: "Sofia", recusa: "da_equipe_pronta" }]);
    const { cliente } = banco({});
    await expect(
      cap.preparar!({ ...PEDIDO, destino: "agentes", agentes: [AGENTE] }, { ...ctx(cliente), papel: "admin" }),
    ).rejects.toThrow(/agente_da_equipe_pronta: Sofia \(use destino "equipe"\)/);
  });

  it("destino agentes: o cartão nomeia os agentes e avisa que só vale depois de publicar", async () => {
    lerAgentes.mockResolvedValue([{ id: AGENTE, nome: "Atendente avulso", recusa: null }]);
    const { cliente } = banco({});
    const r = await cap.preparar!({ ...PEDIDO, destino: "agentes", agentes: [AGENTE] }, { ...ctx(cliente), papel: "admin" });
    expect(r.resumo).toContain("“Atendente avulso”");
    expect(r.resumo).toMatch(/depois que você publicar/);
    expect(lerAgentes).toHaveBeenCalledWith(cliente, ORG, [AGENTE]);
  });

  it("destino agentes: liga em RASCUNHO pela chave de serviço, sem publicar; sem chave pede leitura direta", async () => {
    gravar.mockResolvedValue({ ok: true, id: MATERIAL, itens: 2 });
    ligar.mockResolvedValue({ ok: true, data: { version_number: 3, criada: true, ja_estava: false } });
    temChave.mockResolvedValue(false);
    const admin = banco({ ai_agents: [{ config: {} }] });
    trocarDependenciasDoConhecimento({ admin: () => admin.cliente, temChaveDeEmbedding: async () => false });
    const r = (await cap.executar(
      { ...PEDIDO, destino: "agentes", agentes: [AGENTE] },
      { ...ctx(banco({}).cliente), papel: "admin" },
    )) as Record<string, unknown>;
    expect(ligar).toHaveBeenCalledWith(admin.cliente, expect.objectContaining({ orgId: ORG, agentId: AGENTE, materialId: MATERIAL }));
    expect(r).toMatchObject({
      criado: true,
      destino: "agentes",
      publicar_para_valer: true,
      sem_chave_de_busca: true,
      trocar_para_leitura_direta: [AGENTE],
      agentes: [{ agente_id: AGENTE, ok: true, rascunho: 3, modo: "busca" }],
    });
  });

  it("destino agentes com chave, ou agente já em leitura direta: nada de pedir troca de modo", async () => {
    gravar.mockResolvedValue({ ok: true, id: MATERIAL, itens: 2 });
    ligar.mockResolvedValue({ ok: true, data: { version_number: 2, criada: false, ja_estava: false } });
    const admin = banco({ ai_agents: [{ config: { knowledge_mode: "leitura_direta" } }] });
    trocarDependenciasDoConhecimento({ admin: () => admin.cliente, temChaveDeEmbedding: async () => false });
    const r = (await cap.executar(
      { ...PEDIDO, destino: "agentes", agentes: [AGENTE] },
      { ...ctx(banco({}).cliente), papel: "admin" },
    )) as Record<string, unknown>;
    expect(r.sem_chave_de_busca).toBeUndefined();
    expect(r.agentes).toEqual([{ agente_id: AGENTE, ok: true, rascunho: 2, modo: "leitura_direta" }]);
  });
});

describe("conhecimento_desativar", () => {
  it("é escrita de gerente, pela rota DELETE da tela Conhecimento, com saída pela tela", () => {
    expect(desativar.nivel).toBe("escrever");
    expect(desativar.papelMinimo).toBe("manager");
    expect(desativar.rotaDaTela).toEqual({ caminho: "/api/v1/ai/knowledge/sources/[id]", metodo: "DELETE" });
    expect(desativar.temInverso).toHaveProperty("parcial");
  });

  it("o cartão nomeia o material, avisa a equipe desatualizada e não grava", async () => {
    const { cliente, consultas } = banco({
      ai_knowledge_sources: [{ id: MATERIAL, name: "Cuidados pós-peeling", status: "ready", source_metadata: { vinculo: "equipe" } }],
    });
    const r = await desativar.preparar!({ material_id: MATERIAL }, ctx(cliente));
    expect(r.resumo).toContain("Cuidados pós-peeling");
    expect(r.resumo).toMatch(/Equipe pronta fica desatualizada/);
    expect(consultas[0]!.filtros).toMatchObject({ organization_id: ORG, id: MATERIAL });
    expect(arquivar).not.toHaveBeenCalled();
  });

  it("material de outra empresa ou já arquivado: sem cartão", async () => {
    await expect(desativar.preparar!({ material_id: MATERIAL }, ctx(banco({}).cliente))).rejects.toThrow("material_inexistente");
    await expect(
      desativar.preparar!({ material_id: MATERIAL }, ctx(banco({ ai_knowledge_sources: [{ name: "x", status: "archived" }] }).cliente)),
    ).rejects.toThrow("material_ja_arquivado");
  });

  it("o clique arquiva pelo mesmo código da tela, na empresa da sessão", async () => {
    arquivar.mockResolvedValue({ ok: true });
    const admin = banco({});
    trocarDependenciasDoConhecimento({ admin: () => admin.cliente });
    expect(await desativar.executar({ material_id: MATERIAL }, ctx(banco({}).cliente))).toEqual({ desativado: true });
    expect(arquivar).toHaveBeenCalledWith(admin.cliente, expect.objectContaining({ orgId: ORG, sourceId: MATERIAL, actorUserId: USER, via: "assistente" }));
  });
});

describe("conhecimento_modo", () => {
  it("é escrita de administrador, pelo PATCH do agente, e desfaz com ela mesma", () => {
    expect(modo.nivel).toBe("escrever");
    expect(modo.papelMinimo).toBe("admin");
    expect(modo.rotaDaTela).toEqual({ caminho: "/api/v1/ai/agents/[id]", metodo: "PATCH" });
    expect(modo.temInverso).toEqual({ capacidade: "conhecimento_modo" });
  });

  it("modo igual ao atual: sem cartão (config sem modo = busca)", async () => {
    const { cliente } = banco({ ai_agents: [{ name: "Sofia", config: {} }] });
    await expect(modo.preparar!({ agente_id: AGENTE, modo: "busca" }, ctx(cliente))).rejects.toThrow("modo_ja_e_esse");
    const r = await modo.preparar!({ agente_id: AGENTE, modo: "leitura_direta" }, ctx(cliente));
    expect(r.resumo).toMatch(/sem precisar de chave de busca/);
  });

  it("o clique grava só knowledge_mode no config (o resto fica), audita e devolve o desfazer", async () => {
    const admin = banco({ ai_agents: [{ config: { temperatura: 0.3, equipe_pronta: { papel: "sdr" } } }] });
    trocarDependenciasDoConhecimento({ admin: () => admin.cliente });
    const r = await modo.executar({ agente_id: AGENTE, modo: "leitura_direta" }, { ...ctx(banco({}).cliente), papel: "admin" });
    expect(r).toMatchObject({ alterado: true, modo: "leitura_direta", desfazer: { entrada: { agente_id: AGENTE, modo: "busca" } } });
    const gravacao = admin.consultas.find((q) => q.update !== undefined)!;
    expect(gravacao.update).toEqual({ config: { temperatura: 0.3, equipe_pronta: { papel: "sdr" }, knowledge_mode: "leitura_direta" } });
    expect(gravacao.filtros).toMatchObject({ organization_id: ORG, id: AGENTE });
    expect(auditado).toHaveBeenCalledWith(expect.objectContaining({ action: "ai_agent.updated", organizationId: ORG }));
  });
});
