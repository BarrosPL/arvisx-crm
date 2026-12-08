import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/cache-curto", () => ({ invalidarOrg: () => undefined }));

import { gravarQuadroAprovado, mesmasEtapas } from "./aplicar-quadro";
import type { PropostaDeFunil } from "./proposta-de-funil";

const proposta = (nomes: string[]): PropostaDeFunil =>
  ({ nome: "Vendas", etapas: nomes.map((nome) => ({ nome, passo: null })) }) as PropostaDeFunil;

/** Banco falso: o funil padrão tem estas colunas; registra rpc e escritas no estado. */
function banco(colunas: string[]) {
  const chamadas = { rpc: 0, estado: [] as unknown[] };
  const tabela = (nome: string) => {
    const c: Record<string, unknown> = {};
    for (const m of ["select", "eq", "neq", "order"]) c[m] = () => c;
    c.maybeSingle = async () =>
      nome === "crm_pipelines"
        ? { data: { id: "p1", name: "Vendas" }, error: null }
        : { data: { onboarding_state: { welcome: { accepted_at: "x" } } }, error: null };
    c.then = (ok: (v: unknown) => unknown) =>
      Promise.resolve(nome === "crm_stages" ? { data: colunas.map((name, position) => ({ name, position })) } : { data: [] }).then(ok);
    c.update = (v: unknown) => (chamadas.estado.push(v), { eq: async () => ({ error: null }) });
    return c;
  };
  const admin = {
    chamadas,
    from: tabela,
    rpc: async () => {
      chamadas.rpc++;
      return { data: { ok: false, motivo: "funil_com_negocios", quantos: 3 }, error: null };
    },
  };
  return admin;
}

describe("mesmasEtapas", () => {
  it("ignora caixa e espaço, mas não a ordem nem a quantidade", () => {
    const atual = { pipelineId: "p1", nome: "Vendas", colunas: ["Novo", "Proposta", "Fechou"] };
    expect(mesmasEtapas(atual, proposta([" novo", "PROPOSTA ", "Fechou"]))).toBe(true);
    expect(mesmasEtapas(atual, proposta(["Proposta", "Novo", "Fechou"]))).toBe(false);
    expect(mesmasEtapas(atual, proposta(["Novo", "Proposta"]))).toBe(false);
  });
});

describe("gravarQuadroAprovado", () => {
  it("confirmar o funil de hoje só registra o passo, mesmo com clientes dentro (sem trocar etapas)", async () => {
    const admin = banco(["Novo", "Proposta", "Fechou", "Perdido"]);
    const r = await gravarQuadroAprovado(admin as never, {
      orgId: "org",
      proposta: proposta(["Novo", "Proposta", "Fechou", "Perdido"]),
      origem: "vix",
    });
    expect(r).toEqual({ ok: true, pipelineId: "p1", etapas: 4 });
    expect(admin.chamadas.rpc).toBe(0);
    expect(admin.chamadas.estado).toEqual([
      { onboarding_state: { welcome: { accepted_at: "x" }, funil: { pipeline_id: "p1", origem: "vix", etapas: 4 } } },
    ]);
  });

  it("etapas diferentes passam pela troca do banco, e a recusa não registra o passo", async () => {
    const admin = banco(["Carrinho abandonado", "Pago"]);
    const r = await gravarQuadroAprovado(admin as never, {
      orgId: "org",
      proposta: proposta(["Novo", "Avaliação", "Fechou", "Perdido"]),
      origem: "vix",
    });
    expect(admin.chamadas.rpc).toBe(1);
    expect(r).toMatchObject({ ok: false, motivo: "funil_com_negocios" });
    expect(admin.chamadas.estado).toEqual([]);
  });
});
