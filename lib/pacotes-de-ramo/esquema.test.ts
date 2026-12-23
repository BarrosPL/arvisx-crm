import { describe, expect, it } from "vitest";

import { PACOTES as NICHOS } from "@/lib/ai/equipe-pronta/nichos";

import { TERMOS_PROIBIDOS, pacoteSchema, semAcento, textosDeConfiguracao, validarPacote, type PacoteDeRamo } from "./esquema";
import { PACOTES_DE_RAMO, RAMOS, pacoteDoRamo, pacotesDisponiveis } from "./index";

const TODOS = RAMOS.map((id) => [id, PACOTES_DE_RAMO[id]] as const);

describe("os 4 modelos da 1ª leva passam pelo esquema", () => {
  it("guarda de vacuidade: são os 4 segmentos aprovados, na ordem do protótipo", () => {
    expect(TODOS.map(([, p]) => p.nome)).toEqual(["Imigração e vistos", "Clínica de estética", "Imobiliária", "Advocacia"]);
    expect(pacotesDisponiveis()).toHaveLength(4);
  });

  it.each(TODOS)("%s: forma (Zod) e conteúdo (D5, chaves, {{n}} com exemplo)", (_id, p) => {
    expect(pacoteSchema.safeParse(p).error?.issues ?? []).toEqual([]);
    expect(validarPacote(p)).toEqual([]);
  });

  it.each(TODOS)("%s: D5 — produtos vazios, campo com opções da empresa vem com `pede`, agendamento sem duração", (_id, p) => {
    expect(p.produtos).toEqual([]);
    for (const a of p.tiposDeAgendamento) expect(Object.keys(a).sort()).not.toContain("duracao");
    expect(p.campos.some((c) => c.pede)).toBe(true);
  });

  it.each(TODOS)("%s: a seção equipe É o pacote de nicho da Equipe pronta (uma fonte só)", (id, p) => {
    expect(NICHOS[id]).toBe(p.equipe);
  });

  it("advocacia é a versão 2, para Portugal, e substitui a v1", () => {
    const adv = PACOTES_DE_RAMO.advocacia;
    expect(adv.versao).toBe(2);
    expect(adv.equipe.versao).toBe(2);
    expect(adv.avisos.publico).toMatch(/Portugal/);
  });

  it("imigração não se liga ao Portal do Cliente", () => {
    expect(PACOTES_DE_RAMO.imigracao.avisos.semPortal).toBe(true);
  });
});

describe("a régua reprova o que escapa", () => {
  const base = PACOTES_DE_RAMO.imigracao;
  const com = (m: Partial<PacoteDeRamo>): PacoteDeRamo => ({ ...base, ...m });

  it("preço, promessa e citação de lei", () => {
    for (const termo of ["R$ 200", "aprovação garantida", "artigo 88"]) {
      const p = com({ resumo: `Texto com ${termo}` });
      expect(validarPacote(p).join("\n"), termo).toMatch(/termo proibido/);
    }
  });

  it("chave repetida e {{n}} sem exemplo", () => {
    const p = com({
      tags: [...base.tags, { chave: base.tags[0]!.chave, nome: "outra" }],
      modelosWhatsapp: [{ ...base.modelosWhatsapp[0]!, exemplos: ["só um"] }],
    });
    const erros = validarPacote(p).join("\n");
    expect(erros).toMatch(/chave repetida: tag:/);
    expect(erros).toMatch(/variáveis e 1 exemplos/);
  });

  it("[PREENCHER] fora das respostas rápidas e alerta em campo que não é data", () => {
    const p = com({
      resumo: "Atendemos [PREENCHER]",
      campos: [{ ...base.campos[0]!, chave: "x_y", tipo: "texto", pede: undefined, alerta: true }],
    });
    const erros = validarPacote(p).join("\n");
    expect(erros).toMatch(/\[PREENCHER\] fora/);
    expect(erros).toMatch(/só campo de data gera alerta/);
  });

  it("pacote inválido não aparece: pacoteDoRamo devolve null para id desconhecido", () => {
    expect(pacoteDoRamo("restaurante")).toBeNull();
    expect(pacoteDoRamo("imigracao")).toBe(PACOTES_DE_RAMO.imigracao);
  });

  it("controle da régua: o roteiro de teste (fala de cliente) fica fora, mas os textos de configuração entram", () => {
    const textos = textosDeConfiguracao(base).map(semAcento).join("\n");
    expect(textos).toContain(semAcento(base.respostasRapidas[0]!.texto));
    expect(textos).not.toContain(semAcento(base.roteiroDeTeste[2]!));
    expect(TERMOS_PROIBIDOS.length).toBeGreaterThan(10);
  });
});
