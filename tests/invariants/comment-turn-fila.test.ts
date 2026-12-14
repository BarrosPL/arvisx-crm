import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type * as RunModelCallModule from "@/lib/agent-engine/edge/llm/run-model-call";
import type { JobRow } from "@/lib/agent-engine/queue/queue";
import {
  createCommentTurnHandler,
  TITULO_DO_AVISO_DE_ORCAMENTO,
  TITULO_DO_AVISO_DE_TETO,
} from "@/lib/comentarios/agentes/motor/turno";

/**
 * O TURNO DO AGENTE DE COMENTÁRIOS NA FILA (migration 9843), medido no Postgres
 * do baseline. A chamada de modelo é dublada (grava a linha de `llm_calls` de
 * verdade, como o seam faria); o resto é o banco real:
 *
 *   1. `comment_turn` entra no vocabulário da fila SEM contato;
 *   2. o gatilho enfileira UM job por comentário novo, só quando a conexão tem
 *      agente de comentários no ar — nada para agente pausado, conexão sem
 *      regra, ou comentário que não chega `novo`;
 *   3. o handler grava a decisão `aguardando`, o comentário vira `sugerido`, a
 *      auditoria e o traço do turno nascem; reentrega do job não cria segunda;
 *   4. preço fora do catálogo vira veto `lastro_comercial`; formato inválido
 *      vai para a equipe;
 *   5. teto por hora e orçamento: o comentário fica `novo` e a Central recebe
 *      UM aviso aberto, não um por comentário.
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
      return {
        result: { text: mocks.respostaDoModelo },
        callId: rows[0]!.id,
        provider: "anthropic",
        model: "claude-sonnet-4-6",
      };
    }),
  };
});

const pool = new pg.Pool({
  connectionString: `postgresql://postgres:postgres@127.0.0.1:${process.env.TEST_DB_PORT}/postgres`,
});
afterAll(() => pool.end());

const ORG = randomUUID();
const CANAL = randomUUID();
const CANAL_SEM_AGENTE = randomUUID();
const AGENTE = randomUUID();
const VERSAO = randomUUID();
const REGRA = randomUUID();

const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
let podeGastar = true;
const handler = createCommentTurnHandler({
  llmCfg: {} as never,
  log,
  podeGastar: async () => (podeGastar ? { pode: true, porque: "modo_desligado" } : { pode: false, porque: "teto_atingido", gastoCents: 100, tetoCents: 100 }),
  classificarJailbreak: async () => ({ flag: false, level: "none", reason: null }),
});

async function q<T extends pg.QueryResultRow = Record<string, unknown>>(sqlText: string, valores: unknown[] = []): Promise<T[]> {
  return (await pool.query<T>(sqlText, valores)).rows;
}

let sequencia = 0;
/** Grava um comentário como o webhook grava (o gatilho roda) e devolve o id. */
async function comentar(texto: string, extra: { canal?: string; estado?: string; autor?: string } = {}): Promise<string> {
  sequencia += 1;
  const [linha] = await q<{ id: string }>(
    `insert into public.social_comments
       (organization_id, channel_session_id, comment_id, media_id, author_id, author_username, text, commented_at, estado)
     values ($1, $2, $3, 'post-1', $4, $5, $6, now(), $7) returning id`,
    [ORG, extra.canal ?? CANAL, `c9843-${sequencia}-${randomUUID()}`, extra.autor ?? `autor-${sequencia}`, extra.autor ?? `autor${sequencia}`, texto, extra.estado ?? "novo"],
  );
  return linha!.id;
}

async function jobDe(comentarioId: string): Promise<JobRow | undefined> {
  const [j] = await q<JobRow>(
    `select * from public.job_queue where organization_id = $1 and kind = 'comment_turn' and payload ->> 'social_comment_id' = $2`,
    [ORG, comentarioId],
  );
  return j;
}

async function rodar(comentarioId: string): Promise<void> {
  const job = await jobDe(comentarioId);
  expect(job, "o gatilho não enfileirou o turno").toBeDefined();
  await handler(job!, pool, { workerId: "teste" });
}

