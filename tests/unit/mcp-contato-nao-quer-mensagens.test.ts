/**
 * `crm_contact_opt_out` — o agente registra o pedido de parar de receber mensagem,
 * contra o handler REAL e o serviço de tarefa REAL.
 *
 * O banco é o de `tests/helpers/banco-em-memoria.ts` (duas organizações nas mesmas
 * tabelas, filtros aplicados de verdade). O que ele NÃO prova — o SQL, o veto de
 * envio do contato bloqueado e a constraint — fica com `pnpm test:db` e com o
 * teste multimensagem na conta de teste.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { bancoEmMemoria, portaEmMemoria, type BancoEmMemoria, type Linha } from "../helpers/banco-em-memoria";

const h = vi.hoisted(() => ({
  audit: vi.fn(async (..._args: unknown[]) => undefined),
  auditDaChamada: vi.fn(async (..._args: unknown[]) => undefined),
  /** A ordem importa: o envio TEM de acontecer antes do bloqueio. */
  ordem: [] as string[],
  envio: vi.fn(async (..._args: unknown[]) => ({ id: "msg-1" })),
  porta: { atual: null as unknown },
  contatoQuandoEnviou: null as unknown,
}));

vi.mock("@/lib/audit", () => ({ audit: h.audit }));
vi.mock("@/lib/mcp/audit", () => ({ auditMcpToolCall: h.auditDaChamada }));
vi.mock("@/lib/db", () => ({ portaDaAplicacao: () => h.porta.atual }));
vi.mock("@/app/api/v1/messages/_handler", async (original) => ({
  ...(await original<typeof import("@/app/api/v1/messages/_handler")>()),
  sendMessageHandler: h.envio,
}));

const { crmContactOptOut, DESPEDIDA_PADRAO, DESPEDIDA_MAX, MOTIVO_DO_BLOQUEIO_PELO_AGENTE, despedidaTemLink } =
  await import("@/lib/mcp/tools/contato-nao-quer-mensagens");
const { ESCOPO_DAS_ESCRITAS } = await import("@/lib/ai/runtime/escopo-das-escritas");
const { ALVO_DE_FUNIL } = await import("@/lib/leads/escopo-de-funil");
const { allTools, getToolByName } = await import("@/lib/mcp/tools");
const { catalogEntry } = await import("@/lib/mcp/tools/catalog");
import type { McpContext } from "@/lib/mcp/types";

const ORG_A = "aaaaaaaa-0000-4000-8000-000000000001";
const ORG_B = "bbbbbbbb-0000-4000-8000-000000000002";
const TOKEN = "aaaaaaaa-0000-4000-8000-0000000000f1";
const CONTATO_A = "aaaaaaaa-0000-4000-8000-0000000000c1";
const CONTATO_A2 = "aaaaaaaa-0000-4000-8000-0000000000c2";
const CONTATO_PESSOAL = "aaaaaaaa-0000-4000-8000-0000000000c3";
const CONTATO_JA_BLOQUEADO = "aaaaaaaa-0000-4000-8000-0000000000c4";
const CONTATO_B = "bbbbbbbb-0000-4000-8000-0000000000c1";
const CONVERSA_A = "aaaaaaaa-0000-4000-8000-0000000000e1";
const CONVERSA_A2 = "aaaaaaaa-0000-4000-8000-0000000000e2";
const CONVERSA_PESSOAL = "aaaaaaaa-0000-4000-8000-0000000000e3";
const CONVERSA_BLOQUEADA = "aaaaaaaa-0000-4000-8000-0000000000e4";
const CONVERSA_B = "bbbbbbbb-0000-4000-8000-0000000000e1";
const INEXISTENTE = "aaaaaaaa-0000-4000-8000-0000000000ee";
const NEGOCIO_ABERTO = "aaaaaaaa-0000-4000-8000-0000000000d1";
const FUNIL = "aaaaaaaa-0000-4000-8000-000000000011";

let banco: BancoEmMemoria;

const contato = (id: string) => banco.tabelas.contacts!.find((c) => c.id === id)!;

function ctx(extra: Partial<McpContext> = {}): McpContext {
  return {
    organizationId: ORG_A,
    role: "agent",
    actor: { type: "api_token", id: TOKEN, role: "agent" },
    apiTokenId: TOKEN,
    requestId: "req-1",
    supabase: banco.cliente as never,
    ...extra,
  };
}

