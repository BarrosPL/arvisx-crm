import { requireSupportWrite } from "@/lib/impersonate/support";
/**
 * POST /api/v1/ai/agents/:id/versions/:vid/test (admin)
 *
 * Spec 10 §4.4. Cria ai_agent_runs com is_dry_run=true e executa o runtime
 * real. ⚠️ Não é mais `callInternalRuntime` → `runAgent`, como esta linha
 * afirmou por vários releases: aquele runtime (`lib/ai/runtime`) está aposentado
 * desde a Fase 0 — o cron `agent-dispatcher` responde `deprecated: true`. Quem
 * roda hoje é `testAgentVersion` (`lib/agent-engine/agent/sandbox.ts`), o mesmo
 * motor do turno de WhatsApp, em modo prévia. Para conferir sem acreditar nesta
 * linha, leia a chamada mais abaixo.
 *
 * ⚠️ Esta rota é o ÚNICO escritor vivo de `ai_agent_runs`. O caminho normal
 * (WhatsApp) não abre linha nenhuma ali — ele registra em `llm_calls`. Quem
 * procurar o turno real nesta tabela não acha, e não é defeito desta rota.
 *
 * INTERNAL_AGENT_RUN_STUB=true troca a execução por um trace fabricado —
 * serve para exercitar o render da UI sem gastar token, e NÃO é o default:
 * numa instalação nova, "Testar agente" tem que testar o agente.
 *
 * Crítico: dry_run=true → bypass do partial unique
 *   ai_agent_runs_one_running_per_conv (que filtra is_dry_run=false), por
 *   isso múltiplos tests simultâneos pra mesma conversation não conflitam.
 *
 * Sample contact é apenas pra contexto do prompt — nunca toca contacts/conversations
 * tables, nunca chama WAHA, nunca cria messages.outbound.
 */
import { randomUUID } from "node:crypto";
import { type NextRequest } from "next/server";

import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { ok, fail } from "@/lib/api/wrappers";
import { executarTesteDaVersao } from "@/lib/ai/agents/executar-teste-da-versao";
import { testRunSchema } from "@/lib/ai/agents/validation";
import { traduzir } from "@/lib/i18n/dicionario";

export const dynamic = "force-dynamic";

const UUID_RX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A frase que a tela diz quando a falha é do PROVEDOR (chave recusada, modelo
 * fora de `enabled_models`, cota, endereço próprio sem chave) — ou quando não
 * dá para provar de onde veio. É a frase de antes do #4020, e ela continua
 * certa para esse caso: o que estava errado era usá-la para tudo.
 */
const MENSAGEM_GENERICA =
  "Não foi possível executar o teste. Confira modelo, credencial e materiais do agente.";

/**
 * Código de wire da falha de banco. Declarado em `lib/api/errors.ts`: `fail()`
 * aceita qualquer string, então só é contrato se estiver na lista.
 */
const MENSAGEM_BANCO_CODIGO = "preview_banco_indisponivel";

/**
 * A frase para quando o banco não atendeu. Ela precisa NEGAR a orientação da
 * genérica ("não é modelo nem credencial"), senão quem lê refaz o que já fez —
 * foi exatamente esse o atrito do #4020 — e apontar onde está o erro cru, que
 * continua sendo o log do app (mesmo marcador de sempre).
 */
const MENSAGEM_BANCO =
  "Não foi possível executar o teste: o banco de dados não respondeu (indisponibilidade ou tempo esgotado). Modelo e credencial do agente não têm relação com esta falha — tente de novo em instantes. O motivo exato fica no log do app, em [ai.test].";

type Ctx = { params: Promise<{ id: string; vid: string }> };

export async function POST(req: NextRequest, ctx: Ctx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const { id, vid } = await ctx.params;
  if (!UUID_RX.test(id) || !UUID_RX.test(vid)) {
    return fail("invalid_request", "ids inválidos.", 400, { requestId });
  }

  const authz = await resolveAuthDual(req, {
    requestId,
    resource: "ai_agents",
    role: "admin",
    scope: "config:write",
    tokenRole: "admin",
  });
  if (!authz.ok) return authz.response;
  const t = (texto: string) => traduzir(texto, authz.idioma ?? "pt-BR");
  const { organizationId, actor } = authz;

  const teto = await tetoDeEscritaDoToken(authz, "ai_agents_test", requestId);
  if (teto) return teto;
  const authUserId = actor.type === "user" ? actor.id : null;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return fail("invalid_request", t("Body JSON inválido."), 400, { requestId });
  }
  const parsed = testRunSchema.safeParse(raw);
  if (!parsed.success) {
    return fail("validation_failed", t("Campos inválidos."), 422, {
      requestId,
      details: parsed.error.flatten(),
    });
  }

  const r = await executarTesteDaVersao({
    organizationId,
    agentId: id,
    versionId: vid,
    amostra: parsed.data,
    requestId,
    ator: { userId: authUserId, apiTokenId: authz.apiTokenId ?? null },
  });
  if (!r.ok) {
    switch (r.motivo) {
      case "versao_nao_encontrada":
        return fail("not_found", t("Version não encontrada."), 404, { requestId });
      case "run_nao_iniciou":
        return fail("internal_error", "Erro ao iniciar test run.", 500, { requestId });
      case "conteudo_bloqueado":
        return fail("preview_failed", r.mensagem ?? t(MENSAGEM_GENERICA), 422, { requestId });
      case "banco_indisponivel":
        // 502, não 503: `lib/api/client.ts` repete sozinho todo POST que recebe 503 e esta rota não é
        // idempotente — cada repetição cria um run e roda o turno inteiro, inclusive o modelo pago (#783).
        return fail(MENSAGEM_BANCO_CODIGO, t(MENSAGEM_BANCO), 502, { requestId });
      default:
        return fail("preview_failed", t(MENSAGEM_GENERICA), 422, { requestId });
    }
  }

  return ok(r.payload, { requestId });
}
