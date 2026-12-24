import { describe, expect, it } from "vitest";

import { ehImagem, escalaDoPrint } from "./print";

describe("print do Vix", () => {
  it("aceita print de tela comum e recusa o que não é imagem", () => {
    expect(ehImagem({ type: "image/png", size: 300_000 })).toBe(true);
    expect(ehImagem({ type: "image/jpeg", size: 1 })).toBe(true);
    expect(ehImagem({ type: "application/pdf", size: 300_000 })).toBe(false);
    expect(ehImagem({ type: "image/png", size: 0 })).toBe(false);
    expect(ehImagem({ type: "image/png", size: 16 * 1024 * 1024 })).toBe(false);
  });

  it("reduz só o que passa de 1600 px no lado maior", () => {
    expect(escalaDoPrint(1440, 900)).toBe(1);
    expect(escalaDoPrint(3200, 1800)).toBe(0.5);
    expect(escalaDoPrint(1000, 4000)).toBe(0.4);
  });
});
