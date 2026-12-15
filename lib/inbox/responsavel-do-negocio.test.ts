import { describe, expect, it } from "vitest";

import { minhaPeloNegocio, responsavelDoNegocioAExibir } from "./responsavel-do-negocio";

const EU = "7957b73c-be6e-473e-8cd2-34970df34e83";
const OUTRA = "ec00d571-0498-415d-b05d-a06a758a2624";

describe("responsável do negócio na conversa (9846)", () => {
  it("Minhas: só a conversa SEM atendente cujo negócio aberto contém o meu id", () => {
    expect(minhaPeloNegocio(EU)).toBe(
      `and(assigned_to_user_id.is.null,responsaveis_do_negocio.cs.{${EU}})`,
    );
  });

  it("exibe o dono do negócio mexido por último quando ninguém atende", () => {
    expect(
      responsavelDoNegocioAExibir({ assigned_to_user_id: null, responsaveis_do_negocio: [OUTRA, EU] }),
    ).toBe(OUTRA);
  });

  it("com atendente, o selo é do atendente: não exibe o do negócio", () => {
    expect(
      responsavelDoNegocioAExibir({ assigned_to_user_id: EU, responsaveis_do_negocio: [OUTRA] }),
    ).toBeNull();
  });

  it("sem negócio aberto, lista vazia ou cache antigo (campo ausente): nada", () => {
    expect(responsavelDoNegocioAExibir({ assigned_to_user_id: null, responsaveis_do_negocio: [] })).toBeNull();
    expect(responsavelDoNegocioAExibir({ assigned_to_user_id: null })).toBeNull();
    expect(responsavelDoNegocioAExibir({ assigned_to_user_id: null, responsaveis_do_negocio: null })).toBeNull();
  });
});
