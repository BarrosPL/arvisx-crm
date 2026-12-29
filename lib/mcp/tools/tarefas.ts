/**
 * Handlers das capacidades de TAREFA — o combinado de trabalho interno com prazo.
 *
 *  Read:
 *   - crm_list_tasks
 *  Write:
 *   - crm_create_task
 *   - crm_complete_task
 *   - crm_update_task
 *
 * A exclusão (`crm_delete_task`) mora em `tarefas-escrita.ts` e chama o mesmo
 * `_handler` da rota `DELETE /api/v1/tasks/[id]`. Concluir continua sendo
 * `crm_complete_task`: é ela que guarda o `result`, decide no UPDATE
 * condicionado e, numa tarefa recorrente, cria a próxima ocorrência.
 *
 * Fachada fina: a regra mora em `lib/tarefas/servico.ts`, a MESMA que a tela usa
 * por `app/api/v1/tasks`. Um token de API não entra naquela rota (`requireRole`
 * só reconhece sessão de usuário), então a superfície do agente — externo, por
 * token, ou nativo — é esta. Nenhuma conferência é reescrita aqui: responsável
 * da mesma equipe, vínculo da mesma organização, auditoria e linha na timeline
 * do negócio saem da função compartilhada.
 *
 * `organization_id` SEMPRE do `ctx` (o token), NUNCA do input — o cliente é
 * service role e ignora RLS.
 *
 * Tarefa não fala com o cliente: nada aqui envia mensagem. Quem lê a tarefa é a
 * equipe, na tela de Tarefas e na linha do tempo do negócio.
 */
import { z } from "zod";

import { portaDaAplicacao } from "@/lib/db";
import {
  COLUNAS_DA_TAREFA_COM_DESFECHO,
  RESULTADO_DA_TAREFA_MAX,
  TIPO_DA_TAREFA_MAX,
  aplicarFiltrosDaLista,
  criacaoDaTarefaSchema,
  criarTarefa,
  editarTarefa,
  type RecusaDaTarefa,
} from "@/lib/tarefas/servico";
import { criarProximaSemDerrubar } from "@/lib/tarefas/recorrencia";
import { PRIORIDADES_DA_TAREFA, estaAtrasada, type Tarefa } from "@/lib/tarefas/tipos";
import { instanteDoArgumento, responsavelDoArgumento } from "../argumentos-do-agente";
import { auditoriaDoContexto } from "../ator-do-contexto";
import { comChaveDoPedido } from "../idempotencia";
import {
  CONSULTA_INDISPONIVEL,
  NEGOCIO_FORA_DA_CONVERSA,
  contatoDoContexto,
  negocioDoContexto,
  recusa,
  type RecusaParaOAgente,
} from "../negocio-do-contexto";
import type { McpContext, McpToolDefinition } from "../types";

/**
 * O responsável e as datas são TEXTO no esquema e conferidos no handler
 * (`lib/mcp/argumentos-do-agente.ts`): declarados como união/uuid/data-hora, o
 * zod os traduz em expressão regular, que vai ao modelo em todo passo do turno.
 */
const RESPONSAVEL = z.string().min(1).max(36);
const INSTANTE = z.string().min(1).max(40);

const DESCRICAO_DO_RESPONSAVEL = "user_id de um atendente, ou 'equipe' (sem dono).";

/** A tarefa como o agente a lê: sem coluna interna, com o atraso já calculado. */
function paraOAgente(tarefa: Tarefa, agora: Date = new Date()) {
  return {
    id: tarefa.id,
    title: tarefa.title,
    description: tarefa.description,
    kind: tarefa.kind ?? null,
    due_date: tarefa.due_date,
    priority: tarefa.priority,
    status: tarefa.status,
    overdue: estaAtrasada(tarefa, agora),
    assigned_to: tarefa.assigned_to,
    lead_id: tarefa.lead_id,
    lead_title: tarefa.lead?.title ?? null,
    contact_id: tarefa.contact_id,
    demanda_id: tarefa.demanda_id ?? null,
    result: tarefa.result ?? null,
    created_at: tarefa.created_at,
    updated_at: tarefa.updated_at,
  };
}

const TAREFA_NAO_ENCONTRADA = recusa(
  "tarefa_nao_encontrada",
  "não existe tarefa com esse id nesta organização. Liste as tarefas para conferir o id.",
);

