/**
 * OS CARTÕES REFORÇADOS DA FASE 1 (decisão do dono de 25/12/2026, item 5).
 *
 * automacao_ligar, automacao_desligar, equipe_ativar_para_todos, equipe_pausar,
 * agente_voltar_versao, modelo_pronto_instalar, produto_criar, produto_arquivar,
 * propostas_estado, propostas_ligar e propostas_desligar.
 *
 * Mede: todas são `sensivel` (a palavra digitada), o cartão diz o efeito com
 * clareza e não executa nada, o clique chama o MESMO código da tela com a
 * empresa da sessão, o resultado diz como desfazer, só as três que LIGAM quem
 * fala com o cliente passam pela régua do cliente final, e o papel mínimo é o
 * da tela. As funções da tela são simuladas aqui; cada uma tem teste próprio.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({ admin: true })), isServiceRoleConfigured: () => true }));
const audit = vi.fn();
vi.mock("@/lib/audit", () => ({ audit: (...a: unknown[]) => audit(...a) }));
const definirRegraAtiva = vi.fn();
const listarRegrasAutomaticas = vi.fn();
vi.mock("@/lib/operacao/regras-automaticas", () => ({
  definirRegraAtiva: (...a: unknown[]) => definirRegraAtiva(...a),
  listarRegrasAutomaticas: (...a: unknown[]) => listarRegrasAutomaticas(...a),
}));
const ativarEquipePronta = vi.fn();
const pausarEquipePronta = vi.fn();
vi.mock("@/lib/ai/equipe-pronta/modo", () => ({
  ativarEquipePronta: (...a: unknown[]) => ativarEquipePronta(...a),
  pausarEquipePronta: (...a: unknown[]) => pausarEquipePronta(...a),
}));
const lerEstadoDaEquipe = vi.fn();
vi.mock("@/lib/ai/equipe-pronta/estado", () => ({ lerEstadoDaEquipe: (...a: unknown[]) => lerEstadoDaEquipe(...a) }));
vi.mock("@/lib/ai/equipe-pronta/portas-do-estado", () => ({ portasDoEstadoDeProducao: () => ({}) }));
const reverterParaVersao = vi.fn();
vi.mock("@/lib/ai/agents/edicao", () => ({ reverterParaVersao: (...a: unknown[]) => reverterParaVersao(...a) }));
const previaDoPacote = vi.fn();
const instalarPacote = vi.fn();
vi.mock("@/lib/pacotes-de-ramo/motor", () => ({
  previaDoPacote: (...a: unknown[]) => previaDoPacote(...a),
  instalarPacote: (...a: unknown[]) => instalarPacote(...a),
}));
const moduloLigado = vi.fn();
vi.mock("@/lib/instalacao/modulos", () => ({ moduloLigado: (...a: unknown[]) => moduloLigado(...a) }));
vi.mock("@/lib/catalogo/moeda-da-org", () => ({ moedaDaOrganizacao: async () => "BRL" }));

import { CARTOES_REFORCADOS, trocarDependenciasDosCartoes } from "@/lib/assistente/capacidades/cartoes-reforcados";
import { alcancaClienteFinal, recusadaPorAlcancarClienteFinal } from "@/lib/assistente/cliente-final";
import { proporEscrita, type DependenciasDoExecutor } from "@/lib/assistente/executor";
import type { Capacidade, ContextoDoAssistente, PapelHumano } from "@/lib/assistente/tipos";

const ORG = "11111111-1111-4111-8111-111111111111";
const EU = "22222222-2222-4222-8222-222222222222";
const REGRA = "33333333-3333-4333-8333-333333333333";
const AGENTE = "44444444-4444-4444-8444-444444444444";
const V1 = "55555555-5555-4555-8555-555555555555";
const V2 = "66666666-6666-4666-8666-666666666666";
const PRODUTO = "77777777-7777-4777-8777-777777777777";

const porNome = (n: string) => CARTOES_REFORCADOS.find((c) => c.nome === n)!;

/** Banco de mentira, por tabela; guarda filtros, inserts e updates. */
function banco(dados: Record<string, unknown> = {}) {
  const filtros: string[] = [];
  const inserts: { tabela: string; linha: Record<string, unknown> }[] = [];
  const updates: { tabela: string; linha: Record<string, unknown> }[] = [];
  const cliente = {
    from: (tabela: string) => {
      const o: Record<string, unknown> = {};
      o.select = () => o;
      o.in = (c: string, v: unknown) => (filtros.push(`${tabela}.${c} in ${String(v)}`), o);
      o.eq = (c: string, v: unknown) => (filtros.push(`${tabela}.${c}=${String(v)}`), o);
      o.insert = (linha: Record<string, unknown>) => (inserts.push({ tabela, linha }), o);
      o.update = (linha: Record<string, unknown>) => (updates.push({ tabela, linha }), o);
      const resultado = () => {
        const d = dados[tabela];
        return typeof d === "function" ? (d as () => unknown)() : d;
      };
      o.maybeSingle = async () => ({ data: resultado() ?? null, error: null });
      o.single = async () => ({ data: resultado() ?? null, error: null });
      o.then = (ok: (x: unknown) => unknown) => Promise.resolve({ data: resultado() ?? [], error: null }).then(ok);
      return o;
    },
  } as unknown as SupabaseClient;
  return { cliente, filtros, inserts, updates };
}

