import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { GOV_ADMIN, seedGov } from "./gov-helpers";

vi.mock("@/lib/audit", () => ({ audit: vi.fn().mockResolvedValue(undefined) }));
// `conhecimento.ts` importa o cliente de serviço; aqui só a função pura do metadado é usada.
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import { buildKnowledgeIndexBlock } from "@/lib/agent-engine/agent/indice-de-conhecimento";
import { lerDocumentoDoMaterial } from "@/lib/agent-engine/agent/ler-documento";
import { lerModoDeConhecimento, planejarConhecimentoDoTurno } from "@/lib/agent-engine/agent/modo-de-conhecimento";
import { lerEstadoDaEquipe, type PortasDoEstado } from "@/lib/ai/equipe-pronta/estado";
import { instalarEquipePronta, type PortasDoInstalador } from "@/lib/ai/equipe-pronta/instalar";
import { metadataDoMaterial } from "@/lib/assistente/capacidades/conhecimento";

/**
 * O MATERIAL QUE O VIX AJUDA A ESCREVER CHEGA A QUEM ATENDE — contra um
 * Postgres de verdade (PR-A do "Vix implantador", 27/12/2026).
 *
 * Os três invariantes pedidos, e o que só o banco prova:
 *
 *   1. ⭐ material criado pelo cartão com destino "equipe" está na versão
 *      PUBLICADA dos quatro agentes depois da atualização (`equipe_atualizar`
 *      chama este mesmo instalador);
 *   2. ⭐ um turno em leitura direta responde com o material SEM chave de
 *      embedding: o instalador põe os agentes em `leitura_direta`, o plano do
 *      turno monta `ler_documento` e não a busca, o índice lista o material e a
 *      leitura devolve a resposta escrita;
 *   3. ⭐ instalação antiga, sem material ligado à equipe, continua "em dia":
 *      o hash não muda e reinstalar não cria versão nenhuma.
 *
 * As portas do instalador falam SQL com o mesmo banco, como em
 * `equipe-pronta-instalar.test.ts`, sem HTTP e sem provedor de IA.
 */
const pool = new pg.Pool({
  connectionString: `postgresql://postgres:postgres@127.0.0.1:${process.env.TEST_DB_PORT ?? 54329}/postgres`,
  max: 5,
});

beforeAll(() => seedGov());
afterAll(() => pool.end());

/** `temChave` ausente = a instalação antiga, de antes desta porta existir. */
function portas(temChave?: boolean): PortasDoInstalador {
  return {
    async guardarTextoDaBase(orgId) {
      return `${orgId}/${randomUUID()}.md`;
    },
    async avisarQueAFonteMudou() {},
    async publicarMemoria(orgId, userId, conteudo) {
      const versao = await pool.query(
        `insert into org_memory_versions (organization_id, version_number, content, created_by)
         select $1, coalesce(max(version_number), 0) + 1, $2, $3 from org_memory_versions where organization_id=$1
         returning id`,
        [orgId, conteudo, userId],
      );
      await pool.query(
        `insert into org_memory_pointers (organization_id, version_id) values ($1, $2)
         on conflict (organization_id) do update set version_id = excluded.version_id, updated_at = now()`,
        [orgId, versao.rows[0].id],
      );
    },
    async publicarRegua({ orgId, pointerId, grafo, userId }) {
      await pool.query("select fn_publish_followup_flow_version($1,$2,$3::jsonb,$4)", [orgId, pointerId, JSON.stringify(grafo), userId]);
    },
    async publicarAgente({ orgId, agentId, versionId }) {
      try {
        await pool.query("select * from fn_publish_ai_agent_version($1,$2,$3,$4)", [orgId, agentId, versionId, true]);
        return { ok: true };
      } catch (erro) {
        return { ok: false, code: (erro as Error).message };
      }
    },
    async porCanalEmEnsaio(orgId, canalId, telefones) {
      await pool.query("select fn_configurar_pre_go_live_canal($1,$2,$3,$4::text[])", [orgId, canalId, "pre_go_live", telefones]);
    },
    async escolherModelo(db) {
      const { rows } = await db.query(
        "select model_id from ai_models where provider='openai' and deprecated_at is null and supports_tools order by is_default_for_provider desc, model_id limit 1",
      );
      if (!rows[0]) throw new Error("fixture: o baseline não semeou modelo da openai com ferramentas");
      return { provider: "openai", model: String(rows[0].model_id), credential_id: null };
    },
    ...(temChave === undefined ? {} : { temChaveDeEmbedding: async () => temChave }),
  };
}

