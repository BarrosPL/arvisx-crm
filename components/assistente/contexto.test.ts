import { describe, expect, it } from "vitest";

import { atalhosDoPainel, modoDaAbertura, proximoPasso, tituloDaTela } from "./contexto";

const passos = (...s: ("feito" | "pendente" | "desconhecido")[]) =>
  (["canal", "agente", "agente_publicado", "conhecimento", "contatos", "equipe"] as const).map((passo, i) => ({
    passo,
    situacao: s[i] ?? "pendente",
  }));

describe("tituloDaTela", () => {
  it("devolve o nome do menu e escolhe a rota mais específica", () => {
    expect(tituloDaTela("/app/ai/agents")).toBe("Agentes");
    expect(tituloDaTela("/app/ai/agents/abc-123")).toBe("Agentes");
    expect(tituloDaTela("/app/contacts")).toBe("Contatos");
  });
  it("sem tela conhecida, não inventa", () => {
    expect(tituloDaTela(null)).toBeNull();
    expect(tituloDaTela("/login")).toBeNull();
    expect(tituloDaTela("/app/rota-que-nao-existe")).toBeNull();
  });
});

describe("modo da abertura", () => {
  it("conta nova, conta no meio do caminho, conta pronta ou sem leitura", () => {
    expect(modoDaAbertura({ completa: false, feitos: 0, total: 6 })).toBe("comeco");
    expect(modoDaAbertura({ completa: false, feitos: 2, total: 6 })).toBe("retomada");
    expect(modoDaAbertura({ completa: true, feitos: 6, total: 6 })).toBe("comum");
    expect(modoDaAbertura(null)).toBe("comum");
  });
});

describe("próximo passo", () => {
  it("é o primeiro pendente na ordem de montagem; desconhecido não conta como falta", () => {
    expect(proximoPasso({ completa: false, feitos: 2, total: 6, passos: passos("feito", "feito") })).toBe("agente_publicado");
    expect(proximoPasso({ completa: false, feitos: 1, total: 6, passos: passos("feito", "desconhecido") })).toBe("agente_publicado");
    expect(proximoPasso({ completa: true, feitos: 6, total: 6, passos: passos("feito", "feito", "feito", "feito", "feito", "feito") })).toBeNull();
    expect(proximoPasso(null)).toBeNull();
  });
});

describe("atalhos", () => {
  it("todo atalho tem frase ou ação, nunca os dois vazios", () => {
    for (const modo of ["comeco", "retomada", "comum"] as const) {
      for (const a of atalhosDoPainel(modo, "Agentes")) expect(Boolean(a.mensagem) || Boolean(a.acao)).toBe(true);
    }
  });
  it("a conta nova pode escolher explorar sozinha", () => {
    expect(atalhosDoPainel("comeco", null).some((a) => a.acao === "fechar")).toBe(true);
  });
  it("'Explicar esta tela' só aparece quando a tela é conhecida e deixa o lugar do nome dela", () => {
    expect(atalhosDoPainel("comum", null).some((a) => a.rotulo === "Explicar esta tela")).toBe(false);
    expect(atalhosDoPainel("comum", "Agentes").find((a) => a.rotulo === "Explicar esta tela")?.mensagem).toMatch(/\{tela\}/);
  });
});
