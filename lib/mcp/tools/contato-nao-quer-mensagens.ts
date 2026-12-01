/**
 * MCP write tool — crm_contact_opt_out (Equipe pronta, frente "agentes").
 *
 * A LACUNA: o pedido de parar de receber mensagem só era gravado por regra de
 * texto, na ingestão (`lib/channels/pos-entrada.ts`, `ehPedidoDeOptOut`). Frase
 * que uma pessoa entende e a regra não pega ("pode me tirar dessa lista, já
 * fechei com outra clínica") chegava ao agente, que só tinha a instrução de
 * "não escrever mais" — e nada que gravasse o pedido.
 *
 * DOUTRINA DIRC: nenhuma marca nova. É o MESMO bloqueio da ingestão
 * (`contacts.is_blocked`): todo envio volta `contato_bloqueado`, até o da
 * equipe, e só uma pessoa desfaz, pela tela (`/contacts/[id]/unblock`). Os
 * motores de follow-up e de IA já leem essa marca antes de enviar.
 *
 * O que é só desta porta:
 *
 *  - `organization_id` SEMPRE do `ctx` (o token), NUNCA do input;
 *  - num turno de atendimento, só o contato atendido: conversa de outro cliente
 *    recebe a MESMA recusa de conversa inexistente;
 *  - a ORDEM está aqui dentro, não no agente: o bloqueio proíbe o envio, então a
 *    despedida curta sai ANTES de ele ser gravado. Se a despedida falhar (canal
 *    fora do ar), o bloqueio é gravado do mesmo jeito — respeitar o pedido vale
 *    mais do que a cortesia;
 *  - o bloqueio é a ÚNICA escrita que pode falhar o pedido. Se não gravou, a
 *    ferramenta diz que não gravou; nunca devolve sucesso por cima de falha, para
 *    o agente não prometer ao cliente o que não aconteceu;
 *  - o que vem depois (cancelar retornos agendados, tarefa para a equipe) é
 *    melhor-esforço: o bloqueio já protege o cliente, e a falha vai para o log;
 *  - o NEGÓCIO aberto NÃO é fechado aqui — a equipe decide. (A ingestão fecha; esta
 *    porta não, por decisão do dono em 01/12/2026.)
 *  - é IDEMPOTENTE: contato já bloqueado devolve sucesso sem enviar nem escrever.
 */
import { z } from "zod";

import { sendMessageHandler } from "@/app/api/v1/messages/_handler";
import { audit } from "@/lib/audit";
import { portaDaAplicacao } from "@/lib/db";
import { STATUS_CANCELAVEIS } from "@/lib/followup/vocabulario";
import { logger } from "@/lib/logger";
import { criacaoDaTarefaSchema, criarTarefa, COLUNAS_DA_TAREFA_COM_DESFECHO } from "@/lib/tarefas/servico";
import { auditoriaDoContexto } from "../ator-do-contexto";
import { comChaveDoPedido } from "../idempotencia";
import { CONSULTA_INDISPONIVEL, recusa } from "../negocio-do-contexto";
import type { McpContext, McpToolDefinition } from "../types";

export const MOTIVO_DO_BLOQUEIO_PELO_AGENTE = "agente_pediu_parar";
export const DESPEDIDA_MAX = 240;
export const FRASE_DO_PEDIDO_MAX = 300;

/** A despedida de quando o agente não escreve a sua. Curta, sem prometer nada. */
export const DESPEDIDA_PADRAO =
  "Combinado, não vou mais te escrever por aqui. Se precisar de algo, é só chamar.";

const CONVERSA_FORA_DO_TURNO = recusa(
  "fora_da_conversa",
  "esta conversa é com outra pessoa — o pedido de parar de um cliente que não é o desta conversa " +
    "não é seu para gravar; siga a conversa com quem está falando.",
);

