import { describe, expect, it } from "vitest";

import { FUSOS_OFERECIDOS, fusoSugeridoPelaCidade } from "./fusos";

describe("fusos do questionário", () => {
  it("⭐ Campo Grande, Cuiabá, Manaus e Lisboa têm fuso próprio na lista", () => {
    const valores = FUSOS_OFERECIDOS.map((f) => f.valor);
    for (const v of ["America/Campo_Grande", "America/Cuiaba", "America/Manaus", "Europe/Lisbon", "America/Sao_Paulo"]) {
      expect(valores).toContain(v);
    }
  });

  it("todo fuso oferecido é um nome IANA que o runtime conhece", () => {
    for (const f of FUSOS_OFERECIDOS) {
      expect(() => new Intl.DateTimeFormat("pt-BR", { timeZone: f.valor })).not.toThrow();
    }
  });

  it.each([
    ["Campo Grande", "America/Campo_Grande"],
    ["campo grande, MS", "America/Campo_Grande"],
    ["Cuiabá - MT", "America/Cuiaba"],
    ["Manaus", "America/Manaus"],
    ["Lisboa", "Europe/Lisbon"],
  ])("⭐ a cidade %s sugere %s", (cidade, fuso) => {
    expect(fusoSugeridoPelaCidade(cidade)).toBe(fuso);
  });

  it.each(["", "São Paulo", "Porto Alegre", "Campinas, SP"])(
    "sem certeza (%s): não sugere nada e a escolha da pessoa fica",
    (cidade) => {
      expect(fusoSugeridoPelaCidade(cidade)).toBeNull();
    },
  );
});
