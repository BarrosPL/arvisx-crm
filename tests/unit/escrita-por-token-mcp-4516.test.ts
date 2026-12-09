import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A FERRAMENTA MCP DE APAGAR TAREFA (#4516) — e o papel que ela cobra.
 *
 * A main tem `lib/mcp/tools/tarefas.ts` (#4838) com `crm_list_tasks`,
 * `crm_create_task` e `crm_update_task`; esta última já conclui e reabre pelo
 * `status`. Este PR só acrescenta `crm_delete_task`, em
 * `lib/mcp/tools/tarefas-escrita.ts`, chamando o `_handler` das rotas. O escopo
 * é o `mcp:write` de sempre (doc 376, 1A).
 *
 * O papel segue o `DELETE /api/v1/tasks/[id]`: token de fora (`tokenScopes`
 * presente, `lib/mcp/server.ts`) precisa de `manager`; o agente da casa
 * (`tokenScopes` ausente, `lib/ai/runtime/agent.ts`) fica no piso do
 * `requiresRole`.
 *
 * ArvisX: a família de tarefas do MCP é a do ArvisX — concluir é a ferramenta
 * própria `crm_complete_task` (guarda o `result`, decide no UPDATE condicionado
 * e abre a próxima ocorrência da série), e `crm_update_task` não recebe
 * `status`. O bloco do catálogo abaixo mede ESSA família; a regra do upstream
 * que ele guarda (uma família só, toda ferramenta com handler e catálogo, e a
 * descrição do apagar mandando concluir pelo caminho certo) continua a mesma.
 */
vi.mock("@/app/api/v1/tasks/_handler", () => ({
  LIMITE_MAXIMO_DA_LISTA: 500,
  listarTarefasHandler: vi.fn(async () => ({ tasks: [{ id: "t-1", title: "Ligar" }] })),
  criarTarefaHandler: vi.fn(async () => ({ task: { id: "t-1" } })),
  editarTarefaHandler: vi.fn(async () => ({ task: { id: "t-1", status: "done" } })),
  excluirTarefaHandler: vi.fn(async () => ({ deleted: true })),
}));

const { crmDeleteTask } = await import("@/lib/mcp/tools/tarefas-escrita");
const { excluirTarefaHandler } = await import("@/app/api/v1/tasks/_handler");
const { McpAuthError } = await import("@/lib/mcp/auth");
const { TOOL_CATALOG } = await import("@/lib/mcp/tools/catalog");
const { getToolByName } = await import("@/lib/mcp/tools");

const ORG = "aaaaaaaa-4516-4000-8000-00000000000a";
const TOKEN = "bbbbbbbb-4516-4000-8000-00000000000b";
const TAREFA = "cccccccc-4516-4000-8000-00000000000c";

const ctx = (role: string, tokenScopes: string[] | undefined) =>
  ({
    supabase: { from: vi.fn() },
    organizationId: ORG,
    role,
    actor: { type: "api_token", id: TOKEN, role },
    requestId: "req-mcp-4516",
    apiTokenId: TOKEN,
    ...(tokenScopes === undefined ? {} : { tokenScopes }),
  }) as never;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("#4516 — apagar tarefa pela ferramenta cobra o mesmo papel que a rota", () => {
  it("token de fora abaixo de `manager` → 403, e o handler nem roda", async () => {
    const erro = await crmDeleteTask
      .handler({ task_id: TAREFA }, ctx("ai_operator", ["mcp:write", "role:ai_operator"]))
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(McpAuthError);
    expect((erro as InstanceType<typeof McpAuthError>).httpStatus).toBe(403);
    expect(excluirTarefaHandler).not.toHaveBeenCalled();
  });

  it("token de fora `manager` → executa", async () => {
    const saida = await crmDeleteTask.handler(
      { task_id: TAREFA },
      ctx("manager", ["mcp:write", "role:manager"]),
    );

    expect(saida).toMatchObject({ deleted: true });
    expect(excluirTarefaHandler).toHaveBeenCalled();
  });

  it("o AGENTE DA CASA (`tokenScopes` ausente) não é barrado pelo papel do token", async () => {
    const saida = await crmDeleteTask.handler({ task_id: TAREFA }, ctx("ai_operator", undefined));

    expect(saida).toMatchObject({ deleted: true });
  });
});

describe("catálogo × handlers — uma família de ferramentas de tarefa só", () => {
  it.each(["crm_list_tasks", "crm_create_task", "crm_update_task", "crm_complete_task", "crm_delete_task"])(
    "%s tem handler e entrada de catálogo",
    (nome) => {
      expect(getToolByName(nome)).toBeDefined();
      expect(TOOL_CATALOG.some((t) => t.name === nome)).toBe(true);
    },
  );

  it("concluir é `crm_complete_task`: `crm_update_task` não recebe `status`, e o apagar manda concluir por ela", () => {
    const editar = getToolByName("crm_update_task");
    expect(Object.keys(editar?.inputSchema ?? {})).not.toContain("status");
    expect(crmDeleteTask.description).toContain("`crm_complete_task`");
    expect(crmDeleteTask.description).not.toContain("`crm_update_task`");
  });
});