const portasDoEstado: PortasDoEstado = {
  temChaveDeIaDaInstalacao: async () => true,
  temChaveDeEmbedding: async () => false,
  agendaTemHorario: async () => true,
};

const RESPOSTAS = {
  negocio: { nome: "Bella Pele", o_que_faz: "Clínica de estética facial e corporal." },
  atendente: { nome: "Sofia", tom: "caloroso", como_chamar: "cliente" },
  primeiro_passo: { tipo: "agendar", agenda: { modo: "criar", nome: "Avaliação", duracao_minutos: 30 } },
  qualificacao: { perguntas: ["Qual tratamento você procura?"] },
  regras: { formas_de_pagamento: "Pix e cartão." },
  faq: { texto: "Atendemos de segunda a sábado." },
  onde: { telefones_de_teste: ["+5511999990001"] },
};

const PERGUNTA = "Posso tomar sol depois do peeling?";
const RESPOSTA = "Evite sol por 7 dias e use protetor fator 50 todos os dias.";

async function novaOrganizacao() {
  const org = randomUUID();
  const canal = randomUUID();
  await pool.query("insert into organizations (id, slug, legal_name, display_name) values ($1, $2, 'Bella Pele', 'Bella Pele')", [
    org,
    `vix-material-${org}`,
  ]);
  await pool.query(
    "insert into channel_sessions (id, organization_id, provider, waha_session_name, status, webhook_secret_encrypted) values ($1, $2, 'waha', $3, 'WORKING', decode('00','hex'))",
    [canal, org, `vix-material-${canal}`],
  );
  await pool.query("insert into equipe_pronta_perfis (organization_id, respostas, updated_by) values ($1, $2::jsonb, $3)", [
    org,
    JSON.stringify(RESPOSTAS),
    GOV_ADMIN,
  ]);
  return { org, ctx: { orgId: org, userId: GOV_ADMIN } };
}

/** O que `gravarFonteDeConhecimento` grava no clique do cartão: a fonte FAQ e os pares. */
async function materialDoCartao(org: string, destino: "equipe" | "agentes" | "nenhum", nome = "Cuidados pós-peeling") {
  const { rows } = await pool.query(
    `insert into ai_knowledge_sources (organization_id, agent_id, source_type, name, status, is_active, source_metadata, ingested_at)
     values ($1, null, 'faq', $2, 'ready', true, $3::jsonb, now()) returning id`,
    [org, nome, JSON.stringify(metadataDoMaterial(destino))],
  );
  const id = String(rows[0].id);
  await pool.query(
    `insert into ai_faq_items (organization_id, knowledge_source_id, question, answer, tags, locale, position)
     values ($1, $2, $3, $4, '{}', 'pt-BR', 0)`,
    [org, id, PERGUNTA, RESPOSTA],
  );
  return id;
}

async function agentesPublicados(org: string) {
  const { rows } = await pool.query(
    `select a.id, a.config, v.knowledge_source_ids
       from ai_agents a join ai_agent_versions v on v.id = a.published_version_id
      where a.organization_id=$1 and a.config ? 'equipe_pronta' order by a.config->'equipe_pronta'->>'papel'`,
    [org],
  );
  return rows as { id: string; config: Record<string, unknown>; knowledge_source_ids: string[] }[];
}

const versoes = async (org: string) =>
  Number((await pool.query("select count(*) n from ai_agent_versions where organization_id=$1", [org])).rows[0].n);

const situacoes = async (org: string) =>
  (await lerEstadoDaEquipe(pool, portasDoEstado, org)).agentes.map((a) => a.situacao);

describe("⭐ invariante 3: instalação antiga sem material ligado continua em dia", () => {
  it("material que não é da equipe não muda o hash; reinstalar não cria versão", async () => {
    const { org, ctx } = await novaOrganizacao();
    await instalarEquipePronta(pool, portas(), ctx);
    expect(await situacoes(org)).toEqual(["em_dia", "em_dia", "em_dia", "em_dia"]);
    const antes = await versoes(org);

    // Material sem vínculo, e material ligado a agentes avulsos: nenhum é da equipe.
    await materialDoCartao(org, "nenhum", "Material solto");
    await materialDoCartao(org, "agentes", "Material de avulso");
    expect(await situacoes(org)).toEqual(["em_dia", "em_dia", "em_dia", "em_dia"]);

    await instalarEquipePronta(pool, portas(), ctx);
    expect(await versoes(org)).toBe(antes);
    // Sem a porta da chave (instalação de antes), o modo não é tocado.
    for (const a of await agentesPublicados(org)) expect(a.config).not.toHaveProperty("knowledge_mode");
  });
});

