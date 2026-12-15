import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type * as RunModelCallModule from "@/lib/agent-engine/edge/llm/run-model-call";
import type { JobRow } from "@/lib/agent-engine/queue/queue";
import {
  createCommentTurnHandler,
  TITULO_DO_AVISO_DE_EQUIPE,
  TITULO_DO_AVISO_DE_OCULTO,
  type ExecucaoDoAgente,
} from "@/lib/comentarios/agentes/motor/turno";

/**
 * "RESPONDER SOZINHO" NO TURNO (PR 6 da spec do agente de comentários), medido
 * no Postgres do baseline. A execução das ações é de `responderSozinho`
 * (`lib/comentarios/agentes/aprovacao.ts`, medida em `aprovacao.test.ts`); aqui
 * ela é dublada e o que se mede é o TURNO:
 *
 *   1. com a autonomia em "sozinho", a decisão gravada é entregue à execução
 *      (id, agente com o nome, job); em "sugerir", nada é executado;
 *   2. o ritmo da seção 6.2: com uma pública do agente na mesma conexão há
 *      pouco, o turno espera o que falta dos 20 s + sorteio;
 *   3. a Central: passado para a equipe e ocultado viram aviso apontando para o
 *      comentário (`ref_kind = 'social_comment'`);
 *   4. erro na execução não derruba o job (a decisão é o recibo).
 */

const mocks = vi.hoisted(() => ({ respostaDoModelo: "" as string }));

vi.mock("@/lib/agent-engine/edge/llm/run-model-call", async (original) => {
  const real = await original<typeof RunModelCallModule>();
  return {
    ...real,
    runModelCall: vi.fn(async (db: pg.Pool, _cfg: unknown, input: { tenantId: string; jobId: string; agentId: string; purpose: string }) => {
      const { rows } = await db.query<{ id: string }>(
        `insert into public.llm_calls (organization_id, job_id, agent_id, purpose, provider, model, input_tokens, output_tokens, cost_cents)
         values ($1, $2, $3, $4, 'anthropic', 'claude-sonnet-4-6', 900, 120, 0.4) returning id`,
        [input.tenantId, input.jobId, input.agentId, input.purpose],
      );
      return { result: { text: mocks.respostaDoModelo }, callId: rows[0]!.id, provider: "anthropic", model: "claude-sonnet-4-6" };
    }),
  };
});

const pool = new pg.Pool({
  connectionString: `postgresql://postgres:postgres@127.0.0.1:${process.env.TEST_DB_PORT}/postgres`,
});
afterAll(() => pool.end());

const ORG = randomUUID();
const CANAL = randomUUID();
const AGENTE = randomUUID();
const VERSAO = randomUUID();

const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const chamadas: Array<{ org: string; decisaoId: string; agente: { id: string; nome: string | null }; requestId: string }> = [];
const esperas: number[] = [];
let resposta: ExecucaoDoAgente | Error = { estado: "executada", resultados: [], paraAEquipe: false, motivo: null };

const handler = createCommentTurnHandler({
  llmCfg: {} as never,
  log,
  podeGastar: async () => ({ pode: true, porque: "modo_desligado" }),
  classificarJailbreak: async () => ({ flag: false, level: "none", reason: null }),
  responderSozinho: async (org, decisaoId, agente, requestId) => {
    chamadas.push({ org, decisaoId, agente, requestId });
    if (resposta instanceof Error) throw resposta;
    return resposta;
  },
  esperar: async (ms) => {
    esperas.push(ms);
  },
  sortear: () => 0,
});

async function q<T extends pg.QueryResultRow = Record<string, unknown>>(sqlText: string, valores: unknown[] = []): Promise<T[]> {
  return (await pool.query<T>(sqlText, valores)).rows;
}

let sequencia = 0;
async function comentar(texto: string): Promise<string> {
  sequencia += 1;
  const [linha] = await q<{ id: string }>(
    `insert into public.social_comments
       (organization_id, channel_session_id, comment_id, media_id, author_id, author_username, text, commented_at, estado)
     values ($1, $2, $3, 'post-1', $4, $5, $6, now(), 'novo') returning id`,
    [ORG, CANAL, `c9845-${sequencia}-${randomUUID()}`, `autor-${sequencia}`, `autor${sequencia}`, texto],
  );
  return linha!.id;
}

async function rodar(comentarioId: string): Promise<JobRow> {
  const [job] = await q<JobRow>(
    `select * from public.job_queue where organization_id = $1 and kind = 'comment_turn' and payload ->> 'social_comment_id' = $2`,
    [ORG, comentarioId],
  );
  expect(job, "o gatilho não enfileirou o turno").toBeDefined();
  await handler(job!, pool, { workerId: "teste" });
  return job!;
}

async function autonomia(a: "sugerir" | "sozinho"): Promise<void> {
  await pool.query(`update public.agentes_de_comentarios set autonomia = $2 where agent_id = $1`, [AGENTE, a]);
}