type Resposta = Record<string, unknown>;
const parar = (args: Record<string, unknown>, c = ctx()) =>
  crmContactOptOut.handler(args as never, c) as Promise<Resposta>;

beforeEach(() => {
  h.audit.mockClear();
  h.auditDaChamada.mockClear();
  h.envio.mockReset();
  h.envio.mockImplementation(async () => {
    h.contatoQuandoEnviou = { ...contato(CONTATO_A) };
    return { id: "msg-1" };
  });
  h.contatoQuandoEnviou = null;
  banco = bancoEmMemoria({
    user_organizations: [],
    contacts: [
      { id: CONTATO_A, organization_id: ORG_A, is_personal: false, is_blocked: false },
      { id: CONTATO_A2, organization_id: ORG_A, is_personal: false, is_blocked: false },
      { id: CONTATO_PESSOAL, organization_id: ORG_A, is_personal: true, is_blocked: false },
      { id: CONTATO_JA_BLOQUEADO, organization_id: ORG_A, is_personal: false, is_blocked: true },
      { id: CONTATO_B, organization_id: ORG_B, is_personal: false, is_blocked: false },
    ],
    conversations: [
      { id: CONVERSA_A, organization_id: ORG_A, contact_id: CONTATO_A, status: "open" },
      { id: CONVERSA_A2, organization_id: ORG_A, contact_id: CONTATO_A2, status: "open" },
      { id: CONVERSA_PESSOAL, organization_id: ORG_A, contact_id: CONTATO_PESSOAL, status: "open" },
      { id: CONVERSA_BLOQUEADA, organization_id: ORG_A, contact_id: CONTATO_JA_BLOQUEADO, status: "open" },
      { id: CONVERSA_B, organization_id: ORG_B, contact_id: CONTATO_B, status: "open" },
    ],
    crm_leads: [
      {
        id: NEGOCIO_ABERTO,
        organization_id: ORG_A,
        contact_id: CONTATO_A,
        pipeline_id: FUNIL,
        title: "Negócio A",
        status: "open",
        created_at: "2026-11-01T10:00:00.000Z",
      },
    ],
    crm_tasks: [],
    cron_jobs: [
      { id: "cron-a", organization_id: ORG_A, contact_id: CONTATO_A, enabled: true },
      { id: "cron-a2", organization_id: ORG_A, contact_id: CONTATO_A2, enabled: true },
    ],
    followup_enrollments: [
      { id: "ins-a", organization_id: ORG_A, contact_id: CONTATO_A, status: "active" },
      { id: "ins-a2", organization_id: ORG_A, contact_id: CONTATO_A2, status: "active" },
    ],
  });
  h.porta.atual = portaEmMemoria(banco);
});

