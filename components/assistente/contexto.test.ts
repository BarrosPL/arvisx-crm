import { describe, expect, it } from "vitest";

import { atalhosDoPainel, deveAbrirSozinho, diaDeHoje, lerAberturas, modoDaAbertura, passoParaRetomar, proximoPasso, tituloDaTela } from "./contexto";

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

describe("conta recém-criada e retomada", () => {
  it("quem ainda não conversou começa do começo, mesmo com o formulário de boas-vindas já contado", () => {
    expect(modoDaAbertura({ completa: false, feitos: 1, total: 6 }, true)).toBe("comeco");
    expect(modoDaAbertura({ completa: false, feitos: 1, total: 6 }, false)).toBe("retomada");
    expect(modoDaAbertura({ completa: true, feitos: 6, total: 6 }, true)).toBe("comum");
  });

  it("a retomada puxa a equipe de atendimento antes de conectar o canal", () => {
    expect(passoParaRetomar({ completa: false, feitos: 1, total: 6, passos: passos("feito") })).toBe("agente");
    expect(passoParaRetomar({ completa: false, feitos: 0, total: 6, passos: passos("pendente", "pendente") })).toBe("agente");
    expect(passoParaRetomar({ completa: false, feitos: 2, total: 6, passos: passos("pendente", "feito") })).toBe("canal");
    expect(passoParaRetomar(null)).toBeNull();
  });
});

describe("abertura automática: no máximo 3 dias, só até a equipe existir", () => {
  const faltando = { completa: false, feitos: 1, total: 6, passos: passos("feito", "pendente") };
  it("lê o formato novo, o antigo e lixo", () => {
    expect(lerAberturas(null)).toEqual({ dias: [] });
    expect(lerAberturas("1")).toEqual({ dias: ["antes"] });
    expect(lerAberturas('{"dias":["2026-12-01"]}')).toEqual({ dias: ["2026-12-01"] });
    expect(lerAberturas("{quebrado")).toEqual({ dias: [] });
    expect(lerAberturas('{"dias":"x"}')).toEqual({ dias: [] });
  });
  it("abre no primeiro dia, não repete no mesmo dia, volta no dia seguinte e para no terceiro", () => {
    expect(deveAbrirSozinho(faltando, { dias: [] }, "2026-12-04")).toBe(true);
    expect(deveAbrirSozinho(faltando, { dias: ["2026-12-04"] }, "2026-12-04")).toBe(false);
    expect(deveAbrirSozinho(faltando, { dias: ["2026-12-04"] }, "2026-12-05")).toBe(true);
    expect(deveAbrirSozinho(faltando, { dias: ["2026-12-04", "2026-12-05"] }, "2026-12-06")).toBe(true);
    expect(deveAbrirSozinho(faltando, { dias: ["2026-12-04", "2026-12-05", "2026-12-06"] }, "2026-12-07")).toBe(false);
    expect(deveAbrirSozinho(faltando, lerAberturas("1"), "2026-12-04")).toBe(true);
  });
  it("fica quieto com equipe criada, conta pronta ou sem permissão de administrador", () => {
    expect(deveAbrirSozinho({ ...faltando, passos: passos("feito", "feito") }, { dias: [] }, "2026-12-04")).toBe(false);
    expect(deveAbrirSozinho({ completa: true, feitos: 6, total: 6 }, { dias: [] }, "2026-12-04")).toBe(false);
    expect(deveAbrirSozinho(null, { dias: [] }, "2026-12-04")).toBe(false);
  });
  it("o dia é o do aparelho, AAAA-MM-DD", () => {
    expect(diaDeHoje(new Date(2026, 11, 4, 23, 59))).toBe("2026-12-04");
    expect(diaDeHoje(new Date(2026, 0, 9))).toBe("2026-01-09");
  });
});
