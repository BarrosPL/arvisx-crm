/**
 * "Funil — calendário" é página própria (fidelidade ao protótipo, 22/12/2026):
 * `/app/pipelines/[id]/calendario`. O endereço antigo `?visao=calendario` do
 * quadro continua funcionando — leva à página nova com os mesmos filtros (sem a
 * visão e sem o lead aberto) — e funil arquivado volta ao quadro em leitura.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const redirect = vi.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`);
});
vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirect(url),
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/lib/auth/server", () => ({
  requireAuth: async () => ({ id: "u-1" }),
  resolveActiveOrg: async () => ({ orgId: "org-1", role: "admin" }),
}));

let funil: Record<string, unknown> | null = null;
function consulta() {
  const q = {
    select: () => q,
    eq: () => q,
    order: () => Promise.resolve({ data: [] }),
    maybeSingle: () => Promise.resolve({ data: funil }),
  };
  return q;
}
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ from: () => consulta() }),
}));
vi.mock("@/app/app/pipelines/[id]/_client", () => ({ PipelinePageClient: () => null }));
vi.mock("@/app/app/pipelines/[id]/calendario/_client", () => ({
  CalendarioDoFunilClient: () => null,
}));

import PipelinePage from "@/app/app/pipelines/[id]/page";
import CalendarioDoFunilPage from "@/app/app/pipelines/[id]/calendario/page";

beforeEach(() => {
  redirect.mockClear();
  funil = { id: "p-1", name: "Vendas", is_archived: false, settings: {} };
});

describe("o endereço antigo do calendário", () => {
  it("?visao=calendario leva à página própria com os filtros, sem a visão e sem o lead", async () => {
    await expect(
      PipelinePage({
        params: Promise.resolve({ id: "p-1" }),
        searchParams: Promise.resolve({
          visao: "calendario",
          q: "ana",
          lead: "l-1",
          tag: ["a", "b"],
        }),
      }),
    ).rejects.toThrow("REDIRECT:/app/pipelines/p-1/calendario?q=ana&tag=a&tag=b");
  });

  it("o quadro sem a visão do calendário não redireciona", async () => {
    await PipelinePage({
      params: Promise.resolve({ id: "p-1" }),
      searchParams: Promise.resolve({ visao: "lista" }),
    });
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("a página do calendário", () => {
  it("abre para um funil vivo", async () => {
    await CalendarioDoFunilPage({ params: Promise.resolve({ id: "p-1" }) });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("funil arquivado volta ao quadro (só leitura)", async () => {
    funil = { ...funil, is_archived: true };
    await expect(CalendarioDoFunilPage({ params: Promise.resolve({ id: "p-1" }) })).rejects.toThrow(
      "REDIRECT:/app/pipelines/p-1",
    );
  });
});
