/**
 * O Vix configura a agenda (onda 1): agenda_tipo_criar, agenda_tipo_editar,
 * agenda_horarios_definir, agenda_dia_fechar, agenda_prazos_alterar.
 *
 * Mede o cartão (o que a pessoa lê antes do clique, sem efeito), a execução pelo
 * MESMO código da tela (as funções de `lib/agenda/**` e
 * `lib/routing/gravar-disponibilidade.ts`, simuladas aqui), a permissão, o
 * módulo de escritas desligado e a régua do cliente final: nenhuma delas marca,
 * remarca ou cancela compromisso.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const criarTipo = vi.fn();
const alterarTipo = vi.fn();
const criarExcecao = vi.fn();
const gravarPrazos = vi.fn();
const gravarDisp = vi.fn();
vi.mock("@/lib/agenda/tipos-de-agendamento", async (original) => ({
  ...(await original<object>()),
  criarTipoDeAgendamento: (...a: unknown[]) => criarTipo(...a),
  alterarTipoDeAgendamento: (...a: unknown[]) => alterarTipo(...a),
}));
vi.mock("@/lib/agenda/excecoes", () => ({ criarExcecaoDaAgenda: (...a: unknown[]) => criarExcecao(...a) }));
vi.mock("@/lib/agenda/prazos", () => ({ gravarPrazosDaAgenda: (...a: unknown[]) => gravarPrazos(...a) }));
vi.mock("@/lib/routing/gravar-disponibilidade", () => ({ gravarDisponibilidade: (...a: unknown[]) => gravarDisp(...a) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({ admin: true })) }));

import { ESCRITAS_DA_AGENDA } from "@/lib/assistente/capacidades/agenda";
import { recusadaPorAlcancarClienteFinal } from "@/lib/assistente/cliente-final";
import { proporEscrita, type DependenciasDoExecutor } from "@/lib/assistente/executor";
import type { Capacidade, ContextoDoAssistente, PapelHumano } from "@/lib/assistente/tipos";

const ORG = "11111111-1111-4111-8111-111111111111";
const EU = "22222222-2222-4222-8222-222222222222";
const OUTRA = "33333333-3333-4333-8333-333333333333";
const TIPO = "44444444-4444-4444-8444-444444444444";

const cap = (nome: string) => ESCRITAS_DA_AGENDA.find((c) => c.nome === nome)!;

/** Banco simulado: cada tabela devolve o que o teste mandou; guarda os filtros. */
function banco(dados: Record<string, { data?: unknown; count?: number }> = {}) {
  const filtros: string[] = [];
  const q = (tabela: string): Record<string, unknown> => {
    const o: Record<string, unknown> = {};
    for (const m of ["select", "ilike", "limit"]) o[m] = () => o;
    o.eq = (c: string, v: unknown) => (filtros.push(`${tabela}.${c}=${String(v)}`), o);
    const r = () => ({ data: dados[tabela]?.data ?? null, count: dados[tabela]?.count ?? 0, error: null });
    o.maybeSingle = async () => r();
    o.single = async () => r();
    o.then = (ok: (x: unknown) => unknown) => Promise.resolve(r()).then(ok);
    return o;
  };
  return { cliente: { from: (t: string) => q(t) } as unknown as SupabaseClient, filtros };
}

const ctx = (db: SupabaseClient, papel: PapelHumano = "manager"): ContextoDoAssistente => ({
  orgId: ORG,
  userId: EU,
  papel,
  idioma: "pt-BR",
  requestId: "r1",
  db,
});

function deps(papelDaRota = true, escritasLigadas = true): DependenciasDoExecutor {
  return {
    catalogo: ESCRITAS_DA_AGENDA as Capacidade[],
    foraDoPlano: async () => !papelDaRota,
    modulosLigados: [],
    capacidadesDaEmpresa: [],
    escritasLigadas,
    limiteDeLote: 5,
    auditar: () => undefined,
    gravarCartao: async () => "cartao",
  };
}

beforeEach(() => vi.clearAllMocks());