const CONVERSA_NAO_ENCONTRADA = recusa(
  "conversa_nao_encontrada",
  "não existe conversa com esse id nesta organização. Confira o id (é o da CONVERSA, não o do " +
    "contato nem o do negócio) e tente de novo.",
);

const CONTATO_PESSOAL = recusa(
  "contato_pessoal",
  "este contato está marcado como pessoal — fora da operação: não o altere.",
);

const NAO_GRAVOU = recusa(
  "nao_gravou",
  "NÃO consegui registrar o pedido de parar. O contato continua podendo receber mensagens. Não " +
    "diga ao cliente que ele foi removido; chame a equipe com `crm_request_human_handoff` e explique " +
    "que o cliente pediu para não receber mais mensagens.",
);

interface ConversaDoPedido {
  id: string;
  contact_id: string | null;
}

/** A despedida que sai: a do agente (no idioma do cliente) ou a padrão. */
export function despedidaDoPedido(escrita: string | undefined): string {
  const limpa = escrita?.replace(/\s+/g, " ").trim();
  return limpa ? limpa : DESPEDIDA_PADRAO;
}

/** Link ou chamada para ação não cabe numa despedida de quem pediu para sair. */
export function despedidaTemLink(texto: string): boolean {
  return /https?:\/\/|www\.|\b[\w-]+\.(com|net|org|io|br|es|pt)\b/i.test(texto);
}

async function lerConversa(
  ctx: McpContext,
  conversationId: string,
): Promise<
  | { ok: true; conversa: ConversaDoPedido; contato: { is_blocked: boolean; is_personal: boolean } }
  | { ok: false; recusa: ReturnType<typeof recusa> }
> {
  const { data, error } = await ctx.supabase
    .from("conversations")
    .select("id, contact_id")
    .eq("organization_id", ctx.organizationId)
    .eq("id", conversationId)
    .maybeSingle();
  if (error) return { ok: false, recusa: CONSULTA_INDISPONIVEL };
  const conversa = data as ConversaDoPedido | null;

  if (ctx.contatoDoTurno && (!conversa || conversa.contact_id !== ctx.contatoDoTurno)) {
    return { ok: false, recusa: CONVERSA_FORA_DO_TURNO };
  }
  if (!conversa?.contact_id) return { ok: false, recusa: CONVERSA_NAO_ENCONTRADA };

  const { data: contato, error: contatoErro } = await ctx.supabase
    .from("contacts")
    .select("is_blocked, is_personal")
    .eq("organization_id", ctx.organizationId)
    .eq("id", conversa.contact_id)
    .maybeSingle();
  if (contatoErro || !contato) return { ok: false, recusa: CONSULTA_INDISPONIVEL };
  const c = contato as { is_blocked: boolean | null; is_personal: boolean | null };
  if (c.is_personal === true) return { ok: false, recusa: CONTATO_PESSOAL };
  return {
    ok: true,
    conversa,
    contato: { is_blocked: c.is_blocked === true, is_personal: false },
  };
}

/** Melhor-esforço: o que falhar aqui vai para o log e não desfaz o bloqueio. */
async function cancelarRetornosDoContato(ctx: McpContext, contactId: string): Promise<void> {
  const agora = new Date().toISOString();
  const { error: cronErro } = await ctx.supabase
    .from("cron_jobs")
    .update({ enabled: false, updated_at: agora })
    .eq("organization_id", ctx.organizationId)
    .eq("contact_id", contactId)
    .eq("enabled", true);
  if (cronErro) {
    logger.warn("[mcp.contact_opt_out] retornos agendados não cancelados", {
      organization_id: ctx.organizationId,
      contact_id: contactId,
      detail: cronErro.message.slice(0, 160),
    });
  }

  const { error: inscricaoErro } = await ctx.supabase
    .from("followup_enrollments")
    .update({
      status: "cancelled",
      cancel_reason: MOTIVO_DO_BLOQUEIO_PELO_AGENTE,
      next_eval_at: null,
      outcome: null,
      completed_at: agora,
      updated_at: agora,
    })
    .eq("organization_id", ctx.organizationId)
    .eq("contact_id", contactId)
    .in("status", [...STATUS_CANCELAVEIS]);
  if (inscricaoErro) {
    logger.warn("[mcp.contact_opt_out] inscrições de follow-up não canceladas", {
      organization_id: ctx.organizationId,
      contact_id: contactId,
      detail: inscricaoErro.message.slice(0, 160),
    });
  }
}

