import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { DICIONARIO } from "@/lib/i18n/dicionario";
import { TEXTOS_MODELOS_PRONTOS } from "@/lib/i18n/modelos-prontos";
import * as ROTULOS from "./rotulos";

/**
 * Na tela o nome é "Modelos prontos" e se fala em setor, segmento e modelo —
 * nunca "pacote" nem "ramo" (decisão do dono, plano §0.1). O código interno
 * segue `pacotes-de-ramo`; quem vigia é esta cerca, sobre o que a pessoa lê.
 */
const PROIBIDO = /\b(pacotes?|ramos?)\b/i;

function textos(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(textos);
  if (v && typeof v === "object") return Object.values(v).flatMap(textos);
  return [];
}

describe("rótulos dos Modelos prontos", () => {
  it("nenhum rótulo fala em pacote ou ramo", () => {
    const ruins = Object.entries(ROTULOS)
      .filter(([, v]) => typeof v !== "function")
      .flatMap(([nome, v]) => textos(v).filter((t) => PROIBIDO.test(t)).map((t) => `${nome}: ${t}`));
    expect(ruins).toEqual([]);
  });

  it("nenhum texto das telas fala em pacote ou ramo, em português ou espanhol", () => {
    const ruins = Object.entries(TEXTOS_MODELOS_PRONTOS)
      .flatMap(([pt, { es }]) => [pt, es])
      .filter((t) => PROIBIDO.test(t));
    expect(ruins).toEqual([]);
  });

  it("as telas não escrevem pacote ou ramo em texto visível", () => {
    const pasta = path.join(process.cwd(), "components", "modelos-prontos");
    const ruins: string[] = [];
    for (const f of fs.readdirSync(pasta).filter((n) => n.endsWith(".tsx"))) {
      const fonte = fs.readFileSync(path.join(pasta, f), "utf8");
      for (const m of fonte.matchAll(/t\(\s*"((?:[^"\\]|\\.)*)"/g)) {
        if (PROIBIDO.test(m[1]!)) ruins.push(`${f}: ${m[1]}`);
      }
    }
    expect(ruins).toEqual([]);
  });

  it("todo texto das telas tem espanhol no dicionário", () => {
    for (const k of Object.keys(TEXTOS_MODELOS_PRONTOS)) expect(DICIONARIO).toHaveProperty([k]);
  });
});
