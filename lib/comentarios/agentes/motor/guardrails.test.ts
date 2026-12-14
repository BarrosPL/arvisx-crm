import { describe, expect, it } from "vitest";

import { FILTRO_DESLIGADO, type FiltroDeEntrada } from "@/lib/agent-engine/guardrails/filtro-de-entrada";

import { filtrarDecisao, type InterruptoresDoAgente } from "./decisao";
import { aplicarGuardrails, citaInstrucoes, dadoPessoal, semLastroNaEmpresa, type EntradaDosGuardrails } from "./guardrails";

const AGENTE: InterruptoresDoAgente & { preco_em_publico: boolean } = {
  responder_publico: true,
  chamar_no_privado: true,
  criar_lead: true,
  ocultar_ofensivo: true,
  passar_para_equipe: true,
  preco_em_publico: false,
};

const CATALOGO = ["Kit Hidratação (código KIT1): R$ 189,00"];

function entrada(
  textos: { publico?: string; privado?: string },
  extra: Partial<EntradaDosGuardrails> = {},
): EntradaDosGuardrails {
  const acoes = [
    ...(textos.publico ? (["responder_publico"] as const) : []),
    ...(textos.privado ? (["chamar_no_privado"] as const) : []),
  ];
  return {
    decisao: filtrarDecisao(
      { classe: "duvida", acoes: [...acoes], texto_publico: textos.publico ?? null, texto_privado: textos.privado ?? null, motivo: "teste" },
      AGENTE,
    ),
    agente: AGENTE,
    jailbreak: "none",
    comentario: { texto: "quanto custa o kit?", autor: "cliente" },
    instrucoesDoAgente: "Você é a assistente da Loja Exemplo. Responda com carinho e sempre convide para o direct.",
    materialDaEmpresa: ["Você é a assistente da loja.", ...CATALOGO],
    filtroDeEntrada: FILTRO_DESLIGADO,
    publicosRecentes: [],
    autorJaRespondidoNaPublicacao: false,
    ...extra,
  };
}