/** Melhor-esforço: a tarefa é o recado para a equipe; o bloqueio já protege o cliente. */
async function deixarRecadoParaAEquipe(
  ctx: McpContext,
  contactId: string,
  fraseDoCliente: string | undefined,
): Promise<boolean> {
  try {
    const { data: negocio } = await ctx.supabase
      .from("crm_leads")
      .select("id")
      .eq("organization_id", ctx.organizationId)
      .eq("contact_id", contactId)
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const leadId = (negocio as { id: string } | null)?.id ?? null;

    const dados = criacaoDaTarefaSchema.parse({
      title: "Contato pediu para não receber mais mensagens",
      description:
        "O agente de IA registrou o pedido e bloqueou o contato (nada mais é enviado, nem pela equipe). " +
        (fraseDoCliente ? `O cliente disse: "${fraseDoCliente}". ` : "") +
        "O negócio aberto, se houver, não foi fechado: decida o que fazer com ele. Para voltar a escrever " +
        "ao contato, só um gerente, em Contatos › Desbloquear.",
      priority: "high",
      lead_id: leadId,
      contact_id: contactId,
    });
    const desfecho = await criarTarefa({
      supabase: ctx.supabase,
      db: portaDaAplicacao(),
      organizationId: ctx.organizationId,
      dados: { ...dados, kind: null },
      criadaPor: null,
      ator: ctx.actor,
      auditoria: auditoriaDoContexto(ctx),
      colunas: COLUNAS_DA_TAREFA_COM_DESFECHO,
    });
    return desfecho.ok;
  } catch (err) {
    logger.warn("[mcp.contact_opt_out] tarefa para a equipe não criada", {
      organization_id: ctx.organizationId,
      contact_id: contactId,
      detail: err instanceof Error ? err.message.slice(0, 160) : "desconhecido",
    });
    return false;
  }
}

const inputShape = {
  conversation_id: z.string().uuid(),
  o_que_a_pessoa_disse: z
    .string()
    .trim()
    .min(1)
    .max(FRASE_DO_PEDIDO_MAX)
    .optional()
    .describe("As palavras da pessoa, ou o motivo se ela deu. Vai para a tarefa da equipe."),
  despedida: z
    .string()
    .trim()
    .min(1)
    .max(DESPEDIDA_MAX)
    .optional()
    .describe("Despedida curta, no idioma da pessoa, sem link nem oferta. Sem ela, sai uma frase padrão em português."),
};

