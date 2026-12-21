/**
 * Perguntas reais de cliente, com as palavras dele, e a lição que precisa
 * aparecer entre as 4 que o Vix lê (`MAXIMO_DE_LICOES`). Se um sinônimo novo
 * ou uma lição nova empurrar a certa para fora, este teste avisa.
 */
import { describe, expect, it } from "vitest";

import { buscarNaAjuda, indiceDoTreinamento, pistaDaAjuda } from "./ajuda-da-pergunta";

const TOPO = 4;

/** As primeiras lições distintas ("modulo/licao"), na ordem em que o Vix as leria. */
function primeiras(pergunta: string, telaAtual: string | null = null): string[] {
  const vistas: string[] = [];
  for (const r of buscarNaAjuda(indiceDoTreinamento(), pergunta, 16, { telaAtual })) {
    if (!r.ids) continue;
    const chave = `${r.ids.modulo}/${r.ids.licao}`;
    if (!vistas.includes(chave)) vistas.push(chave);
    if (vistas.length === TOPO) break;
  }
  return vistas;
}

describe("a ajuda do Vix acha a lição com as palavras do cliente", () => {
  it.each([
    ["como mudo minha consulta de presencial para online", /^tipos-de-agendamento\//],
    ["não consigo criar consulta com o mesmo nome", /^tipos-de-agendamento\/criar-um-tipo$/],
    ["atendimento por videochamada", /^tipos-de-agendamento\//],
    ["como faço um orçamento para o cliente", /^propostas-do-crm\//],
    ["proposta unificada", /^propostas(-do-crm)?\//],
    ["como mudo o nome do lead", /^contatos\/editar-e-excluir$/],
    ["mensagem pronta", /^respostas-rapidas\//],
    ["onde ficam as mensagens prontas", /^respostas-rapidas\//],
    ["como faço disparo em massa no zap", /^campanhas\//],
    ["adicionar funcionário", /^equipe\/convidar-pessoas$/],
    ["mudar coluna do card", /^(etapas-do-funil|funis)\//],
    ["o robô não responde", /^agentes\//],
    ["meu zap caiu", /^conexoes\//],
  ])("%s", (pergunta, esperada) => {
    const achadas = primeiras(pergunta);
    expect(achadas.some((l) => esperada.test(l)), `${pergunta} → ${achadas.join(" | ")}`).toBe(true);
  });

  it("não explode: pergunta específica não traz lição de outro assunto no topo", () => {
    expect(primeiras("consulta online").every((l) => l.startsWith("tipos-de-agendamento/"))).toBe(true);
    expect(primeiras("mensagem pronta").slice(0, 2).every((l) => l.startsWith("respostas-rapidas/"))).toBe(true);
  });

  it("pergunta sem nada a ver com o produto não acha nada", () => {
    expect(primeiras("zzqqxxyy inexistente")).toEqual([]);
  });

  it("a tela atual desempata a favor da tela em que a pessoa está", () => {
    expect(primeiras("lembrete", "/app/settings/tenant/agenda")[0]).toMatch(/^tipos-de-agendamento\//);
    expect(primeiras("lembrete", "/app/settings/notifications")[0]).toMatch(/^notificacoes\//);
  });
});

describe("a pista da ajuda no prompt do turno", () => {
  it("dúvida de uso: devolve até 3 lições pelo título, sem endereço", () => {
    const pista = pistaDaAjuda("como mudo minha consulta de presencial para online?", null);
    expect(pista.length).toBeGreaterThan(0);
    expect(pista.length).toBeLessThanOrEqual(3);
    expect(pista.some((t) => t.startsWith("Tipos de agendamento › "))).toBe(true);
    expect(pista.join(" ")).not.toMatch(/\/app\//);
  });

  it("mensagem que não é dúvida de uso, curta demais ou longa demais: sem pista", () => {
    expect(pistaDaAjuda("quantos negócios parados eu tenho?", null)).toEqual([]);
    expect(pistaDaAjuda("oi", null)).toEqual([]);
    expect(pistaDaAjuda(`como ${"a".repeat(300)}`, null)).toEqual([]);
  });
});