beforeAll(async () => {
  await pool.query(
    `insert into public.organizations (id, slug, legal_name, display_name) values ($1, $2, $3, $4) on conflict (id) do nothing`,
    [ORG, `coment-9843-${ORG.slice(0, 8)}`, "Loja 9843", "Loja 9843"],
  );
  for (const canal of [CANAL, CANAL_SEM_AGENTE]) {
    await pool.query(
      `insert into public.channel_sessions (id, organization_id, waha_session_name, webhook_secret_encrypted, display_name)
       values ($1, $2, $3, '\\x00'::bytea, 'instagram · @loja9843')`,
      [canal, ORG, `c9843-${canal.slice(-12)}`],
    );
  }
  await pool.query(
    `insert into public.ai_agents (id, organization_id, name, system_prompt, kind, channel)
     values ($1, $2, 'Comentários 9843', 'Você é a assistente da Loja 9843.', 'mcp_agent', 'comments')`,
    [AGENTE, ORG],
  );
  await pool.query(
    `insert into public.ai_agent_versions (id, organization_id, agent_id, version_number, system_prompt, provider, model, status)
     values ($1, $2, $3, 1, 'Você é a assistente da Loja 9843.', 'anthropic', 'claude-sonnet-4-6', 'published')`,
    [VERSAO, ORG, AGENTE],
  );
  await pool.query(`update public.ai_agents set published_version_id = $1 where id = $2`, [VERSAO, AGENTE]);
  await pool.query(
    `insert into public.agentes_de_comentarios
       (agent_id, organization_id, preco_em_publico, responder_publico, chamar_no_privado, passar_para_equipe)
     values ($1, $2, false, true, true, true)`,
    [AGENTE, ORG],
  );
  await pool.query(
    `insert into public.agentes_de_comentarios_canais (id, organization_id, agent_id, channel_session_id, padrao)
     values ($1, $2, $3, $4, true)`,
    [REGRA, ORG, AGENTE, CANAL],
  );
  await pool.query(
    `insert into public.catalog_products (organization_id, codigo, nome, preco_cents, moeda)
     values ($1, 'KIT1', 'Kit Hidratação', 18900, 'BRL')`,
    [ORG],
  );
});

beforeEach(async () => {
  podeGastar = true;
  mocks.respostaDoModelo = JSON.stringify({
    classe: "duvida",
    acoes: ["responder_publico", "chamar_no_privado"],
    texto_publico: "Oi! Te chamei no direct 😊",
    texto_privado: "Oi! O Kit Hidratação custa R$ 189,00.",
    motivo: "pergunta de preço; preço no catálogo",
  });
  await pool.query(`update public.agentes_de_comentarios set teto_por_hora = 30 where agent_id = $1`, [AGENTE]);
  await pool.query(`update public.agent_inbox_items set status = 'resolved' where organization_id = $1`, [ORG]);
});

describe("9843 — comment_turn na fila", () => {
  it("o kind existe e é SEM contato", async () => {
    const [def] = await q<{ d: string }>(
      `select pg_get_constraintdef(oid) as d from pg_constraint where conrelid = 'public.job_queue'::regclass and conname = 'job_queue_kind_check'`,
    );
    expect(def!.d).toContain("comment_turn");
    const contato = randomUUID();
    await expect(
      pool.query(`insert into public.job_queue (organization_id, contact_id, kind) values ($1, $2, 'comment_turn')`, [ORG, contato]),
    ).rejects.toMatchObject({ code: expect.stringMatching(/^23/) });
  });

  it("o gatilho enfileira um turno por comentário novo na conexão com agente no ar", async () => {
    const id = await comentar("quanto custa o kit?");
    const job = await jobDe(id);
    expect(job).toMatchObject({ kind: "comment_turn", contact_id: null, status: "pending" });
  });

  it("nada é enfileirado sem regra na conexão, com agente pausado, ou para comentário que não chega novo", async () => {
    expect(await jobDe(await comentar("oi", { canal: CANAL_SEM_AGENTE }))).toBeUndefined();
    expect(await jobDe(await comentar("oi", { estado: "ignorado" }))).toBeUndefined();
    await pool.query(`update public.ai_agents set paused_at = now() where id = $1`, [AGENTE]);
    try {
      expect(await jobDe(await comentar("oi pausado"))).toBeUndefined();
    } finally {
      await pool.query(`update public.ai_agents set paused_at = null where id = $1`, [AGENTE]);
    }
  });

  it("chave única: um segundo job do mesmo comentário não entra", async () => {
    const id = await comentar("tem em azul?");
    await pool.query(
      `insert into public.job_queue (organization_id, kind, payload) values ($1, 'comment_turn', jsonb_build_object('social_comment_id', $2::text)) on conflict do nothing`,
      [ORG, id],
    );
    const [n] = await q<{ n: number }>(
      `select count(*)::int as n from public.job_queue where kind = 'comment_turn' and payload ->> 'social_comment_id' = $1`,
      [id],
    );
    expect(n!.n).toBe(1);
  });
});

