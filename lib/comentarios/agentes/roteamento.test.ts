import { describe, expect, it } from "vitest";

import {
  normalizarParaBusca,
  ordenarRegras,
  regraCasa,
  rotearComentario,
  textoTemPalavra,
  type ComentarioParaRotear,
  type RegraDeRoteamento,
} from "./roteamento";

const CONEXAO = "11111111-1111-4111-8111-111111111111";
const OUTRA_CONEXAO = "22222222-2222-4222-8222-222222222222";

let seq = 0;
function regra(p: Partial<RegraDeRoteamento> & { agent_id: string }): RegraDeRoteamento {
  seq += 1;
  return {
    id: `regra-${String(seq).padStart(3, "0")}`,
    channel_session_id: CONEXAO,
    padrao: false,
    prioridade: 100,
    filtro_publicacoes: [],
    filtro_anuncios: [],
    filtro_palavras: [],
    created_at: "2026-12-12T10:00:00.000Z",
    agente: { no_ar: true, responder_respostas: false, tambem_em_anuncios: true },
    ...p,
  };
}

function comentario(p: Partial<ComentarioParaRotear> = {}): ComentarioParaRotear {
  return {
    channel_session_id: CONEXAO,
    media_id: "post-1",
    ad_id: null,
    parent_comment_id: null,
    text: "Quanto custa o kit?",
    ...p,
  };
}

describe("normalização da palavra-chave", () => {
  it("ignora maiúscula, acento e pontuação", () => {
    expect(normalizarParaBusca("  PREÇO, já!! ")).toBe(" preco ja ");
    expect(normalizarParaBusca("!!!")).toBe("");
  });

  it("casa palavra inteira, não pedaço de palavra", () => {
    expect(textoTemPalavra("Qual o preço?", ["preco"])).toBe(true);
    expect(textoTemPalavra("Apreciei muito", ["preci"])).toBe(false);
    expect(textoTemPalavra("Adorei o curso de inglês", ["curso de ingles"])).toBe(true);
    expect(textoTemPalavra("cursos", ["curso"])).toBe(false);
  });

  it("texto vazio ou palavra vazia não casa", () => {
    expect(textoTemPalavra(null, ["preco"])).toBe(false);
    expect(textoTemPalavra("", ["preco"])).toBe(false);
    expect(textoTemPalavra("preço", ["  ", "!!"])).toBe(false);
  });
});

describe("quando uma regra com filtro casa", () => {
  it("publicação OU anúncio casam o 'onde'", () => {
    const r = regra({ agent_id: "a", filtro_publicacoes: ["post-1"], filtro_anuncios: ["ad-9"] });
    expect(regraCasa(r, comentario({ media_id: "post-1" }))).toBe(true);
    expect(regraCasa(r, comentario({ media_id: "post-2", ad_id: "ad-9" }))).toBe(true);
    expect(regraCasa(r, comentario({ media_id: "post-2" }))).toBe(false);
  });

  it("onde E palavra: a regra com os dois exige os dois", () => {
    const r = regra({ agent_id: "a", filtro_publicacoes: ["post-1"], filtro_palavras: ["preço"] });
    expect(regraCasa(r, comentario({ media_id: "post-1", text: "qual o preco?" }))).toBe(true);
    expect(regraCasa(r, comentario({ media_id: "post-1", text: "lindo!" }))).toBe(false);
    expect(regraCasa(r, comentario({ media_id: "post-2", text: "qual o preco?" }))).toBe(false);
  });

  it("só palavra: casa em qualquer publicação", () => {
    const r = regra({ agent_id: "a", filtro_palavras: ["frete"] });
    expect(regraCasa(r, comentario({ media_id: "qualquer", text: "Tem frete grátis?" }))).toBe(true);
  });

  it("regra sem filtro nunca casa como filtro (ela é a padrão)", () => {
    expect(regraCasa(regra({ agent_id: "a", padrao: true }), comentario())).toBe(false);
  });
});