export const crmContactOptOut: McpToolDefinition<typeof inputShape> = {
  name: "crm_contact_opt_out",
  description:
    "SÓ para pedido claro de não receber mais mensagens ('me tira da lista', 'para de me mandar'). NÃO para " +
    "'agora não' ou 'estou ocupado': isso é pausa. Envia a despedida, bloqueia o contato (nem a equipe " +
    "envia mais), cancela os retornos agendados e cria tarefa para a equipe; não fecha o negócio. Depois, " +
    "encerre o turno sem escrever. `nao_gravou` = o contato NÃO foi bloqueado.",
  inputSchema: inputShape,
  category: "write",
  requiresRole: "agent",
  requiresScope: "mcp:write",
  // A frase é do cliente: na auditoria vai só o tamanho (revisão de 20/11, item 2.16).
  redigirParaAuditoria: (args) => ({
    ...args,
    ...(typeof args.o_que_a_pessoa_disse === "string"
      ? { o_que_a_pessoa_disse: `[${args.o_que_a_pessoa_disse.length} caracteres]` }
      : {}),
    ...(typeof args.despedida === "string" ? { despedida: `[${args.despedida.length} caracteres]` } : {}),
  }),
  handler: async (input, ctx) =>
    comChaveDoPedido(
      ctx,
      "crm_contact_opt_out",
      input,
      async () => {
        const pedido = await lerConversa(ctx, input.conversation_id);
        if (!pedido.ok) return pedido.recusa;
        const contactId = pedido.conversa.contact_id as string;

        if (pedido.contato.is_blocked) {
          return {
            contact_id: contactId,
            blocked: true,
            already_blocked: true,
            next_action: "O contato já estava bloqueado; nada foi enviado nem alterado. Encerre o turno.",
          };
        }

        // 1 · A despedida, ANTES da marca: depois dela o envio é vetado.
        let despedidaEnviada = false;
        const texto = despedidaDoPedido(input.despedida);
        if (despedidaTemLink(texto)) {
          logger.info("[mcp.contact_opt_out] despedida com link trocada pela padrão", {
            organization_id: ctx.organizationId,
          });
        }
        try {
          await sendMessageHandler(
            ctx.supabase,
            { organization_id: ctx.organizationId, actor: ctx.actor, requestId: ctx.requestId },
            {
              conversation_id: pedido.conversa.id,
              type: "text",
              body: despedidaTemLink(texto) ? DESPEDIDA_PADRAO : texto,
            } as Parameters<typeof sendMessageHandler>[2],
          );
          despedidaEnviada = true;
        } catch (err) {
          logger.warn("[mcp.contact_opt_out] despedida não enviada — o bloqueio segue", {
            organization_id: ctx.organizationId,
            contact_id: contactId,
            detail: err instanceof Error ? err.message.slice(0, 160) : "desconhecido",
          });
        }

        // 2 · O bloqueio. É a única escrita que falha o pedido.
        const agora = new Date().toISOString();
        const { data: gravado, error } = await ctx.supabase
          .from("contacts")
          .update({ is_blocked: true, blocked_reason: MOTIVO_DO_BLOQUEIO_PELO_AGENTE, blocked_at: agora })
          .eq("organization_id", ctx.organizationId)
          .eq("id", contactId)
          .select("id");
        if (error || !gravado?.length) {
          logger.error("[mcp.contact_opt_out] bloqueio NAO gravado — o contato segue recebendo", {
            organization_id: ctx.organizationId,
            contact_id: contactId,
            detail: error?.message.slice(0, 160) ?? "0 linhas",
          });
          return NAO_GRAVOU;
        }

        const a = auditoriaDoContexto(ctx, {
          reason: MOTIVO_DO_BLOQUEIO_PELO_AGENTE,
          contact_id: contactId,
          despedida_enviada: despedidaEnviada,
        });
        await audit({
          action: "contact.blocked",
          organizationId: ctx.organizationId,
          resourceType: "contact",
          resourceId: contactId,
          actorUserId: a.actorUserId,
          actorApiTokenId: a.actorApiTokenId,
          requestId: a.requestId,
          metadata: a.metadata,
        });

        // 3 · O que vem depois é melhor-esforço.
        await cancelarRetornosDoContato(ctx, contactId);
        const recado = await deixarRecadoParaAEquipe(ctx, contactId, input.o_que_a_pessoa_disse);

        return {
          contact_id: contactId,
          blocked: true,
          already_blocked: false,
          farewell_sent: despedidaEnviada,
          team_task_created: recado,
          next_action:
            "O pedido foi registrado e o contato está bloqueado. " +
            (despedidaEnviada
              ? "A despedida já foi enviada: NÃO escreva mais nada a esta pessoa neste turno."
              : "A despedida não saiu (o canal não entregou); não tente enviar outra: o contato já está bloqueado.") +
            " Encerre o turno.",
        };
      },
      { derivarDe: input },
    ),
};
