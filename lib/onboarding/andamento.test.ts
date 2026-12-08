import { beforeEach, describe, expect, it, vi } from "vitest";

const auditados = vi.hoisted(() => [] as { action: string; metadata?: Record<string, unknown> }[]);
const conclusoes = vi.hoisted(() => [] as string[]);
vi.mock("@/lib/audit", () => ({ audit: async (e: { action: string; metadata?: Record<string, unknown> }) => void auditados.push(e) }));
vi.mock("@/lib/onboarding/concluir", () => ({
  marcarOnboardingConcluido: async (_a: unknown, _o: string, _u: string, origem: string) => {
    conclusoes.push(origem);
    return { ok: true, jaConcluido: false };
  },
}));
vi.mock("@/lib/assistente/implantacao", () => ({ lerImplantacao: async () => { throw new Error("não deveria ler"); } }));

import type { Implantacao } from "@/lib/assistente/implantacao";
import { registrarAndamento } from "./andamento";

function implantacao(feitos: string[], completa: boolean): Implantacao {
  const todos = ["agente", "canal", "agente_publicado", "contatos", "conhecimento", "equipe"] as const;
  return {
    passos: todos.map((passo) => ({ passo, situacao: feitos.includes(passo) ? "feito" : "pendente" })),
    completa,
    feitos: feitos.filter((p) => ["agente", "canal", "agente_publicado"].includes(p)).length,
    total: 3,
    equipePronta: null,
  };
}

function banco(jaRegistrados: string[] | "erro") {
  const cadeia: Record<string, unknown> = {};
  cadeia.select = () => cadeia;
  cadeia.eq = (coluna: string, valor: string) => {
    if (coluna === "action") {
      expect(valor).toBe("onboarding.passo_feito");
      return Promise.resolve(
        jaRegistrados === "erro"
          ? { data: null, error: { message: "falhou" } }
          : { data: jaRegistrados.map((passo) => ({ metadata: { passo } })), error: null },
      );
    }
    return cadeia;
  };
  return { from: (tabela: string) => (expect(tabela).toBe("api_audit_log"), cadeia) };
}

beforeEach(() => {
  auditados.splice(0);
  conclusoes.splice(0);
});

describe("registrarAndamento", () => {
  it("só o passo feito pela PRIMEIRA vez vira linha, com passo, opcional e origem", async () => {
    const r = await registrarAndamento(banco(["agente"]) as never, {
      orgId: "org",
      userId: "u1",
      origem: "tela",
      implantacao: implantacao(["agente", "canal", "contatos"], false),
    });
    expect(r?.novos).toEqual(["canal", "contatos"]);
    expect(auditados.map((a) => a.metadata)).toEqual([
      { passo: "canal", opcional: false, origem: "tela" },
      { passo: "contatos", opcional: true, origem: "tela" },
    ]);
    expect(conclusoes).toEqual([]);
  });

  it("obrigatórios fechados concluem o onboarding com a origem de quem chamou", async () => {
    await registrarAndamento(banco(["agente", "canal", "agente_publicado"]) as never, {
      orgId: "org",
      userId: "u1",
      origem: "vix",
      implantacao: implantacao(["agente", "canal", "agente_publicado"], true),
    });
    expect(auditados).toEqual([]);
    expect(conclusoes).toEqual(["vix"]);
  });

  it("auditoria ilegível não grava passo nenhum (evita duplicar), mas a conclusão segue", async () => {
    await registrarAndamento(banco("erro") as never, {
      orgId: "org",
      userId: "u1",
      origem: "tela",
      implantacao: implantacao(["agente", "canal", "agente_publicado"], true),
    });
    expect(auditados).toEqual([]);
    expect(conclusoes).toEqual(["tela"]);
  });

  it("nunca lança: falha de leitura da implantação devolve null", async () => {
    await expect(registrarAndamento(banco([]) as never, { orgId: "org", userId: "u1", origem: "tela" })).resolves.toBeNull();
  });
});
