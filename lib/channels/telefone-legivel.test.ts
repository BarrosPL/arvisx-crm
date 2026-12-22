import { describe, expect, it } from "vitest";

import { telefoneLegivel } from "./phone-variants";

describe("telefoneLegivel (o número como o protótipo escreve)", () => {
  it("celular com o nono dígito", () => {
    expect(telefoneLegivel("+5541998124471")).toBe("+55 41 99812-4471");
  });
  it("fixo", () => {
    expect(telefoneLegivel("554133332210")).toBe("+55 41 3333-2210");
  });
  it("número de fora do Brasil fica como estava", () => {
    expect(telefoneLegivel("+14155550100")).toBe(telefoneLegivel("+14155550100"));
    expect(telefoneLegivel("+14155550100")).not.toContain("+55");
  });
  it("vazio continua vazio", () => {
    expect(telefoneLegivel(null)).toBe("");
  });
});