describe("rotearComentario — vários agentes na mesma conexão", () => {
  it("sem regra na conexão, ninguém atende", () => {
    const r = rotearComentario(comentario(), [regra({ agent_id: "a", channel_session_id: OUTRA_CONEXAO, padrao: true })]);
    expect(r).toMatchObject({ atende: false, motivo: "sem_regra_na_conexao" });
    expect(r.descartadas).toEqual([expect.objectContaining({ motivo: "outra_conexao" })]);
  });

  it("⭐ a regra com filtro que casa vence o padrão", () => {
    const r = rotearComentario(comentario({ media_id: "post-campanha" }), [
      regra({ agent_id: "padrao", padrao: true }),
      regra({ agent_id: "campanha", filtro_publicacoes: ["post-campanha"] }),
    ]);
    expect(r).toMatchObject({ atende: true, agent_id: "campanha", por: "filtro" });
  });

  it("⭐ nenhuma regra com filtro casou: atende o padrão", () => {
    const r = rotearComentario(comentario({ media_id: "post-x" }), [
      regra({ agent_id: "campanha", filtro_publicacoes: ["post-campanha"] }),
      regra({ agent_id: "padrao", padrao: true }),
    ]);
    expect(r).toMatchObject({ atende: true, agent_id: "padrao", por: "padrao" });
    expect(r.descartadas).toEqual([expect.objectContaining({ agent_id: "campanha", motivo: "filtro_nao_casou" })]);
  });

  it("sem padrão e sem filtro que case: ninguém atende (fica para a equipe)", () => {
    const r = rotearComentario(comentario({ media_id: "post-x" }), [
      regra({ agent_id: "campanha", filtro_publicacoes: ["post-campanha"] }),
    ]);
    expect(r).toMatchObject({ atende: false, motivo: "nenhuma_regra_atende" });
  });

  it("⭐ duas regras casam: a de menor prioridade atende, qualquer que seja a ordem de chegada", () => {
    const geral = regra({ agent_id: "geral", prioridade: 200, filtro_palavras: ["preço"] });
    const especifica = regra({
      agent_id: "especifica",
      prioridade: 10,
      filtro_publicacoes: ["post-1"],
      filtro_palavras: ["preço"],
    });
    const c = comentario({ media_id: "post-1", text: "preço?" });
    expect(rotearComentario(c, [geral, especifica])).toMatchObject({ agent_id: "especifica" });
    expect(rotearComentario(c, [especifica, geral])).toMatchObject({ agent_id: "especifica" });
  });

  it("empate de prioridade: a mais antiga, depois o id — ordem estável", () => {
    const nova = regra({ agent_id: "nova", filtro_palavras: ["oi"], created_at: "2026-12-12T12:00:00.000Z" });
    const antiga = regra({ agent_id: "antiga", filtro_palavras: ["oi"], created_at: "2026-12-12T09:00:00.000Z" });
    expect(rotearComentario(comentario({ text: "oi" }), [nova, antiga])).toMatchObject({ agent_id: "antiga" });

    const x = regra({ id: "b", agent_id: "x", filtro_palavras: ["oi"] });
    const y = regra({ id: "a", agent_id: "y", filtro_palavras: ["oi"] });
    expect(ordenarRegras([x, y]).map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("⭐ agente fora do ar não existe para o roteamento: segue para o próximo", () => {
    const r = rotearComentario(comentario({ media_id: "post-1" }), [
      regra({
        agent_id: "pausado",
        filtro_publicacoes: ["post-1"],
        agente: { no_ar: false, responder_respostas: false, tambem_em_anuncios: true },
      }),
      regra({ agent_id: "padrao", padrao: true }),
    ]);
    expect(r).toMatchObject({ atende: true, agent_id: "padrao", por: "padrao" });
    expect(r.descartadas).toEqual([expect.objectContaining({ agent_id: "pausado", motivo: "agente_fora_do_ar" })]);
  });

  it("padrão fora do ar: ninguém atende", () => {
    const r = rotearComentario(comentario(), [
      regra({ agent_id: "padrao", padrao: true, agente: { no_ar: false, responder_respostas: true, tambem_em_anuncios: true } }),
    ]);
    expect(r).toMatchObject({ atende: false, motivo: "nenhuma_regra_atende" });
  });

  it("⭐ P8: resposta a comentário só vai para agente com 'responder respostas' ligado", () => {
    const resposta = comentario({ parent_comment_id: "pai-1" });
    const naoResponde = regra({ agent_id: "nao", padrao: true });
    expect(rotearComentario(resposta, [naoResponde])).toMatchObject({ atende: false });

    const responde = regra({
      agent_id: "sim",
      filtro_publicacoes: ["post-1"],
      agente: { no_ar: true, responder_respostas: true, tambem_em_anuncios: true },
    });
    expect(rotearComentario(resposta, [naoResponde, responde])).toMatchObject({ atende: true, agent_id: "sim" });
  });

  it("⭐ P17: comentário de anúncio pula o agente com 'também em anúncios' desligado", () => {
    const deAnuncio = comentario({ ad_id: "ad-1" });
    const soOrganico = regra({
      agent_id: "organico",
      filtro_publicacoes: ["post-1"],
      agente: { no_ar: true, responder_respostas: false, tambem_em_anuncios: false },
    });
    const padrao = regra({ agent_id: "padrao", padrao: true });
    expect(rotearComentario(deAnuncio, [soOrganico, padrao])).toMatchObject({ agent_id: "padrao" });
    expect(rotearComentario(comentario(), [soOrganico, padrao])).toMatchObject({ agent_id: "organico" });
  });

  it("regras de outra conexão nunca atendem, nem como padrão", () => {
    const r = rotearComentario(comentario(), [
      regra({ agent_id: "vizinho", channel_session_id: OUTRA_CONEXAO, padrao: true }),
      regra({ agent_id: "local", filtro_palavras: ["kit"] }),
    ]);
    expect(r).toMatchObject({ atende: true, agent_id: "local" });
  });

  it("é pura: não altera a lista recebida", () => {
    const lista = [
      regra({ agent_id: "b", prioridade: 50, filtro_palavras: ["kit"] }),
      regra({ agent_id: "a", prioridade: 10, filtro_palavras: ["kit"] }),
    ];
    const copia = lista.map((r) => r.id);
    rotearComentario(comentario(), lista);
    expect(lista.map((r) => r.id)).toEqual(copia);
  });
});
