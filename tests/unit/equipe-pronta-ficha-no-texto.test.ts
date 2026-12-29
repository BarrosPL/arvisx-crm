/**
 * A FICHA DO NEGÓCIO NO TEXTO DOS AGENTES (PR-B do "Vix implantador", 27/12/2026).
 *
 * Decisão D2 do dono: a ficha chega aos agentes da Equipe pronta por VERSÃO NOVA
 * (o renderizador ganha a seção "O que o dono definiu"), nunca lida a cada turno.
 * Aqui se prova a parte pura:
 *
 *   - ⭐ UNIVERSALIDADE: sem ficha (ausente, nula ou toda em branco), o texto é
 *     o de hoje, BYTE A BYTE — nenhuma instalação existente vira "desatualizada";
 *   - com ficha, a seção entra no bloco "## Esta empresa" (o papel não muda), com
 *     teto de 4.000 caracteres;
 *   - a ficha entra no hash: mudar a ficha deixa o agente "desatualizado" (e não
 *     "editado à mão"), e reaplicar é seguro.
 */
import { describe, expect, it } from "vitest";

import { versionCreateSchema } from "@/lib/ai/agents/validation";
import { PAPEIS, papelPorId } from "@/lib/ai/equipe-pronta";
import {
  TITULO_DE_ESTA_EMPRESA,
  TITULO_DO_QUE_O_DONO_DEFINIU,
  TETO_DA_FICHA_NO_TEXTO,
  blocoEstaEmpresa,
  hashDosCampos,
  renderizarAgente,
  situacaoDoAgente,
} from "@/lib/ai/equipe-pronta/renderizar";
import type { ContextoDaInstalacao } from "@/lib/ai/equipe-pronta/tipos";
import { fichaVazia } from "@/lib/assistente/ficha";
import { perfilSchema } from "@/lib/schemas/equipe-pronta";

const PERFIL = perfilSchema.parse({
  negocio: { nome: "Bella Pele", o_que_faz: "Clínica de estética em Lisboa.", cidade: "Lisboa", tipo_de_negocio: "estetica" },
  atendente: { nome: "Sofia", tom: "caloroso", como_chamar: "cliente" },
  primeiro_passo: { tipo: "agendar" },
  humano: { situacoes: ["Reclamação", "Pedido de reembolso"] },
});

const CTX: ContextoDaInstalacao = {
  agenda: { id: "11111111-1111-4111-8111-111111111111", slug: "avaliacao", nome: "Avaliação" },
  funil: null,
  knowledgeSourceIds: ["55555555-5555-4555-8555-555555555555"],
  reguaDeFollowupId: null,
};

const FICHA = {
  ...fichaVazia(),
  servicos: "Limpeza de pele, peeling, botox e preenchimento. Avaliação grátis.",
  horarios: "Terça a sábado, das 10h às 19h.",
  nao_pode_prometer: "Nunca prometer resultado. Botox só depois da avaliação.",
  equipe: "Marta e Joana.",
};

describe("⭐ universalidade: sem ficha, o texto é o de hoje, byte a byte", () => {
  it("ficha ausente, nula ou toda em branco dão o MESMO texto e o MESMO hash de antes", () => {
    for (const papel of PAPEIS) {
      const hoje = renderizarAgente(papel, PERFIL, CTX);
      for (const ficha of [undefined, null, fichaVazia(), { ...fichaVazia(), horarios: "   \n  " }]) {
        const com = renderizarAgente(papel, PERFIL, { ...CTX, fichaDoDono: ficha });
        expect(com.system_prompt).toBe(hoje.system_prompt);
        expect(hashDosCampos(com)).toBe(hashDosCampos(hoje));
      }
    }
  });

  it("sem ficha, a seção não aparece", () => {
    expect(blocoEstaEmpresa(PERFIL, CTX)).not.toContain(TITULO_DO_QUE_O_DONO_DEFINIU);
  });
});

