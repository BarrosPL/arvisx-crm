/**
 * equipe_pronta_instalar: o cartão do Vix que monta a Equipe pronta com o que o dono contou.
 * Isolamento no banco real: tests/invariants/assistente-escritas-so-no-clique.test.ts.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auditar = vi.fn();
vi.mock("@/lib/audit", () => ({ audit: (...a: unknown[]) => auditar(...a) }));
vi.mock("@/lib/agent-engine/db/request-pool", () => ({ getRequestPool: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import {
  ESCRITAS_DA_EQUIPE_PRONTA,
  perfilDaConversa,
  respostasDaConversa,
  resumoDoCartao,
  trocarDependenciasDaEquipePronta,
} from "@/lib/assistente/capacidades/equipe-pronta";
import { EquipeProntaError } from "@/lib/ai/equipe-pronta/instalar";
import type { ContextoDoAssistente } from "@/lib/assistente/tipos";

const ORG = "11111111-1111-4111-8111-111111111111";
const USER = "55555555-5555-4555-8555-555555555555";
const cap = ESCRITAS_DA_EQUIPE_PRONTA.find((c) => c.nome === "equipe_pronta_instalar")!;

/** `cap.entrada` é genérica; o teste lê a entrada já validada pelo mesmo schema. */
const ler = (o: unknown) => cap.entrada.parse(o) as never;

const ctx: ContextoDoAssistente = {
  orgId: ORG,
  userId: USER,
  papel: "admin",
  idioma: "pt-BR",
  requestId: "r1",
  db: {} as never,
};

const PEDIDO = {
  negocio: { nome: "Clínica Bem-Estar", o_que_faz: "Clínica odontológica", cidade: "Campo Grande" },
  atendente: { nome: "Bia", tom: "caloroso" as const, como_chamar: "paciente" },
  primeiro_passo: { tipo: "agendar" as const, agenda_nome: "Avaliação odontológica", agenda_duracao_minutos: 30 },
  formas_de_pagamento: "Pix, crédito em até 10x e débito.",
  perguntas_frequentes: "Atendemos seg a sex, 8h às 18h. Não atendemos convênio.",
};

const consultas: { sql: string; valores: unknown[] }[] = [];
function poolDe(salvas: unknown) {
  return {
    query: vi.fn(async (sql: string, valores: unknown[] = []) => {
      consultas.push({ sql, valores });
      return { rows: sql.trim().startsWith("select") ? [{ respostas: salvas }] : [] };
    }),
  } as never;
}
const instalou = {
  criados: ["agentes"],
  agentes: [{ papel: "sdr", agent_id: "a1", version_id: "v1", acao: "criado", publicado: true, motivo_sem_publicar: null }],
  instalacao: { router_id: "r", channel_session_id: null },
} as never;

beforeEach(() => {
  auditar.mockReset();
  consultas.length = 0;
  trocarDependenciasDaEquipePronta(null);
});