describe("9843 — o turno grava a sugestão e nada sai", () => {
  it("decisão aguardando, comentário sugerido, auditoria, traço e llm_calls comment_turn", async () => {
    const id = await comentar("quanto custa o kit hidratação?");
    await rodar(id);
    const [d] = await q<{ estado: string; acoes: string[]; veto: string | null; llm_call_id: string | null; regra_id: string }>(
      `select estado, acoes, veto, llm_call_id, regra_id from public.decisoes_de_comentario where social_comment_id = $1`,
      [id],
    );
    expect(d).toMatchObject({ estado: "aguardando", acoes: ["responder_publico", "chamar_no_privado"], veto: null, regra_id: REGRA });
    expect(d!.llm_call_id).not.toBeNull();
    const [c] = await q<{ estado: string; public_reply: unknown }>(`select estado, public_reply from public.social_comments where id = $1`, [id]);
    expect(c).toEqual({ estado: "sugerido", public_reply: null });
    const [a] = await q<{ n: number }>(
      `select count(*)::int as n from public.api_audit_log where action = 'social_comment.sugerido' and resource_id = $1`,
      [id],
    );
    expect(a!.n).toBe(1);
    const job = await jobDe(id);
    const [traco] = await q<{ status: string; contact_id: string | null; agent_id: string }>(
      `select status, contact_id, agent_id from public.agent_turn_traces where job_id = $1`,
      [job!.id],
    );
    expect(traco).toEqual({ status: "completed", contact_id: null, agent_id: AGENTE });
    const [llm] = await q<{ purpose: string }>(`select purpose from public.llm_calls where id = $1`, [d!.llm_call_id]);
    expect(llm!.purpose).toBe("comment_turn");
  });

  it("reentrega do mesmo job não cria segunda decisão nem segunda chamada", async () => {
    const id = await comentar("qual o prazo?");
    await rodar(id);
    await rodar(id);
    const [n] = await q<{ n: number; chamadas: number }>(
      `select (select count(*)::int from public.decisoes_de_comentario where social_comment_id = $1) as n,
              (select count(*)::int from public.llm_calls l join public.job_queue j on j.id = l.job_id
                where j.payload ->> 'social_comment_id' = $1::text) as chamadas`,
      [id],
    );
    expect(n).toEqual({ n: 1, chamadas: 1 });
  });

  it("⭐ preço fora do catálogo é vetado (lastro comercial) e a decisão vai para a equipe", async () => {
    mocks.respostaDoModelo = JSON.stringify({
      classe: "interesse",
      acoes: ["responder_publico", "chamar_no_privado"],
      texto_publico: "Te chamei no direct!",
      texto_privado: "Hoje o kit sai por R$ 99,00.",
      motivo: "promo",
    });
    const id = await comentar("quero o kit");
    await rodar(id);
    const [d] = await q<{ acoes: string[]; veto: string; texto_privado: string | null }>(
      `select acoes, veto, texto_privado from public.decisoes_de_comentario where social_comment_id = $1`,
      [id],
    );
    expect(d).toEqual({ acoes: ["passar_para_equipe"], veto: "lastro_comercial", texto_privado: null });
  });

  it("formato inválido vai para a equipe com veto formato_invalido", async () => {
    mocks.respostaDoModelo = "Claro! Vou responder agora mesmo.";
    const id = await comentar("tem frete grátis?");
    await rodar(id);
    const [d] = await q<{ acoes: string[]; veto: string }>(
      `select acoes, veto from public.decisoes_de_comentario where social_comment_id = $1`,
      [id],
    );
    expect(d).toEqual({ acoes: ["passar_para_equipe"], veto: "formato_invalido" });
  });

  it("só emoji: sem modelo, decisão sem_acao e comentário sem_acao", async () => {
    const id = await comentar("😍🔥");
    await rodar(id);
    const [d] = await q<{ estado: string; llm_call_id: string | null }>(
      `select estado, llm_call_id from public.decisoes_de_comentario where social_comment_id = $1`,
      [id],
    );
    expect(d).toEqual({ estado: "executada", llm_call_id: null });
    const [c] = await q<{ estado: string }>(`select estado from public.social_comments where id = $1`, [id]);
    expect(c!.estado).toBe("sem_acao");
  });

  it("comentário que a pessoa tratou enquanto o turno esperava não recebe decisão", async () => {
    const id = await comentar("vocês entregam?");
    await pool.query(`update public.social_comments set estado = 'ignorado' where id = $1`, [id]);
    await rodar(id);
    const [n] = await q<{ n: number }>(`select count(*)::int as n from public.decisoes_de_comentario where social_comment_id = $1`, [id]);
    expect(n!.n).toBe(0);
  });
});