describe("⭐ invariante 1: o material do cartão chega à versão dos agentes depois da atualização", () => {
  it("destino equipe deixa a equipe desatualizada; a atualização põe o id na versão PUBLICADA dos quatro", async () => {
    const { org, ctx } = await novaOrganizacao();
    const r = await instalarEquipePronta(pool, portas(true), ctx);
    const fonteDaEquipe = r.instalacao.knowledge_source_id;

    const material = await materialDoCartao(org, "equipe");
    // Antes da atualização nada muda para o cliente: a versão publicada não tem o material.
    for (const a of await agentesPublicados(org)) expect(a.knowledge_source_ids).not.toContain(material);
    expect(await situacoes(org)).toEqual(["desatualizado", "desatualizado", "desatualizado", "desatualizado"]);

    await instalarEquipePronta(pool, portas(true), ctx);
    const depois = await agentesPublicados(org);
    expect(depois).toHaveLength(4);
    for (const a of depois) expect(a.knowledge_source_ids).toEqual([fonteDaEquipe, material]);
    expect(await situacoes(org)).toEqual(["em_dia", "em_dia", "em_dia", "em_dia"]);

    // Arquivado (conhecimento_desativar), o material sai na próxima atualização.
    await pool.query("update ai_knowledge_sources set status='archived', is_active=false where id=$1", [material]);
    expect(await situacoes(org)).toEqual(["desatualizado", "desatualizado", "desatualizado", "desatualizado"]);
    await instalarEquipePronta(pool, portas(true), ctx);
    for (const a of await agentesPublicados(org)) expect(a.knowledge_source_ids).toEqual([fonteDaEquipe]);
  });

  it("o material de uma empresa nunca entra na equipe de outra", async () => {
    const a = await novaOrganizacao();
    const b = await novaOrganizacao();
    await instalarEquipePronta(pool, portas(true), a.ctx);
    await instalarEquipePronta(pool, portas(true), b.ctx);
    const deA = await materialDoCartao(a.org, "equipe");
    await instalarEquipePronta(pool, portas(true), b.ctx);
    for (const ag of await agentesPublicados(b.org)) expect(ag.knowledge_source_ids).not.toContain(deA);
    expect(await situacoes(b.org)).toEqual(["em_dia", "em_dia", "em_dia", "em_dia"]);
  });
});

describe("⭐ invariante 2: sem chave de embedding, o turno lê o material direto", () => {
  it("o instalador põe a equipe em leitura direta, e o turno monta a leitura com a resposta escrita", async () => {
    const { org, ctx } = await novaOrganizacao();
    await instalarEquipePronta(pool, portas(false), ctx);
    const material = await materialDoCartao(org, "equipe");
    await instalarEquipePronta(pool, portas(false), ctx);

    const agentes = await agentesPublicados(org);
    expect(agentes).toHaveLength(4);
    for (const a of agentes) {
      expect(lerModoDeConhecimento(a.config)).toBe("leitura_direta");
      // O modo mora fora do hash: a equipe continua em dia.
      const plano = planejarConhecimentoDoTurno({ modo: "leitura_direta", knowledgeSourceIds: a.knowledge_source_ids, activeKbVersionId: null });
      expect(plano).toMatchObject({ modo: "leitura_direta", injetaIndice: true, montaLeitura: true, montaBusca: false });
    }
    expect(await situacoes(org)).toEqual(["em_dia", "em_dia", "em_dia", "em_dia"]);

    const indice = await buildKnowledgeIndexBlock(pool, org, agentes[0]!.knowledge_source_ids, 4000);
    expect(indice).toContain(material);
    expect(indice).toContain("Cuidados pós-peeling");

    const lido = await lerDocumentoDoMaterial(pool, { organizationId: org, sourceId: material });
    expect(lido.ok).toBe(true);
    if (lido.ok) expect(lido.conteudo).toContain(`P: ${PERGUNTA}\nR: ${RESPOSTA}`);
  });

  it("a escolha feita na tela vale mais que a do instalador: agente com modo escolhido não é trocado", async () => {
    const { org, ctx } = await novaOrganizacao();
    await instalarEquipePronta(pool, portas(true), ctx);
    const [sdr] = await agentesPublicados(org);
    await pool.query(`update ai_agents set config = config || '{"knowledge_mode":"busca"}'::jsonb where id=$1`, [sdr!.id]);

    await instalarEquipePronta(pool, portas(false), ctx);
    const depois = await agentesPublicados(org);
    expect(depois.find((a) => a.id === sdr!.id)!.config.knowledge_mode).toBe("busca");
    for (const a of depois.filter((x) => x.id !== sdr!.id)) expect(a.config.knowledge_mode).toBe("leitura_direta");
  });
});
