import { describe, expect, it } from "vitest";

import { descreverHoje } from "./hoje";

describe("descreverHoje", () => {
  const agora = new Date("2026-12-27T12:00:00Z");

  it("dá o dia, a hora e o amanhã no fuso da empresa", () => {
    expect(descreverHoje(agora, "Europe/Lisbon")).toBe("domingo, 27/12/2026, 12:00 (fuso Europe/Lisbon); amanhã é segunda-feira, 28/12/2026");
  });

  it("o dia vira pelo fuso, não pelo UTC", () => {
    expect(descreverHoje(new Date("2026-12-28T01:30:00Z"), "America/Sao_Paulo")).toMatch(/^domingo, 27\/12\/2026, 22:30/);
  });

  it("a data segue o idioma de quem conversa", () => {
    expect(descreverHoje(agora, "Europe/Lisbon", "es")).toMatch(/^domingo, 27\/12\/2026, 12:00 .*lunes, 28\/12\/2026$/);
  });

  it.each([[null], [""], ["Marte/Olympus"]])("fuso ausente ou inválido (%s): vale America/Sao_Paulo", (fuso) => {
    expect(descreverHoje(agora, fuso)).toContain("(fuso America/Sao_Paulo)");
  });
});