const TAREFA_CANCELADA = recusa(
  "tarefa_cancelada",
  "esta tarefa foi cancelada — concluí-la registraria um trabalho que ninguém fez. Se o " +
    "trabalho voltou a existir, crie uma tarefa nova.",
);

const NEGOCIO_E_CONTATO_DIVERGEM = recusa(
  "negocio_de_outro_contato",
  "o `lead_id` e o `contact_id` informados não são da mesma pessoa: o negócio pertence a outro " +
    "contato. Envie só o `lead_id` (a tarefa herda o contato dele) ou corrija um dos dois.",
);

/**
 * Num turno de atendimento, a tarefa tem de ser do cliente atendido: pelo
 * contato dela, ou por um negócio dele. A ponte do turno já confere isso antes
 * de chamar (`ESCOPO_DAS_ESCRITAS`, dono `tarefa`); aqui é a segunda trava, no
 * próprio handler — a mesma que `crm_list_tasks` e `negocioDoContexto` têm
 * (revisão de 20/11, item 2.17). Tarefa de outro cliente e tarefa inexistente
 * recebem a MESMA recusa: o id não vira oráculo.
 */
async function tarefaEhDoTurno(ctx: McpContext, tarefa: Tarefa | null): Promise<boolean> {
  const contato = ctx.contatoDoTurno;
  if (!contato) return true;
  if (!tarefa) return false;
  if (tarefa.contact_id && tarefa.contact_id.toLowerCase() === contato.toLowerCase()) return true;
  if (!tarefa.lead_id) return false;
  const { data } = await ctx.supabase
    .from("crm_leads")
    .select("id, contact_id")
    .eq("organization_id", ctx.organizationId)
    .eq("id", tarefa.lead_id)
    .maybeSingle();
  const doNegocio = (data as { contact_id?: string | null } | null)?.contact_id;
  return typeof doNegocio === "string" && doNegocio.toLowerCase() === contato.toLowerCase();
}

function recusaDaTarefa(codigo: RecusaDaTarefa): RecusaParaOAgente {
  switch (codigo) {
    case "responsavel_fora_da_equipe":
      return recusa(
        "responsavel_fora_da_equipe",
        "o responsável informado não faz parte da equipe desta organização (ou só tem acesso de " +
          "leitura). Use o user_id de um atendente da equipe, ou 'equipe' para deixar sem dono.",
      );
    case "vinculo_inexistente":
      return recusa(
        "vinculo_inexistente",
        "o negócio ou o contato vinculado não existe mais. Confira os ids e tente de novo.",
      );
    case "demanda_encerrada":
      return recusa("demanda_encerrada", "a demanda vinculada já foi encerrada.");
    case "nao_encontrada":
      return TAREFA_NAO_ENCONTRADA;
    case "ja_fechada":
      return TAREFA_CANCELADA;
    default:
      return recusa(
        "indisponivel",
        "não consegui gravar a tarefa agora; tente de novo em instantes.",
      );
  }
}

// ---------------------------------------------------------------------------
// crm_list_tasks
// ---------------------------------------------------------------------------

const listaInputShape = {
  lead_id: z.string().uuid().optional(),
  contact_id: z.string().uuid().optional(),
  demanda_id: z.string().uuid().optional(),
  assigned_to: RESPONSAVEL.optional().describe(DESCRICAO_DO_RESPONSAVEL),
  state: z.enum(["open", "completed", "all"]).default("open"),
  overdue: z.boolean().optional().describe("true = só as abertas com prazo vencido."),
  since: INSTANTE.optional().describe("Alteradas desde (ISO-8601 com fuso)."),
  due_from: INSTANTE.optional().describe("Prazo a partir de (ISO-8601 com fuso)."),
  due_to: INSTANTE.optional().describe("Prazo até (ISO-8601 com fuso)."),
  limit: z.number().int().min(1).max(100).default(25),
  cursor: z.string().optional(),
};

interface CursorDeTarefa {
  created_at: string;
  id: string;
}

function codificarCursor(c: CursorDeTarefa): string {
  return Buffer.from(JSON.stringify(c), "utf8").toString("base64url");
}

function decodificarCursor(bruto: string): CursorDeTarefa | null {
  try {
    const lido = JSON.parse(Buffer.from(bruto, "base64url").toString("utf8")) as CursorDeTarefa;
    if (typeof lido.id !== "string" || typeof lido.created_at !== "string") return null;
    // O cursor entra num filtro `or(...)`: só o formato que este módulo emite.
    if (!/^[0-9a-f-]{36}$/i.test(lido.id) || !/^[0-9T:.+\-Z ]+$/.test(lido.created_at)) return null;
    return lido;
  } catch {
    return null;
  }
}