describe("com ficha: a seção 'O que o dono definiu' entra no bloco da empresa", () => {
  it("leva cada campo preenchido com o rótulo, e não leva os vazios", () => {
    const bloco = blocoEstaEmpresa(PERFIL, { ...CTX, fichaDoDono: FICHA });
    expect(bloco).toContain(TITULO_DO_QUE_O_DONO_DEFINIU);
    expect(bloco).toContain("Serviços ou produtos principais: Limpeza de pele, peeling, botox e preenchimento. Avaliação grátis.");
    expect(bloco).toContain("Horários de atendimento: Terça a sábado, das 10h às 19h.");
    expect(bloco).toContain("O que nunca pode prometer: Nunca prometer resultado. Botox só depois da avaliação.");
    expect(bloco).toContain("Quem da equipe atende o quê: Marta e Joana.");
    expect(bloco).not.toContain("Preços:");
    expect(bloco).not.toContain("Observações:");
  });

  it("o papel e as regras comuns não mudam: só o bloco 'Esta empresa' cresce", () => {
    for (const papel of PAPEIS) {
      const hoje = renderizarAgente(papel, PERFIL, CTX).system_prompt;
      const com = renderizarAgente(papel, PERFIL, { ...CTX, fichaDoDono: FICHA }).system_prompt;
      const corte = (t: string) => t.slice(0, t.indexOf(TITULO_DE_ESTA_EMPRESA));
      expect(corte(com)).toBe(corte(hoje));
      expect(com).toContain(TITULO_DO_QUE_O_DONO_DEFINIU);
    }
  });

  it("diz que catálogo e agenda valem mais, e que o que falta não se inventa", () => {
    const bloco = blocoEstaEmpresa(PERFIL, { ...CTX, fichaDoDono: FICHA });
    const secao = bloco.slice(bloco.indexOf(TITULO_DO_QUE_O_DONO_DEFINIU));
    expect(secao).toMatch(/catálogo e a agenda/);
    expect(secao).toMatch(/não invente/);
    // E deixa de dizer que nada disso está no texto.
    expect(bloco).not.toContain("NÃO estão neste texto");
  });

  it("'quando chamar uma pessoa' que já está na lista da equipe não se repete", () => {
    const igual = { ...fichaVazia(), quando_chamar_humano: "Reclamação\nPedido de reembolso" };
    expect(blocoEstaEmpresa(PERFIL, { ...CTX, fichaDoDono: igual })).not.toContain(TITULO_DO_QUE_O_DONO_DEFINIU);
    const outra = { ...fichaVazia(), quando_chamar_humano: "Reclamação\nContraindicação" };
    expect(blocoEstaEmpresa(PERFIL, { ...CTX, fichaDoDono: outra })).toContain("Quando chamar uma pessoa:\nReclamação\nContraindicação");
  });

  it(`teto de ${TETO_DA_FICHA_NO_TEXTO} caracteres: o resto fica de fora, com aviso`, () => {
    const enorme = Object.fromEntries(Object.keys(fichaVazia()).filter((c) => c !== "atualizada_em").map((c) => [c, "x".repeat(1500)]));
    const bloco = blocoEstaEmpresa(PERFIL, { ...CTX, fichaDoDono: enorme });
    const resto = bloco.slice(bloco.indexOf(TITULO_DO_QUE_O_DONO_DEFINIU));
    // Só a seção da ficha: a do ramo (pacote de nicho) vem logo depois, com título próprio.
    const fim = resto.indexOf("\n### ", TITULO_DO_QUE_O_DONO_DEFINIU.length);
    const secao = fim === -1 ? resto : resto.slice(0, fim);
    expect(secao).toMatch(/O restante da ficha não coube aqui/);
    expect(secao.length).toBeLessThan(TETO_DA_FICHA_NO_TEXTO + 800);
    // A versão continua válida, no pior caso (ficha cheia e base cheia), em todo papel.
    const comBase = perfilSchema.parse({ ...PERFIL, faq: { texto: "y".repeat(20000) }, regras: { ...PERFIL.regras, formas_de_pagamento: "z".repeat(1000) } });
    for (const papel of PAPEIS) {
      const campos = renderizarAgente(papel, comBase, { ...CTX, fichaDoDono: enorme });
      const lido = versionCreateSchema.safeParse({ ...campos, provider: "openai", model: "m", credential_id: null, channel_session_id: null });
      expect(lido.success, `${papel.id}: ${campos.system_prompt.length}`).toBe(true);
    }
  });

  it("é puro: a mesma ficha dá o mesmo texto", () => {
    const a = renderizarAgente(papelPorId("sdr")!, PERFIL, { ...CTX, fichaDoDono: FICHA });
    const b = renderizarAgente(papelPorId("sdr")!, PERFIL, { ...CTX, fichaDoDono: { ...FICHA } });
    expect(a).toEqual(b);
  });
});

describe("a ficha entra no hash: mudar a ficha deixa a equipe 'desatualizada'", () => {
  it("⭐ instalado sem ficha, a ficha muda: desatualizado (reaplicar é seguro), nunca editado à mão", () => {
    const papel = papelPorId("sdr")!;
    const instalado = hashDosCampos(renderizarAgente(papel, PERFIL, CTX));
    const gerado = hashDosCampos(renderizarAgente(papel, PERFIL, { ...CTX, fichaDoDono: FICHA }));
    expect(gerado).not.toBe(instalado);
    expect(situacaoDoAgente({ publicado: instalado, gerado, instalado })).toBe("desatualizado");
  });

  it("depois de atualizar, a versão nova contém a ficha e está em dia", () => {
    const papel = papelPorId("agendamento")!;
    const nova = renderizarAgente(papel, PERFIL, { ...CTX, fichaDoDono: FICHA });
    expect(nova.system_prompt).toContain("Terça a sábado, das 10h às 19h.");
    const h = hashDosCampos(nova);
    expect(situacaoDoAgente({ publicado: h, gerado: h, instalado: h })).toBe("em_dia");
  });
});