describe("a régua e as portas", () => {
  it("nenhuma alcança o cliente final nem aponta para a rota de agendamentos", () => {
    for (const c of ESCRITAS_DA_AGENDA) {
      expect(recusadaPorAlcancarClienteFinal(c), c.nome).toBe(false);
      expect(c.rotaDaTela?.caminho ?? "", c.nome).not.toMatch(/agendamentos/);
      expect(c.nivel, c.nome).toBe("escrever");
      expect(c.origem.tipo, c.nome).toBe("tela");
    }
  });

  it("nenhuma aceita campo de lembrete ao cliente (ligar lembrete é ligar mensagem ao cliente)", () => {
    const r = cap("agenda_tipo_criar").entrada.safeParse({
      nome: "Consulta",
      duracao_minutos: 30,
      onde: "presencial",
      reminder_enabled: true,
    });
    expect(r.success).toBe(true); // a forma solta aceita; o executor usa a estrita:
    expect(Object.keys((r as { data: object }).data)).not.toContain("reminder_enabled");
  });

  it.each([
    ["agenda_tipo_criar", { nome: "Consulta", duracao_minutos: 30, onde: "presencial" }],
    ["agenda_prazos_alterar", { confirmacao_minutos: 30 }],
  ])("%s é de gerente: atendente recebe recusa de papel_insuficiente, sem cartão", async (nome, entrada) => {
    const { cliente } = banco();
    const r = await proporEscrita(nome, entrada, "conversa", ctx(cliente, "agent"), deps());
    expect(r).toEqual({ ok: false, motivo: "papel_insuficiente" });
  });

  it("com o módulo de escritas desligado, nenhuma monta cartão", async () => {
    const { cliente } = banco();
    for (const [nome, entrada] of [
      ["agenda_tipo_criar", { nome: "Consulta", duracao_minutos: 30, onde: "presencial" }],
      ["agenda_horarios_definir", { faixas: [{ dia: 1, inicio: "09:00", fim: "18:00" }] }],
      ["agenda_dia_fechar", { data: "2026-12-25", acao: "fechar" }],
    ] as const) {
      const r = await proporEscrita(nome, entrada, "conversa", ctx(cliente), deps(true, false));
      expect(r, nome).toEqual({ ok: false, motivo: "escritas_desligadas" });
    }
  });
});

describe("agenda_tipo_criar", () => {
  const c = cap("agenda_tipo_criar");

  it("o cartão diz o que nasce e que nenhum compromisso é marcado; não grava", async () => {
    const { cliente, filtros } = banco({ calendar_event_types: { data: [] } });
    const r = await c.preparar!({ nome: "Visita ao imóvel", duracao_minutos: 90, onde: "presencial", detalhe: "Rua A, 10" }, ctx(cliente));
    expect(r.resumo).toContain("Visita ao imóvel");
    expect(r.resumo).toContain("1 h 30 min");
    expect(r.resumo).toContain("Presencial (Rua A, 10)");
    expect(r.resumo).toContain("Nenhum compromisso é marcado");
    expect(criarTipo).not.toHaveBeenCalled();
    expect(filtros).toContain(`calendar_event_types.organization_id=${ORG}`);
  });

  it("online pelo Google Meet sem agenda do Google conectada: o cartão avisa que fica sem link", async () => {
    const { cliente } = banco({ calendar_event_types: { data: [] }, calendar_connections: { count: 0 } });
    const r = await c.preparar!({ nome: "Reunião online", duracao_minutos: 30, onde: "online_google_meet" }, ctx(cliente));
    expect(r.resumo).toContain("Online (Google Meet)");
    expect(r.resumo).toMatch(/nenhuma agenda do Google está conectada/);
  });

  it("com a agenda conectada, sem aviso", async () => {
    const { cliente } = banco({ calendar_event_types: { data: [] }, calendar_connections: { count: 1 } });
    const r = await c.preparar!({ nome: "Reunião online", duracao_minutos: 30, onde: "online_google_meet" }, ctx(cliente));
    expect(r.resumo).not.toMatch(/conectada/);
  });

  it("nome repetido: sem cartão", async () => {
    const { cliente } = banco({ calendar_event_types: { data: [{ id: TIPO }] } });
    await expect(c.preparar!({ nome: "Consulta", duracao_minutos: 30, onde: "presencial" }, ctx(cliente))).rejects.toThrow(
      "tipo_com_esse_nome",
    );
  });

  it("executa pela função da tela, com a pessoa como autora e a organização da sessão", async () => {
    criarTipo.mockResolvedValue({ ok: true, data: { id: TIPO, slug: "consulta" } });
    const { cliente } = banco();
    const r = await c.executar({ nome: "Consulta", duracao_minutos: 30, onde: "online_link_proprio", detalhe: "https://x.y" }, ctx(cliente));
    expect(r).toEqual({ criado: true, nome: "Consulta" });
    const [cli, ator, entrada] = criarTipo.mock.calls[0]!;
    expect(cli).toEqual({ admin: true });
    expect(ator).toMatchObject({ organizationId: ORG, actor: { type: "user", id: EU } });
    expect(entrada).toEqual({
      name: "Consulta",
      duration_minutes: 30,
      location_kind: "video_link",
      location_details: "https://x.y",
      description: null,
      category: "outro",
    });
  });

  it("recusa da tela vira aviso no resultado", async () => {
    criarTipo.mockResolvedValue({ ok: false, code: "conflict", status: 409, message: 'Já existe um tipo com o nome "Consulta".' });
    const { cliente } = banco();
    expect(await c.executar({ nome: "Consulta", duracao_minutos: 30, onde: "presencial" }, ctx(cliente))).toEqual({
      criado: false,
      aviso: 'Já existe um tipo com o nome "Consulta".',
    });
  });
});

