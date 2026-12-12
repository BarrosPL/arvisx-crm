import { describe, expect, it } from "vitest";

import { configuracaoDoAgenteSchema, decisaoDoModeloSchema, regraDeRoteamentoSchema } from "./schemas";
import { ACOES_DO_AGENTE_DE_COMENTARIOS, INTERRUPTOR_DA_ACAO } from "./vocabulario";

const CONEXAO = "11111111-1111-4111-8111-111111111111";
const FUNIL = "33333333-3333-4333-8333-333333333333";

describe("regraDeRoteamentoSchema", () => {
  it("regra padrão sem filtro passa, com a prioridade padrão", () => {
    const r = regraDeRoteamentoSchema.parse({ channel_session_id: CONEXAO, padrao: true });
    expect(r).toMatchObject({ padrao: true, prioridade: 100, filtro_palavras: [] });
  });

  it("padrão com filtro é recusada", () => {
    expect(
      regraDeRoteamentoSchema.safeParse({ channel_session_id: CONEXAO, padrao: true, filtro_palavras: ["preço"] }).success,
    ).toBe(false);
  });

  it("regra que não é padrão precisa de ao menos um filtro", () => {
    expect(regraDeRoteamentoSchema.safeParse({ channel_session_id: CONEXAO }).success).toBe(false);
    expect(regraDeRoteamentoSchema.safeParse({ channel_session_id: CONEXAO, filtro_anuncios: ["ad-1"] }).success).toBe(true);
  });

  it("apara, tira repetidos e recusa item vazio e lista acima do teto", () => {
    const r = regraDeRoteamentoSchema.parse({ channel_session_id: CONEXAO, filtro_palavras: [" preço ", "preço", "frete"] });
    expect(r.filtro_palavras).toEqual(["preço", "frete"]);
    expect(regraDeRoteamentoSchema.safeParse({ channel_session_id: CONEXAO, filtro_palavras: ["  "] }).success).toBe(false);
    const muitas = Array.from({ length: 51 }, (_, i) => `p${i}`);
    expect(regraDeRoteamentoSchema.safeParse({ channel_session_id: CONEXAO, filtro_palavras: muitas }).success).toBe(false);
  });

  it("prioridade fora de 1..1000 e campo desconhecido são recusados", () => {
    expect(regraDeRoteamentoSchema.safeParse({ channel_session_id: CONEXAO, padrao: true, prioridade: 0 }).success).toBe(false);
    expect(regraDeRoteamentoSchema.safeParse({ channel_session_id: CONEXAO, padrao: true, organization_id: CONEXAO }).success).toBe(false);
  });
});

describe("configuracaoDoAgenteSchema", () => {
  it("exige a revisão que a tela viu", () => {
    expect(configuracaoDoAgenteSchema.safeParse({ autonomia: "sozinho" }).success).toBe(false);
    expect(configuracaoDoAgenteSchema.safeParse({ revision: 3, autonomia: "sozinho" }).success).toBe(true);
  });

  it("criar lead sem funil é recusado", () => {
    expect(configuracaoDoAgenteSchema.safeParse({ revision: 1, criar_lead: true, pipeline_id: null }).success).toBe(false);
    expect(configuracaoDoAgenteSchema.safeParse({ revision: 1, criar_lead: true, pipeline_id: FUNIL }).success).toBe(true);
  });

  it("teto por hora fica entre 1 e 200 e organization_id não entra pelo corpo", () => {
    expect(configuracaoDoAgenteSchema.safeParse({ revision: 1, teto_por_hora: 201 }).success).toBe(false);
    expect(configuracaoDoAgenteSchema.safeParse({ revision: 1, organization_id: FUNIL }).success).toBe(false);
  });
});

describe("decisaoDoModeloSchema", () => {
  const valida = {
    classe: "duvida",
    acoes: ["responder_publico", "chamar_no_privado"],
    texto_publico: "Oi! Te mandei os detalhes no direct.",
    texto_privado: "Oi! O kit custa R$ 189.",
    motivo: "pergunta de preço",
  };

  it("aceita a forma da spec", () => {
    expect(decisaoDoModeloSchema.safeParse(valida).success).toBe(true);
  });

  it("é estrita: campo a mais, classe ou ação fora do vocabulário são recusados", () => {
    expect(decisaoDoModeloSchema.safeParse({ ...valida, apagar: true }).success).toBe(false);
    expect(decisaoDoModeloSchema.safeParse({ ...valida, classe: "venda" }).success).toBe(false);
    expect(decisaoDoModeloSchema.safeParse({ ...valida, acoes: ["apagar_comentario"] }).success).toBe(false);
    expect(decisaoDoModeloSchema.safeParse({ ...valida, acoes: [] }).success).toBe(false);
    expect(decisaoDoModeloSchema.safeParse({ ...valida, acoes: ["sem_acao", "sem_acao"] }).success).toBe(false);
  });

  it("ação de texto sem o texto é recusada", () => {
    expect(decisaoDoModeloSchema.safeParse({ ...valida, texto_publico: null }).success).toBe(false);
    expect(decisaoDoModeloSchema.safeParse({ ...valida, texto_privado: null }).success).toBe(false);
  });

  it("resposta acima de 1000 caracteres é recusada", () => {
    expect(decisaoDoModeloSchema.safeParse({ ...valida, texto_publico: "a".repeat(1001) }).success).toBe(false);
  });
});

describe("vocabulário", () => {
  it("toda ação tem a sua linha em INTERRUPTOR_DA_ACAO; só sem_acao não tem interruptor", () => {
    expect(Object.keys(INTERRUPTOR_DA_ACAO).sort()).toEqual([...ACOES_DO_AGENTE_DE_COMENTARIOS].sort());
    const semInterruptor = Object.entries(INTERRUPTOR_DA_ACAO).filter(([, v]) => v === null).map(([k]) => k);
    expect(semInterruptor).toEqual(["sem_acao"]);
  });
});
