/**
 * O CI rápido por área (fork ArvisX, 27/12/2026): scripts/ci-area-do-pr.sh
 * decide, pela lista de arquivos do PR, se ele roda o CI completo, o de código
 * ou só as cercas de docs. A regra de ouro é "em dúvida, completo" — é ela que
 * estes casos prendem. E scripts/testes-relacionados.mjs, que escolhe os testes
 * unitários do PR de código, tem de enxergar import transitivo.
 */
import { execFileSync } from "node:child_process";

import { describe, expect, it } from "vitest";

function area(...arquivos: string[]): Record<string, string> {
  const saida = execFileSync("bash", ["scripts/ci-area-do-pr.sh"], {
    input: arquivos.join("\n") + (arquivos.length ? "\n" : ""),
    encoding: "utf-8",
  });
  return Object.fromEntries(
    saida
      .split("\n")
      .filter(Boolean)
      .map((l) => l.split("=", 2) as [string, string]),
  );
}

describe("scripts/ci-area-do-pr.sh", () => {
  it.each([
    [".github/workflows/ci.yml"],
    [".github/actions/area-do-pr/action.yml"],
    ["package.json"],
    ["pnpm-lock.yaml"],
    ["Dockerfile"],
    ["docker-compose.prod.yml"],
    ["deploy/arvisx/crm/init.sh"],
    ["hostgator-setup-kit/update.sh"],
    ["scripts/test-db.sh"],
    ["tests/shell/x.test.sh"],
    ["next.config.ts"],
    ["tsconfig.json"],
    ["vitest.config.ts"],
    ["pasta-que-ninguem-conhece/x.ts"],
    ["arquivo-solto-na-raiz.ts"],
  ])("%s → completo", (arquivo) => {
    expect(area(arquivo)).toMatchObject({ area: "completo", banco: "sim", tela: "sim" });
  });

  it("lista vazia → completo (não saber o que mudou nunca vira 'não precisa')", () => {
    expect(area()).toMatchObject({ area: "completo" });
  });

  it("PR enorme → completo", () => {
    const muitos = Array.from({ length: 400 }, (_, i) => `docs/x${i}.md`);
    expect(area(...muitos)).toMatchObject({ area: "completo" });
  });

  it("só docs → docs", () => {
    expect(
      area("docs/arvisx/ci/X.md", "README.md", ".changes/a.md", "evidence/x/y.png"),
    ).toMatchObject({
      area: "docs",
      banco: "nao",
      tela: "nao",
    });
  });

  it("lib/cobranca → codigo, sem tela; com docs junto continua codigo", () => {
    expect(area("lib/cobranca/checkout.ts", "docs/x.md")).toMatchObject({
      area: "codigo",
      tela: "nao",
    });
  });

  it("migration → codigo com banco", () => {
    expect(area("supabase/migrations/20261227000000_9999_x.sql")).toMatchObject({
      area: "codigo",
      banco: "sim",
      tela: "nao",
    });
  });

  it("tela → codigo com tela", () => {
    expect(area("app/(app)/app/page.tsx")).toMatchObject({ area: "codigo", tela: "sim" });
    expect(area("components/x.tsx")).toMatchObject({ area: "codigo", tela: "sim" });
    expect(area("tests/e2e/x.spec.ts")).toMatchObject({ area: "codigo", tela: "sim" });
  });

  it("módulo de lib/ importado por um teste de invariante → banco=sim", () => {
    expect(area("lib/supabase/admin.ts")).toMatchObject({ banco: "sim" });
    expect(area("lib/agent-engine/queue/queue.ts")).toMatchObject({ area: "codigo", banco: "sim" });
  });

  it("um caminho de infraestrutura no meio de código leva o PR inteiro ao completo", () => {
    expect(area("lib/a.ts", "app/b.tsx", ".github/workflows/e2e.yml")).toMatchObject({
      area: "completo",
    });
  });
});

describe("scripts/testes-relacionados.mjs", () => {
  function relacionados(...args: string[]): string[] {
    return execFileSync("node", ["scripts/testes-relacionados.mjs", ...args], { encoding: "utf-8" })
      .split("\n")
      .filter(Boolean);
  }

  it("acha o teste colocado e os que importam transitivamente", { timeout: 120_000 }, () => {
    const r = relacionados("lib/cobranca/avisos.ts");
    expect(r).toContain("lib/cobranca/avisos.test.ts");
    // Controle de alcance: um arquivo com dependentes tem mais que o próprio teste.
    expect(r.length).toBeGreaterThan(1);
    expect(r.every((t) => /\.test\.tsx?$/.test(t))).toBe(true);
    expect(r.some((t) => t.startsWith("tests/invariants/") || t.startsWith("tests/e2e/"))).toBe(
      false,
    );
  });

  it("um arquivo de teste da lista entra ele mesmo", { timeout: 120_000 }, () => {
    expect(relacionados("lib/money.test.ts")).toContain("lib/money.test.ts");
  });

  it("--invariantes devolve só tests/invariants/", { timeout: 120_000 }, () => {
    const r = relacionados("--invariantes", "lib/agent-engine/queue/queue.ts");
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((t) => t.startsWith("tests/invariants/"))).toBe(true);
  });
});
