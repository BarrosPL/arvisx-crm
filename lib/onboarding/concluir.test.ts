import { beforeEach, describe, expect, it, vi } from "vitest";

const auditados = vi.hoisted(() => [] as string[]);
vi.mock("@/lib/audit", () => ({ audit: async (e: { action: string }) => void auditados.push(e.action) }));

import { marcarOnboardingConcluido } from "./concluir";

function banco(virou: unknown[] | "erro") {
  const eventos: unknown[] = [];
  const db = {
    eventos,
    from: (tabela: string) => {
      if (tabela === "event_log") return { insert: async (l: unknown) => void eventos.push(l) };
      const cadeia: Record<string, unknown> = {};
      for (const m of ["update", "eq", "is"]) cadeia[m] = () => cadeia;
      cadeia.select = async () =>
        virou === "erro" ? { data: null, error: { message: "falhou" } } : { data: virou, error: null };
      return cadeia;
    },
  };
  return db;
}

beforeEach(() => auditados.splice(0));

describe("marcarOnboardingConcluido", () => {
  it("a virada de nulo para data emite o evento e audita, dizendo quem concluiu", async () => {
    const db = banco([{ id: "org" }]);
    const r = await marcarOnboardingConcluido(db as never, "org", "u1", "vix");
    expect(r).toEqual({ ok: true, jaConcluido: false });
    expect(db.eventos).toHaveLength(1);
    expect(db.eventos[0]).toMatchObject({ event_type: "tenant.onboarded", payload: { completed_by: "u1", origem: "vix" } });
    expect(auditados).toEqual(["onboarding.completed", "tenant.onboarded"]);
  });

  it("já concluída: nada muda, nenhum evento nem auditoria repetidos", async () => {
    const db = banco([]);
    const r = await marcarOnboardingConcluido(db as never, "org", "u1", "vix");
    expect(r).toEqual({ ok: true, jaConcluido: true });
    expect(db.eventos).toHaveLength(0);
    expect(auditados).toEqual([]);
  });

  it("erro do banco volta como erro, sem evento", async () => {
    const db = banco("erro");
    const r = await marcarOnboardingConcluido(db as never, "org", "u1", "wizard");
    expect(r).toEqual({ ok: false, erro: "falhou" });
    expect(db.eventos).toHaveLength(0);
  });
});
