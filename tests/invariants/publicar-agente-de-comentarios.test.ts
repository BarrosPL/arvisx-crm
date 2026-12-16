/**
 * O AGENTE DE COMENTÁRIOS PUBLICA SEM NÚMERO — E SÓ ELE (migration 9844).
 *
 * `fn_publish_ai_agent_version` exigia um canal de conversa conectado
 * (`channel_session_not_found` / `channel_session_offline`). O agente de
 * comentários não atende conversa: onde ele responde é decidido pelas regras de
 * roteamento por conexão (`regras_de_roteamento_de_comentario`), não pela
 * versão. A 9844 pula essa conferência só quando `ai_agents.channel =
 * 'comments'`. Este arquivo cobra os dois lados no banco de verdade: o de
 * comentários publica com a versão sem número; o de WhatsApp continua recusado.
 */
import pg from "pg";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";

import { replyFixture } from "../support/autonomia-fixture";
import { seedGov } from "./gov-helpers";

const pool = new pg.Pool({
  connectionString: `postgresql://postgres:postgres@127.0.0.1:${process.env.TEST_DB_PORT ?? 54329}/postgres`,
  max: 5,
});

beforeAll(() => seedGov());
afterAll(() => pool.end());

async function rascunhoSemNumero(channel: "comments" | "whatsapp") {
  const f = await replyFixture(pool);
  await pool.query("update ai_agents set published_version_id=null, channel=$2 where id=$1", [f.agent, channel]);
  await pool.query("delete from ai_agent_versions where agent_id=$1", [f.agent]);
  const modelo = (
    await pool.query(
      "select model_id from ai_models where provider='anthropic' and deprecated_at is null order by model_id limit 1",
    )
  ).rows[0]?.model_id as string | undefined;
  expect(modelo, "catálogo `ai_models` sem modelo anthropic vivo no baseline").toBeTruthy();
  const version = randomUUID();
  await pool.query(
    `insert into ai_agent_versions
       (id,organization_id,agent_id,version_number,system_prompt,provider,model,channel_session_id,status)
     values ($1,$2,$3,1,'Responda os comentários com simpatia.','anthropic',$4,null,'draft')`,
    [version, f.org, f.agent, modelo],
  );
  return { ...f, version };
}

it("o agente de comentários publica a versão sem número", async () => {
  const f = await rascunhoSemNumero("comments");
  const r = (
    await pool.query("select * from fn_publish_ai_agent_version($1,$2,$3,true)", [f.org, f.agent, f.version])
  ).rows[0];
  expect(r.version_id).toBe(f.version);
  const depois = (
    await pool.query(
      "select a.published_version_id, v.status from ai_agents a join ai_agent_versions v on v.id=$2 where a.id=$1",
      [f.agent, f.version],
    )
  ).rows[0];
  expect(depois).toMatchObject({ published_version_id: f.version, status: "published" });
});

it("o agente de WhatsApp sem número continua recusado", async () => {
  const f = await rascunhoSemNumero("whatsapp");
  await expect(
    pool.query("select * from fn_publish_ai_agent_version($1,$2,$3,true)", [f.org, f.agent, f.version]),
  ).rejects.toThrow("channel_session_not_found");
});
