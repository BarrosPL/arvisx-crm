import { describe, expect, it } from "vitest";

import { diasDeAtendimentoDasJornadas } from "./dias-de-atendimento";

describe("dias em que a empresa atende (grade da Agenda)", () => {
  it("sem nenhuma janela configurada, seg–sex como o protótipo", () => {
    expect(diasDeAtendimentoDasJornadas([])).toEqual([1, 2, 3, 4, 5]);
    expect(diasDeAtendimentoDasJornadas([{}, null])).toEqual([1, 2, 3, 4, 5]);
  });

  it("une os dias das jornadas da equipe", () => {
    expect(
      diasDeAtendimentoDasJornadas([
        { timezone: "America/Sao_Paulo", windows: [{ dow: 1, start: "09:00", end: "18:00" }] },
        { windows: [{ dow: 6, start: "09:00", end: "12:00" }, { dow: 1, start: "13:00", end: "17:00" }] },
      ]),
    ).toEqual([1, 6]);
  });

  it("jornada inválida não derruba a conta", () => {
    expect(diasDeAtendimentoDasJornadas([{ windows: "x" }, { windows: [{ dow: 3, start: "08:00", end: "12:00" }] }])).toEqual([3]);
  });
});