describe("⭐ crm_contact_opt_out registra o pedido", () => {
  it("envia a despedida ANTES de bloquear, e depois bloqueia com a MESMA marca da ingestão", async () => {
    const r = await parar({ conversation_id: CONVERSA_A, despedida: "Tudo bem, não te escrevo mais." });

    expect(r).toMatchObject({ contact_id: CONTATO_A, blocked: true, already_blocked: false, farewell_sent: true });
    expect(h.envio).toHaveBeenCalledTimes(1);
    expect(h.envio.mock.calls[0]![2]).toMatchObject({
      conversation_id: CONVERSA_A,
      type: "text",
      body: "Tudo bem, não te escrevo mais.",
    });
    // A prova da ORDEM: quando a mensagem saiu, o contato ainda NÃO estava bloqueado.
    expect(h.contatoQuandoEnviou).toMatchObject({ is_blocked: false });
    expect(contato(CONTATO_A)).toMatchObject({
      is_blocked: true,
      blocked_reason: MOTIVO_DO_BLOQUEIO_PELO_AGENTE,
    });
    expect(contato(CONTATO_A)!.blocked_at).toEqual(expect.any(String));
  });

  it("sem despedida do agente, sai a frase padrão", async () => {
    await parar({ conversation_id: CONVERSA_A });
    expect(h.envio.mock.calls[0]![2]).toMatchObject({ body: DESPEDIDA_PADRAO });
  });

  it("despedida com link é trocada pela padrão (quem pediu para sair não recebe oferta)", async () => {
    await parar({ conversation_id: CONVERSA_A, despedida: "Ok! Veja nossa promoção em https://exemplo.com" });
    expect(h.envio.mock.calls[0]![2]).toMatchObject({ body: DESPEDIDA_PADRAO });
    expect(despedidaTemLink("Combinado, até logo")).toBe(false);
    expect(despedidaTemLink("acesse www.loja.com")).toBe(true);
  });

  it("audita o bloqueio com o mesmo evento da tela, sem o texto do cliente", async () => {
    await parar({ conversation_id: CONVERSA_A, o_que_a_pessoa_disse: "já fechei com outra clínica" });
    expect(h.audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "contact.blocked",
        organizationId: ORG_A,
        resourceType: "contact",
        resourceId: CONTATO_A,
      }),
    );
    const redigido = crmContactOptOut.redigirParaAuditoria!({
      conversation_id: CONVERSA_A,
      o_que_a_pessoa_disse: "já fechei com outra clínica",
      despedida: "ok",
    } as never);
    expect(JSON.stringify(redigido)).not.toContain("outra clínica");
  });

  it("cancela os retornos agendados só do contato", async () => {
    await parar({ conversation_id: CONVERSA_A });
    const cron = (id: string) => banco.tabelas.cron_jobs!.find((c) => c.id === id)!;
    const ins = (id: string) => banco.tabelas.followup_enrollments!.find((c) => c.id === id)!;
    expect(cron("cron-a")).toMatchObject({ enabled: false });
    expect(cron("cron-a2")).toMatchObject({ enabled: true });
    expect(ins("ins-a")).toMatchObject({ status: "cancelled", cancel_reason: MOTIVO_DO_BLOQUEIO_PELO_AGENTE });
    expect(ins("ins-a2")).toMatchObject({ status: "active" });
  });

  it("deixa tarefa para a equipe, aponta o negócio aberto e NÃO o fecha", async () => {
    const r = await parar({ conversation_id: CONVERSA_A, o_que_a_pessoa_disse: "já fechei com outra clínica" });
    expect(r).toMatchObject({ team_task_created: true });
    const tarefas = banco.tabelas.crm_tasks!.filter((t: Linha) => t.organization_id === ORG_A);
    expect(tarefas).toHaveLength(1);
    expect(tarefas[0]).toMatchObject({
      contact_id: CONTATO_A,
      lead_id: NEGOCIO_ABERTO,
      priority: "high",
      title: "Contato pediu para não receber mais mensagens",
    });
    expect(String(tarefas[0]!.description)).toContain("já fechei com outra clínica");
    expect(banco.tabelas.crm_leads!.find((l) => l.id === NEGOCIO_ABERTO)).toMatchObject({ status: "open" });
  });
});

describe("⭐ o bloqueio é a única escrita que pode falhar o pedido", () => {
  it("despedida que falha NÃO impede o bloqueio", async () => {
    h.envio.mockRejectedValueOnce(new Error("canal fora do ar"));
    const r = await parar({ conversation_id: CONVERSA_A });
    expect(r).toMatchObject({ blocked: true, farewell_sent: false });
    expect(contato(CONTATO_A)).toMatchObject({ is_blocked: true });
  });

  it("bloqueio que não grava devolve `nao_gravou` e não audita nem cancela nada", async () => {
    const original = banco.cliente.from.bind(banco.cliente);
    const cliente = {
      ...banco.cliente,
      from: (tabela: string) => {
        const q = original(tabela) as Record<string, unknown>;
        if (tabela !== "contacts") return q;
        return {
          ...q,
          update: () => ({
            eq: () => ({
              eq: () => ({ select: async () => ({ data: null, error: { message: "banco fora do ar" } }) }),
            }),
          }),
        };
      },
    };
    const r = await parar({ conversation_id: CONVERSA_A }, ctx({ supabase: cliente as never }));
    expect(r).toMatchObject({ permitido: false, motivo: "nao_gravou" });
    expect(h.audit).not.toHaveBeenCalled();
    expect(banco.tabelas.cron_jobs!.find((c) => c.id === "cron-a")).toMatchObject({ enabled: true });
    expect(banco.tabelas.crm_tasks).toHaveLength(0);
  });

  it("falha ao criar a tarefa não desfaz o bloqueio", async () => {
    const original = banco.cliente.from.bind(banco.cliente);
    const cliente = {
      ...banco.cliente,
      from: (tabela: string) => {
        const q = original(tabela) as Record<string, unknown>;
        if (tabela !== "crm_tasks") return q;
        return {
          ...q,
          insert: () => {
            throw new Error("tarefas fora do ar");
          },
        };
      },
    };
    const r = await parar({ conversation_id: CONVERSA_A }, ctx({ supabase: cliente as never }));
    expect(r).toMatchObject({ blocked: true, team_task_created: false });
    expect(contato(CONTATO_A)).toMatchObject({ is_blocked: true });
  });
});

