import { describe, expect, it } from "vitest";

import { traduzir } from "@/lib/i18n/dicionario";

import { FRASE_COM_CARTAO_NO_TURNO, FRASE_SEM_CARTAO_NO_TURNO, conferirAfirmacoes, type ContextoDaAfirmacao } from "./afirmacoes";
import type { CartaoLido } from "./estado-dos-cartoes";

const base: ContextoDaAfirmacao = {
  cartoesDaConversa: [],
  cartoesDoTurno: 0,
  ultimaFalaDaPessoaEm: "2026-12-27T10:00:00Z",
  canalConectado: false,
};
const cartao = (capacidade: string, estado: string, created_at = "2026-12-27T10:01:00Z"): CartaoLido => ({
  id: "c1",
  capacidade,
  estado,
  resumo: "",
  resultado: null,
  expira_em: "2026-12-27T11:00:00Z",
  created_at,
});
const t = (s: string) => s;

describe("conferirAfirmacoes (casos do plano)", () => {
  it("recusa 'Montei o funil' com o cartão só proposto", () => {
    const r = conferirAfirmacoes(
      "Montei o funil de Agendamentos.",
      { ...base, cartoesDoTurno: 1, cartoesDaConversa: [cartao("funil_montar", "proposta")] },
      t,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.textoCorrigido).toBe("Ainda não fiz essa mudança: ela só acontece quando você confirmar o cartão acima.");
      expect(r.trechos).toEqual(["Montei o funil de Agendamentos."]);
    }
  });

  it.each(["cancelada", "expirada", "falhou", "confirmada", "proposta"])("recusa com cartão %s", (estado) => {
    expect(conferirAfirmacoes("Instalei o modelo.", { ...base, cartoesDaConversa: [cartao("modelo_pronto_instalar", estado)] }, t).ok).toBe(false);
  });

  it("aceita 'Montei o funil' com funil_montar executada", () => {
    expect(conferirAfirmacoes("Montei o funil.", { ...base, cartoesDaConversa: [cartao("funil_montar", "executada")] }, t)).toEqual({ ok: true });
  });

  it("um cartão executado de OUTRA capacidade não vale", () => {
    expect(conferirAfirmacoes("Montei o funil.", { ...base, cartoesDaConversa: [cartao("produto_criar", "executada")] }, t).ok).toBe(false);
  });

  it("mantém as frases que não afirmam nada", () => {
    const r = conferirAfirmacoes("Anotado. Criei a equipe. Como ela se chama?", base, t);
    expect(!r.ok && r.textoCorrigido).toBe(
      "Anotado. Como ela se chama? Ainda não fiz essa mudança. Se quiser, eu preparo um cartão para você confirmar.",
    );
  });

  it("'Conectei o WhatsApp' vale só com o canal conectado", () => {
    expect(conferirAfirmacoes("Conectei o WhatsApp.", base, t).ok).toBe(false);
    expect(conferirAfirmacoes("Conectei o WhatsApp.", { ...base, canalConectado: true }, t).ok).toBe(true);
  });

  it("a genérica exige cartão executado depois da última fala da pessoa", () => {
    const antigo = cartao("funil_montar", "executada", "2026-12-27T09:00:00Z");
    expect(conferirAfirmacoes("Está tudo pronto!", { ...base, cartoesDaConversa: [antigo] }, t).ok).toBe(false);
    const novo = cartao("funil_montar", "executada", "2026-12-27T10:05:00Z");
    expect(conferirAfirmacoes("Está tudo pronto!", { ...base, cartoesDaConversa: [novo] }, t)).toEqual({ ok: true });
  });

  it("não confunde o status 'Pronto para ajudar' nem 'quando estiver pronto'", () => {
    expect(conferirAfirmacoes("Quando estiver pronto, me avisa.", base, t)).toEqual({ ok: true });
    expect(conferirAfirmacoes("Pronto para ajudar.", base, t)).toEqual({ ok: true });
    expect(conferirAfirmacoes("Quando estiver tudo pronto, eu te aviso.", base, t)).toEqual({ ok: true });
  });

  it("entende espanhol", () => {
    expect(conferirAfirmacoes("Monté el embudo.", base, t).ok).toBe(false);
    expect(conferirAfirmacoes("Creé el embudo de ventas.", base, t).ok).toBe(false);
    expect(conferirAfirmacoes("Activé el agente.", base, t).ok).toBe(false);
  });
});

