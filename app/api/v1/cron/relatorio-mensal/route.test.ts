import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  autorizado: true,
  orgs: [] as Array<Record<string, unknown>>,
  existentes: [] as Array<{ organization_id: string; mes: string }>,
  config: { ligado: true, emails_extras: [], whatsapp_ligado: false },
  gravou: true,
  montar: vi.fn(),
  gravar: vi.fn(),
  enviar: vi.fn(),
  audit: vi.fn(),
}));
vi.mock("@/lib/auth/cron-auth", () => ({ autorizaCron: () => h.autorizado }));
vi.mock("@/lib/audit", () => ({ audit: h.audit }));
vi.mock("@/lib/relatorio-mensal/configuracao", () => ({ lerConfiguracaoDoRelatorioMensal: async () => h.config }));
vi.mock("@/lib/relatorio-mensal/enviar", () => ({ enviarRelatorioMensal: h.enviar }));
vi.mock("@/lib/relatorio-mensal/gerar", () => ({
  TABELA_DOS_RELATORIOS_MENSAIS: "relatorios_mensais",
  montarRelatorioDoMes: h.montar,
  gravarRelatorioMensal: h.gravar,
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (tabela: string) => {
      const b: Record<string, unknown> = {};
      for (const m of ["select", "eq", "order", "in"]) b[m] = () => b;
      b.limit = async () => ({ data: h.orgs, error: null });
      b.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: tabela === "relatorios_mensais" ? h.existentes : [], error: null }).then(ok);
      return b;
    },
  }),
}));

import { GET } from "./route";

const ORG = "11111111-1111-4111-8111-111111111111";
const chamar = () => GET(new NextRequest("http://localhost/api/v1/cron/relatorio-mensal"));

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  // 04/01/2027 09:00 em São Paulo: 1º dia útil, depois das 8h.
  vi.setSystemTime(new Date("2027-01-04T12:00:00Z"));
  h.autorizado = true;
  h.orgs = [{ id: ORG, status: "active", timezone: "America/Sao_Paulo", locale: "pt-BR", currency: "BRL" }];
  h.existentes = [];
  h.config = { ligado: true, emails_extras: [], whatsapp_ligado: false };
  h.montar.mockResolvedValue({ mes: "2026-12" });
  h.gravar.mockImplementation(async () => (h.gravou ? { gravou: true, id: "r1" } : { gravou: false, id: null }));
  h.gravou = true;
  h.enviar.mockResolvedValue({ emails: 2, whatsapp: false, erro: null });
});

describe("cron do relatório mensal", () => {
  it("sem o segredo: 403", async () => {
    h.autorizado = false;
    expect((await chamar()).status).toBe(403);
  });

  it("⭐ 1º dia útil: gera dezembro, envia e audita uma vez", async () => {
    const body = await (await chamar()).json();
    expect(body.data.gerados).toBe(1);
    expect(h.montar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ orgId: ORG, mes: "2026-12", moeda: "BRL" }));
    expect(h.enviar).toHaveBeenCalledOnce();
    expect(h.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "relatorio_mensal.gerado", organizationId: ORG }));
  });

  it("já existe o relatório do mês: não gera nem audita", async () => {
    h.existentes = [{ organization_id: ORG, mes: "2026-12-01" }];
    await chamar();
    expect(h.montar).not.toHaveBeenCalled();
    expect(h.audit).not.toHaveBeenCalled();
  });

  it("outra rodada gravou antes: não envia (sem e-mail duplicado)", async () => {
    h.gravou = false;
    await chamar();
    expect(h.enviar).not.toHaveBeenCalled();
    expect(h.audit).not.toHaveBeenCalled();
  });

  it("desligado nas Configurações: não gera", async () => {
    h.config = { ligado: false, emails_extras: [], whatsapp_ligado: false };
    await chamar();
    expect(h.montar).not.toHaveBeenCalled();
  });
});