beforeAll(async () => {
  await pool.query(
    `insert into public.organizations (id, slug, legal_name, display_name) values ($1, $2, $3, $4) on conflict (id) do nothing`,
    [ORG, `coment-9845-${ORG.slice(0, 8)}`, "Loja 9845", "Loja 9845"],
  );
  await pool.query(
    `insert into public.channel_sessions (id, organization_id, waha_session_name, webhook_secret_encrypted, display_name)
     values ($1, $2, $3, '\\x00'::bytea, 'instagram · @loja9845')`,
    [CANAL, ORG, `c9845-${CANAL.slice(-12)}`],
  );
  await pool.query(
    `insert into public.ai_agents (id, organization_id, name, system_prompt, kind, channel)
     values ($1, $2, 'Comentários 9845', 'Você é a assistente da Loja 9845.', 'mcp_agent', 'comments')`,
    [AGENTE, ORG],
  );
  await pool.query(
    `insert into public.ai_agent_versions (id, organization_id, agent_id, version_number, system_prompt, provider, model, status)
     values ($1, $2, $3, 1, 'Você é a assistente da Loja 9845.', 'anthropic', 'claude-sonnet-4-6', 'published')`,
    [VERSAO, ORG, AGENTE],
  );
  await pool.query(`update public.ai_agents set published_version_id = $1 where id = $2`, [VERSAO, AGENTE]);
  await pool.query(
    `insert into public.agentes_de_comentarios
       (agent_id, organization_id, preco_em_publico, responder_publico, chamar_no_privado, passar_para_equipe, ocultar_ofensivo)
     values ($1, $2, false, true, true, true, true)`,
    [AGENTE, ORG],
  );
  await pool.query(
    `insert into public.agentes_de_comentarios_canais (id, organization_id, agent_id, channel_session_id, padrao)
     values ($1, $2, $3, $4, true)`,
    [randomUUID(), ORG, AGENTE, CANAL],
  );
});

beforeEach(async () => {
  chamadas.length = 0;
  esperas.length = 0;
  resposta = { estado: "executada", resultados: [], paraAEquipe: false, motivo: null };
  mocks.respostaDoModelo = JSON.stringify({
    classe: "elogio",
    acoes: ["responder_publico"],
    // Texto único por teste: o guardrail de repetição barra a pública igual às
    // das últimas 24 h, e a decisão do teste anterior entraria nessa conta.
    texto_publico: `Obrigada! 💛 #${randomUUID().slice(0, 6)}`,
    texto_privado: null,
    motivo: "elogio",
  });
  await autonomia("sozinho");
  await pool.query(`update public.agent_inbox_items set status = 'resolved' where organization_id = $1`, [ORG]);
  // A pública "recente" de um teste não pode atrasar o seguinte.
  await pool.query(`update public.social_comments set public_reply = null where organization_id = $1`, [ORG]);
});

describe("PR 6 — Responder sozinho no turno", () => {
  it("em 'sozinho', a decisão gravada vai para a execução com o agente e o job", async () => {
    const id = await comentar("amei o produto");
    const job = await rodar(id);
    const [d] = await q<{ id: string; estado: string }>(`select id, estado from public.decisoes_de_comentario where social_comment_id = $1`, [id]);
    expect(d!.estado).toBe("aguardando");
    expect(chamadas).toEqual([{ org: ORG, decisaoId: d!.id, agente: { id: AGENTE, nome: "Comentários 9845" }, requestId: job.id }]);
    expect(esperas).toEqual([]);
  });

  it("em 'sugerir', nada é executado", async () => {
    await autonomia("sugerir");
    const id = await comentar("lindo demais");
    await rodar(id);
    expect(chamadas).toHaveLength(0);
  });

  it("ritmo: pública do agente na conexão há 5 s faz o turno esperar o que falta dos 20 s", async () => {
    const anterior = await comentar("primeiro");
    await pool.query(
      `update public.social_comments
          set public_reply = jsonb_build_object('texto', 'oi', 'quando', (now() - interval '5 seconds')::text,
                                                'quem', jsonb_build_object('tipo', 'ai_agent', 'id', $2::text))
        where id = $1`,
      [anterior, AGENTE],
    );
    const id = await comentar("segundo");
    await rodar(id);
    expect(chamadas).toHaveLength(1);
    expect(esperas).toHaveLength(1);
    expect(esperas[0]!).toBeGreaterThan(13_000);
    expect(esperas[0]!).toBeLessThanOrEqual(15_500);
  });

  it("passado para a equipe e ocultado viram aviso na Central apontando para o comentário", async () => {
    resposta = {
      estado: "falhou",
      resultados: [
        { acao: "ocultar", ok: true },
        { acao: "responder_publico", ok: false, code: "resposta_incerta" },
      ],
      paraAEquipe: true,
      motivo: null,
    };
    const id = await comentar("isso é golpe");
    await rodar(id);
    const avisos = await q<{ title: string; ref_kind: string; ref_id: string }>(
      `select title, ref_kind, ref_id::text as ref_id from public.agent_inbox_items
        where organization_id = $1 and status = 'open' order by title`,
      [ORG],
    );
    expect(avisos).toEqual(
      [
        { title: TITULO_DO_AVISO_DE_EQUIPE, ref_kind: "social_comment", ref_id: id },
        { title: TITULO_DO_AVISO_DE_OCULTO, ref_kind: "social_comment", ref_id: id },
      ].sort((a, b) => a.title.localeCompare(b.title)),
    );
  });

  it("erro na execução não derruba o job: a decisão fica na fila", async () => {
    resposta = new Error("rede caiu");
    const id = await comentar("qual o horário?");
    await expect(rodar(id)).resolves.toBeDefined();
    const [d] = await q<{ estado: string }>(`select estado from public.decisoes_de_comentario where social_comment_id = $1`, [id]);
    expect(d!.estado).toBe("aguardando");
  });
});
