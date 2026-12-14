import { describe, expect, it } from "vitest";

import { FILTRO_DESLIGADO, type FiltroDeEntrada } from "@/lib/agent-engine/guardrails/filtro-de-entrada";

import { preFiltrar, semPergunta, type ComentarioDoTurno, type EntradaDoPreFiltro } from "./pre-filtro";

const AGORA = new Date("2026-12-14T12:00:00Z");

function comentario(extra: Partial<ComentarioDoTurno> = {}): ComentarioDoTurno {
  return {
    id: "c1",
    organization_id: "o1",
    channel_session_id: "s1",
    rede: "instagram",
    comment_id: "178",
    parent_comment_id: null,
    media_id: "m1",
    ad_id: null,
    ao_vivo: false,
    author_id: "a1",
    author_username: "cliente",
    author_name: null,
    text: "quanto custa o kit?",
    commented_at: "2026-12-14T11:00:00Z",
    estado: "novo",
    public_reply: null,
    private_reply: null,
    hidden: null,
    removido_na_rede_em: null,
    oculto_na_rede_em: null,
    ...extra,
  };
}

function entrada(extra: Partial<EntradaDoPreFiltro> = {}, c: Partial<ComentarioDoTurno> = {}): EntradaDoPreFiltro {
  return {
    comentario: comentario(c),
    agente: { ocultar_ofensivo: true, passar_para_equipe: true, responder_respostas: false },
    usuarioDaConta: "loja",
    ehRespostaDoCrm: false,
    filtroDeEntrada: FILTRO_DESLIGADO,
    agora: AGORA,
    ...extra,
  };
}

const FILTRO: FiltroDeEntrada = {
  enabled: true,
  rules: {
    offense: { terms: ["idiota"], match: "contains", max_extra_words: null, action: "silence", reply: null, tag: null },
    spam: { terms: ["ganhe dinheiro"], match: "contains", max_extra_words: null, action: "silence", reply: null, tag: null },
  },
};

describe("pré-filtro do turno de comentário (seção 5.2)", () => {
  it("comentário comum segue para o modelo", () => {
    expect(preFiltrar(entrada())).toEqual({ segue: true });
  });

  it("1. própria conta: nome de usuário da conta ou id de resposta do CRM — sai sem decisão", () => {
    expect(preFiltrar(entrada({}, { author_username: "@Loja" }))).toMatchObject({ segue: false, grava: false, motivo: "propria_conta" });
    expect(preFiltrar(entrada({ ehRespostaDoCrm: true }))).toMatchObject({ motivo: "propria_conta" });
  });

  it("2. já respondido, ou fora de `novo` — sai", () => {
    expect(preFiltrar(entrada({}, { public_reply: { id: "x" } }))).toMatchObject({ grava: false, motivo: "ja_respondido" });
    expect(preFiltrar(entrada({}, { private_reply: { id: "x" } }))).toMatchObject({ motivo: "ja_respondido" });
    expect(preFiltrar(entrada({}, { estado: "ignorado" }))).toMatchObject({ motivo: "ja_respondido" });
  });

  it("apagado ou oculto na rede — sai", () => {
    expect(preFiltrar(entrada({}, { removido_na_rede_em: "2026-12-14T11:30:00Z" }))).toMatchObject({
      motivo: "apagado_ou_oculto_na_rede",
    });
    expect(preFiltrar(entrada({}, { oculto_na_rede_em: "2026-12-14T11:30:00Z" }))).toMatchObject({
      motivo: "apagado_ou_oculto_na_rede",
    });
  });

  it("3. resposta a resposta só segue com 'Responder respostas' ligado (P8)", () => {
    expect(preFiltrar(entrada({}, { parent_comment_id: "p1" }))).toMatchObject({ grava: false, motivo: "resposta_a_resposta" });
    expect(
      preFiltrar(entrada({ agente: { ocultar_ofensivo: true, passar_para_equipe: true, responder_respostas: true } }, { parent_comment_id: "p1" })),
    ).toEqual({ segue: true });
  });

  it("4. ao vivo — sai", () => {
    expect(preFiltrar(entrada({}, { ao_vivo: true }))).toMatchObject({ grava: false, motivo: "ao_vivo" });
  });

  it("5. só emoji, só marcação ou vazio — sem_acao, sem modelo", () => {
    for (const texto of ["😍😍🔥", "@maria @joao", "@maria 👏🏽❤️", "", "   ", "!!!", null]) {
      expect(preFiltrar(entrada({}, { text: texto })), String(texto)).toMatchObject({
        segue: false,
        grava: true,
        motivo: "sem_pergunta",
        acoes: ["sem_acao"],
      });
    }
  });

  it("número e pergunta não são 'sem pergunta' (os dígitos não são tratados como emoji)", () => {
    expect(semPergunta("2")).toBe(false);
    expect(semPergunta("@maria olha isso, quanto?")).toBe(false);
  });

  it("6. filtro de entrada: ofensa e spam vão para ocultar, ou para a equipe com o interruptor desligado", () => {
    expect(preFiltrar(entrada({ filtroDeEntrada: FILTRO }, { text: "seu idiota" }))).toMatchObject({
      grava: true,
      motivo: "filtro_de_entrada",
      classe: "ofensivo",
      acoes: ["ocultar"],
    });
    expect(
      preFiltrar(
        entrada(
          { filtroDeEntrada: FILTRO, agente: { ocultar_ofensivo: false, passar_para_equipe: true, responder_respostas: false } },
          { text: "ganhe dinheiro agora" },
        ),
      ),
    ).toMatchObject({ classe: "spam", acoes: ["passar_para_equipe"] });
  });

  it("6. 'fora de assunto' do filtro não oculta ninguém", () => {
    const soForaDeAssunto: FiltroDeEntrada = {
      enabled: true,
      rules: {
        out_of_scope: { terms: ["kit"], match: "contains", max_extra_words: null, action: "silence", reply: null, tag: null },
      },
    };
    expect(preFiltrar(entrada({ filtroDeEntrada: soForaDeAssunto }))).toEqual({ segue: true });
  });

  it("7. mais de 48 h — para a equipe, nunca resposta fora de hora", () => {
    expect(preFiltrar(entrada({}, { commented_at: "2026-12-12T11:59:00Z" }))).toMatchObject({
      grava: true,
      motivo: "comentario_velho",
      acoes: ["passar_para_equipe"],
    });
    expect(
      preFiltrar(
        entrada(
          { agente: { ocultar_ofensivo: true, passar_para_equipe: false, responder_respostas: false } },
          { commented_at: "2026-12-12T11:59:00Z" },
        ),
      ),
    ).toMatchObject({ acoes: ["sem_acao"] });
  });

  it("a ordem vale: o da própria conta sai mesmo sendo só emoji", () => {
    expect(preFiltrar(entrada({}, { author_username: "loja", text: "😍" }))).toMatchObject({ motivo: "propria_conta" });
  });
});