const ctx = (db: SupabaseClient, papel: PapelHumano = "admin"): ContextoDoAssistente => ({
  orgId: ORG,
  userId: EU,
  papel,
  idioma: "pt-BR",
  requestId: "r1",
  db,
});

function deps(modulos: string[] = ["propostas"]): DependenciasDoExecutor {
  return {
    catalogo: CARTOES_REFORCADOS as Capacidade[],
    foraDoPlano: async () => false,
    modulosLigados: modulos as never,
    capacidadesDaEmpresa: [],
    escritasLigadas: true,
    limiteDeLote: 5,
    auditar: () => undefined,
    gravarCartao: async () => "cartao",
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  moduloLigado.mockResolvedValue(true);
});
afterEach(() => trocarDependenciasDosCartoes(null));

describe("o catálogo dos cartões reforçados", () => {
  it("toda escrita é sensível (a pessoa digita confirmar) e diz qual é o inverso", () => {
    for (const c of CARTOES_REFORCADOS) {
      if (c.nivel === "ler") continue;
      expect(c.nivel, c.nome).toBe("sensivel");
      expect(c.temInverso, c.nome).not.toBe(false);
    }
  });

  it("só as três que LIGAM quem fala com o cliente passam pela régua, e são liberadas pelo nome", () => {
    const alcancam = CARTOES_REFORCADOS.filter((c) => alcancaClienteFinal(c)).map((c) => c.nome).sort();
    expect(alcancam).toEqual(["agente_voltar_versao", "automacao_ligar", "equipe_ativar_para_todos"]);
    for (const c of CARTOES_REFORCADOS) expect(recusadaPorAlcancarClienteFinal(c), c.nome).toBe(false);
  });

  it("enfraquecida para escrita comum, ligar a automação é recusado antes de qualquer efeito", async () => {
    const fraca = { ...porNome("automacao_ligar"), nivel: "escrever" as const };
    const r = await proporEscrita("automacao_ligar", { regra_id: REGRA }, "conversa", ctx(banco().cliente), { ...deps(), catalogo: [fraca] });
    expect(r).toEqual({ ok: false, motivo: "alcanca_cliente_final" });
    expect(listarRegrasAutomaticas).not.toHaveBeenCalled();
  });

  it.each([
    ["automacao_ligar", "agent", { regra_id: REGRA }],
    ["equipe_ativar_para_todos", "manager", {}],
    ["agente_voltar_versao", "manager", { agente_id: AGENTE, versao: 1 }],
    ["modelo_pronto_instalar", "manager", { ramo: "estetica" }],
    ["produto_criar", "agent", { produtos: [{ codigo: "A", nome: "Avaliação", preco_cents: 100 }] }],
    ["propostas_ligar", "agent", {}],
  ])("%s: papel %s não monta cartão", async (nome, papel, entrada) => {
    const r = await proporEscrita(nome, entrada, "conversa", ctx(banco().cliente, papel as PapelHumano), deps());
    expect(r).toEqual({ ok: false, motivo: "papel_insuficiente" });
  });
});

