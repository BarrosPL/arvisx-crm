/**
 * FOTOS DA 2ª PASSADA DO VISUAL — fora da suíte e2e de propósito.
 *
 * O `playwright.config.ts` da suíte tem `testDir: ./tests/e2e` e as partes do
 * e2e listam spec por spec (`tests/unit/e2e-cobertura-completa.test.ts`). As
 * fotos moram em `tests/fotos/`, com esta configuração própria, para não entrar
 * em nenhuma parte do e2e obrigatório nem no orçamento dele. Quem roda é o
 * workflow `.github/workflows/fotos-visual.yml`, depois do MESMO preparo do e2e
 * (Supabase local, baseline, seeds, build). O servidor é o mesmo da suíte.
 */
import { defineConfig } from "@playwright/test";

import base from "./playwright.config";

export default defineConfig({
  ...base,
  testDir: "./tests/fotos",
  globalTeardown: undefined,
  // Muitas telas por teste: o teste não pode morrer no meio da volta.
  timeout: 60 * 60_000,
  use: { ...base.use, screenshot: "off", trace: "off" },
});
