/**
 * O servidor da fila de aprovação (PR 5) contra o banco em memória: a regra de
 * cada AÇÃO é de `lib/comentarios/acoes.ts` (medida em
 * `lib/channels/meta-social/comentarios-acoes.test.ts`) e aqui é espiada. O que
 * se mede é o que é da fila: a revisão que impede dois aprovadores de executar
 * duas vezes, o prazo da privada, o comentário apagado na rede, a edição só
 * entre as ações ligadas, os avisos do texto (P10), a ordem, o estado final da
 * decisão e do comentário, a auditoria e o isolamento por organização.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { criarBancoFalso, type BancoFalso } from "@/tests/helpers/banco-falso-de-comentarios";

const h = vi.hoisted(() => ({
  audit: vi.fn(async () => undefined),
  feitas: [] as Array<{ acao: string; id: string; entrada?: unknown; origem?: unknown; quem?: unknown }>,
  falhar: null as null | { acao: string; erro: unknown },
  simulada: false,
}));

vi.mock("@/lib/audit", () => ({ audit: h.audit }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/comentarios/acoes", () => {
  const acao =
    (nome: string, devolve: Record<string, unknown> = {}) =>
    async (_db: unknown, _org: string, id: string, a: unknown, b?: unknown) => {
      const quem = (b ?? a) as { origem?: unknown };
      h.feitas.push({ acao: nome, id, entrada: b === undefined ? undefined : a, origem: quem.origem, quem });
      if (h.falhar?.acao === nome) throw h.falhar.erro;
      return { ...devolve, ...("simulada" in devolve && nome !== "ocultar" ? { simulada: h.simulada } : {}) };
    };
  return {
    ocultarComentario: acao("ocultar", { simulada: true }),
    passarParaAEquipe: acao("passar_para_equipe"),
    criarContatoDoComentario: acao("criar_lead"),
    responderEmPrivado: acao("chamar_no_privado", { simulada: false }),
    responderEmPublico: acao("responder_publico", { simulada: false }),
    ignorarComentario: acao("sem_acao"),
  };
});

import { ApiError } from "@/lib/api/types";

import {
  aprovarSugestao,
  contarSugestoes,
  descartarSugestao,
  listarSugestoes,
  responderSozinho,
  type QuemAprova,
} from "./aprovacao";

const ORG = "11111111-1111-4111-8111-111111111111";
const OUTRA = "22222222-2222-4222-8222-222222222222";
const AGENTE = "aaaaaaaa-0000-4000-8000-0000000000a1";
const DEC = "dddddddd-0000-4000-8000-000000000001";
const COM = "cccccccc-0000-4000-8000-000000000001";
const CANAL = "eeeeeeee-0000-4000-8000-000000000001";
const PESSOA = "bbbbbbbb-0000-4000-8000-000000000001";

const quem: QuemAprova = { actor: { type: "user", id: PESSOA }, requestId: "req-1", via: "api" };

function banco(extra: { decisao?: Record<string, unknown>; comentario?: Record<string, unknown>; agente?: Record<string, unknown> } = {}): BancoFalso {
  return criarBancoFalso({
    organizations: [{ id: ORG, settings: {} }],
    ai_agents: [{ id: AGENTE, organization_id: ORG, name: "Agente da loja" }],
    agentes_de_comentarios: [
      {
        agent_id: AGENTE,
        organization_id: ORG,
        responder_publico: true,
        chamar_no_privado: true,
        criar_lead: false,
        ocultar_ofensivo: true,
        passar_para_equipe: true,
        pipeline_id: null,
        stage_id: null,
        ...extra.agente,
      },
    ],
    social_comments: [
      {
        id: COM,
        organization_id: ORG,
        channel_session_id: CANAL,
        rede: "instagram",
        author_username: "maria",
        author_name: null,
        text: "Quanto custa?",
        commented_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        media_id: "post-1",
        ad_id: null,
        ad_title: null,
        estado: "sugerido",
        ignore_reason: null,
        removido_na_rede_em: null,
        oculto_na_rede_em: null,
        ...extra.comentario,
      },
    ],
    publicacoes_sociais: [{ organization_id: ORG, rede: "instagram", post_id: "post-1", legenda: "Promoção", permalink: "https://x/p/1" }],
    decisoes_de_comentario: [
      {
        id: DEC,
        organization_id: ORG,
        social_comment_id: COM,
        agent_id: AGENTE,
        revision: 1,
        estado: "aguardando",
        classe: "duvida",
        acoes: ["chamar_no_privado", "responder_publico"],
        texto_publico: "Te chamei no direct!",
        texto_privado: "Oi Maria, o preço é R$ 90.",
        motivo: "Pergunta de preço",
        veto: null,
        created_at: "2026-12-15T10:00:00.000Z",
        ...extra.decisao,
      },
    ],
  });
}

const decisao = (db: BancoFalso) => db.tabelas.decisoes_de_comentario![0]!;
const comentario = (db: BancoFalso) => db.tabelas.social_comments![0]!;

async function recusa(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ApiError) return e;
    throw e;
  }
  throw new Error("esperava recusa");
}

beforeEach(() => {
  h.audit.mockClear();
  h.feitas = [];
  h.falhar = null;
  h.simulada = false;
});

describe("fila de aprovação — servidor", () => {
  it("lista as abertas com agente, publicação e ações permitidas; conta as abertas", async () => {
    const db = banco();
    const r = await listarSugestoes(db as never, ORG, { fila: "aprovar" }, quem);
    expect(r.sugestoes).toHaveLength(1);
    expect(r.sugestoes[0]).toMatchObject({
      id: DEC,
      agente: { nome: "Agente da loja" },
      publicacao: { legenda: "Promoção", link: "https://x/p/1" },
      privada_vencida: false,
      comentario: { autor: "maria", rede: "instagram" },
    });
    expect(r.sugestoes[0]!.acoes_permitidas).not.toContain("criar_lead");
    expect(await contarSugestoes(db as never, ORG, quem)).toBe(1);
    // Outra organização não vê nada.
    expect((await listarSugestoes(db as never, OUTRA, { fila: "aprovar" }, quem)).sugestoes).toHaveLength(0);
    expect(await contarSugestoes(db as never, OUTRA, quem)).toBe(0);
  });

  it("aprovar executa na ordem, com a pessoa e a decisão como origem, e fecha tudo", async () => {
    const db = banco();
    const r = await aprovarSugestao(db as never, ORG, DEC, { revision: 1 }, quem);
    expect(h.feitas.map((f) => f.acao)).toEqual(["chamar_no_privado", "responder_publico"]);
    expect(h.feitas[0]!.origem).toEqual({ decisao_id: DEC, agent_id: AGENTE });
    expect(h.feitas[0]!.entrada).toEqual({ text: "Oi Maria, o preço é R$ 90.", criar_contato: true });
    expect(r).toMatchObject({ estado: "executada", editada: false, revision: 3 });
    expect(decisao(db)).toMatchObject({ estado: "executada", aprovada_por_user_id: PESSOA, revision: 3 });
    expect(h.audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "social_comment.sugestao_aprovada", organizationId: ORG, actorUserId: PESSOA }),
    );
  });

  it("dois aprovadores com a mesma revisão: só um executa", async () => {
    const db = banco();
    await aprovarSugestao(db as never, ORG, DEC, { revision: 1 }, quem);
    const e = await recusa(aprovarSugestao(db as never, ORG, DEC, { revision: 1 }, quem));
    expect(e.code).toBe("sugestao_fechada");
    expect(h.feitas.filter((f) => f.acao === "responder_publico")).toHaveLength(1);
  });

  it("revisão velha é recusada antes de qualquer efeito", async () => {
    const db = banco({ decisao: { revision: 2 } });
    const e = await recusa(aprovarSugestao(db as never, ORG, DEC, { revision: 1 }, quem));
    expect(e).toMatchObject({ status: 409, code: "sugestao_alterada" });
    expect(h.feitas).toHaveLength(0);
  });

  it("sugestão de outra organização não existe", async () => {
    const db = banco();
    const e = await recusa(aprovarSugestao(db as never, OUTRA, DEC, { revision: 1 }, quem));
    expect(e).toMatchObject({ status: 404, code: "not_found" });
  });

  it("prazo da privada vencido: marca vencida e recusa; editada sem a privada, aprova o resto", async () => {
    const db = banco({ comentario: { commented_at: "2026-11-01T10:00:00.000Z" } });
    const e = await recusa(aprovarSugestao(db as never, ORG, DEC, { revision: 1 }, quem));
    expect(e.code).toBe("sugestao_vencida");
    expect(decisao(db)).toMatchObject({ estado: "vencida", revision: 2 });
    expect(h.feitas).toHaveLength(0);

    const r = await aprovarSugestao(
      db as never,
      ORG,
      DEC,
      { revision: 2, edicao: { acoes: ["responder_publico"], texto_publico: "Obrigado pela pergunta! Respondemos por aqui: R$ 90." } },
      quem,
    );
    expect(h.feitas.map((f) => f.acao)).toEqual(["responder_publico"]);
    expect(r.estado).toBe("editada");
    expect(decisao(db)).toMatchObject({ estado: "editada", texto_privado: null, acoes: ["responder_publico"] });
  });

  it("comentário apagado na rede: a sugestão fica invalidada e nada sai", async () => {
    const db = banco({ comentario: { removido_na_rede_em: "2026-12-15T11:00:00.000Z" } });
    const e = await recusa(aprovarSugestao(db as never, ORG, DEC, { revision: 1 }, quem));
    expect(e.code).toBe("sugestao_invalidada");
    expect(decisao(db).estado).toBe("invalidada");
    expect(h.feitas).toHaveLength(0);
  });

  it("a edição não liga ação desligada no agente", async () => {
    const db = banco();
    const e = await recusa(aprovarSugestao(db as never, ORG, DEC, { revision: 1, edicao: { acoes: ["criar_lead"] } }, quem));
    expect(e).toMatchObject({ status: 422, code: "acao_desligada" });
    expect(decisao(db).estado).toBe("aguardando");
  });

  it("texto editado com telefone em público avisa; confirmado, segue (P10)", async () => {
    const db = banco();
    const edicao = { acoes: ["responder_publico" as const], texto_publico: "Liga pra gente: (11) 98765-4321" };
    const e = await recusa(aprovarSugestao(db as never, ORG, DEC, { revision: 1, edicao }, quem));
    expect(e.code).toBe("avisos_na_edicao");
    expect((e.details as { avisos: Array<{ tipo: string }> }).avisos[0]!.tipo).toBe("dado_pessoal");
    expect(h.feitas).toHaveLength(0);
    const r = await aprovarSugestao(db as never, ORG, DEC, { revision: 1, edicao, confirmar_avisos: true }, quem);
    expect(r.estado).toBe("editada");
  });

  it("falha de uma ação para as seguintes, a decisão fica falhou e o comentário volta para a equipe", async () => {
    const db = banco();
    h.falhar = { acao: "chamar_no_privado", erro: new ApiError(422, "contato_bloqueado", undefined, "req-1", "Pediu para não receber.") };
    const r = await aprovarSugestao(db as never, ORG, DEC, { revision: 1 }, quem);
    expect(h.feitas.map((f) => f.acao)).toEqual(["chamar_no_privado"]);
    expect(r.resultados).toEqual([
      { acao: "chamar_no_privado", ok: false, code: "contato_bloqueado", mensagem: "Pediu para não receber." },
      { acao: "responder_publico", ok: false, pulada: true, code: "pulada" },
    ]);
    expect(decisao(db).estado).toBe("falhou");
    expect(comentario(db).estado).toBe("novo");
  });

  it("sem ação aprovada vira ignorar com o motivo do agente", async () => {
    const db = banco({ decisao: { acoes: ["sem_acao"], texto_publico: null, texto_privado: null } });
    await aprovarSugestao(db as never, ORG, DEC, { revision: 1 }, quem);
    expect(h.feitas).toEqual([expect.objectContaining({ acao: "sem_acao", entrada: { motivo: "Pergunta de preço" } })]);
  });

  it("descartar fecha a decisão, devolve o comentário a novo e audita", async () => {
    const db = banco();
    const r = await descartarSugestao(db as never, ORG, DEC, { revision: 1 }, quem);
    expect(r).toMatchObject({ estado: "descartada", revision: 2 });
    expect(decisao(db)).toMatchObject({ estado: "descartada", aprovada_por_user_id: PESSOA });
    expect(comentario(db).estado).toBe("novo");
    expect(h.feitas).toHaveLength(0);
    expect(h.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "social_comment.sugestao_descartada" }));
    const e = await recusa(descartarSugestao(db as never, ORG, DEC, { revision: 2 }, quem));
    expect(e.code).toBe("sugestao_fechada");
  });
});

describe("responder sozinho (PR 6) — o agente executa a decisão que gravou", () => {
  const AG = { id: AGENTE, nome: "Agente da loja" };

  it("executa na ordem da seção 5.6 como o agente (via agente, origem a decisão) e fecha executada sem aprovador", async () => {
    const db = banco();
    const r = await responderSozinho(db as never, ORG, DEC, AG, "job-1");
    expect(h.feitas.map((f) => f.acao)).toEqual(["chamar_no_privado", "responder_publico"]);
    expect(h.feitas[0]!.quem).toMatchObject({
      actor: { type: "ai_agent", id: AGENTE, agent_id: AGENTE, role: "manager" },
      via: "agente",
      nomeDoAgente: "Agente da loja",
      origem: { decisao_id: DEC, agent_id: AGENTE },
    });
    expect(r).toMatchObject({ estado: "executada", paraAEquipe: false, motivo: null });
    // Sem aprovador: a taxa de aprovação (P6) só mede o que uma pessoa revisou.
    expect(decisao(db)).toMatchObject({ estado: "executada" });
    expect(decisao(db).aprovada_por_user_id ?? null).toBeNull();
    expect(comentario(db).estado).toBe("sem_acao");
    expect(h.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "social_comment.executado_pelo_agente", actorUserId: null }));
  });

  it("resposta que saiu de verdade carimba a franquia; simulada não (P15)", async () => {
    const real = banco();
    await responderSozinho(real as never, ORG, DEC, AG, "job-1");
    expect(typeof decisao(real).conta_na_franquia_em).toBe("string");

    h.simulada = true;
    const ensaio = banco();
    await responderSozinho(ensaio as never, ORG, DEC, AG, "job-2");
    expect(decisao(ensaio).conta_na_franquia_em ?? null).toBeNull();
  });

  it("a aprovação da fila também carimba a franquia quando a resposta sai", async () => {
    const db = banco();
    await aprovarSugestao(db as never, ORG, DEC, { revision: 1 }, quem);
    expect(typeof decisao(db).conta_na_franquia_em).toBe("string");
  });

  it("decisão que já não está aberta (alguém aprovou ou descartou no meio): o agente não age", async () => {
    const db = banco({ decisao: { estado: "descartada" } });
    const r = await responderSozinho(db as never, ORG, DEC, AG, "job-1");
    expect(r).toMatchObject({ estado: null, motivo: "decisao_fechada" });
    expect(h.feitas).toHaveLength(0);
  });

  it("ação desligada depois do turno: não executa, a decisão fica na fila para uma pessoa", async () => {
    const db = banco({ agente: { chamar_no_privado: false } });
    const r = await responderSozinho(db as never, ORG, DEC, AG, "job-1");
    expect(r).toMatchObject({ estado: null, motivo: "acao_desligada" });
    expect(h.feitas).toHaveLength(0);
    expect(decisao(db).estado).toBe("aguardando");
    expect(comentario(db).estado).toBe("sugerido");
  });

  it("comentário apagado na rede: invalidada, nada sai", async () => {
    const db = banco({ comentario: { removido_na_rede_em: "2026-12-15T10:05:00.000Z" } });
    const r = await responderSozinho(db as never, ORG, DEC, AG, "job-1");
    expect(r.estado).toBe("invalidada");
    expect(h.feitas).toHaveLength(0);
  });

  it("recusa que pede pessoa (resposta incerta) passa o comentário para a equipe", async () => {
    const db = banco();
    h.falhar = { acao: "chamar_no_privado", erro: new ApiError(502, "resposta_incerta", undefined, "req-1", "Não deu para saber se saiu.") };
    const r = await responderSozinho(db as never, ORG, DEC, AG, "job-1");
    expect(r).toMatchObject({ estado: "falhou", paraAEquipe: true });
    expect(h.feitas.map((f) => f.acao)).toEqual(["chamar_no_privado", "passar_para_equipe"]);
    expect(h.feitas[1]!.entrada).toEqual({ motivo: "O agente não conseguiu concluir: Não deu para saber se saiu." });
    expect(decisao(db).conta_na_franquia_em ?? null).toBeNull();
  });

  it("recusa de regra de negócio (contato bloqueado): falhou e o comentário volta a novo, sem ir para a equipe", async () => {
    const db = banco();
    h.falhar = { acao: "chamar_no_privado", erro: new ApiError(422, "contato_bloqueado", undefined, "req-1", "Pediu para não receber.") };
    const r = await responderSozinho(db as never, ORG, DEC, AG, "job-1");
    expect(r).toMatchObject({ estado: "falhou", paraAEquipe: false });
    expect(comentario(db).estado).toBe("novo");
  });

  it("decisão de outra organização não é lida", async () => {
    const db = banco();
    await expect(responderSozinho(db as never, OUTRA, DEC, AG, "job-1")).rejects.toMatchObject({ code: "not_found" });
    expect(h.feitas).toHaveLength(0);
  });
});