describe("automacao_ligar / automacao_desligar", () => {
  const regra = { id: REGRA, name: "Boas-vindas", is_active: false, trigger_event: "lead.created", acoes: ["send_whatsapp_message"] };

  it("o cartão diz que a automação manda mensagem a clientes reais, pede a palavra e não liga", async () => {
    listarRegrasAutomaticas.mockResolvedValue([regra]);
    const r = await porNome("automacao_ligar").preparar!({ regra_id: REGRA }, ctx(banco().cliente, "manager"));
    expect(r.resumo).toContain("Ligar a regra automática “Boas-vindas”.");
    expect(r.resumo).toContain("manda mensagem a clientes reais");
    expect(r.resumo).toContain("digite a palavra confirmar");
    expect(definirRegraAtiva).not.toHaveBeenCalled();
  });

  it("o clique liga pelo código do MCP, com a empresa e a pessoa da sessão, e devolve o desfazer", async () => {
    definirRegraAtiva.mockResolvedValue({ ...regra, is_active: true });
    const { cliente } = banco({ automation_rules: { trigger_event: "lead.created", trigger_config: {} } });
    const r = await porNome("automacao_ligar").executar({ regra_id: REGRA }, ctx(cliente, "manager"));
    const [d, pedido] = definirRegraAtiva.mock.calls[0]!;
    expect(d).toMatchObject({ organizationId: ORG, actor: { type: "user", id: EU } });
    expect(pedido).toEqual({ id: REGRA, ativa: true });
    expect(r).toMatchObject({ ligada: true, desfazer: { capacidade: "automacao_desligar", entrada: { regra_id: REGRA } } });
  });

  it("regra que já está ligada: sem cartão", async () => {
    listarRegrasAutomaticas.mockResolvedValue([{ ...regra, is_active: true }]);
    await expect(porNome("automacao_ligar").preparar!({ regra_id: REGRA }, ctx(banco().cliente))).rejects.toThrow("ja_ligada");
  });

  it("regra de outra empresa (a leitura da sessão não acha): sem cartão", async () => {
    listarRegrasAutomaticas.mockResolvedValue([]);
    await expect(porNome("automacao_desligar").preparar!({ regra_id: REGRA }, ctx(banco().cliente))).rejects.toThrow("regra_inexistente");
  });

  it("desligar desliga e aponta ligar como desfazer", async () => {
    definirRegraAtiva.mockResolvedValue({ ...regra, is_active: false });
    const r = await porNome("automacao_desligar").executar({ regra_id: REGRA }, ctx(banco().cliente));
    expect(definirRegraAtiva.mock.calls[0]![1]).toEqual({ id: REGRA, ativa: false });
    expect(r).toMatchObject({ desligada: true, desfazer: { capacidade: "automacao_ligar" } });
  });
});