describe("agenda_tipo_editar", () => {
  const c = cap("agenda_tipo_editar");
  const atual = {
    id: TIPO,
    name: "Consulta",
    duration_minutes: 30,
    location_kind: "in_person",
    location_details: "Rua A",
    description: null,
  };

  it("o cartão mostra antes e depois só do que muda", async () => {
    const { cliente } = banco({ calendar_event_types: { data: atual } });
    const r = await c.preparar!({ tipo_id: TIPO, duracao_minutos: 60, onde: "telefone", detalhe: null }, ctx(cliente));
    expect(r.resumo).toContain("Duração: 30 min → 1 h");
    expect(r.resumo).toContain("Onde: Presencial → Por telefone");
    expect(r.resumo).toContain("Detalhe: Rua A → —");
    expect(r.resumo).not.toContain("Nome:");
    expect(alterarTipo).not.toHaveBeenCalled();
  });

  it("nada a alterar ou tipo de outra empresa: sem cartão", async () => {
    await expect(c.preparar!({ tipo_id: TIPO, nome: "Consulta" }, ctx(banco({ calendar_event_types: { data: atual } }).cliente))).rejects.toThrow(
      "nada_a_alterar",
    );
    await expect(c.preparar!({ tipo_id: TIPO, nome: "X Y" }, ctx(banco().cliente))).rejects.toThrow("tipo_inexistente");
  });

  it("executa só os campos pedidos", async () => {
    alterarTipo.mockResolvedValue({ ok: true });
    await c.executar({ tipo_id: TIPO, nome: "Consulta inicial" }, ctx(banco().cliente));
    expect(alterarTipo.mock.calls[0]![2]).toEqual({ id: TIPO, name: "Consulta inicial" });
  });
});