describe("equipe_pronta_instalar", () => {
  it("é escrita de administrador, pela rota e pelo instalador da tela de Equipe pronta", () => {
    expect(cap.nivel).toBe("escrever");
    expect(cap.papelMinimo).toBe("admin");
    expect(cap.rotaDaTela).toEqual({ caminho: "/api/v1/ai/equipe-pronta/instalar", metodo: "POST" });
    expect(cap.origem).toEqual({ tipo: "tela", handler: "lib/ai/equipe-pronta/instalar.ts#instalarEquipePronta" });
  });

  it("a entrada não aceita canal, funil, telefone de teste nem forçar (nada de `onde`)", () => {
    expect(cap.entrada.safeParse(PEDIDO).success).toBe(true);
    const comOnde = { ...PEDIDO, onde: { channel_session_id: "11111111-1111-4111-8111-111111111111" }, forcar: true };
    // O executor lê a entrada em modo estrito (lib/assistente/executor.ts): campo fora do esquema é recusado, não descartado.
    expect(cap.entrada.strict().safeParse(comOnde).success).toBe(false);
    expect(cap.entrada.strict().safeParse({ ...PEDIDO, forcar: true }).success).toBe(false);
    expect(cap.entrada.strict().safeParse({ ...PEDIDO, onde: {} }).success).toBe(false);
    expect(cap.entrada.strict().safeParse(PEDIDO).success).toBe(true);
  });

  it("agendar exige o nome do tipo de atendimento", () => {
    const sem = { ...PEDIDO, primeiro_passo: { tipo: "agendar" as const } };
    expect(cap.entrada.safeParse(sem).success).toBe(false);
    expect(cap.entrada.safeParse({ ...PEDIDO, primeiro_passo: { tipo: "humano" as const } }).success).toBe(true);
  });

  it("⭐ monta as respostas: cidade de Campo Grande escolhe o fuso e a agenda nasce como 'criar'", () => {
    const r = respostasDaConversa({}, ler(PEDIDO));
    expect(r.negocio).toMatchObject({ nome: "Clínica Bem-Estar", cidade: "Campo Grande", fuso: "America/Campo_Grande" });
    expect(r.primeiro_passo?.agenda).toEqual({ modo: "criar", nome: "Avaliação odontológica", duracao_minutos: 30, pago: false });
    expect(r.faq).toEqual({ texto: PEDIDO.perguntas_frequentes });
    expect(r.regras).toEqual({ formas_de_pagamento: PEDIDO.formas_de_pagamento });
    expect(r.onde).toBeUndefined();
  });

  it("⭐ o que a empresa já tinha salvo não é perdido: `onde` e a agenda existente ficam", () => {
    const antes = {
      onde: { telefones_de_teste: ["+5567999990000"] },
      primeiro_passo: { tipo: "agendar", agenda: { modo: "existente", event_type_id: "2fbd1d33-358f-411a-9813-80b909707567" } },
      regras: { desconto: { modo: "nunca" }, formas_de_pagamento: "antigo" },
    };
    const r = respostasDaConversa(antes, ler(PEDIDO));
    expect(r.onde).toEqual(antes.onde);
    expect(r.primeiro_passo?.agenda).toEqual(antes.primeiro_passo.agenda);
    expect(r.regras).toEqual({ desconto: { modo: "nunca" }, formas_de_pagamento: PEDIDO.formas_de_pagamento });
  });

  it("o que a conversa traz e o que está salvo formam um perfil válido", () => {
    const feito = perfilDaConversa({}, ler(PEDIDO));
    expect(feito.ok).toBe(true);
    if (feito.ok) expect(feito.perfil.atendente.como_chamar).toBe("paciente");
  });

  it("⭐ o cartão mostra, em palavras, o que será criado e que começa em ensaio", async () => {
    trocarDependenciasDaEquipePronta({ pool: () => poolDe({}) });
    const r = await cap.preparar!(ler(PEDIDO), ctx);
    expect(r.itens).toHaveLength(1);
    expect(r.resumo).toContain("Clínica Bem-Estar");
    expect(r.resumo).toContain("Bia");
    expect(r.resumo).toContain("Avaliação odontológica (30 min)");
    expect(r.resumo).toContain("Pix, crédito em até 10x e débito.");
    expect(r.resumo).toContain("ENSAIO");
    expect(r.resumo).toContain("Campo Grande");
    // Montar o cartão NÃO grava nada.
    expect(consultas.filter((c) => !c.sql.trim().startsWith("select"))).toHaveLength(0);
    expect(auditar).not.toHaveBeenCalled();
  });

  it("resumo: sem agenda criada não promete jornada de agenda", () => {
    const feito = perfilDaConversa({}, ler({ ...PEDIDO, primeiro_passo: { tipo: "humano" } }));
    expect(feito.ok).toBe(true);
    if (feito.ok) expect(resumoDoCartao(feito.perfil, (s) => s)).not.toContain("das 8h às 18h");
  });

  it("⭐ ao confirmar: grava as respostas, audita só os nomes dos blocos e instala sem forçar", async () => {
    const instalar = vi.fn(async () => instalou);
    trocarDependenciasDaEquipePronta({ pool: () => poolDe({}), instalar });
    const r = (await cap.executar!(ler(PEDIDO), ctx)) as Record<string, unknown>;
    expect(r).toMatchObject({ instalado: true, modo: "ensaio" });
    expect(instalar).toHaveBeenCalledTimes(1);
    const gravacao = consultas.find((c) => c.sql.includes("insert into equipe_pronta_perfis"))!;
    expect(gravacao.valores[0]).toBe(ORG);
    expect(gravacao.valores[2]).toBe(USER);
    const acoes = auditar.mock.calls.map((c) => (c[0] as { action: string }).action);
    expect(acoes).toEqual(["ai.equipe_pronta_perfil_salvo", "ai.equipe_pronta_instalada"]);
    const meta = JSON.stringify(auditar.mock.calls);
    expect(meta).not.toContain("Pix, crédito");
    expect(meta).not.toContain("Não atendemos convênio");
  });

  it("⭐ a resposta do dono sobre preço vai para o perfil; sem resposta, o perfil não muda e a atendente não informa", () => {
    const sem = perfilDaConversa({}, ler(PEDIDO));
    const sim = perfilDaConversa({}, ler({ ...PEDIDO, informa_preco_por_mensagem: true }));
    expect(sem.ok && sem.perfil.oferta.informa_preco_por_mensagem).toBe(false);
    expect(sim.ok && sim.perfil.oferta.informa_preco_por_mensagem).toBe(true);
    // O que a empresa já tinha escolhido pela tela não é desfeito quando a conversa não fala de preço.
    const jaTinha = perfilDaConversa({ oferta: { informa_preco_por_mensagem: true } }, ler(PEDIDO));
    expect(jaTinha.ok && jaTinha.perfil.oferta.informa_preco_por_mensagem).toBe(true);
  });

  it("⭐ o cartão diz se a atendente informa preço e em que situações chama uma pessoa", () => {
    const nao = perfilDaConversa({}, ler({ ...PEDIDO, chamar_uma_pessoa_quando: ["Urgência", "Reclamação"] }));
    const sim = perfilDaConversa({}, ler({ ...PEDIDO, informa_preco_por_mensagem: true }));
    if (!nao.ok || !sim.ok) throw new Error("perfil inválido");
    const textoNao = resumoDoCartao(nao.perfil, (s) => s);
    expect(textoNao).toContain("a atendente não informa valor pelo WhatsApp");
    expect(textoNao).toContain("Chama uma pessoa da equipe quando: Urgência, Reclamação.");
    expect(resumoDoCartao(sim.perfil, (s) => s)).toContain("só o valor cadastrado em Produtos");
  });

  it("⭐ instalada com preço liberado, avisa que os valores se cadastram em Produtos", async () => {
    trocarDependenciasDaEquipePronta({ pool: () => poolDe({}), instalar: vi.fn(async () => instalou) });
    const com = (await cap.executar!(ler({ ...PEDIDO, informa_preco_por_mensagem: true }), ctx)) as Record<string, unknown>;
    const sem = (await cap.executar!(ler(PEDIDO), ctx)) as Record<string, unknown>;
    expect(String(com.aviso_de_preco)).toContain("Produtos");
    expect(sem).not.toHaveProperty("aviso_de_preco");
  });

  it("recusa do instalador (agente editado à mão, mais de um canal…) volta como aviso e as respostas ficam salvas", async () => {
    const instalar = vi.fn(async () => {
      throw new EquipeProntaError("canal_invalido", "Há mais de um canal: escolha pela tela.");
    });
    trocarDependenciasDaEquipePronta({ pool: () => poolDe({}), instalar });
    const r = (await cap.executar!(ler(PEDIDO), ctx)) as Record<string, unknown>;
    expect(r).toMatchObject({ instalado: false, respostas_salvas: true, motivo: "canal_invalido" });
    expect(String(r.aviso)).toContain("escolha pela tela");
  });

  it("erro inesperado não vira sucesso: sobe para o executor registrar a falha", async () => {
    trocarDependenciasDaEquipePronta({
      pool: () => poolDe({}),
      instalar: async () => {
        throw new Error("banco caiu");
      },
    });
    await expect(cap.executar!(ler(PEDIDO), ctx)).rejects.toThrow("banco caiu");
  });
});