describe("equipe_ativar_para_todos / equipe_pausar", () => {
  const estado = {
    estado: "instalado",
    modo: "ensaio",
    pode_ativar: true,
    checklist: [],
    agentes: [{ nome: "Atendimento" }, { nome: "Agendamento" }],
  };

  it("o cartão diz que os agentes respondem clientes reais e não ativa", async () => {
    lerEstadoDaEquipe.mockResolvedValue(estado);
    trocarDependenciasDosCartoes({ pool: () => ({}) as never });
    const r = await porNome("equipe_ativar_para_todos").preparar!({}, ctx(banco().cliente));
    expect(r.resumo).toContain("respondem clientes reais");
    expect(r.resumo).toContain("Atendimento, Agendamento");
    expect(r.resumo).toContain("digite a palavra confirmar");
    expect(lerEstadoDaEquipe.mock.calls[0]![2]).toBe(ORG);
    expect(ativarEquipePronta).not.toHaveBeenCalled();
  });

  it("com o checklist da tela pendente, o cartão não nasce e diz o que falta", async () => {
    lerEstadoDaEquipe.mockResolvedValue({ ...estado, pode_ativar: false, checklist: [{ ok: false, texto: "Conectar o WhatsApp" }] });
    trocarDependenciasDosCartoes({ pool: () => ({}) as never });
    await expect(porNome("equipe_ativar_para_todos").preparar!({}, ctx(banco().cliente))).rejects.toThrow("Conectar o WhatsApp");
  });

  it("o clique ativa pela função da tela e devolve pausar como desfazer", async () => {
    ativarEquipePronta.mockResolvedValue({ modo: "ativo", channel_session_id: "c" });
    trocarDependenciasDosCartoes({ pool: () => ({}) as never });
    const r = await porNome("equipe_ativar_para_todos").executar({}, ctx(banco().cliente));
    expect(ativarEquipePronta.mock.calls[0]![3]).toEqual({ orgId: ORG, userId: EU });
    expect(r).toEqual({ ativada: true, desfazer: { capacidade: "equipe_pausar", entrada: {} } });
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: "ai.equipe_pronta_ativada", organizationId: ORG }));
  });

  it("pausar usa a função da tela", async () => {
    pausarEquipePronta.mockResolvedValue({ pausada: true, modo: "ativo", agentes_pausados: ["a", "b"] });
    trocarDependenciasDosCartoes({ pool: () => ({}) as never });
    const r = await porNome("equipe_pausar").executar({}, ctx(banco().cliente));
    expect(pausarEquipePronta.mock.calls[0]![1]).toEqual({ orgId: ORG, userId: EU });
    expect(r).toEqual({ pausada: true, agentes_pausados: 2 });
  });
});

describe("agente_voltar_versao", () => {
  const dados = {
    ai_agents: { id: AGENTE, name: "Atendente", published_version_id: V2, archived_at: null },
    ai_agent_versions: [
      { id: V1, version_number: 1 },
      { id: V2, version_number: 2 },
    ],
  };

  it("o cartão diz que a versão volta a responder clientes reais e como desfazer", async () => {
    const { cliente, filtros } = banco(dados);
    const r = await porNome("agente_voltar_versao").preparar!({ agente_id: AGENTE, versao: 1 }, ctx(cliente));
    expect(r.resumo).toContain("Voltar o agente “Atendente” para a versão v1 (no lugar da v2).");
    expect(r.resumo).toContain("responde clientes reais");
    expect(r.resumo).toContain("voltar à versão v2");
    expect(filtros).toContain(`ai_agents.organization_id=${ORG}`);
    expect(reverterParaVersao).not.toHaveBeenCalled();
  });

  it("a versão que já está no ar: sem cartão", async () => {
    await expect(porNome("agente_voltar_versao").preparar!({ agente_id: AGENTE, versao: 2 }, ctx(banco(dados).cliente))).rejects.toThrow(
      "versao_ja_no_ar",
    );
  });

  it("o clique volta pela função do botão Reverter e devolve o desfazer para a versão de antes", async () => {
    reverterParaVersao.mockResolvedValue({ ok: true, data: { new_version_id: "n", new_version_number: 3, previous_version_id: V2 } });
    const r = await porNome("agente_voltar_versao").executar({ agente_id: AGENTE, versao: 1 }, ctx(banco(dados).cliente));
    expect(reverterParaVersao.mock.calls[0]![1]).toMatchObject({ orgId: ORG, agentId: AGENTE, versionId: V1, ator: { userId: EU } });
    expect(r).toMatchObject({ voltou: true, nova_versao: 3, desfazer: { capacidade: "agente_voltar_versao", entrada: { agente_id: AGENTE, versao: 2 } } });
  });
});

