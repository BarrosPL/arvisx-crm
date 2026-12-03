import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

const caidas = vi.fn();
vi.mock("@/lib/channels/health", () => ({ listarConexoesCaidas: (...a: unknown[]) => caidas(...a) }));

import { lerAvisos } from "./avisos";

const ORG = "00000000-0000-4000-8000-0000000000aa";

function banco(linhas: { rule_id: string; status: string; created_at: string }[] | null, erro = false) {
  const filtros: [string, unknown][] = [];
  const consulta: Record<string, unknown> = {};
  for (const m of ["select", "order", "limit"]) consulta[m] = () => consulta;
  consulta.eq = (c: string, v: unknown) => (filtros.push([c, v]), consulta);
  consulta.gte = (c: string, v: unknown) => (filtros.push([c, v]), consulta);
  consulta.then = (ok: (r: unknown) => unknown) => Promise.resolve({ data: linhas, error: erro ? { message: "x" } : null }).then(ok);
  const db = { from: vi.fn(() => consulta) } as unknown as SupabaseClient;
  return { db, filtros };
}

describe("lerAvisos", () => {
  it("conta canais fora do ar e só regras cuja ÚLTIMA execução falhou", async () => {
    caidas.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    const { db, filtros } = banco([
      { rule_id: "r1", status: "failed", created_at: "2026-12-03T10:00:00Z" }, // última de r1: falhou
      { rule_id: "r2", status: "success", created_at: "2026-12-03T09:00:00Z" }, // última de r2: ok
      { rule_id: "r2", status: "failed", created_at: "2026-12-03T08:00:00Z" }, // antiga: não conta
      { rule_id: "r3", status: "partial", created_at: "2026-12-03T07:00:00Z" },
    ]);
    const r = await lerAvisos(db, ORG, new Date("2026-12-03T12:00:00Z"));
    expect(r).toEqual({ canais_fora: 2, regras_com_falha: 1 });
    expect(filtros).toContainEqual(["organization_id", ORG]);
    expect(filtros).toContainEqual(["created_at", "2026-12-02T12:00:00.000Z"]);
    expect(caidas).toHaveBeenCalledWith(db, ORG);
  });

  it("leitura que falha some com o aviso em vez de inventar um", async () => {
    caidas.mockRejectedValue(new Error("fora"));
    const { db } = banco(null, true);
    expect(await lerAvisos(db, ORG)).toEqual({ canais_fora: 0, regras_com_falha: 0 });
  });
});
