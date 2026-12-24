import { describe, expect, it } from "vitest";

import { degrausDoLembrete, listaDeAntecedencias } from "./resumo-do-lembrete";

const t = (s: string) => s;

describe("resumo dos lembretes do tipo", () => {
  it("desligado não tem degrau", () => {
    expect(degrausDoLembrete({ reminder_enabled: false, reminder_minutes_before: 1440 })).toEqual([]);
  });

  it("junta o principal e os extras, do mais cedo ao mais perto", () => {
    expect(
      degrausDoLembrete({ reminder_enabled: true, reminder_minutes_before: 60, reminder_extra_offsets_minutes: [1440, 30] }),
    ).toEqual([1440, 60, 30]);
  });

  it("escreve como gente fala", () => {
    expect(listaDeAntecedencias([1440], t)).toBe("1 dia");
    expect(listaDeAntecedencias([2880, 180, 30], t)).toBe("2 dias, 3 horas e 30 min");
  });
});
