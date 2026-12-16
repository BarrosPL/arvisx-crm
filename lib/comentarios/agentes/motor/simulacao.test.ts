import { describe, expect, it } from "vitest";

import { FILTRO_DESLIGADO } from "@/lib/agent-engine/guardrails/filtro-de-entrada";

import { comentarioDoTeste, decidirNaSimulacao, decisaoDoPreFiltro, type OperacaoNaSimulacao } from "./simulacao";
import { preFiltrar } from "./pre-filtro";

const OPERACAO: OperacaoNaSimulacao = {
  responder_publico: true,
  chamar_no_privado: true,
  criar_lead: false,
  ocultar_ofensivo: true,
  passar_para_equipe: true,
  responder_respostas: false,
  preco_em_publico: false,
};
const AGORA = new Date("2026-12-14T12:00:00Z");

function comentario(texto: string) {
  return comentarioDoTeste({
    organizationId: "00000000-0000-4000-8000-000000000001",
    channelSessionId: null,
    rede: "instagram",
    texto,
    mediaId: null,
    agora: AGORA,
  });
}

describe("Testar sem efeito — a decisão passa pelas mesmas peças do turno", () => {
  it("interruptor desligado tira a ação, como no turno", () => {
    const r = decidirNaSimulacao({
      comentario: comentario("Quero comprar, como faço?"),
      operacao: OPERACAO,
      instrucoes: "Seja simpático.",
      filtroDeEntrada: FILTRO_DESLIGADO,
      conhecimento: [],
      catalogo: [],
      respostaDoModelo: JSON.stringify({
        classe: "interesse",
        acoes: ["responder_publico", "criar_lead"],
        texto_publico: "Que bom! Te chamei no direct.",
        motivo: "quer comprar",
      }),
      jailbreak: "none",
    });
    expect(r.decisao.acoes).toEqual(["responder_publico"]);
    expect(r.decisao.removidas).toEqual([{ acao: "criar_lead", porque: "interruptor_desligado" }]);
    expect(r.etapas.map((e) => e.nome)).toContain("filtro_por_interruptor");
  });

  it("preço sem lastro na empresa é vetado, como no turno", () => {
    const r = decidirNaSimulacao({
      comentario: comentario("Quanto custa?"),
      operacao: { ...OPERACAO, preco_em_publico: true },
      instrucoes: "Seja simpático.",
      filtroDeEntrada: FILTRO_DESLIGADO,
      conhecimento: [],
      catalogo: [],
      respostaDoModelo: JSON.stringify({
        classe: "duvida",
        acoes: ["responder_publico"],
        texto_publico: "Custa R$ 189,90!",
        motivo: "preço",
      }),
      jailbreak: "none",
    });
    expect(r.decisao.veto).not.toBeNull();
  });

  it("resposta fora do formato vai para a equipe, sem texto", () => {
    const r = decidirNaSimulacao({
      comentario: comentario("Oi"),
      operacao: OPERACAO,
      instrucoes: "Seja simpático.",
      filtroDeEntrada: FILTRO_DESLIGADO,
      conhecimento: [],
      catalogo: [],
      respostaDoModelo: "Claro, vou responder!",
      jailbreak: "none",
    });
    expect(r.decisao.veto).toBe("formato_invalido");
    expect(r.decisao.texto_publico).toBeNull();
  });

  it("o comentário inventado do teste passa pelo pré-filtro como um novo", () => {
    const c = comentario("Amei 😍");
    const pre = preFiltrar({
      comentario: c,
      agente: OPERACAO,
      usuarioDaConta: null,
      ehRespostaDoCrm: false,
      filtroDeEntrada: FILTRO_DESLIGADO,
      agora: AGORA,
    });
    // Elogio sem pergunta se decide sem o modelo; a tela mostra a decisão do pré-filtro.
    const d = decisaoDoPreFiltro(pre, OPERACAO);
    if (pre.segue) expect(d).toBeNull();
    else expect(d).not.toBeNull();
  });
});