describe("agenda_horarios_definir", () => {
  const c = cap("agenda_horarios_definir");
  const jornada = { schedule: { timezone: "America/Sao_Paulo", windows: [{ dow: 1, start: "08:00", end: "12:00" }] } };

  it("o cartão mostra a semana de hoje e a de depois", async () => {
    const { cliente } = banco({ attendant_availability: { data: jornada } });
    const r = await c.preparar!(
      { faixas: [{ dia: 1, inicio: "09:00", fim: "18:00" }, { dia: 2, inicio: "09:00", fim: "18:00" }] },
      ctx(cliente, "agent"),
    );
    expect(r.resumo).toContain("os seus horários de atendimento");
    expect(r.resumo).toContain("segunda: 08:00–12:00");
    expect(r.resumo).toContain("segunda: 09:00–18:00");
    expect(r.resumo).toContain("terça: 09:00–18:00");
    expect(r.resumo).toContain("domingo: fechado");
    expect(gravarDisp).not.toHaveBeenCalled();
  });

  it("atendente não altera a jornada de outra pessoa", async () => {
    const { cliente } = banco({ attendant_availability: { data: jornada } });
    await expect(
      c.preparar!({ pessoa_id: OUTRA, faixas: [{ dia: 1, inicio: "09:00", fim: "18:00" }] }, ctx(cliente, "agent")),
    ).rejects.toThrow("so_gerente_altera_outra_pessoa");
  });

  it("faixa com fim antes do início é recusada na entrada", () => {
    expect(c.entrada.safeParse({ faixas: [{ dia: 1, inicio: "18:00", fim: "09:00" }] }).success).toBe(false);
  });

  it("gerente grava a de outra pessoa pela mesma gravação da tela, mantendo o fuso", async () => {
    gravarDisp.mockResolvedValue({ ok: true, data: {} });
    const { cliente } = banco({ attendant_availability: { data: jornada } });
    const r = await c.executar({ pessoa_id: OUTRA, faixas: [{ dia: 6, inicio: "09:00", fim: "13:00" }] }, ctx(cliente));
    expect(r).toEqual({ definido: true, faixas: 1 });
    const [cli, quem, input] = gravarDisp.mock.calls[0]!;
    expect(cli).toBe(cliente);
    expect(quem).toMatchObject({ organizationId: ORG, autorId: EU, alvoId: OUTRA });
    expect(input).toEqual({ schedule: { timezone: "America/Sao_Paulo", windows: [{ dow: 6, start: "09:00", end: "13:00" }] } });
  });
});

describe("agenda_dia_fechar", () => {
  const c = cap("agenda_dia_fechar");

  it("fechar o dia inteiro: cartão avisa que compromissos marcados não são cancelados", async () => {
    const r = await c.preparar!({ data: "2026-12-25", acao: "fechar", motivo: "Natal" }, ctx(banco().cliente));
    expect(r.resumo).toContain("Fechar a agenda em 25/12/2026, o dia inteiro (Natal).");
    expect(r.resumo).toContain("não são cancelados nem avisados");
    expect(criarExcecao).not.toHaveBeenCalled();
  });

  it("abrir pede horário", async () => {
    await expect(c.preparar!({ data: "2026-12-26", acao: "abrir" }, ctx(banco().cliente))).rejects.toThrow("abrir_pede_horario");
  });

  it("executa pela gravação da tela, com a faixa em minutos", async () => {
    criarExcecao.mockResolvedValue({ ok: true, data: { id: "x" } });
    const r = await c.executar({ data: "2026-12-26", acao: "abrir", inicio: "09:00", fim: "13:00" }, ctx(banco().cliente));
    expect(r).toEqual({ registrado: true, acao: "abrir" });
    expect(criarExcecao.mock.calls[0]![2]).toEqual({
      exception_date: "2026-12-26",
      is_unavailable: false,
      start_minute: 540,
      end_minute: 780,
    });
  });
});

describe("agenda_prazos_alterar", () => {
  const c = cap("agenda_prazos_alterar");
  const org = { settings: { agenda: { confirmation_delay_minutes: 10, unknown_protection_minutes: 1440, pending_expires_after_minutes: 1440 } } };

  it("o cartão mostra antes e depois", async () => {
    const r = await c.preparar!({ confirmacao_minutos: 60 }, ctx(banco({ organizations: { data: org } }).cliente));
    expect(r.resumo).toContain("Prazo de confirmação: 10 min → 1 h");
    expect(r.resumo).not.toContain("proteção");
  });

  it("proteção menor que a confirmação: sem cartão", async () => {
    await expect(c.preparar!({ protecao_minutos: 5 }, ctx(banco({ organizations: { data: org } }).cliente))).rejects.toThrow(
      "prazos_invalidos",
    );
  });

  it("executa com o conjunto completo, pela mesma função da tela", async () => {
    gravarPrazos.mockResolvedValue({ ok: true, data: {} });
    await c.executar({ pendente_expira_minutos: 120 }, ctx(banco({ organizations: { data: org } }).cliente));
    expect(gravarPrazos.mock.calls[0]![2]).toEqual({
      confirmation_delay_minutes: 10,
      unknown_protection_minutes: 1440,
      pending_expires_after_minutes: 120,
    });
  });
});