describe("9843 — teto por hora e orçamento", () => {
  it("teto por hora: o comentário fica novo e a Central recebe UM aviso aberto", async () => {
    await pool.query(`update public.agentes_de_comentarios set teto_por_hora = 1 where agent_id = $1`, [AGENTE]);
    const primeiro = await comentar("pergunta um");
    const segundo = await comentar("pergunta dois");
    const terceiro = await comentar("pergunta três");
    await rodar(primeiro);
    await rodar(segundo);
    await rodar(terceiro);
    const estados = await q<{ estado: string }>(
      `select estado from public.social_comments where id = any($1::uuid[]) order by created_at`,
      [[segundo, terceiro]],
    );
    // O teto conta as decisões COM modelo da última hora nesta conexão — os
    // testes acima já passaram dele, e o primeiro desta rodada também.
    expect(estados.map((e) => e.estado)).toEqual(["novo", "novo"]);
    const [avisos] = await q<{ n: number }>(
      `select count(*)::int as n from public.agent_inbox_items where organization_id = $1 and status = 'open' and title = $2`,
      [ORG, TITULO_DO_AVISO_DE_TETO],
    );
    expect(avisos!.n).toBe(1);
  });

  it("orçamento estourado: sem chamada de modelo, comentário novo, UM aviso na Central", async () => {
    podeGastar = false;
    const a = await comentar("orçamento um");
    const b = await comentar("orçamento dois");
    await rodar(a);
    await rodar(b);
    const [r] = await q<{ decisoes: number; chamadas: number; novos: number; avisos: number }>(
      `select (select count(*)::int from public.decisoes_de_comentario where social_comment_id = any($2::uuid[])) as decisoes,
              (select count(*)::int from public.llm_calls l join public.job_queue j on j.id = l.job_id
                where j.payload ->> 'social_comment_id' = any($3::text[])) as chamadas,
              (select count(*)::int from public.social_comments where id = any($2::uuid[]) and estado = 'novo') as novos,
              (select count(*)::int from public.agent_inbox_items
                where organization_id = $1 and status = 'open' and title = $4) as avisos`,
      [ORG, [a, b], [a, b], TITULO_DO_AVISO_DE_ORCAMENTO],
    );
    expect(r).toEqual({ decisoes: 0, chamadas: 0, novos: 2, avisos: 1 });
  });
});
