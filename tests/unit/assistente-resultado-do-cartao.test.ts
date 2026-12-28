/**
 * O desfecho de um cartão, dito com o que a ação DEVOLVEU (nunca com o que foi pedido),
 * o histórico sem papéis repetidos e a regra do prompt sobre o estado dos cartões.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { descreverCartoes, situacaoDoCartao, type CartaoLido } from "@/lib/assistente/estado-dos-cartoes";
import { paraMensagensDoModelo } from "@/lib/assistente/historico";
import { montarPrompt, REGRA_DOS_CARTOES } from "@/lib/assistente/prompt";
import { frasesDoResultado } from "@/lib/assistente/resultado-do-cartao";

const igual = (s: string) => s;

describe("frasesDoResultado", () => {
  it("agente que respondeu: leva a fala e a conferência", () => {
    const f = frasesDoResultado(
      "agente_testar",
      { testado: true, situacao: "respondeu", resposta_do_agente: "Oi! Sou a Sofia.", conferencia_de_texto: "passou" },
      igual,
    );
    expect(f).toContain("Oi! Sou a Sofia.");
    expect(f).toContain("A conferência de texto passou.");
  });

  it("teste que não rodou diz que não rodou e leva o aviso, sem afirmar resposta", () => {
    const f = frasesDoResultado("agente_testar", { testado: false, aviso: "Confira modelo e credencial." }, igual);
    expect(f).toContain("O teste não rodou.");
    expect(f).toContain("Confira modelo e credencial.");
    expect(f).not.toContain("respondeu");
  });

  it("agente que rodou sem resposta utilizável não é dado como resposta", () => {
    const f = frasesDoResultado("agente_testar", { testado: true, situacao: "sem_resposta_utilizavel" }, igual);
    expect(f).toContain("não deu uma resposta");
  });

  it("material: conta as perguntas no singular e no plural", () => {
    expect(frasesDoResultado("conhecimento_criar_perguntas", { criado: true, perguntas: 1 }, igual)).toBe(
      "O material foi criado com 1 pergunta e resposta.",
    );
    expect(frasesDoResultado("conhecimento_criar_perguntas", { criado: true, perguntas: 3 }, igual)).toBe(
      "O material foi criado com 3 perguntas e respostas.",
    );
  });

  it("material: o destino diz o que falta para chegar a quem atende", () => {
    const equipe = frasesDoResultado("conhecimento_criar_perguntas", { criado: true, perguntas: 2, destino: "equipe" }, igual);
    expect(equipe).toContain("quando você atualizar a equipe");
    const agentes = frasesDoResultado("conhecimento_criar_perguntas", { criado: true, perguntas: 2, destino: "agentes" }, igual);
    expect(agentes).toContain("depois que você publicar");
    // Sem chave de busca nada é dito sobre "busca não ativa": a leitura direta não precisa dela.
    expect(frasesDoResultado("conhecimento_criar_perguntas", { criado: true, perguntas: 2, destino: "nenhum" }, igual)).toBe(
      "O material foi criado com 2 perguntas e respostas.",
    );
  });

  it("equipe atualizada, material arquivado e modo trocado têm frase própria; recusa leva o aviso", () => {
    expect(frasesDoResultado("equipe_atualizar", { atualizada: true }, igual)).toContain("foi atualizada");
    expect(frasesDoResultado("equipe_atualizar", { atualizada: false, aviso: "Há agente editado à mão." }, igual)).toBe(
      "A Equipe pronta não foi atualizada. Há agente editado à mão.",
    );
    expect(frasesDoResultado("conhecimento_desativar", { desativado: true }, igual)).toContain("arquivado");
    expect(frasesDoResultado("conhecimento_modo", { alterado: true }, igual)).toContain("próxima mensagem");
  });

  it("etapa criada; sem resultado legível, só 'Feito.' (o que não se sabe não se afirma)", () => {
    expect(frasesDoResultado("etapa_criar", { criada: true, etapas_no_funil: 11 }, igual)).toBe("A etapa foi criada no funil.");
    expect(frasesDoResultado("etapa_criar", null, igual)).toBe("Feito.");
    expect(frasesDoResultado("capacidade_nova_sem_frase", { qualquer: 1 }, igual)).toBe("Feito.");
  });
});

describe("o estado dos cartões para o modelo", () => {
  const base: CartaoLido = {
    id: "c1",
    capacidade: "agente_testar",
    estado: "proposta",
    resumo: "Testar o agente",
    resultado: null,
    expira_em: new Date(Date.now() + 60_000).toISOString(),
    created_at: new Date().toISOString(),
  };
  const agora = new Date();

  it("cada estado diz com todas as letras se algo foi feito", () => {
    expect(situacaoDoCartao(base, agora)).toContain("NADA foi feito");
    expect(situacaoDoCartao({ ...base, estado: "proposta", expira_em: new Date(Date.now() - 1000).toISOString() }, agora)).toContain("expirada");
    expect(situacaoDoCartao({ ...base, estado: "confirmada" }, agora)).toContain("em andamento");
    expect(situacaoDoCartao({ ...base, estado: "executada" }, agora)).toContain("a ação aconteceu");
    expect(situacaoDoCartao({ ...base, estado: "falhou" }, agora)).toContain("não foi concluída");
    expect(situacaoDoCartao({ ...base, estado: "cancelada" }, agora)).toContain("NADA foi feito");
    expect(situacaoDoCartao({ ...base, estado: "inventado" }, agora)).toContain("não afirme");
  });

  it("sem cartão, o prompt não ganha bloco; resultado só aparece quando executada", () => {
    expect(descreverCartoes([])).toBeNull();
    const bloco = descreverCartoes([{ ...base, resultado: { criada: true } }, { ...base, id: "c2", estado: "executada", capacidade: "etapa_criar", resultado: { criada: true } }], agora)!;
    expect(bloco).toContain("A etapa foi criada no funil.");
    expect(bloco.match(/o_que_aconteceu/g)).toHaveLength(1);
  });

  it("a regra e o bloco entram no prompt só quando há cartão", () => {
    const dados = { papel: "admin" as const, idioma: "pt-BR" as const, nomeDoUsuario: null, telaAtual: null, podePropor: true };
    expect(montarPrompt(dados)).not.toContain(REGRA_DOS_CARTOES);
    const com = montarPrompt({ ...dados, cartoes: descreverCartoes([{ ...base, estado: "executada" }], agora) });
    expect(com).toContain(REGRA_DOS_CARTOES);
    expect(com).toContain("AVISO DE CARTÃO CONCLUÍDO");
    expect(com).toContain("cartoes_da_conversa");
  });
});

describe("paraMensagensDoModelo", () => {
  it("falas seguidas do mesmo autor viram uma só (a resposta ao cartão não tem fala da pessoa antes)", () => {
    const m = paraMensagensDoModelo([
      { autor: "usuario", corpo: "teste o agente" },
      { autor: "assistente", corpo: "Deixei um cartão." },
      { autor: "assistente", corpo: "O agente respondeu." },
      { autor: "usuario", corpo: "ótimo" },
    ]);
    expect(m.map((x) => x.role)).toEqual(["user", "assistant", "user"]);
    expect(m[1]!.content).toBe("Deixei um cartão.\n\nO agente respondeu.");
  });
});

describe("o painel (leitura do código)", () => {
  const painel = readFileSync("components/assistente/PainelDoVix.tsx", "utf8");

  it("o cartão mostra o desfecho que o servidor devolveu e o andamento enquanto roda", () => {
    expect(painel).toContain("corpo?.data?.frase");
    expect(painel).toContain('estado: "executando"');
    expect(painel).toContain("Executando… isso pode levar até 30 segundos");
    expect(painel).toContain("cartao.frase ?? t(\"Feito.\")");
  });

  it("depois da confirmação o painel pede o comentário do Vix pelo id do cartão", () => {
    expect(painel).toContain("acao_id: acaoId");
    expect(painel).toContain('aoExecutar(cartao.id)');
  });

  it("sem resposta do servidor, o cartão não afirma que nada foi alterado", () => {
    expect(painel).toContain("Perdi a resposta desta ação");
  });
});
