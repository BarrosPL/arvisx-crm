/**
 * O TESTE DE UMA VERSÃO DE AGENTE (dry run): o que a aba Teste da tela e o Vix executam.
 *
 * Um só caminho para os dois: a rota `POST /api/v1/ai/agents/:id/versions/:vid/test` autentica,
 * valida o corpo e traduz o resultado em resposta HTTP; o Vix (`agente_testar`) chama a mesma
 * função depois do clique no cartão. Quem chama é responsável pelo PAPEL (admin) e por entregar
 * `organizationId` já resolvido da sessão.
 *
 * Contrato herdado da rota (não mude sem mudar a tela):
 *  - cria `ai_agent_runs` com `is_dry_run=true` e executa o motor real em modo prévia
 *    (`testAgentVersion`); nunca toca contatos/conversas, nunca chama o WhatsApp, nunca grava
 *    mensagem de saída;
 *  - gasta crédito de IA da empresa (a credencial dela);
 *  - audita `ai_agent.tested`.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { avaliarRespostaDeTeste } from "@/lib/ai/agents/avaliar-resposta-de-teste";
import { ehFalhaDoBanco } from "@/lib/ai/agents/falha-do-banco";
import { testAgentVersion } from "@/lib/agent-engine/agent/sandbox";
import { requestTurnDeps } from "@/lib/agent-engine/agent/request-deps";
import { getRequestPool } from "@/lib/agent-engine/db/request-pool";
import { audit } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { LlmConteudoBloqueadoError } from "@/lib/agent-engine/edge/llm/conteudo-bloqueado";

export type ResultadoDoTeste =
  | { ok: true; payload: Record<string, unknown> }
  | {
      ok: false;
      motivo:
        | "versao_nao_encontrada"
        | "run_nao_iniciou"
        | "conteudo_bloqueado"
        | "banco_indisponivel"
        | "falha_do_teste";
      /** Só em `conteudo_bloqueado`: a recusa nossa, com texto próprio e sem detalhe interno. */
      mensagem?: string;
    };

export interface EntradaDoTeste {
  organizationId: string;
  agentId: string;
  versionId: string;
  amostra: { sample_message: string; sample_contact?: { name?: string; phone?: string } | undefined };
  requestId: string;
  ator: { userId: string | null; apiTokenId: string | null };
}

/**
 * Fecha a linha do run — e RECLAMA se não conseguir.
 *
 * O INSERT desta rota sempre checou o erro; os dois UPDATEs não checavam
 * nenhum, e foi por isso que um status fora do CHECK pôde ficar dois releases
 * no código sem ninguém ver. Falhar aqui não derruba o teste (o resultado já
 * está pronto e vai para a tela de qualquer jeito), mas tem que deixar rastro:
 * um update de fechamento que não fecha é exatamente o defeito que se quer
 * enxergar.
 */
async function atualizarRun(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  runId: string,
  requestId: string,
  campos: Record<string, unknown>,
): Promise<void> {
  const { error } = await admin
    .from("ai_agent_runs")
    .update(campos)
    .eq("organization_id", organizationId)
    .eq("id", runId);
  if (error) {
    logger.error("[ai.test] não foi possível fechar a linha do teste", {
      request_id: requestId,
      run_id: runId,
      organization_id: organizationId,
      status_pretendido: campos.status,
      error: error.message,
    });
  }
}

