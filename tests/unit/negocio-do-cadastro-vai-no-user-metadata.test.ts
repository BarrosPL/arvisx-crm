/**
 * O `signUp` grava a resposta de "Qual é o seu negócio?" no `user_metadata`,
 * na chave que o passo dos Primeiros passos lê
 * (`lib/onboarding/negocio-do-cadastro.ts`). Sem resposta, não grava a chave:
 * o passo então faz a pergunta (uma vez só).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ authSignUp: vi.fn() }));

vi.mock("next/headers", () => ({ headers: async () => new Headers({ origin: "https://crm.test" }) }));
vi.mock("@/lib/auth/rate-limit", () => ({ authRateLimited: async () => false, AUTH_LIMITS: { signup: {} } }));
vi.mock("@/lib/auth/politica-de-cadastro", () => ({ modoDeCadastro: async () => "aberto" }));
vi.mock("@/lib/instalacao/modulos", () => ({ moduloLigado: async () => false }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => undefined), hashEmail: () => "hash" }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signUp: (...a: unknown[]) => h.authSignUp(...a) } }),
}));

import { signUp } from "@/app/actions/auth/signUp";
import { CHAVE_NEGOCIO_DO_CADASTRO } from "@/lib/onboarding/negocio-do-cadastro";

const base = {
  org_name: "Clínica Vitalis",
  email: "ana@clinica.test",
  password: "Senha-Forte-2026!",
  password_confirm: "Senha-Forte-2026!",
  aceite_termos: true as const,
};

beforeEach(() => {
  vi.clearAllMocks();
  h.authSignUp.mockResolvedValue({ data: { user: { id: "u1", identities: [{}] }, session: null }, error: null });
});

const metadados = () =>
  (h.authSignUp.mock.calls[0]?.[0] as { options: { data: Record<string, unknown> } }).options.data;

describe("signUp e a resposta do negócio", () => {
  it("grava o segmento escolhido no user_metadata", async () => {
    const res = await signUp({ ...base, negocio: "imobiliaria" });
    expect(res.ok).toBe(true);
    expect(metadados()[CHAVE_NEGOCIO_DO_CADASTRO]).toBe("imobiliaria");
    expect(metadados().org_name).toBe("Clínica Vitalis");
  });

  it("sem resposta, a chave não existe", async () => {
    await signUp(base);
    expect(CHAVE_NEGOCIO_DO_CADASTRO in metadados()).toBe(false);
  });

  it("valor fora da lista é recusado antes do provedor", async () => {
    const res = await signUp({ ...base, negocio: "padaria" as never });
    expect(res.ok).toBe(false);
    expect(h.authSignUp).not.toHaveBeenCalled();
  });
});