describe("equipe_atualizar", () => {
  const atualizar = ESCRITAS_DA_EQUIPE_PRONTA.find((c) => c.nome === "equipe_atualizar")!;
  const agente = (papel: string, situacao: string) => ({
    papel,
    agent_id: `id-${papel}`,
    situacao,
    publicado: true,
    versao_do_papel_instalada: 1,
    nome: papel,
    descricao: "",
    versao_do_papel: 1,
    texto_gerado: null,
    atualizacao_disponivel: null,
  });
  const estado = (sobre: Record<string, unknown> = {}) =>
    ({
      estado: "instalado",
      modo: "ensaio",
      perfil_completo: true,
      agentes: [agente("sdr", "desatualizado"), agente("agendamento", "desatualizado"), agente("proposta", "em_dia")],
      ...sobre,
    }) as never;

  it("⭐ D3 decidida: a capacidade declara REFORÇADO (o mais forte), de administrador, pelo instalador da tela, desfeito voltando a versão", async () => {
    const { NIVEL_DO_CARTAO_DE_ATUALIZAR_A_EQUIPE } = await import("@/lib/assistente/capacidades/equipe-pronta");
    expect(NIVEL_DO_CARTAO_DE_ATUALIZAR_A_EQUIPE).toBe("sensivel");
    expect(atualizar.nivel).toBe(NIVEL_DO_CARTAO_DE_ATUALIZAR_A_EQUIPE);
    expect(atualizar.papelMinimo).toBe("admin");
    expect(atualizar.rotaDaTela).toEqual({ caminho: "/api/v1/ai/equipe-pronta/instalar", metodo: "POST" });
    expect(atualizar.temInverso).toEqual({ capacidade: "agente_voltar_versao" });
    // Não declara alcance no cliente final: não entra na lista de exceções de `cliente-final.ts`.
    expect(atualizar.alcanceNoClienteFinal).toBeUndefined();
  });

  it("⭐ D3, em ensaio: cartão SIMPLES, nomeia só os desatualizados e diz que só os telefones de teste falam", async () => {
    trocarDependenciasDaEquipePronta({ estado: async () => estado() });
    const r = await atualizar.preparar!({} as never, ctx);
    expect(r.nivel).toBe("escrever");
    expect(r.resumo).toContain("Atendimento, Agendamento");
    expect(r.resumo).not.toContain("Propostas");
    expect(r.resumo).toMatch(/telefones de teste/);
    expect(r.resumo).not.toMatch(/digite a palavra confirmar/);
    expect(r.itens.map((i) => i.rotulo)).toEqual(["Atendimento", "Agendamento"]);
  });

  it("⭐ D3, equipe ATIVA: cartão REFORÇADO, avisa que clientes reais recebem a versão nova e pede confirmar", async () => {
    trocarDependenciasDaEquipePronta({ estado: async () => estado({ modo: "ativo" }) });
    const r = await atualizar.preparar!({} as never, ctx);
    expect(r.nivel).toBeUndefined();
    expect(r.resumo).toMatch(/ATIVA/);
    expect(r.resumo).toMatch(/clientes reais/);
    expect(r.resumo).toMatch(/digite a palavra confirmar/);
  });

  it("sem cartão: equipe não instalada, tudo em dia, ou agente editado à mão (a decisão é da tela)", async () => {
    trocarDependenciasDaEquipePronta({ estado: async () => estado({ estado: "rascunho" }) });
    await expect(atualizar.preparar!({} as never, ctx)).rejects.toThrow("equipe_nao_instalada");
    trocarDependenciasDaEquipePronta({ estado: async () => estado({ agentes: [agente("sdr", "em_dia")] }) });
    await expect(atualizar.preparar!({} as never, ctx)).rejects.toThrow("equipe_em_dia");
    trocarDependenciasDaEquipePronta({
      estado: async () => estado({ agentes: [agente("sdr", "desatualizado"), agente("proposta", "editado_a_mao")] }),
    });
    await expect(atualizar.preparar!({} as never, ctx)).rejects.toThrow(/agente_editado_a_mao: Propostas/);
  });

  it("⭐ ao confirmar: reinstala SEM forçar pelo mesmo instalador e audita", async () => {
    const instalar = vi.fn(async () => instalou);
    trocarDependenciasDaEquipePronta({ instalar });
    const r = await atualizar.executar({} as never, ctx);
    expect(instalar).toHaveBeenCalledWith(ctx);
    expect(r).toMatchObject({ atualizada: true, agentes: [{ papel: "sdr", agent_id: "a1", publicado: true }] });
    expect(auditar).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ai.equipe_pronta_instalada", organizationId: ORG, metadata: expect.objectContaining({ forcar: false, motivo: "atualizar" }) }),
    );
  });

  it("recusa do instalador volta como aviso; erro inesperado sobe", async () => {
    trocarDependenciasDaEquipePronta({
      instalar: vi.fn(async () => {
        throw new EquipeProntaError("editado_a_mao", "Há agente editado à mão.");
      }),
    });
    expect(await atualizar.executar({} as never, ctx)).toMatchObject({ atualizada: false, motivo: "editado_a_mao" });
    trocarDependenciasDaEquipePronta({
      instalar: vi.fn(async () => {
        throw new Error("banco caiu");
      }),
    });
    await expect(atualizar.executar({} as never, ctx)).rejects.toThrow("banco caiu");
  });
});
