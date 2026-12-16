import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/i18n/idioma-do-aviso", async (original) => ({
  ...(await original<typeof import("@/lib/i18n/idioma-do-aviso")>()),
  idiomaDoAviso: vi.fn(async () => "pt-BR"),
}));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import {
  avisarSugestoesParadas,
  corpoDoAvisoDeSugestaoParada,
  TITULO_DO_AVISO_DE_SUGESTAO_PARADA,
} from "./sugestao-parada";

/**
 * O AVISO DE SUGESTÃO PARADA (spec do agente de comentários, §15), medido com
 * um banco falso que HONRA os filtros que a regra manda (eq, neq, lt, in): um
 * filtro esquecido na regra muda o resultado aqui.
 */
type Linha = Record<string, unknown>;
const banco: Record<string, Linha[]> = {};

function consulta(tabela: string) {
  const filtros: Array<(l: Linha) => boolean> = [];
  let op: "select" | "update" | "insert" = "select";
  let dados: Linha = {};
  const q = {
    select: () => q,
    eq: (c: string, v: unknown) => (filtros.push((l) => l[c] === v), q),
    neq: (c: string, v: unknown) => (filtros.push((l) => l[c] !== v), q),
    lt: (c: string, v: string) => (filtros.push((l) => String(l[c]) < v), q),
    in: (c: string, vs: unknown[]) => (filtros.push((l) => vs.includes(l[c])), q),
    order: () => q,
    limit: () => q,
    update: (d: Linha) => ((op = "update"), (dados = d), q),
    insert: (d: Linha) => {
      banco[tabela] = [...(banco[tabela] ?? []), { id: `novo-${(banco[tabela] ?? []).length}`, status: "open", ...d }];
      return Promise.resolve({ data: null, error: null });
    },
    then: (resolver: (r: { data: Linha[]; error: null }) => unknown) => {
      const alvo = (banco[tabela] ?? []).filter((l) => filtros.every((f) => f(l)));
      if (op === "update") for (const l of alvo) Object.assign(l, dados);
      return Promise.resolve({ data: alvo, error: null }).then(resolver);
    },
  };
  void op;
  return q;
}
const admin = { from: (t: string) => consulta(t) } as never;

const AGORA = new Date("2026-12-16T12:10:00Z");
const VELHA = "2026-12-15T08:00:00Z"; // 28 h antes
const NOVA = "2026-12-16T09:00:00Z"; // 3 h antes

beforeEach(() => {
  for (const k of Object.keys(banco)) delete banco[k];
  banco.organizations = [
    { id: "org-a", status: "active" },
    { id: "org-parada", status: "suspended" },
  ];
  banco.ai_agents = [
    { id: "ag-1", organization_id: "org-a", name: "Loja" },
    { id: "ag-2", organization_id: "org-a", name: "Campanha" },
    { id: "ag-3", organization_id: "org-parada", name: "Parado" },
  ];
  banco.decisoes_de_comentario = [];
  banco.agent_inbox_items = [];
});

const decisao = (org: string, agente: string, estado: string, created_at: string) =>
  banco.decisoes_de_comentario!.push({ organization_id: org, agent_id: agente, estado, created_at });
const avisos = () => banco.agent_inbox_items!.filter((a) => a.title === TITULO_DO_AVISO_DE_SUGESTAO_PARADA);

