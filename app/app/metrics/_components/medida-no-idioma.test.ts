// O Atrito escrevia "50.0%" em qualquer idioma (correção pós-fotos, 24/12/2026):
// a razão e a média seguem o idioma da sessão; o resto continua igual.
import { describe, expect, it } from "vitest";

import type { Medida } from "@/lib/metrics/atrito";

import { medidaNoIdioma } from "./medida-no-idioma";

const m = (unidade: Medida["unidade"], valor: number | null): Medida => ({
  chave: "x",
  rotulo: "x",
  unidade,
  valor,
});

describe("medidaNoIdioma", () => {
  it("razão e média usam a vírgula do pt-BR e o ponto do inglês", () => {
    expect(medidaNoIdioma(m("razao", 0.5), "pt-BR").replace(/\s/g, "")).toBe("50,0%");
    expect(medidaNoIdioma(m("razao", 0.5), "en-US")).toBe("50.0%");
    expect(medidaNoIdioma(m("media", 1.4), "pt-BR")).toBe("1,4");
    expect(medidaNoIdioma(m("media", 1.4), "en-US")).toBe("1.4");
  });

  it("ausência continua '—', contagem e duração não mudam", () => {
    expect(medidaNoIdioma(m("razao", null), "pt-BR")).toBe("—");
    expect(medidaNoIdioma(m("contagem", 12), "pt-BR")).toBe("12");
    expect(medidaNoIdioma(m("segundos", 360), "pt-BR")).toBe("6min");
  });
});
