/**
 * Testes unitários para as ferramentas MCP de Tarefas (`crm_tasks`).
 *
 * ArvisX: a família de tarefas do MCP é a do ArvisX (`lib/mcp/tools/tarefas.ts`):
 * concluir é `crm_complete_task` (com `result`, UPDATE condicionado e a próxima
 * ocorrência da série), `crm_update_task` não recebe `status`, a lista usa
 * `state`/`limit`/`cursor`, e recusa de negócio volta como `permitido: false`
 * em vez de exceção. Os casos do upstream foram adaptados a essa forma; o que
 * cada um mede continua o mesmo.
 *
 * Cobre:
 *  1. Validação de schemas Zod (`crm_create_task`, `crm_list_tasks`, `crm_complete_task` e `crm_update_task`).
 *  2. Presença e metadados no catálogo amigável (`TOOL_CATALOG`).
 *  3. Garantia de isolamento multi-tenant (`organization_id = ctx.organizationId`).
 *  4. Execução dos handlers com mocks de Supabase e validação de responsáveis.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

// A porta de SQL (conferência de vínculo), o audit e a linha do tempo são as
// saídas que estes casos aferem — dublês, para ler o que o handler mandou.
const queryOne = vi.fn();
vi.mock("@/lib/db", () => ({ portaDaAplicacao: () => ({ queryOne, query: vi.fn() }) }));
const audit = vi.fn();
vi.mock("@/lib/audit", () => ({ audit: (...a: unknown[]) => audit(...a) }));
const registraAtividadeDaTarefa = vi.fn();
vi.mock("@/lib/tarefas/atividade", () => ({
  registraAtividadeDaTarefa: (...a: unknown[]) => registraAtividadeDaTarefa(...a),
}));
const criarProximaSemDerrubar = vi.fn();
vi.mock("@/lib/tarefas/recorrencia", () => ({
  criarProximaSemDerrubar: (...a: unknown[]) => criarProximaSemDerrubar(...a),
}));
// A chave de idempotência da criação (`comChaveDoPedido`) guarda recibo no banco;
// estes casos medem o handler, então ela só executa.
vi.mock("@/lib/mcp/idempotencia", async (original) => ({
  ...(await original<typeof import("@/lib/mcp/idempotencia")>()),
  comChaveDoPedido: (_ctx: unknown, _nome: string, _corpo: unknown, executar: () => Promise<unknown>) => executar(),
}));
// O evento de saída (`task.created`/`task.completed`) não é o que estes casos medem.
vi.mock("@/lib/automation/eventos-de-saida", async (original) => ({
  ...(await original<typeof import("@/lib/automation/eventos-de-saida")>()),
  emitirEventoDaSuperficie: vi.fn(async () => undefined),
}));

import { TOOL_CATALOG } from "@/lib/mcp/tools/catalogo";
import { allTools } from "@/lib/mcp/tools";
import { crmCompleteTask, crmCreateTask, crmListTasks, crmUpdateTask } from "@/lib/mcp/tools/tarefas";
import type { McpContext } from "@/lib/mcp/types";

const ORG = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const TAREFA = "88888888-4444-4222-8111-999999999999";
const OUTRO_ID = "77777777-4444-4222-8111-999999999999";
const CONTATO_DO_TURNO = "66666666-4444-4222-8111-999999999999";

type Resposta = { data: unknown; error: null };

/** Cadeia do PostgREST que anota cada chamada e devolve as respostas em ordem. */
function bancoFalso(respostas: Resposta[]) {
  const chamadas: Array<[string, unknown[]]> = [];
  const fila = [...respostas];
  const cadeia: Record<string, unknown> = {
    maybeSingle: async () => fila.shift(),
    single: async () => fila.shift(),
    then: (resolver: (r: Resposta | undefined) => unknown) => resolver(fila.shift()),
  };
  for (const metodo of ["select", "eq", "update", "insert", "is", "in", "or", "lt", "gte", "lte", "order", "limit"]) {
    cadeia[metodo] = (...args: unknown[]) => {
      chamadas.push([metodo, args]);
      return cadeia;
    };
  }
  return { supabase: { from: () => cadeia } as unknown as McpContext["supabase"], chamadas };
}

