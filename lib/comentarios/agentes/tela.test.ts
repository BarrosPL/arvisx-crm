import { describe, expect, it } from "vitest";

import {
  ABAS_DO_AGENTE_DE_COMENTARIOS,
  agentePrincipalDaConexao,
  ehAbaDoAgenteDeComentarios,
  enderecoDaAba,
  linhasDaLista,
  taxaDeAprovacao,
} from "./tela";

describe("abas do agente de comentários — uma sub-tela por endereço", () => {
  it("as sete abas da seção 9.1, cada uma com endereço próprio", () => {
    expect(ABAS_DO_AGENTE_DE_COMENTARIOS.map((a) => a.id)).toEqual([
      "instrucoes",
      "conhecimento",
      "redes",
      "acoes",
      "autonomia",
      "limites",
      "testar",
    ]);
    expect(enderecoDaAba("abc", "redes")).toBe("/app/ai/agents/abc/comentarios/redes");
    expect(ehAbaDoAgenteDeComentarios("testar")).toBe(true);
    expect(ehAbaDoAgenteDeComentarios("publicar")).toBe(false);
  });
});

describe("taxa de aprovação sem edição (P6, sem trava)", () => {
  it("conta só o que o agente sugeriu e alguém revisou", () => {
    const taxa = taxaDeAprovacao([
      { estado: "aprovada", decidida_por: "agente", aprovada_por_user_id: "u" },
      { estado: "executada", decidida_por: "agente", aprovada_por_user_id: "u" },
      { estado: "editada", decidida_por: "agente", aprovada_por_user_id: "u" },
      { estado: "descartada", decidida_por: "agente", aprovada_por_user_id: null },
      // fora da conta: ninguém revisou, ou foi pessoa quem decidiu
      { estado: "aguardando", decidida_por: "agente", aprovada_por_user_id: null },
      { estado: "executada", decidida_por: "agente", aprovada_por_user_id: null },
      { estado: "vencida", decidida_por: "agente", aprovada_por_user_id: null },
      { estado: "aprovada", decidida_por: "pessoa", aprovada_por_user_id: "u" },
    ]);
    expect(taxa).toEqual({ revisadas: 4, semEdicao: 2, comEdicao: 1, descartadas: 1, percentual: 50 });
  });

  it("sem nenhuma revisada não inventa percentual", () => {
    expect(taxaDeAprovacao([]).percentual).toBeNull();
  });
});

describe("o agente que o cartão da conexão mostra (seção 9.3)", () => {
  const base = { autonomia: "sugerir" as const, no_ar: true };
  it("prefere o da regra padrão e conta os outros", () => {
    const r = agentePrincipalDaConexao([
      { ...base, agent_id: "a", nome: "Promo", padrao: false, prioridade: 1 },
      { ...base, agent_id: "b", nome: "Geral", padrao: true, prioridade: 100 },
    ]);
    expect(r?.principal.agent_id).toBe("b");
    expect(r?.outros).toBe(1);
  });
  it("sem padrão, o de prioridade menor (1 vem antes)", () => {
    const r = agentePrincipalDaConexao([
      { ...base, agent_id: "a", nome: "A", padrao: false, prioridade: 50 },
      { ...base, agent_id: "b", nome: "B", padrao: false, prioridade: 5 },
    ]);
    expect(r?.principal.agent_id).toBe("b");
  });
  it("conexão sem regra: nenhum", () => {
    expect(agentePrincipalDaConexao([])).toBeNull();
  });
});

describe("listas dos filtros", () => {
  it("um por linha ou por vírgula, sem vazio e sem repetido", () => {
    expect(linhasDaLista(" preço \n\nvalor, preço\r\nfrete ")).toEqual(["preço", "valor", "frete"]);
  });
});