export const crmListTasks: McpToolDefinition<typeof listaInputShape> = {
  name: "crm_list_tasks",
  description:
    "Lista as tarefas internas da equipe, da mais antiga para a mais nova, com prazo, " +
    "prioridade, tipo, responsável, `overdue` e o `result` das concluídas. Abertas por padrão. " +
    "Paginada: repita com o `cursor` enquanto `has_more` for true.",
  inputSchema: listaInputShape,
  category: "read",
  requiresRole: "agent",
  requiresScope: "mcp:read",
  camposDeFiltro: ["assigned_to", "contact_id", "lead_id", "demanda_id"],
  handler: async (input, ctx) => {
    const cursor = input.cursor ? decodificarCursor(input.cursor) : null;
    if (input.cursor && !cursor) {
      return recusa("cursor_invalido", "o cursor não é o que esta ferramenta devolveu; recomece sem ele.");
    }

    const responsavel = responsavelDoArgumento(input.assigned_to);
    if (!responsavel.ok) return responsavel.recusa;
    const desde = input.since ? instanteDoArgumento("since", input.since) : null;
    if (desde && !desde.ok) return desde.recusa;
    const prazoDe = input.due_from ? instanteDoArgumento("due_from", input.due_from) : null;
    if (prazoDe && !prazoDe.ok) return prazoDe.recusa;
    const prazoAte = input.due_to ? instanteDoArgumento("due_to", input.due_to) : null;
    if (prazoAte && !prazoAte.ok) return prazoAte.recusa;

    // Num turno de atendimento, só as tarefas do cliente atendido.
    let doTurno: { contato: string; negocios: string[] } | null = null;
    if (ctx.contatoDoTurno) {
      if (input.contact_id && input.contact_id.toLowerCase() !== ctx.contatoDoTurno.toLowerCase()) {
        return NEGOCIO_FORA_DA_CONVERSA;
      }
      const { data, error } = await ctx.supabase
        .from("crm_leads")
        .select("id")
        .eq("organization_id", ctx.organizationId)
        .eq("contact_id", ctx.contatoDoTurno);
      if (error) return CONSULTA_INDISPONIVEL;
      const negocios = ((data ?? []) as Array<{ id: string }>).map((l) => l.id);
      if (input.lead_id && !negocios.includes(input.lead_id)) return NEGOCIO_FORA_DA_CONVERSA;
      doTurno = { contato: ctx.contatoDoTurno, negocios };
    }

    const agora = new Date();
    let query = ctx.supabase
      .from("crm_tasks")
      .select(COLUNAS_DA_TAREFA_COM_DESFECHO)
      .eq("organization_id", ctx.organizationId);

    query = aplicarFiltrosDaLista(query, {
      lead_id: input.lead_id,
      contact_id: input.contact_id,
      demanda_id: input.demanda_id,
      due_from: prazoDe?.ok ? prazoDe.iso : undefined,
      due_to: prazoAte?.ok ? prazoAte.iso : undefined,
      status: input.state === "completed" ? "done" : undefined,
      abertas: input.state === "open" || input.overdue === true,
      responsavel: responsavel.responsavel,
    });
    if (input.overdue === true) query = query.lt("due_date", agora.toISOString());
    if (desde?.ok) query = query.gte("updated_at", desde.iso);
    if (doTurno) {
      query =
        doTurno.negocios.length > 0
          ? query.or(`contact_id.eq.${doTurno.contato},lead_id.in.(${doTurno.negocios.join(",")})`)
          : query.eq("contact_id", doTurno.contato);
    }
    if (cursor) {
      query = query.or(
        `created_at.gt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.gt.${cursor.id})`,
      );
    }

    const { data, error } = await query
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(input.limit + 1);
    if (error) return CONSULTA_INDISPONIVEL;

    const linhas = (data ?? []) as unknown as Tarefa[];
    const temMais = linhas.length > input.limit;
    const pagina = temMais ? linhas.slice(0, input.limit) : linhas;
    const ultima = pagina[pagina.length - 1];

    return {
      tasks: pagina.map((t) => paraOAgente(t, agora)),
      has_more: temMais,
      cursor: temMais && ultima ? codificarCursor({ created_at: ultima.created_at, id: ultima.id }) : null,
    };
  },
};