function contexto(supabase: McpContext["supabase"]): McpContext {
  return {
    organizationId: ORG,
    role: "agent",
    actor: { type: "user", id: "11111111-2222-4333-8444-555555555555" },
    apiTokenId: "token-1",
    requestId: "req-test",
    supabase,
  };
}

beforeEach(() => {
  queryOne.mockReset();
  audit.mockReset();
  registraAtividadeDaTarefa.mockReset();
  criarProximaSemDerrubar.mockReset();
});

describe("MCP Tools — Tarefas (crm_create_task, crm_list_tasks, crm_complete_task e crm_update_task)", () => {
  it("estão devidamente registradas no catálogo amigável e em allTools", () => {
    const catalogCreate = TOOL_CATALOG.find((t) => t.name === "crm_create_task");
    const catalogList = TOOL_CATALOG.find((t) => t.name === "crm_list_tasks");
    const catalogComplete = TOOL_CATALOG.find((t) => t.name === "crm_complete_task");
    const catalogUpdate = TOOL_CATALOG.find((t) => t.name === "crm_update_task");

    // Os rótulos do ArvisX (`catalogo/acompanhamento.ts`), que descrevem estes handlers.
    expect(catalogCreate?.rotulo).toBe("Criar tarefa para a equipe");
    expect(catalogList?.rotulo).toBeTruthy();
    expect(catalogComplete?.rotulo).toBe("Concluir tarefa da equipe");
    expect(catalogUpdate?.rotulo).toBe("Mudar título, texto, prazo ou responsável da tarefa");

    // O papel mínimo mora na definição da tool, não no catálogo. No ArvisX a
    // família inteira pede `agent` — ler inclusive: a superfície é a do agente.
    const papel = (nome: string) => allTools.find((t) => t.name === nome)?.requiresRole;
    expect(papel("crm_create_task")).toBe("agent");
    expect(papel("crm_list_tasks")).toBe("agent");
    expect(papel("crm_complete_task")).toBe("agent");
    expect(papel("crm_update_task")).toBe("agent");
  });

  describe("Schema Zod — crm_create_task", () => {
    const schema = z.object(crmCreateTask.inputSchema);

    it("valida payload mínimo com sucesso; a prioridade padrão vem da régua da tela", () => {
      const parsed = schema.parse({ title: "  Ligar para cliente da folha  " });
      expect(parsed.title).toBe("Ligar para cliente da folha");
      // A ferramenta não tem régua própria: o padrão `medium` é o de
      // `criacaoDaTarefaSchema`, aplicado no handler.
      expect(parsed.priority).toBeUndefined();
    });

    it("rejeita título vazio ou em branco", () => {
      expect(() => schema.parse({ title: "   " })).toThrow();
      expect(() => schema.parse({ title: "" })).toThrow();
    });

    it("rejeita UUID inválido em contact_id ou lead_id", () => {
      expect(() =>
        schema.parse({
          title: "Tarefa Teste",
          contact_id: "nao-e-um-uuid",
        }),
      ).toThrow();

      expect(() =>
        schema.parse({
          title: "Tarefa Teste",
          lead_id: "123-abc",
        }),
      ).toThrow();
    });

    it("aceita data ISO válida com timezone", () => {
      const parsed = schema.parse({
        title: "Prazo de entrega DAS",
        due_date: "2026-11-20T18:00:00Z",
        priority: "urgent",
      });
      expect(parsed.due_date).toBe("2026-11-20T18:00:00Z");
      expect(parsed.priority).toBe("urgent");
    });
  });

  describe("Schema Zod — crm_list_tasks", () => {
    const schema = z.object(crmListTasks.inputSchema);

    it("aceita objeto vazio e aplica os padrões (abertas, limite 25)", () => {
      const parsed = schema.parse({});
      expect(parsed.limit).toBe(25);
      expect(parsed.state).toBe("open");
    });

    it("aceita filtros de situação e assigned_to", () => {
      const parsed1 = schema.parse({ state: "completed", assigned_to: "me" });
      expect(parsed1.state).toBe("completed");
      expect(parsed1.assigned_to).toBe("me");

      const parsed2 = schema.parse({ assigned_to: "equipe" });
      expect(parsed2.assigned_to).toBe("equipe");
    });

    it("rejeita limites fora do intervalo de 1 a 100", () => {
      expect(() => schema.parse({ limit: 0 })).toThrow();
      expect(() => schema.parse({ limit: 150 })).toThrow();
    });
  });

  describe("Schema Zod — crm_complete_task e crm_update_task", () => {
    const conclusao = z.object(crmCompleteTask.inputSchema);
    const edicao = z.object(crmUpdateTask.inputSchema);

    it("valida a conclusão com task_id e o resultado", () => {
      const parsed = conclusao.parse({
        task_id: "11111111-2222-4333-8444-555555555555",
        result: "Liguei e confirmei.",
      });
      expect(parsed.task_id).toBe("11111111-2222-4333-8444-555555555555");
      expect(parsed.result).toBe("Liguei e confirmei.");
    });

    it("a edição não conclui: `status` não é campo dela", () => {
      expect(Object.keys(crmUpdateTask.inputSchema)).not.toContain("status");
    });

    it("rejeita task_id que não seja UUID", () => {
      expect(() => conclusao.parse({ task_id: "invalido" })).toThrow();
      expect(() => edicao.parse({ task_id: "invalido", priority: "high" })).toThrow();
    });
  });

  describe("Handler Execution — Isolamento Multi-tenant e Atualização", () => {
    it("garante que crm_create_task grava com organization_id do contexto autenticado", async () => {
      const fakeOrgId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
      const fakeUserId = "11111111-2222-4333-8444-555555555555";

      let capturedPayload: Record<string, unknown> | null = null;

      const mockSupabase = {
        from: vi.fn().mockReturnValue({
          insert: vi.fn().mockImplementation((payload: Record<string, unknown>) => {
            capturedPayload = payload;
            return {
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: {
                    id: "99999999-8888-7777-6666-555555555555",
                    organization_id: payload.organization_id,
                    title: payload.title,
                    description: payload.description,
                    due_date: payload.due_date,
                    priority: payload.priority,
                    status: "pending",
                    lead_id: null,
                    contact_id: null,
                    demanda_id: null,
                    assigned_to: null,
                    created_by: payload.created_by,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                  },
                  error: null,
                }),
              }),
            };
          }),
        }),
      };

      const ctx: McpContext = {
        organizationId: fakeOrgId,
        role: "agent",
        actor: { type: "user", id: fakeUserId },
        apiTokenId: "token-1",
        requestId: "req-test-1",
        supabase: mockSupabase as unknown as McpContext["supabase"],
      };

      const result = (await crmCreateTask.handler(
        {
          title: "Auditar balancete",
          description: "Conferir conciliação SCI",
          priority: "high",
        },
        ctx,
      )) as { task: { id: string } };

      // `capturedPayload` é atribuído dentro do dublê (closure): sem reler com o
      // tipo declarado, o TS estreita para `null` e o acesso vira `never`.
      const payload = capturedPayload as Record<string, unknown> | null;
      expect(payload).not.toBeNull();
      expect(payload?.organization_id).toBe(fakeOrgId);
      // ArvisX: `created_by` é FK para pessoa e a ferramenta é a superfície do
      // agente — a autoria fica na auditoria e na timeline, não nesta coluna.
      expect(payload?.created_by).toBeNull();
      expect(payload?.title).toBe("Auditar balancete");
      expect(result.task).toBeDefined();
      expect(result.task.id).toBe("99999999-8888-7777-6666-555555555555");
    });

    it("crm_create_task recusa negócio que não é desta organização, sem gravar", async () => {
      // A leitura do negócio filtra pela organização do token: de outra, não acha.
      const { supabase, chamadas } = bancoFalso([{ data: null, error: null }]);

      const resultado = await crmCreateTask.handler(
        { title: "Ligar", priority: "medium", lead_id: OUTRO_ID },
        contexto(supabase),
      );

      expect(resultado).toMatchObject({ permitido: false, motivo: "negocio_nao_encontrado" });
      expect(chamadas).toContainEqual(["eq", ["organization_id", ORG]]);
      expect(chamadas).toContainEqual(["eq", ["id", OUTRO_ID]]);
      expect(chamadas.map(([m]) => m)).not.toContain("insert");
    });

    it("crm_complete_task filtra por id e organization_id e registra a conclusão só na transição", async () => {
      const tarefa = { id: TAREFA, organization_id: ORG, title: "Tarefa", status: "done", lead_id: OUTRO_ID };
      const { supabase, chamadas } = bancoFalso([
        { data: { ...tarefa, status: "pending" }, error: null },
        { data: tarefa, error: null },
      ]);

      const result = (await crmCompleteTask.handler({ task_id: TAREFA }, contexto(supabase))) as {
        task: { status: string };
        already_completed: boolean;
      };

      expect(chamadas).toContainEqual(["eq", ["id", TAREFA]]);
      expect(chamadas).toContainEqual(["eq", ["organization_id", ORG]]);
      expect(chamadas).toContainEqual(["update", [{ status: "done" }]]);
      expect(result.task.status).toBe("done");
      expect(result.already_completed).toBe(false);
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({ action: "crm_task.updated", metadata: expect.objectContaining({ campos: ["status"], via: "mcp" }) }),
      );
      expect(registraAtividadeDaTarefa).toHaveBeenCalledTimes(1);
    });

    it("concluir de novo uma tarefa já concluída não grava segunda linha na timeline", async () => {
      const tarefa = { id: TAREFA, organization_id: ORG, title: "Tarefa", status: "done", lead_id: OUTRO_ID };
      const { supabase, chamadas } = bancoFalso([{ data: tarefa, error: null }]);

      const result = await crmCompleteTask.handler({ task_id: TAREFA }, contexto(supabase));

      expect(result).toMatchObject({ completed: true, already_completed: true });
      expect(chamadas.map(([m]) => m)).not.toContain("update");
      expect(registraAtividadeDaTarefa).not.toHaveBeenCalled();
      expect(criarProximaSemDerrubar).not.toHaveBeenCalled();
    });

    it("creates the next occurrence when MCP completes a recurring task", async () => {
      const dueDate = "2026-11-23T12:00:00.000Z";
      const tarefa = { id: TAREFA, organization_id: ORG, title: "Tarefa", status: "done", due_date: dueDate };
      const { supabase, chamadas } = bancoFalso([
        { data: { ...tarefa, status: "pending" }, error: null },
        { data: { ...tarefa, recurrence_source_id: OUTRO_ID }, error: null },
      ]);

      const resultado = (await crmCompleteTask.handler({ task_id: TAREFA }, contexto(supabase))) as {
        task: { id: string; status: string };
      };

      expect(criarProximaSemDerrubar).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
        id: TAREFA,
        organization_id: ORG,
        recurrence_source_id: OUTRO_ID,
        due_date: dueDate,
      });
      expect(chamadas).toContainEqual(["select", [expect.stringContaining("recurrence_source_id")]]);
      expect(resultado.task).toMatchObject({ id: TAREFA, status: "done" });
    });

    it("crm_list_tasks no turno lista só as tarefas do contato da conversa", async () => {
      // Sem negócio do contato: a lista fica presa ao contato do turno.
      const { supabase, chamadas } = bancoFalso([
        { data: [], error: null },
        { data: [], error: null },
      ]);

      await crmListTasks.handler(
        { state: "open", limit: 25 },
        { ...contexto(supabase), contatoDoTurno: CONTATO_DO_TURNO },
      );

      expect(chamadas).toContainEqual(["eq", ["contact_id", CONTATO_DO_TURNO]]);
      expect(chamadas).not.toContainEqual(["eq", ["contact_id", OUTRO_ID]]);
    });

    it("crm_list_tasks no turno recusa o contato de outra pessoa, sem ler as tarefas dele", async () => {
      const { supabase, chamadas } = bancoFalso([]);

      const resultado = await crmListTasks.handler(
        { state: "open", limit: 25, contact_id: OUTRO_ID },
        { ...contexto(supabase), contatoDoTurno: CONTATO_DO_TURNO },
      );

      expect(resultado).toMatchObject({ permitido: false, motivo: "fora_da_conversa" });
      expect(chamadas).not.toContainEqual(["eq", ["contact_id", OUTRO_ID]]);
    });
  });
});