describe("modelo_pronto_instalar", () => {
  const previa = {
    itens: [
      { peca: "funil", chave: "f", decisao: "funil:f", nome: "Funil da clínica", acao: "criar" },
      { peca: "etiqueta", chave: "e", decisao: "etiqueta:e", nome: "VIP", acao: "conflito" },
    ],
  };

  it("o cartão mostra o que entra e o que já existe, e não instala", async () => {
    previaDoPacote.mockResolvedValue(previa);
    trocarDependenciasDosCartoes({ pool: () => ({}) as never });
    const r = await porNome("modelo_pronto_instalar").preparar!({ ramo: "estetica" }, ctx(banco().cliente));
    expect(r.resumo).toContain("- Funil da clínica: entra");
    expect(r.resumo).toContain("- VIP: já existe com o mesmo nome: usa o que já existe");
    expect(r.resumo).toContain("digite a palavra confirmar");
    expect(previaDoPacote.mock.calls[0]![1]).toBe(ORG);
    expect(instalarPacote).not.toHaveBeenCalled();
  });

  it("o clique instala pelo motor da tela, usando o que já existe nos conflitos", async () => {
    previaDoPacote.mockResolvedValue(previa);
    instalarPacote.mockResolvedValue({ tipo: "instalado", instalacaoId: "i", estado: "concluido", escritas: 3, pecasQueFalharam: [] });
    trocarDependenciasDosCartoes({ pool: () => ({}) as never });
    const r = await porNome("modelo_pronto_instalar").executar({ ramo: "estetica" }, ctx(banco().cliente));
    const [, quem, , pedido] = instalarPacote.mock.calls[0]!;
    expect(quem).toEqual({ orgId: ORG, userId: EU });
    expect(pedido).toEqual({ modo: "vix_pra_mim", respostas: {}, decisoes: { "etiqueta:e": "usar_existente" } });
    expect(r).toMatchObject({ instalado: true, estado: "concluido" });
  });
});

describe("produto_criar / produto_arquivar", () => {
  it("o cartão lista os produtos com o preço na moeda da empresa e não grava", async () => {
    const { cliente, inserts } = banco({ catalog_products: [] });
    const r = await porNome("produto_criar").preparar!(
      { produtos: [{ codigo: "AV", nome: "Avaliação", preco_cents: 15000 }] },
      ctx(cliente, "manager"),
    );
    expect(r.resumo).toMatch(/- Avaliação \(AV\): R\$\s?150,00/);
    expect(r.resumo).toContain("digite a palavra confirmar");
    expect(inserts).toEqual([]);
  });

  it("código que já existe: sem cartão", async () => {
    await expect(
      porNome("produto_criar").preparar!({ produtos: [{ codigo: "AV", nome: "Avaliação", preco_cents: 1 }] }, ctx(banco({ catalog_products: [{ codigo: "AV" }] }).cliente)),
    ).rejects.toThrow("codigo_ja_existe");
  });

  it("mais de 5 por cartão a entrada recusa", () => {
    const seis = Array.from({ length: 6 }, (_, i) => ({ codigo: `P${i}`, nome: `Produto ${i}`, preco_cents: 1 }));
    expect(porNome("produto_criar").entrada.safeParse({ produtos: seis }).success).toBe(false);
  });

  it("o clique grava na empresa da sessão, com a moeda da empresa, e devolve arquivar como desfazer", async () => {
    const { cliente, inserts } = banco({ catalog_products: { id: PRODUTO } });
    const r = await porNome("produto_criar").executar({ produtos: [{ codigo: "AV", nome: "Avaliação", preco_cents: 15000 }] }, ctx(cliente, "manager"));
    expect(inserts[0]!.linha).toMatchObject({ organization_id: ORG, moeda: "BRL", origem: "manual", codigo: "AV", preco_cents: 15000, controla_estoque: false });
    expect(r).toMatchObject({ criados: [{ id: PRODUTO }], desfazer: { capacidade: "produto_arquivar", entrada: { produto_ids: [PRODUTO] } } });
  });

  it("arquivar marca inativo, sem apagar, só na empresa da sessão", async () => {
    const { cliente, updates, filtros } = banco({ catalog_products: [{ id: PRODUTO }] });
    const r = await porNome("produto_arquivar").executar({ produto_ids: [PRODUTO] }, ctx(cliente, "manager"));
    expect(updates[0]!.linha).toEqual({ ativo: false });
    expect(filtros).toContain(`catalog_products.organization_id=${ORG}`);
    expect(r).toEqual({ arquivados: 1 });
  });
});