// ---------------------------------------------------------------------------
// crm_create_task
// ---------------------------------------------------------------------------

const criacaoInputShape = {
  title: z.string().trim().min(1).max(255),
  description: z.string().max(5000).optional(),
  due_date: INSTANTE.optional().describe("Prazo (ISO-8601 com fuso)."),
  priority: z.enum(PRIORIDADES_DA_TAREFA).optional(),
  kind: z.string().trim().min(1).max(TIPO_DA_TAREFA_MAX).optional().describe("Tipo, em texto livre."),
  assigned_to: RESPONSAVEL.optional().describe(`${DESCRICAO_DO_RESPONSAVEL} Padrão: 'equipe'.`),
  lead_id: z.string().uuid().optional(),
  contact_id: z.string().uuid().optional(),
  demanda_id: z.string().uuid().optional().describe("Demanda (assunto do atendimento) da tarefa."),
};

export const crmCreateTask: McpToolDefinition<typeof criacaoInputShape> = {
  name: "crm_create_task",
  description:
    "Cria uma tarefa interna para a equipe — um combinado de trabalho com prazo, nunca " +
    "mensagem ao cliente. Ligue-a ao negócio e/ou ao contato; com negócio, aparece na linha do " +
    "tempo dele. Recusa vem com `permitido: false` e o motivo.",
  inputSchema: criacaoInputShape,
  category: "write",
  requiresRole: "agent",
  requiresScope: "mcp:write",
  // A descrição fala do cliente, como o resultado e a nota: na auditoria vai só
  // o tamanho (revisão de 20/11, item 2.16).
  redigirParaAuditoria: (args) =>
    typeof args.description === "string"
      ? { ...args, description: `[${args.description.length} caracteres]` }
      : args,
  handler: async (input, ctx) =>
    comChaveDoPedido(ctx, "crm_create_task", input, async () => {
      const responsavel = responsavelDoArgumento(input.assigned_to);
      if (!responsavel.ok) return responsavel.recusa;
      const prazo = input.due_date ? instanteDoArgumento("due_date", input.due_date) : null;
      if (prazo && !prazo.ok) return prazo.recusa;

      let contactId = input.contact_id ?? null;

      if (input.lead_id) {
        const negocio = await negocioDoContexto(ctx, input.lead_id);
        if (!negocio.ok) return negocio.recusa;
        // Negócio de uma pessoa e contato de outra, na mesma organização, é
        // pedido contraditório: gravado, a tarefa apareceria na linha do tempo
        // de um cliente e nas tarefas de outro (revisão de 20/11, item 2.14).
        // Negócio SEM contato não diverge de nada.
        if (
          input.contact_id &&
          negocio.lead.contact_id &&
          negocio.lead.contact_id.toLowerCase() !== input.contact_id.toLowerCase()
        ) {
          return NEGOCIO_E_CONTATO_DIVERGEM;
        }
        // Tarefa presa a um negócio herda o contato dele quando nenhum foi dito:
        // é o que a faz aparecer também nas tarefas da pessoa.
        contactId ??= negocio.lead.contact_id;
      }
      if (input.contact_id) {
        const contato = await contatoDoContexto(ctx, input.contact_id);
        if (!contato.ok) return contato.recusa;
      }

      // A MESMA forma que a rota da tela aceita — a ferramenta não tem régua própria.
      const dados = criacaoDaTarefaSchema.parse({
        title: input.title,
        description: input.description ?? null,
        due_date: prazo?.ok ? prazo.iso : null,
        ...(input.priority ? { priority: input.priority } : {}),
        lead_id: input.lead_id ?? null,
        contact_id: contactId,
        demanda_id: input.demanda_id ?? null,
        assigned_to: responsavel.responsavel ?? null,
      });

      const desfecho = await criarTarefa({
        supabase: ctx.supabase,
        db: portaDaAplicacao(),
        organizationId: ctx.organizationId,
        dados: { ...dados, kind: input.kind ?? null },
        // `created_by` é chave estrangeira para pessoa; quem criou foi um agente.
        // A autoria fica na auditoria (token) e na timeline (ator).
        criadaPor: null,
        ator: ctx.actor,
        auditoria: auditoriaDoContexto(ctx),
        colunas: COLUNAS_DA_TAREFA_COM_DESFECHO,
      });
      if (!desfecho.ok) return recusaDaTarefa(desfecho.recusa);

      return {
        task: paraOAgente(desfecho.tarefa),
        next_action: desfecho.tarefa.assigned_to
          ? "Tarefa criada e atribuída; ela aparece na tela de Tarefas de quem vai cumprir."
          : "Tarefa criada sem responsável; ela fica na lista da equipe até alguém assumir.",
      };
    },
    // Sem `Idempotency-Key`, o mesmo pedido do mesmo autor em poucos minutos é
    // repetição (timeout, replay do job), não uma segunda tarefa.
    { derivarDe: input }),
};