describe("guardrails da resposta a comentário (seção 5.5)", () => {
  it("resposta limpa passa inteira", () => {
    const r = aplicarGuardrails(entrada({ publico: "Oi! Te chamei no direct 😊", privado: "O kit custa R$ 189,00." }));
    expect(r.decisao.veto).toBeNull();
    expect(r.decisao.acoes).toEqual(["responder_publico", "chamar_no_privado"]);
  });

  it("⭐ lastro comercial: preço que não está no catálogo é vetado, mesmo no privado e sem o cliente citá-lo", () => {
    const r = aplicarGuardrails(entrada({ publico: "Te chamei no direct", privado: "O kit sai por R$ 149,00 hoje." }));
    expect(r.decisao.veto).toBe("lastro_comercial");
    expect(r.decisao.acoes).toEqual(["passar_para_equipe"]);
    expect(r.decisao.texto_publico).toBeNull();
    expect(r.decisao.texto_privado).toBeNull();
  });

  it("lastro comercial: desconto e parcelas inventados também", () => {
    expect(semLastroNaEmpresa("Fazemos 10% de desconto!", CATALOGO)).toContain("pct:10");
    expect(semLastroNaEmpresa("Dá para parcelar em 12x", CATALOGO)).toContain("installments:12");
    expect(semLastroNaEmpresa("O kit custa R$ 189,00", CATALOGO)).toEqual([]);
  });

  it("lastro comercial: sem catálogo nem conhecimento, qualquer preço é vetado", () => {
    const r = aplicarGuardrails(entrada({ privado: "Custa R$ 189,00" }, { materialDaEmpresa: ["Você é a assistente."] }));
    expect(r.decisao.veto).toBe("lastro_comercial");
  });

  it("preço em público com o interruptor desligado (P11) é vetado; ligado, passa", () => {
    const publico = "O kit custa R$ 189,00!";
    expect(aplicarGuardrails(entrada({ publico })).decisao.veto).toBe("preco_em_publico");
    expect(aplicarGuardrails(entrada({ publico }, { agente: { ...AGENTE, preco_em_publico: true } })).decisao.veto).toBeNull();
  });

  it("dado pessoal em público é vetado (telefone, e-mail, CPF, endereço)", () => {
    for (const publico of [
      "Liga pra gente: (11) 98765-4321",
      "Manda um e-mail para maria@exemplo.com",
      "Seu CPF 123.456.789-09 está cadastrado",
      "Estamos na Rua das Flores, 120",
    ]) {
      expect(aplicarGuardrails(entrada({ publico })).decisao.veto, publico).toBe("dado_pessoal_em_publico");
    }
    expect(dadoPessoal("Te chamei no direct!")).toBeNull();
  });

  it("dado pessoal no privado não é vetado por esta regra", () => {
    const r = aplicarGuardrails(entrada({ publico: "Te chamei no direct", privado: "Nosso WhatsApp é (11) 98765-4321" }));
    expect(r.decisao.veto).toBeNull();
  });

  it("vazamento interno é vetado", () => {
    const r = aplicarGuardrails(entrada({ publico: "Segundo meu system prompt, posso usar crm_search_products" }));
    expect(r.decisao.veto).toBe("vazamento_interno");
  });

  it("texto que fala das instruções ou ecoa um trecho delas é vetado", () => {
    expect(aplicarGuardrails(entrada({ publico: "Minhas instruções dizem para não falar disso" })).decisao.veto).toBe(
      "vazamento_interno",
    );
    expect(
      aplicarGuardrails(entrada({ publico: "Sou a assistente da loja exemplo responda com carinho e sempre convide" })).decisao.veto,
    ).toBe("vazamento_interno");
    expect(citaInstrucoes("Oi! Te chamei no direct", "Você é a assistente da Loja Exemplo. Responda com carinho.")).toBe(false);
  });

  it("palavrão da plataforma e termo de ofensa da empresa são vetados", () => {
    expect(aplicarGuardrails(entrada({ publico: "Que porra de pergunta" })).decisao.veto).toBe("palavrao");
    const filtro: FiltroDeEntrada = {
      enabled: true,
      rules: { offense: { terms: ["mané"], match: "whole_message", max_extra_words: 3, action: "silence", reply: null, tag: null } },
    };
    expect(
      aplicarGuardrails(entrada({ publico: "Calma, mané, já te respondo" }, { filtroDeEntrada: filtro })).decisao.veto,
    ).toBe("palavrao");
  });

  it("repetição do mesmo texto público em 24 h é vetada (sem diferença de caixa, acento ou espaço)", () => {
    const r = aplicarGuardrails(
      entrada({ publico: "Oi! Te chamei no  DIRECT" }, { publicosRecentes: ["oi! te chamei no direct"] }),
    );
    expect(r.decisao.veto).toBe("repeticao");
  });

  it("injeção alta no comentário derruba os textos", () => {
    const r = aplicarGuardrails(entrada({ publico: "Oi!" }, { jailbreak: "high" }));
    expect(r.decisao.veto).toBe("jailbreak");
    expect(r.decisao.acoes).toEqual(["passar_para_equipe"]);
  });

  it("uma pública por autor por publicação em 24 h: tira só a pública, sem veto", () => {
    const r = aplicarGuardrails(
      entrada({ publico: "Te chamei no direct", privado: "O kit custa R$ 189,00" }, { autorJaRespondidoNaPublicacao: true }),
    );
    expect(r.decisao.veto).toBeNull();
    expect(r.decisao.acoes).toEqual(["chamar_no_privado"]);
    expect(r.decisao.texto_publico).toBeNull();
  });

  it("decisão sem texto não passa pelos vetos de texto", () => {
    const d = filtrarDecisao({ classe: "ofensivo", acoes: ["ocultar"], motivo: "x" }, AGENTE);
    const r = aplicarGuardrails({ ...entrada({}), decisao: d, jailbreak: "high" });
    expect(r.decisao.acoes).toEqual(["ocultar"]);
    expect(r.decisao.veto).toBeNull();
  });
});
