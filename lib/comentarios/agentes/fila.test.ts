/**
 * As regras puras da fila de aprovação (PR 5): prazo da privada, ações
 * permitidas na edição, ordem de execução, parada na primeira falha e o estado
 * final na régua da taxa de aprovação.
 */
import { describe, expect, it } from "vitest";

import { JANELA_DA_RESPOSTA_PRIVADA_MS } from "@/lib/comentarios/acoes";
import { TETO_DE_TRANSPORTE_DO_TEXTO } from "@/lib/comentarios/schemas";

import {
  PRAZO_DA_PRIVADA_MS,
  TETO_DO_TEXTO_DA_SUGESTAO,
  acoesPermitidas,
  aprovarSugestaoSchema,
  estadoDepoisDaExecucao,
  executarEmOrdem,
  ordenarAcoes,
  privadaVencida,
  problemaDaEscolha,
  sugestaoAberta,
  type InterruptoresDaFila,
} from "./fila";
import { taxaDeAprovacao } from "./tela";

const TUDO_LIGADO: InterruptoresDaFila = {
  responder_publico: true,
  chamar_no_privado: true,
  criar_lead: true,
  ocultar_ofensivo: true,
  passar_para_equipe: true,
};

describe("fila de aprovação — regras puras", () => {
  it("os números copiados da regra do servidor são os mesmos", () => {
    expect(PRAZO_DA_PRIVADA_MS).toBe(JANELA_DA_RESPOSTA_PRIVADA_MS);
    expect(TETO_DO_TEXTO_DA_SUGESTAO).toBe(TETO_DE_TRANSPORTE_DO_TEXTO);
  });

  it("a privada vence 7 dias depois do comentário", () => {
    const comentado = "2026-12-01T10:00:00.000Z";
    expect(privadaVencida(comentado, new Date("2026-12-08T09:59:59.000Z"))).toBe(false);
    expect(privadaVencida(comentado, new Date("2026-12-08T10:00:01.000Z"))).toBe(true);
  });

  it("só aguardando e vencida ainda se aprovam ou descartam", () => {
    expect(sugestaoAberta("aguardando")).toBe(true);
    expect(sugestaoAberta("vencida")).toBe(true);
    for (const e of ["aprovada", "editada", "descartada", "executada", "falhou", "invalidada"]) {
      expect(sugestaoAberta(e)).toBe(false);
    }
  });

  it("a edição só oferece as ações ligadas no agente, e tira a privada vencida", () => {
    const so = { ...TUDO_LIGADO, criar_lead: false, ocultar_ofensivo: false };
    expect(acoesPermitidas(so, false)).toEqual(["responder_publico", "chamar_no_privado", "passar_para_equipe", "sem_acao"]);
    expect(acoesPermitidas(so, true)).toEqual(["responder_publico", "passar_para_equipe", "sem_acao"]);
  });

  it("executa na ordem da seção 5.6, com a pública por último", () => {
    expect(ordenarAcoes(["responder_publico", "chamar_no_privado", "ocultar", "criar_lead", "passar_para_equipe"])).toEqual([
      "ocultar",
      "passar_para_equipe",
      "criar_lead",
      "chamar_no_privado",
      "responder_publico",
    ]);
    expect(ordenarAcoes(["sem_acao"])).toEqual([]);
  });

  it("recusa a escolha que o servidor não executaria", () => {
    const base = { texto_publico: "Oi!", texto_privado: "Te chamei", permitidas: acoesPermitidas(TUDO_LIGADO, false), vencida: false };
    expect(problemaDaEscolha({ ...base, acoes: [] })?.code).toBe("sem_acoes");
    expect(problemaDaEscolha({ ...base, acoes: ["sem_acao", "ocultar"] })?.code).toBe("sem_acao_com_outras");
    expect(problemaDaEscolha({ ...base, acoes: ["chamar_no_privado"], vencida: true })?.code).toBe("sugestao_vencida");
    expect(
      problemaDaEscolha({ ...base, acoes: ["criar_lead"], permitidas: acoesPermitidas({ ...TUDO_LIGADO, criar_lead: false }, false) })
        ?.code,
    ).toBe("acao_desligada");
    expect(problemaDaEscolha({ ...base, acoes: ["responder_publico"], texto_publico: "  " })?.code).toBe("texto_publico_vazio");
    expect(problemaDaEscolha({ ...base, acoes: ["chamar_no_privado"], texto_privado: null })?.code).toBe("texto_privado_vazio");
    expect(problemaDaEscolha({ ...base, acoes: ["responder_publico", "chamar_no_privado"] })).toBeNull();
  });

  it("para na primeira falha: a pública não sai se a privada falhou", async () => {
    const feitas: string[] = [];
    const r = await executarEmOrdem(
      ["ocultar", "chamar_no_privado", "responder_publico"],
      async (acao) => {
        feitas.push(acao);
        if (acao === "chamar_no_privado") throw Object.assign(new Error("prazo"), { code: "janela_de_7_dias" });
        return { simulada: true };
      },
      (e) => ({ code: (e as { code: string }).code, mensagem: (e as Error).message }),
    );
    expect(feitas).toEqual(["ocultar", "chamar_no_privado"]);
    expect(r).toEqual([
      { acao: "ocultar", ok: true, simulada: true },
      { acao: "chamar_no_privado", ok: false, code: "janela_de_7_dias", mensagem: "prazo" },
      { acao: "responder_publico", ok: false, pulada: true, code: "pulada" },
    ]);
  });

  it("o estado final conversa com a taxa de aprovação da tela do agente (P6)", () => {
    const ok = [{ acao: "responder_publico" as const, ok: true }];
    const falha = [{ acao: "responder_publico" as const, ok: false, code: "x" }];
    expect(estadoDepoisDaExecucao(false, ok)).toBe("executada");
    expect(estadoDepoisDaExecucao(true, ok)).toBe("editada");
    expect(estadoDepoisDaExecucao(false, falha)).toBe("falhou");
    expect(estadoDepoisDaExecucao(true, falha)).toBe("falhou");

    const taxa = taxaDeAprovacao([
      { estado: estadoDepoisDaExecucao(false, ok), decidida_por: "agente", aprovada_por_user_id: "u1" },
      { estado: estadoDepoisDaExecucao(true, ok), decidida_por: "agente", aprovada_por_user_id: "u1" },
      { estado: "descartada", decidida_por: "agente", aprovada_por_user_id: "u1" },
      { estado: estadoDepoisDaExecucao(false, falha), decidida_por: "agente", aprovada_por_user_id: "u1" },
    ]);
    expect(taxa).toMatchObject({ revisadas: 3, semEdicao: 1, comEdicao: 1, descartadas: 1 });
  });

  it("a entrada da aprovação é estrita", () => {
    expect(aprovarSugestaoSchema.safeParse({ revision: 1 }).success).toBe(true);
    expect(aprovarSugestaoSchema.safeParse({ revision: 0 }).success).toBe(false);
    expect(aprovarSugestaoSchema.safeParse({ revision: 1, estado: "executada" }).success).toBe(false);
    expect(aprovarSugestaoSchema.safeParse({ revision: 1, edicao: { acoes: ["publicar_tudo"] } }).success).toBe(false);
    expect(
      aprovarSugestaoSchema.safeParse({ revision: 1, edicao: { texto_publico: "x".repeat(TETO_DO_TEXTO_DA_SUGESTAO + 1) } }).success,
    ).toBe(false);
  });
});