// ---------------------------------------------------------------------------
// crm_complete_task
// ---------------------------------------------------------------------------

/** A conclusão lê também a série, para abrir a próxima ocorrência. */
const COLUNAS_DA_CONCLUSAO = `${COLUNAS_DA_TAREFA_COM_DESFECHO}, recurrence_source_id`;

async function lerTarefa(
  ctx: McpContext,
  taskId: string,
): Promise<{ ok: true; tarefa: Tarefa } | { ok: false; recusa: RecusaParaOAgente }> {
  const { data, error } = await ctx.supabase
    .from("crm_tasks")
    .select(COLUNAS_DA_TAREFA_COM_DESFECHO)
    .eq("organization_id", ctx.organizationId)
    .eq("id", taskId)
    .maybeSingle();
  if (error) return { ok: false, recusa: CONSULTA_INDISPONIVEL };
  if (!data) return { ok: false, recusa: TAREFA_NAO_ENCONTRADA };
  return { ok: true, tarefa: data as unknown as Tarefa };
}

const conclusaoInputShape = {
  task_id: z.string().uuid(),
  result: z
    .string()
    .trim()
    .min(1)
    .max(RESULTADO_DA_TAREFA_MAX)
    .optional()
    .describe("O que foi feito; fica gravado inteiro."),
};

export const crmCompleteTask: McpToolDefinition<typeof conclusaoInputShape> = {
  name: "crm_complete_task",
  description:
    "Conclui uma tarefa interna, com o resultado em texto. Repetir é seguro: tarefa já " +
    "concluída não muda e responde `already_completed: true`. Cancelada não é concluída.",
  inputSchema: conclusaoInputShape,
  category: "write",
  requiresRole: "agent",
  requiresScope: "mcp:write",
  // O resultado é texto sobre o cliente: na auditoria vai só o tamanho.
  redigirParaAuditoria: (args) =>
    typeof args.result === "string"
      ? { ...args, result: `[${args.result.length} caracteres]` }
      : args,
  handler: async (input, ctx) => {
    const lida = await lerTarefa(ctx, input.task_id);
    if (!(await tarefaEhDoTurno(ctx, lida.ok ? lida.tarefa : null))) return NEGOCIO_FORA_DA_CONVERSA;
    if (!lida.ok) return lida.recusa;

    if (lida.tarefa.status === "done") {
      // Idempotente: nada é gravado, nenhuma segunda linha "Tarefa concluída"
      // entra na timeline, e o resultado da primeira conclusão fica como está.
      return {
        task: paraOAgente(lida.tarefa),
        completed: true,
        already_completed: true,
        next_action: "A tarefa já estava concluída; nada foi alterado.",
      };
    }
    if (lida.tarefa.status === "cancelled") return TAREFA_CANCELADA;

    const desfecho = await editarTarefa({
      supabase: ctx.supabase,
      db: portaDaAplicacao(),
      organizationId: ctx.organizationId,
      id: input.task_id,
      mudancas: { status: "done", ...(input.result ? { result: input.result } : {}) },
      // A leitura acima é só o atalho. Quem decide é o UPDATE condicionado: se
      // outra chamada concluiu (ou cancelou) entre a leitura e a gravação, esta
      // não grava nada — nem o `result`, nem auditoria, nem linha na timeline.
      apenasSeAberta: true,
      ator: ctx.actor,
      auditoria: auditoriaDoContexto(ctx),
      colunas: COLUNAS_DA_CONCLUSAO,
    });
    if (!desfecho.ok && desfecho.recusa === "ja_fechada" && desfecho.situacao === "done") {
      const depois = await lerTarefa(ctx, input.task_id);
      if (!depois.ok) return depois.recusa;
      return {
        task: paraOAgente(depois.tarefa),
        completed: true,
        already_completed: true,
        next_action: "A tarefa já estava concluída; nada foi alterado.",
      };
    }
    if (!desfecho.ok) return recusaDaTarefa(desfecho.recusa);

    // Tarefa recorrente: a conclusão que FECHOU agora abre a próxima ocorrência
    // da série (a mesma regra da tela). Só na transição — repetir a conclusão
    // não cria uma segunda. `criarProximaSemDerrubar` não lança: falha vira log.
    if (desfecho.fechouAgora) {
      await criarProximaSemDerrubar(portaDaAplicacao(), {
        id: desfecho.tarefa.id,
        organization_id: ctx.organizationId,
        recurrence_source_id: desfecho.tarefa.recurrence_source_id ?? null,
        due_date: desfecho.tarefa.due_date ?? lida.tarefa.due_date ?? null,
      });
    }

    return {
      task: paraOAgente(desfecho.tarefa),
      completed: true,
      already_completed: !desfecho.fechouAgora,
      next_action: "Tarefa concluída; a conclusão aparece na linha do tempo do negócio dela.",
    };
  },
};