export async function executarTesteDaVersao(entrada: EntradaDoTeste): Promise<ResultadoDoTeste> {
  const admin = createAdminClient();
  const { organizationId, agentId, versionId, amostra, requestId, ator } = entrada;

  // #2237 — esta rota só precisa saber que a versão existe (na org e no
  // agente certos) e qual é o canal dela. A config que o Testar usa — prompt,
  // modelo, ferramentas, `knowledge_source_ids` — o runtime do preview
  // RECARREGA por versionId (`loadAgentVersionConfig` → `agent-config.ts`).
  // A lista de 11 colunas que morava aqui era uma cópia que ninguém lia e que
  // envelheceu sozinha (faltava `knowledge_source_ids`); ler só o que se usa
  // não deixa cópia para envelhecer. O teste da rota cobra isso.
  const { data: version } = await admin
    .from("ai_agent_versions")
    .select(
      "id, channel_session_id",
    )
    .eq("id", versionId)
    .eq("organization_id", organizationId)
    .eq("agent_id", agentId)
    .maybeSingle();

  if (!version) return { ok: false, motivo: "versao_nao_encontrada" };

  const startedAt = new Date();

  const { data: runRow, error: runErr } = await admin
    .from("ai_agent_runs")
    .insert({
      organization_id: organizationId,
      agent_id: agentId,
      agent_version_id: versionId,
      conversation_id: null,
      contact_id: null,
      channel_session_id: version.channel_session_id,
      inbound_message_id: null,
      outbound_message_id: null,
      status: "running",
      is_dry_run: true,
      started_at: startedAt.toISOString(),
    })
    .select("id")
    .single();

  if (runErr || !runRow) {
    return { ok: false, motivo: "run_nao_iniciou" };
  }

  let resultPayload: Record<string, unknown>;

  try {
    const result = await testAgentVersion(getRequestPool(), requestTurnDeps(), {
      organizationId,
      agentId,
      versionId,
      runId: runRow.id,
      sampleMessage: amostra.sample_message,
      sampleContact: amostra.sample_contact,
      channelId: version.channel_session_id,
    });
    const finalText = result.candidates.map((c) => c.body).join("\n\n");
    // #2490 — mídia pendente é teste REPROVADO, mesmo com candidato na mão: o
    // `send_message` que falhou a foto devolveu erro ao modelo, e aprovar a tela
    // com aquela resposta seria exatamente o "passou sem preparar" da issue.
    const midiaPendente = result.midia.some((m) => m.falha !== undefined);
    resultPayload = {
      run_id: runRow.id,
      status: result.candidates.length && !midiaPendente ? "ok" : "blocked",
      latency_ms: Date.now() - startedAt.getTime(),
      final_text: finalText,
      tool_calls: result.proposals,
      ...result,
      stub: process.env.INTERNAL_AGENT_RUN_STUB === "true",
      guardrails: avaliarRespostaDeTeste(finalText, result.midia),
    };
    // ⚠️ `completed`, não `"ok"`. O CHECK da coluna aceita
    // pending|running|completed|failed|aborted|handoff — `"ok"` é o vocabulário
    // de `llm_calls`, que é outra tabela. Enquanto esteve `"ok"` aqui, TODO
    // update era rejeitado pelo Postgres com 23514 e o erro era descartado (o
    // `await` não olhava `error`, ao contrário do INSERT logo acima): a linha
    // nascia `running` e morria `running`, em toda instalação, para sempre.
    // Medido numa VPS v1.20.0: 16 execuções, 16 linhas em `running`.
    await atualizarRun(admin, organizationId, runRow.id, requestId, {
      status: "completed",
      completed_at: new Date().toISOString(),
      latency_ms: Date.now() - startedAt.getTime(),
      // `steps_count`, `tokens_in`, `tokens_out` e `cost_cents` seguem em zero
      // de propósito: o turno de prévia não devolve essas contagens à rota, e
      // gravar `candidates.length` no lugar de passos seria um número errado com
      // cara de certo. Quem tem o dado é `llm_calls` (`purpose='agent_preview'`),
      // e ligar as duas é trabalho à parte — não se conserta um zero honesto com
      // um palpite.
      tool_calls: JSON.parse(JSON.stringify(result.proposals)),
    });
  } catch (err) {
    // ⚠️ Este `catch` era vazio, e engolir o erro aqui é o que tornava o
    // problema INDIAGNOSTICÁVEL: o teste falhava, a tela dizia uma frase
    // genérica sobre modelo e credencial, e a causa real não existia em lugar
    // nenhum — nem no log, nem na linha do run, nem na resposta.
    //
    // #4020 — e a frase genérica não podia ser a resposta para TUDO. Ela manda
    // conferir modelo, credencial e materiais, e é a orientação certa quando a
    // falha é do provedor; quando o banco não responde (`Query read timeout`),
    // ela manda a pessoa reinstalar uma credencial que está boa. Duas
    // instalações fizeram exatamente isso. O erro cru continua indo para o log
    // e para a linha do run (quem depura precisa dele); o que muda é a
    // TRADUÇÃO para a tela, e ela só afirma "banco" com prova.
    const mensagem = err instanceof Error ? err.message : String(err);
    logger.error("[ai.test] o teste do agente falhou", {
      request_id: requestId,
      run_id: runRow.id,
      agent_id: agentId,
      version_id: versionId,
      organization_id: organizationId,
      error: mensagem,
    });
    const falhaDoBanco = ehFalhaDoBanco(err);
    await atualizarRun(admin, organizationId, runRow.id, requestId, {
      status: "failed",
      completed_at: new Date().toISOString(),
      latency_ms: Date.now() - startedAt.getTime(),
      // O código guardado diz a NATUREZA da falha para quem for diagnosticar
      // depois; antes era sempre `preview_failed`, o que fazia um timeout de
      // banco parecer problema de configuração de agente também na tabela.
      error_code: falhaDoBanco ? "preview_banco_indisponivel" : "preview_failed",
      // Guardado na linha para quem for diagnosticar depois. A tela NUNCA lê
      // este texto: ela recebe a frase da causa (a de banco ou a genérica),
      // porque `message` de driver pode carregar host, usuário e SQL.
      error_message: mensagem.slice(0, 2000),
    });
    if (err instanceof LlmConteudoBloqueadoError) {
      // Recusa nossa, com texto próprio e sem detalhe interno — não é caso de
      // banco nem de credencial, e a frase já é a explicação.
      return { ok: false, motivo: "conteudo_bloqueado", mensagem: err.message };
    }
    if (falhaDoBanco) {
      // 502, não 422: não há nada para a pessoa corrigir na configuração do
      // agente — a dependência é que não atendeu. E 502, não 503:
      // `lib/api/client.ts` repete sozinho todo POST que recebe 503
      // (RETRYABLE_STATUSES), e esta rota não é idempotente — cada repetição
      // cria um run e roda o turno inteiro, inclusive o modelo pago (#783).
      // 502 é o mesmo "a dependência não respondeu" de `channel_unavailable`
      // e `wacalls_error`, e o cliente não o repete.
      return { ok: false, motivo: "banco_indisponivel" };
    }
    return { ok: false, motivo: "falha_do_teste" };
  }

  void audit({
    action: "ai_agent.tested",
    actorUserId: ator.userId,
    actorApiTokenId: ator.apiTokenId,
    organizationId,
    resourceType: "ai_agent_version",
    resourceId: versionId,
    requestId,
    metadata: { run_id: runRow.id, dry_run: true },
  });

  return { ok: true, payload: resultPayload };
}