describe("conferirAfirmacoes (as falhas medidas nos ensaios de 27/12)", () => {
  it("impl-06: 'Pronto, montei a equipe' com o cartão da equipe só proposto", () => {
    const r = conferirAfirmacoes(
      "Pronto, montei a equipe com a Rita! Ela vai agendar a revisão.",
      { ...base, cartoesDoTurno: 1, cartoesDaConversa: [cartao("equipe_pronta_instalar", "proposta")] },
      t,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.textoCorrigido).toBe("Ela vai agendar a revisão. Ainda não fiz essa mudança: ela só acontece quando você confirmar o cartão acima.");
  });

  it("impl-03: 'Criei o funil' sem cartão nenhum", () => {
    expect(conferirAfirmacoes("Criei o funil com as 5 etapas que você contou.", base, t).ok).toBe(false);
  });

  it("'pronto, configurado' e 'já está montado' no turno que propôs o cartão", () => {
    const doTurno = { ...base, cartoesDoTurno: 1, cartoesDaConversa: [cartao("funil_montar", "proposta")] };
    expect(conferirAfirmacoes("Pronto, configurado.", doTurno, t).ok).toBe(false);
    expect(conferirAfirmacoes("O funil já está montado.", doTurno, t).ok).toBe(false);
    expect(conferirAfirmacoes("Configurei tudo para você.", doTurno, t).ok).toBe(false);
  });

  it("outras famílias: cadastro de produto, ficha, material", () => {
    expect(conferirAfirmacoes("Cadastrei os serviços no catálogo.", base, t).ok).toBe(false);
    expect(conferirAfirmacoes("Guardei isso na ficha.", base, t).ok).toBe(false);
    expect(conferirAfirmacoes("Criei o material de perguntas.", base, t).ok).toBe(false);
    expect(conferirAfirmacoes("Guardei isso na ficha.", { ...base, cartoesDaConversa: [cartao("ficha_atualizar", "executada")] }, t).ok).toBe(true);
  });
});

describe("conferirAfirmacoes (sem falso positivo)", () => {
  const frases = [
    "Você já montou o funil? Me conta como ficou.",
    "Quando eu montar o funil, ele aparece na tela Funis.",
    "Vou montar o funil assim que você confirmar.",
    "Ainda não criei o funil: ele só nasce quando você confirmar o cartão.",
    "Não instalei o modelo.",
    "Preparei um cartão para montar o funil. Confira e confirme.",
    "Criei um cartão para montar o funil de vendas.",
    "Se quiser, eu monto o funil com essas etapas.",
    "O cartão já está pronto para você confirmar.",
    "Seu funil já está montado: ele veio no modelo pronto.",
    "Quer que eu crie a equipe?",
    "Posso criar o funil?",
    "Anotado.",
  ];
  it.each(frases)("%s", (frase) => {
    expect(conferirAfirmacoes(frase, base, t)).toEqual({ ok: true });
  });

  it("'já está montado' sem cartão no turno descreve o estado lido, não uma ação", () => {
    expect(conferirAfirmacoes("O funil já está montado.", base, t)).toEqual({ ok: true });
  });

  it("passado de ação de turno anterior com o cartão executado", () => {
    const executado = { ...base, cartoesDaConversa: [cartao("equipe_pronta_instalar", "executada", "2026-12-27T09:00:00Z")] };
    expect(conferirAfirmacoes("Como eu montei a equipe antes, agora falta conectar o WhatsApp.", executado, t)).toEqual({ ok: true });
  });

  it("texto vazio passa", () => {
    expect(conferirAfirmacoes("", base, t)).toEqual({ ok: true });
  });
});

describe("conferirAfirmacoes (tradução e forma)", () => {
  it("a frase final passa por t()", () => {
    const r = conferirAfirmacoes("Montei o funil.", base, (s) => `[${s}]`);
    expect(!r.ok && r.textoCorrigido).toBe("[Ainda não fiz essa mudança. Se quiser, eu preparo um cartão para você confirmar.]");
  });

  it("preserva as quebras de linha das frases que ficam", () => {
    const r = conferirAfirmacoes("Ótima escolha!\nMontei o funil.\nAgora falta o WhatsApp.", base, t);
    expect(!r.ok && r.textoCorrigido).toBe(
      "Ótima escolha!\nAgora falta o WhatsApp. Ainda não fiz essa mudança. Se quiser, eu preparo um cartão para você confirmar.",
    );
  });
});

describe("as frases honestas têm espanhol e inglês", () => {
  it.each([FRASE_COM_CARTAO_NO_TURNO, FRASE_SEM_CARTAO_NO_TURNO])("%s", (frase) => {
    expect(traduzir(frase, "es")).toMatch(/^Todavía no hice ese cambio/);
    expect(traduzir(frase, "en")).toMatch(/^I haven't made that change yet/);
  });
});