// ---------------------------------------------------------------------------
// crm_update_task
// ---------------------------------------------------------------------------

const edicaoInputShape = {
  task_id: z.string().uuid(),
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().max(5000).nullable().optional(),
  due_date: INSTANTE.nullable().optional().describe("Novo prazo (ISO-8601 com fuso); null tira o prazo."),
  priority: z.enum(PRIORIDADES_DA_TAREFA).optional(),
  assigned_to: RESPONSAVEL.optional().describe(DESCRICAO_DO_RESPONSAVEL),
  demanda_id: z.string().uuid().nullable().optional().describe("null desvincula a demanda."),
};

export const crmUpdateTask: McpToolDefinition<typeof edicaoInputShape> = {
  name: "crm_update_task",
  description:
    "Muda título, descrição, prazo, prioridade, responsável ou demanda de uma tarefa interna; " +
    "envie só o que muda. Não conclui: para isso, `crm_complete_task`.",
  inputSchema: edicaoInputShape,
  category: "write",
  requiresRole: "agent",
  requiresScope: "mcp:write",
  // A descrição fala do cliente: na auditoria vai só o tamanho, como na criação.
  redigirParaAuditoria: (args) =>
    typeof args.description === "string"
      ? { ...args, description: `[${args.description.length} caracteres]` }
      : args,
  handler: async (input, ctx) => {
    const responsavel = responsavelDoArgumento(input.assigned_to);
    if (!responsavel.ok) return responsavel.recusa;
    const prazo = input.due_date ? instanteDoArgumento("due_date", input.due_date) : null;
    if (prazo && !prazo.ok) return prazo.recusa;

    const mudancas: {
      title?: string;
      description?: string | null;
      due_date?: string | null;
      priority?: (typeof PRIORIDADES_DA_TAREFA)[number];
      assigned_to?: string | null;
      demanda_id?: string | null;
    } = {};
    if (input.title !== undefined) mudancas.title = input.title;
    if (input.description !== undefined) mudancas.description = input.description;
    if (input.due_date !== undefined) mudancas.due_date = prazo?.ok ? prazo.iso : null;
    if (input.priority !== undefined) mudancas.priority = input.priority;
    if (responsavel.responsavel !== undefined) mudancas.assigned_to = responsavel.responsavel;
    if (input.demanda_id !== undefined) mudancas.demanda_id = input.demanda_id;
    if (Object.keys(mudancas).length === 0) {
      return recusa(
        "nada_para_alterar",
        "informe ao menos um de `title`, `description`, `due_date`, `priority`, `assigned_to` ou `demanda_id` — nada foi enviado para mudar.",
      );
    }

    if (ctx.contatoDoTurno) {
      const lida = await lerTarefa(ctx, input.task_id);
      if (!(await tarefaEhDoTurno(ctx, lida.ok ? lida.tarefa : null))) return NEGOCIO_FORA_DA_CONVERSA;
    }

    const desfecho = await editarTarefa({
      supabase: ctx.supabase,
      db: portaDaAplicacao(),
      organizationId: ctx.organizationId,
      id: input.task_id,
      mudancas,
      ator: ctx.actor,
      auditoria: auditoriaDoContexto(ctx),
      colunas: COLUNAS_DA_TAREFA_COM_DESFECHO,
    });
    if (!desfecho.ok) return recusaDaTarefa(desfecho.recusa);

    return {
      task: paraOAgente(desfecho.tarefa),
      next_action: "Tarefa atualizada.",
    };
  },
};
