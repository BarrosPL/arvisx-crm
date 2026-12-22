import { describe, expect, it } from "vitest";

import { saudeDaAgenda } from "./painel-do-hud";

describe("saudeDaAgenda (anel Agenda da Saúde do sistema no HUD do Vix)", () => {
  it("quem não usa a agenda (sem tipo, sem conta do Google) não recebe aviso", () => {
    expect(saudeDaAgenda(0, [])).toEqual({ em_ordem: 0, total: 0, avisos: 0 });
  });

  it("tipo ativo e conta do Google em ordem: tudo em ordem", () => {
    expect(saudeDaAgenda(3, ["healthy"])).toEqual({ em_ordem: 2, total: 2, avisos: 0 });
  });

  it("conta do Google com token vencido vira aviso", () => {
    expect(saudeDaAgenda(2, ["healthy", "token_expired"])).toEqual({ em_ordem: 2, total: 3, avisos: 1 });
  });

  it("conta ligada sem nenhum tipo de agendamento ativo: a agenda não marca, é aviso", () => {
    expect(saudeDaAgenda(0, ["healthy"])).toEqual({ em_ordem: 1, total: 2, avisos: 1 });
  });
});
