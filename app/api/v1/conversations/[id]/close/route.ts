import { z } from "zod";
import { requireSupportWrite } from "@/lib/impersonate/support";
/**
 * POST /api/v1/conversations/[id]/close — fecha a conversa.
 *
 * Não bloqueia por assignee — qualquer membro com permissão (RLS) pode fechar.
 *
 * ## Fechar deixava a trava de humano para trás (#3313, item 1)
 *
 * A trava de humano mora no CONTATO (`contacts.force_human`), não na conversa.
 * Quem fechava para limpar a fila achava que tinha encerrado o atendimento, mas
 * a trava continuava: a próxima mensagem daquele cliente, dias depois, era
 * pulada pela IA (`skip("force_human")`) e ninguém percebia até o cliente
 * reclamar. Medido pela operação que abriu a issue.
 *
 * O corpo aceita `devolver_ao_automatico` — a escolha que a tela apresenta ao
 * fechar uma conversa de contato travado, com "devolver" MARCADO por padrão.
 * Ligado, a rota chama `devolverAtendimentoAoAgente`, a MESMA função do botão
 * "Devolver ao automático" e do cron `handoff-devolucao`: solta as três travas,
 * grava o checkpoint da retomada, emite `ai.handoff_resolved` e a atividade na
 * linha do tempo. Uma segunda regra aqui seria o defeito que `retomada.ts`
 * existe para consertar.
 *
 * `ai_opt_out` (contato "sempre atendimento humano") continua mandando: a
 * função recusa antes de escrever e a conversa fecha do mesmo jeito — o que
 * muda é só a resposta, que diz que a equipe segue com o contato.
 *
 * DESLIGADO (ausente ou `false`) é o comportamento de sempre: fecha e não toca
 * em trava nenhuma. Quem fecha uma conversa sem contato travado não vê escolha
 * nenhuma na tela e não manda a chave — fechar continua sendo só fechar.
 *
 * ## A ORDEM (CR do #3323): devolver ANTES, fechar DEPOIS
 *
 * A primeira versão fechava e devolvia em seguida. Numa conversa COM dono humano
 * isso criava um atendimento fantasma, medido no Postgres com o `baseline.sql`:
 * o release de `fn_conversation_assign` grava `status='open'`, e gravar `open`
 * numa conversa já `closed` é REABERTURA para `fn_service_stamp_status` —
 * revisão +2, `service_started_at` regravado, `current_demanda_id` anulado e um
 * `conversation.routing_requested` emitido para uma conversa encerrada.
 *
 * Devolver primeiro não reabre nada: a conversa ainda está viva, então a escrita
 * do release (`claimed → open`) não carimba atendimento nenhum, e o fechamento
 * que vem depois é a ÚNICA transição que conta.
 *
 * ## #4517 — a MESMA transição, agora por token
 *
 * Fechar por integração tem de ser o mesmo `fn_service_status` da tela: a
 * revisão, o carimbo de atendimento e a demanda são regras do BANCO, e uma
 * segunda implementação (um UPDATE em `status`) as pularia em silêncio. A
 * sequência inteira mora em `./_handler.ts` (`fecharConversaHandler`), chamada
 * por esta rota e pela ferramenta do agente.
 *
 * ## Regra 2.31 (ArvisX): quem não é pessoa não fecha conversa assumida
 *
 * Token de API e agente não encerram conversa aberta que uma pessoa da equipe
 * assumiu (`lib/inbox/fechar-conversa.ts`, `origemDoAtor`). Aqui fica o caminho
 * rápido, lido antes de qualquer escrita; a palavra final é da
 * `fn_service_status` com `p_ator = 'agente'` (migration 9824), com a linha
 * travada. A sessão de usuário (`origem: "pessoa"`) não muda de comportamento.
 */
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";

import { ok, fail } from "@/lib/api/wrappers";
import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { ESCOPO_CONVERSAS_ESCRITA } from "@/lib/api/escopos-do-token";
import { ApiError } from "@/lib/api/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { conversaJaEncerrada, lerConversaParaFechar, origemDoAtor } from "@/lib/inbox/fechar-conversa";
import { usaEncerramentoSeguro } from "@/lib/conversations/encerramento-seguro";
import { fecharConversaHandler } from "../_handler";

export const dynamic = "force-dynamic";

interface RouteCtx {
  params: Promise<{ id: string }>;
}

/**
 * O desfecho da devolução, como a tela precisa lê-lo. `null` = ninguém pediu
 * devolução (conversa sem contato travado, ou cliente antigo da API): o corpo
 * sai igual ao de antes deste item.
 */
export type DesfechoDaDevolucao = { ok: true } | { ok: false; motivo: string };