describe("propostas_estado / propostas_ligar / propostas_desligar", () => {
  it("com o módulo Propostas desligado na instalação, o executor nem monta cartão", async () => {
    const r = await proporEscrita("propostas_ligar", {}, "conversa", ctx(banco().cliente, "manager"), deps([]));
    expect(r).toMatchObject({ ok: false });
  });

  it("lê o estado da empresa da sessão", async () => {
    const { cliente, filtros } = banco({ organizations: { settings: { proposals: { enabled: true, default_valid_days: 10 } } } });
    const r = await porNome("propostas_estado").executar({}, ctx(cliente, "viewer"));
    expect(r).toEqual({ disponivel: true, ligado: true, validade_padrao_dias: 10 });
    expect(filtros).toContain(`organizations.id=${ORG}`);
  });

  it("o cartão diz que ligar não envia proposta e não grava", async () => {
    const { cliente, updates } = banco({ organizations: { settings: {} } });
    const r = await porNome("propostas_ligar").preparar!({}, ctx(cliente, "manager"));
    expect(r.resumo).toContain("Nenhuma proposta é enviada agora.");
    expect(r.resumo).toContain("digite a palavra confirmar");
    expect(updates).toEqual([]);
  });

  it("já ligado: sem cartão", async () => {
    const { cliente } = banco({ organizations: { settings: { proposals: { enabled: true } } } });
    await expect(porNome("propostas_ligar").preparar!({}, ctx(cliente, "manager"))).rejects.toThrow("propostas_ja_ligadas");
  });

  it("o clique mescla só `enabled` no settings da empresa da sessão e devolve desligar como desfazer", async () => {
    const servico = banco({ organizations: { settings: { outra: 1, proposals: { default_valid_days: 20 } } } });
    trocarDependenciasDosCartoes({ admin: () => servico.cliente });
    const r = await porNome("propostas_ligar").executar({}, ctx(banco().cliente, "manager"));
    expect(servico.updates[0]!.linha).toEqual({ settings: { outra: 1, proposals: { default_valid_days: 20, enabled: true } } });
    expect(servico.filtros).toContain(`organizations.id=${ORG}`);
    expect(r).toEqual({ ligado: true, desfazer: { capacidade: "propostas_desligar", entrada: {} } });
  });

  it("módulo desligado para a empresa: o clique não grava", async () => {
    moduloLigado.mockResolvedValue(false);
    const servico = banco({ organizations: { settings: {} } });
    trocarDependenciasDosCartoes({ admin: () => servico.cliente });
    const r = await porNome("propostas_ligar").executar({}, ctx(banco().cliente, "manager"));
    expect(r).toMatchObject({ feito: false });
    expect(servico.updates).toEqual([]);
  });
});
