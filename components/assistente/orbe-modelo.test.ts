import { describe, expect, it } from "vitest";

import {
  alvoDoNivel,
  comprimentoDasBarras,
  QUANTAS_BARRAS,
  quadroParado,
  raioDoNucleo,
  ruido,
  suavizar,
  type EstadoDoOrbe,
} from "./orbe-modelo";

const ESTADOS: EstadoDoOrbe[] = ["parado", "ouvindo", "pensando", "falando"];
const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

describe("movimento do orbe do Vix", () => {
  it("o ruído é repetível e fica em 0..1", () => {
    expect(ruido(3.2, 5)).toBe(ruido(3.2, 5));
    for (let t = 0; t < 50; t += 0.37) {
      const r = ruido(t, 3);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(1);
    }
  });

  it("nada passa de 0..1, em nenhum estado, em nenhum instante, com som estourado ou negativo", () => {
    for (const e of ESTADOS) {
      for (let t = 0; t < 30; t += 0.23) {
        for (const medido of [null, -5, 0, 0.5, 9]) {
          const alvo = alvoDoNivel(e, t, medido);
          expect(alvo).toBeGreaterThanOrEqual(0);
          expect(alvo).toBeLessThanOrEqual(1);
        }
        for (const b of comprimentoDasBarras(e, t, 1)) {
          expect(b).toBeGreaterThanOrEqual(0);
          expect(b).toBeLessThanOrEqual(1);
        }
        expect(comprimentoDasBarras(e, t, 0.5)).toHaveLength(QUANTAS_BARRAS);
        const r = raioDoNucleo(e, t, 1);
        expect(r).toBeGreaterThan(0.1);
        expect(r).toBeLessThan(0.4);
      }
    }
  });

  it("falando com áudio medido, o orbe segue o volume de verdade", () => {
    expect(alvoDoNivel("falando", 2, 0.8)).toBeCloseTo(0.8);
    expect(alvoDoNivel("falando", 2, 0)).toBe(0);
  });

  it("falando sem medida (voz do navegador), o orbe ondula sozinho em vez de ficar parado", () => {
    const amostras = Array.from({ length: 60 }, (_, i) => alvoDoNivel("falando", i * 0.1, null));
    expect(Math.max(...amostras) - Math.min(...amostras)).toBeGreaterThan(0.15);
    expect(media(amostras)).toBeGreaterThan(0.2);
  });

  it("as barras: falando mexe bem mais que parado, e o volume as levanta", () => {
    const t = 1.3;
    const parado = media(comprimentoDasBarras("parado", t, 0.04));
    const falandoBaixo = media(comprimentoDasBarras("falando", t, 0.1));
    const falandoAlto = media(comprimentoDasBarras("falando", t, 0.9));
    expect(falandoAlto).toBeGreaterThan(falandoBaixo);
    expect(falandoAlto).toBeGreaterThan(parado * 3);
  });

  it("pensando varre um feixe: o ponto mais alto anda em volta com o tempo", () => {
    const pico = (t: number) => {
      const b = comprimentoDasBarras("pensando", t, 0.2);
      return b.indexOf(Math.max(...b));
    };
    expect(pico(0)).not.toBe(pico(0.8));
  });

  it("o núcleo cresce com o volume", () => {
    expect(raioDoNucleo("falando", 1, 1)).toBeGreaterThan(raioDoNucleo("falando", 1, 0));
  });

  it("suavizar sobe mais depressa do que desce, e nunca ultrapassa o alvo", () => {
    const sobe = suavizar(0, 1, 0.05);
    const desce = 1 - suavizar(1, 0, 0.05);
    expect(sobe).toBeGreaterThan(desce);
    expect(sobe).toBeLessThanOrEqual(1);
    expect(suavizar(0.5, 0.5, 0.05)).toBeCloseTo(0.5);
    expect(suavizar(0.3, 0.9, 0)).toBeCloseTo(0.3);
  });

  it("movimento reduzido: quadro fixo, sem barras altas", () => {
    for (const e of ESTADOS) {
      const q = quadroParado(e);
      expect(q.barras).toHaveLength(QUANTAS_BARRAS);
      expect(Math.max(...q.barras)).toBeLessThan(0.15);
    }
  });
});