export async function POST(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  let body: unknown = {};
  const text = await req.text();
  try { body = text ? JSON.parse(text) : {}; } catch { return fail("validation_failed", "Corpo inválido.", 422, { requestId }); }
  const parsed = z.object({
    expected_revision: z.number().int().positive().optional(),
    devolver_ao_automatico: z.boolean().optional(),
    safe_close: z.boolean().optional(),
    expected_status: z.enum(["open", "pending", "claimed", "ai_handling", "closed", "resolved", "archived"]).optional(),
    expected_last_inbound_message_id: z.string().uuid().nullable().optional(),
    expected_last_inbound_at: z.string().datetime({ offset: true }).nullable().optional(),
    expected_assigned_to_user_id: z.string().uuid().nullable().optional(),
    expected_sector_id: z.string().uuid().nullable().optional(),
    reject_human_assigned: z.literal(true).optional(),
    reject_open_pendencies: z.literal(true).optional(),
    idempotency_key: z.string().trim().min(1).max(200).optional(),
  }).safeParse(body);
  if (!parsed.success) return fail("validation_failed", "Parâmetros de encerramento inválidos.", 422, { requestId });

  const idempotencyHeader = req.headers.get("idempotency-key")?.trim() || undefined;
  const idempotencyKey = parsed.data.idempotency_key ?? idempotencyHeader;

  const { id } = await ctx.params;

  const authz = await resolveAuthDual(req, {
    requestId,
    resource: "conversations",
    role: "agent",
    scope: ESCOPO_CONVERSAS_ESCRITA,
    tokenRole: "agent",
  });
  if (!authz.ok) return authz.response;
  // #1999 — rota de `PUBLIC_PATHS`: o `proxy.ts` não decide sobre ela e nada a
  // montante conta as chamadas. Sem este teto, o Bearer escreve sem cota. A
  // sessão passa sem contagem (quem digita é uma pessoa).
  const teto = await tetoDeEscritaDoToken(authz, "conversations", requestId);
  if (teto) return teto;
  const t = (texto: string) => traduzir(texto, authz.idioma ?? "pt-BR");

  // Regra 2.31, caminho rápido (ver cabeçalho). Conversa já encerrada segue
  // adiante: repetir o pedido é sucesso sem efeito, e quem decide é o handler.
  // No encerramento seguro (upstream, PR 01) o caminho rápido sai da frente: a
  // `fn_safe_close_conversation` roda sempre com `p_reject_human_assigned = true`
  // e recusa a conversa assumida com 409 e o motivo exato (`assignee_changed`,
  // `human_attendance_active`) — o contrato do encerramento seguro.
  const modoSeguro = usaEncerramentoSeguro({
    ...(parsed.data.safe_close !== undefined ? { safeClose: parsed.data.safe_close } : {}),
    ...(parsed.data.expected_status !== undefined ? { expectedStatus: parsed.data.expected_status } : {}),
    ...(parsed.data.expected_last_inbound_message_id !== undefined
      ? { expectedLastInboundMessageId: parsed.data.expected_last_inbound_message_id }
      : {}),
    ...(parsed.data.expected_last_inbound_at !== undefined
      ? { expectedLastInboundAt: parsed.data.expected_last_inbound_at }
      : {}),
    ...(parsed.data.expected_assigned_to_user_id !== undefined
      ? { expectedAssignedToUserId: parsed.data.expected_assigned_to_user_id }
      : {}),
    ...(parsed.data.expected_sector_id !== undefined ? { expectedSectorId: parsed.data.expected_sector_id } : {}),
  });
  if (!modoSeguro && origemDoAtor(authz.actor) === "agente") {
    const leitura = await lerConversaParaFechar(authz.supabase, authz.organizationId, id);
    if (!leitura.ok) return fail("internal_error", leitura.detalhe, 500, { requestId });
    const conversa = leitura.conversa;
    if (conversa && conversa.assigned_to_user_id != null && !conversaJaEncerrada(conversa.status)) {
      return fail(
        "forbidden",
        t("Uma pessoa da equipe assumiu esta conversa. Só ela, ou um gerente pela tela, pode encerrá-la."),
        403,
        { requestId },
      );
    }
  }

  try {
    const { conversation, devolucao, already_closed, idempotent_replay } = await fecharConversaHandler(
      authz.supabase,
      {
        organization_id: authz.organizationId,
        // O papel da sessão vai no ator (o handler o repassa às regras de
        // `devolverAtendimentoAoAgente`); devolver conversa de colega não exige
        // mais gerente desde 11/12/2026.
        actor: authz.papelDaSessao && authz.actor.type === "user"
          ? { ...authz.actor, role: authz.papelDaSessao }
          : authz.actor,
        requestId,
        idioma: authz.idioma,
        ...(authz.apiTokenId !== undefined ? { apiTokenId: authz.apiTokenId } : {}),
      },
      id,
      {
        ...(parsed.data.expected_revision !== undefined
          ? { expectedRevision: parsed.data.expected_revision }
          : {}),
        ...(parsed.data.devolver_ao_automatico !== undefined
          ? { devolverAoAutomatico: parsed.data.devolver_ao_automatico }
          : {}),
        ...(parsed.data.safe_close !== undefined
          ? { safeClose: parsed.data.safe_close }
          : {}),
        ...(parsed.data.expected_status !== undefined
          ? { expectedStatus: parsed.data.expected_status }
          : {}),
        ...(parsed.data.expected_last_inbound_message_id !== undefined
          ? { expectedLastInboundMessageId: parsed.data.expected_last_inbound_message_id }
          : {}),
        ...(parsed.data.expected_last_inbound_at !== undefined
          ? { expectedLastInboundAt: parsed.data.expected_last_inbound_at }
          : {}),
        ...(parsed.data.expected_assigned_to_user_id !== undefined
          ? { expectedAssignedToUserId: parsed.data.expected_assigned_to_user_id }
          : {}),
        ...(parsed.data.expected_sector_id !== undefined
          ? { expectedSectorId: parsed.data.expected_sector_id }
          : {}),
        ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
      },
    );

    const payload = {
      ...conversation,
      ...(devolucao !== null ? { devolucao } : {}),
      ...(already_closed !== undefined ? { already_closed } : {}),
      ...(idempotent_replay !== undefined ? { idempotent_replay } : {}),
    };
    return ok(payload, { requestId });
  } catch (err) {
    if (err instanceof ApiError) {
      return fail(err.code, t(err.message), err.status, {
        requestId,
        ...(err.details !== undefined ? { details: err.details } : {}),
      });
    }
    throw err;
  }
}