describe("⭐ isolamento", () => {
  it("num turno de atendimento só vale para o contato atendido", async () => {
    const r = await parar({ conversation_id: CONVERSA_A2 }, ctx({ contatoDoTurno: CONTATO_A }));
    expect(r).toMatchObject({ permitido: false, motivo: "fora_da_conversa" });
    expect(contato(CONTATO_A2)).toMatchObject({ is_blocked: false });
    expect(h.envio).not.toHaveBeenCalled();
  });

  it("conversa de outra organização é igual a conversa inexistente", async () => {
    const outra = await parar({ conversation_id: CONVERSA_B });
    const nenhuma = await parar({ conversation_id: INEXISTENTE });
    expect(outra).toEqual(nenhuma);
    expect(outra).toMatchObject({ permitido: false, motivo: "conversa_nao_encontrada" });
    expect(contato(CONTATO_B)).toMatchObject({ is_blocked: false });
    expect(h.envio).not.toHaveBeenCalled();
  });

  it("contato pessoal fica fora da operação", async () => {
    const r = await parar({ conversation_id: CONVERSA_PESSOAL });
    expect(r).toMatchObject({ permitido: false, motivo: "contato_pessoal" });
    expect(contato(CONTATO_PESSOAL)).toMatchObject({ is_blocked: false });
    expect(h.envio).not.toHaveBeenCalled();
  });

  it("contato já bloqueado: sucesso sem enviar nem escrever", async () => {
    const r = await parar({ conversation_id: CONVERSA_BLOQUEADA });
    expect(r).toMatchObject({ blocked: true, already_blocked: true });
    expect(h.envio).not.toHaveBeenCalled();
    expect(h.audit).not.toHaveBeenCalled();
    expect(banco.tabelas.crm_tasks).toHaveLength(0);
  });

  it("a ferramenta não aceita organização como argumento e os textos têm teto", () => {
    const esquema = z.object(crmContactOptOut.inputSchema);
    const campos = Object.keys(crmContactOptOut.inputSchema);
    expect(campos).not.toContain("organization_id");
    expect(campos).not.toContain("contact_id");
    expect(esquema.safeParse({ conversation_id: CONVERSA_A }).success).toBe(true);
    expect(esquema.safeParse({ conversation_id: CONVERSA_A, despedida: "x".repeat(DESPEDIDA_MAX + 1) }).success).toBe(
      false,
    );
    expect(esquema.safeParse({ conversation_id: "não é uuid" }).success).toBe(false);
  });
});

describe("cadastro da ferramenta", () => {
  it("está registrada, é escrita de agente, crítica, escopada à conversa e sem funil", () => {
    expect(getToolByName("crm_contact_opt_out")).toBe(crmContactOptOut);
    expect(allTools.filter((t) => t.name === "crm_contact_opt_out")).toHaveLength(1);
    expect(crmContactOptOut).toMatchObject({ category: "write", requiresRole: "agent", requiresScope: "mcp:write" });
    expect(catalogEntry("crm_contact_opt_out")).toMatchObject({ risco: "critico", pacotes: ["escalar"] }); // 1.145: saiu do reter (teto de 31)
    expect(ESCOPO_DAS_ESCRITAS.crm_contact_opt_out).toEqual({ conversation_id: "conversa" });
    expect(ALVO_DE_FUNIL.crm_contact_opt_out).toBe("sem_funil");
  });
});
