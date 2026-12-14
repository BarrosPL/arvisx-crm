import { describe, expect, it } from "vitest";

import { filtrarDecisao, lerDecisaoDoModelo, type InterruptoresDoAgente } from "./decisao";

const TUDO_LIGADO: InterruptoresDoAgente = {
  responder_publico: true,
  chamar_no_privado: true,
  criar_lead: true,
  ocultar_ofensivo: true,
  passar_para_equipe: true,
};

describe("decisão do modelo — formato fechado (seção 5.4)", () => {
  it("aceita o JSON do exemplo da spec, com cerca de código em volta", () => {
    const lida = lerDecisaoDoModelo(
      '```json\n{"classe":"duvida","acoes":["responder_publico","chamar_no_privado"],' +
        '"texto_publico":"Oi! Te mandei no direct","texto_privado":"O kit custa R$ 189","motivo":"pergunta de preço"}\n```',
    );
    expect(lida.ok).toBe(true);
  });

  it.each([
    ["sem JSON", "Claro! Vou responder o cliente."],
    ["classe inventada", '{"classe":"venda","acoes":[],"motivo":"x"}'],
    ["ação inventada", '{"classe":"duvida","acoes":["apagar_comentario"],"motivo":"x"}'],
    ["campo a mais", '{"classe":"duvida","acoes":[],"motivo":"x","executar":"drop table"}'],
    ["sem motivo", '{"classe":"duvida","acoes":[]}'],
    ["texto longo demais", JSON.stringify({ classe: "duvida", acoes: ["responder_publico"], texto_publico: "a".repeat(1001), motivo: "x" })],
  ])("recusa %s", (_nome, texto) => {
    expect(lerDecisaoDoModelo(texto)).toEqual({ ok: false, motivo: "formato_invalido" });
  });
});

describe("filtragem pelo código — interruptores e classe", () => {
  it("tira a ação com interruptor desligado e diz por quê", () => {
    const d = filtrarDecisao(
      { classe: "ofensivo", acoes: ["ocultar"], motivo: "ofensa" },
      { ...TUDO_LIGADO, ocultar_ofensivo: false },
    );
    expect(d.acoes).toEqual(["sem_acao"]);
    expect(d.removidas).toEqual([{ acao: "ocultar", porque: "interruptor_desligado" }]);
  });

  it("ofensivo nunca tem resposta pública, mesmo que o modelo peça", () => {
    const d = filtrarDecisao(
      { classe: "ofensivo", acoes: ["responder_publico", "ocultar"], texto_publico: "Que feio!", motivo: "x" },
      TUDO_LIGADO,
    );
    expect(d.acoes).toEqual(["ocultar"]);
    expect(d.texto_publico).toBeNull();
  });

  it("reclamação e delicado vão para a equipe, nunca para o público", () => {
    for (const classe of ["reclamacao", "delicado"] as const) {
      const d = filtrarDecisao({ classe, acoes: ["responder_publico"], texto_publico: "Sentimos muito", motivo: "x" }, TUDO_LIGADO);
      expect(d.acoes).toEqual(["passar_para_equipe"]);
      expect(d.texto_publico).toBeNull();
    }
    const semEquipe = filtrarDecisao(
      { classe: "delicado", acoes: [], motivo: "x" },
      { ...TUDO_LIGADO, passar_para_equipe: false },
    );
    expect(semEquipe.acoes).toEqual(["sem_acao"]);
  });

  it("criar_lead só em interesse (contato só com finalidade, seção 7.2)", () => {
    const duvida = filtrarDecisao(
      { classe: "duvida", acoes: ["responder_publico", "criar_lead"], texto_publico: "Oi!", motivo: "x" },
      TUDO_LIGADO,
    );
    expect(duvida.acoes).toEqual(["responder_publico"]);
    const interesse = filtrarDecisao(
      { classe: "interesse", acoes: ["responder_publico", "criar_lead"], texto_publico: "Oi!", motivo: "x" },
      TUDO_LIGADO,
    );
    expect(interesse.acoes).toEqual(["responder_publico", "criar_lead"]);
  });

  it("ação de texto sem texto sai", () => {
    const d = filtrarDecisao({ classe: "duvida", acoes: ["chamar_no_privado"], texto_privado: "  ", motivo: "x" }, TUDO_LIGADO);
    expect(d.acoes).toEqual(["sem_acao"]);
    expect(d.removidas).toEqual([{ acao: "chamar_no_privado", porque: "sem_texto" }]);
  });

  it("marcação só tem sem_acao", () => {
    const d = filtrarDecisao({ classe: "marcacao", acoes: ["responder_publico"], texto_publico: "Oi", motivo: "x" }, TUDO_LIGADO);
    expect(d.acoes).toEqual(["sem_acao"]);
  });
});