describe("aviso de sugestão parada do agente de comentários", () => {
  it("abre UM aviso por agente com sugestão aguardando há mais de 24 h, com a contagem", async () => {
    decisao("org-a", "ag-1", "aguardando", VELHA);
    decisao("org-a", "ag-1", "aguardando", VELHA);
    decisao("org-a", "ag-2", "aguardando", NOVA); // menos de 24 h: não conta
    decisao("org-a", "ag-2", "executada", VELHA); // já resolvida: não conta

    const r = await avisarSugestoesParadas(admin, AGORA);
    expect(r).toEqual({ agentesComSugestaoParada: 1, avisosAbertos: 1, avisosFechados: 0 });
    expect(avisos()).toHaveLength(1);
    expect(avisos()[0]).toMatchObject({
      organization_id: "org-a",
      kind: "other",
      severity: "warn",
      ref_kind: "ai_agent",
      ref_id: "ag-1",
      body: corpoDoAvisoDeSugestaoParada("Loja", 2),
    });
    expect(String(avisos()[0]!.body)).toContain("Há 2 sugestões do agente «Loja»");
  });

  it("não empilha: com o aviso aberto (ou visto), a rodada seguinte não abre outro", async () => {
    decisao("org-a", "ag-1", "aguardando", VELHA);
    await avisarSugestoesParadas(admin, AGORA);
    banco.agent_inbox_items![0]!.status = "ack";
    const r = await avisarSugestoesParadas(admin, AGORA);
    expect(r.avisosAbertos).toBe(0);
    expect(avisos()).toHaveLength(1);
  });

  it("quem fecha o aviso sem resolver a fila recebe outro na rodada seguinte (o aviso diário)", async () => {
    decisao("org-a", "ag-1", "aguardando", VELHA);
    await avisarSugestoesParadas(admin, AGORA);
    banco.agent_inbox_items![0]!.status = "resolved";
    const r = await avisarSugestoesParadas(admin, AGORA);
    expect(r.avisosAbertos).toBe(1);
    expect(avisos().filter((a) => a.status !== "resolved")).toHaveLength(1);
  });

  it("fila esvaziada: o aviso se fecha sozinho", async () => {
    decisao("org-a", "ag-1", "aguardando", VELHA);
    await avisarSugestoesParadas(admin, AGORA);
    banco.decisoes_de_comentario![0]!.estado = "executada";
    const r = await avisarSugestoesParadas(admin, AGORA);
    expect(r).toEqual({ agentesComSugestaoParada: 0, avisosAbertos: 0, avisosFechados: 1 });
    expect(avisos()[0]).toMatchObject({ status: "resolved", resolved_at: AGORA.toISOString() });
  });

  it("organização parada não ganha aviso, e o aviso dela não é mexido", async () => {
    decisao("org-parada", "ag-3", "aguardando", VELHA);
    banco.agent_inbox_items!.push({
      id: "antigo",
      organization_id: "org-parada",
      kind: "other",
      ref_kind: "ai_agent",
      ref_id: "ag-9",
      status: "open",
      title: TITULO_DO_AVISO_DE_SUGESTAO_PARADA,
    });
    const r = await avisarSugestoesParadas(admin, AGORA);
    expect(r).toEqual({ agentesComSugestaoParada: 0, avisosAbertos: 0, avisosFechados: 0 });
    expect(banco.agent_inbox_items).toHaveLength(1);
    expect(banco.agent_inbox_items![0]!.status).toBe("open");
  });

  it("aviso de outro assunto no mesmo agente não é fechado", async () => {
    banco.agent_inbox_items!.push({
      id: "outro",
      organization_id: "org-a",
      kind: "other",
      ref_kind: "ai_agent",
      ref_id: "ag-1",
      status: "open",
      title: "Limite de IA atingido",
    });
    const r = await avisarSugestoesParadas(admin, AGORA);
    expect(r.avisosFechados).toBe(0);
    expect(banco.agent_inbox_items![0]!.status).toBe("open");
  });

  it("uma sugestão só: o texto fala no singular", () => {
    expect(corpoDoAvisoDeSugestaoParada("Loja", 1)).toContain("Uma sugestão do agente «Loja»");
  });
});

describe("o aviso sai no idioma da organização", () => {
  it("espanhol e inglês têm o título e os dois corpos no dicionário", async () => {
    const { traduzir } = await import("@/lib/i18n/dicionario");
    for (const idioma of ["es", "en"] as const) {
      expect(traduzir(TITULO_DO_AVISO_DE_SUGESTAO_PARADA, idioma)).not.toBe(TITULO_DO_AVISO_DE_SUGESTAO_PARADA);
      expect(corpoDoAvisoDeSugestaoParada("Loja", 1, idioma)).not.toContain("Uma sugestão");
      expect(corpoDoAvisoDeSugestaoParada("Loja", 3, idioma)).toMatch(/3 .*«Loja»/);
    }
  });
});
