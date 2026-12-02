/**
 * O aceite dos Termos é do cadastro, e quem aceitou entra direto no CRM.
 *
 * O formulário de boas-vindas do wizard repetia o nome e o fuso do cadastro e
 * acrescentava uma única coisa: o aceite. Agora o aceite é um campo obrigatório
 * do `/signup`, gravado onde sempre esteve (`onboarding_state.welcome.accepted_at`).
 *
 * O que estas provas seguram:
 *  - sem a caixa marcada o cadastro é recusado pelo CONTRATO (não só pela tela);
 *  - o carimbo do aceite só vale se for uma data legível e não for do futuro;
 *  - as boas-vindas ficam gravadas onde sempre estiveram, e o onboarding NÃO é
 *    dado como concluído (a métrica do painel de administração segue valendo);
 *  - com o Vix ligado o guia de montagem não aparece (ele ficava por baixo do
 *    Vix, e eram dois roteiros); com o Vix desligado ou ilegível o guia continua;
 *  - qualquer erro devolve `false`: a pessoa cai no formulário antigo, nunca fica
 *    sem caminho.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  audit: vi.fn(async () => undefined),
  estadoDoVix: vi.fn(),
}));

vi.mock("@/lib/audit", () => ({ audit: h.audit }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/assistente/disponibilidade", () => ({ estadoDoVix: h.estadoDoVix }));

import { signupSchema } from "@/lib/auth/schemas";
import { aceiteValido, prepararEntradaDireta } from "@/lib/onboarding/entrada-direta";
import { guiaCedeAoVix } from "@/lib/onboarding/guia-cede-ao-vix";

const ORG = "11111111-1111-4111-8111-111111111111";
const USER = "22222222-2222-4222-8222-222222222222";
const ACEITE = "2026-12-01T18:00:00.000Z";

interface Escrita {
  tabela: string;
  valores: Record<string, unknown>;
  filtros: string[];
}

function adminFalso(opcoes: { erroEm?: "onboarding_state" | "onboarded_at"; semLinhas?: boolean } = {}) {
  const escritas: Escrita[] = [];
  const admin = {
    from(tabela: string) {
      return {
        update(valores: Record<string, unknown>) {
          const filtros: string[] = [];
          const cadeia = {
            eq(col: string, v: unknown) {
              filtros.push(`${col}=${String(v)}`);
              return cadeia;
            },
            is(col: string, v: unknown) {
              filtros.push(`${col} is ${String(v)}`);
              escritas.push({ tabela, valores, filtros });
              const falha = opcoes.erroEm && opcoes.erroEm in valores;
              return {
                select: () =>
                  Promise.resolve({
                    data: opcoes.semLinhas ? [] : [{ id: ORG }],
                    error: falha ? { message: "boom" } : null,
                  }),
              };
            },
          };
          return cadeia;
        },
        insert(valores: Record<string, unknown>) {
          escritas.push({ tabela, valores, filtros: ["insert"] });
          return Promise.resolve({ error: null });
        },
      };
    },
  };
  return { admin: admin as never, escritas };
}

const entrada = { organizationId: ORG, userId: USER, aceitoEm: ACEITE, nomeDaEmpresa: "Studio Vital", fuso: "America/Sao_Paulo" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ONBOARDING_GUIADO", "on");
  h.estadoDoVix.mockResolvedValue({ ligado: true });
});

describe("o contrato do cadastro", () => {
  const base = { org_name: "Studio Vital", email: "ana@studio.test", password: "Senha-Forte-2026!", password_confirm: "Senha-Forte-2026!" };

  it("⭐ sem o aceite dos Termos o cadastro é recusado", () => {
    expect(signupSchema.safeParse(base).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, aceite_termos: false }).success).toBe(false);
  });

  it("com o aceite o cadastro passa", () => {
    expect(signupSchema.safeParse({ ...base, aceite_termos: true }).success).toBe(true);
  });
});

describe("o carimbo do aceite", () => {
  it("aceita uma data legível e a normaliza", () => {
    expect(aceiteValido("2026-12-01T15:00:00-03:00")).toBe("2026-12-01T18:00:00.000Z");
  });

  it.each([undefined, null, 42, "", "ontem", "2999-01-01T00:00:00Z"])("recusa %j", (valor) => {
    expect(aceiteValido(valor, Date.parse("2026-12-01T18:30:00Z"))).toBeNull();
  });
});

describe("prepararEntradaDireta", () => {
  it("⭐ grava as boas-vindas onde sempre estiveram e NÃO conclui o onboarding", async () => {
    const { admin, escritas } = adminFalso();
    expect(await prepararEntradaDireta(admin, entrada)).toBe(true);

    const estado = escritas.find((e) => e.tabela === "organizations" && "onboarding_state" in e.valores);
    expect(estado?.valores.onboarding_state).toEqual({
      welcome: { accepted_at: ACEITE, timezone: "America/Sao_Paulo", display_name: "Studio Vital" },
    });
    expect(estado?.filtros).toContain(`id=${ORG}`);
    expect(estado?.filtros).toContain("onboarded_at is null");
    // A métrica "onboarding concluído" do painel de administração segue intacta.
    expect(escritas.some((e) => "onboarded_at" in e.valores)).toBe(false);
    expect(escritas.some((e) => e.tabela === "event_log")).toBe(false);
    const acoes = h.audit.mock.calls.map((c) => (c as unknown as [{ action: string }])[0].action);
    expect(acoes).toEqual(["onboarding.welcome_completed"]);
  });

  it("⭐ roteiro guiado desligado na instalação: não mexe em nada (o wizard é o de sempre)", async () => {
    vi.stubEnv("ONBOARDING_GUIADO", "");
    const { admin, escritas } = adminFalso();
    expect(await prepararEntradaDireta(admin, entrada)).toBe(false);
    expect(escritas).toEqual([]);
  });

  it("sem carimbo válido: não grava e devolve o caminho antigo", async () => {
    const { admin, escritas } = adminFalso();
    expect(await prepararEntradaDireta(admin, { ...entrada, aceitoEm: "2999-01-01T00:00:00Z" })).toBe(false);
    expect(escritas).toEqual([]);
  });

  it("⭐ erro ao gravar: devolve false, a pessoa cai nas boas-vindas", async () => {
    const { admin } = adminFalso({ erroEm: "onboarding_state" });
    expect(await prepararEntradaDireta(admin, entrada)).toBe(false);
  });

  it("⭐ nenhuma linha gravada (PostgREST devolve sucesso com zero linhas): devolve false", async () => {
    const { admin } = adminFalso({ semLinhas: true });
    expect(await prepararEntradaDireta(admin, entrada)).toBe(false);
  });

  it("só escreve na organização que ainda não terminou o onboarding", async () => {
    const { admin, escritas } = adminFalso();
    await prepararEntradaDireta(admin, entrada);
    for (const e of escritas.filter((x) => x.tabela === "organizations")) {
      expect(e.filtros).toContain("onboarded_at is null");
    }
  });
});

describe("o guia de montagem cede o lugar ao Vix", () => {
  it("⭐ Vix ligado: o guia não aparece", async () => {
    h.estadoDoVix.mockResolvedValue({ ligado: true });
    expect(await guiaCedeAoVix({} as never, ORG)).toBe(true);
  });

  it("Vix desligado para a empresa: o guia continua valendo", async () => {
    h.estadoDoVix.mockResolvedValue({ ligado: false, motivo: "sem_acesso" });
    expect(await guiaCedeAoVix({} as never, ORG)).toBe(false);
  });

  it("⭐ estado do Vix ilegível: o guia continua aparecendo (ninguém fica sem condutor)", async () => {
    h.estadoDoVix.mockRejectedValue(new Error("banco fora"));
    expect(await guiaCedeAoVix({} as never, ORG)).toBe(false);
  });
});
