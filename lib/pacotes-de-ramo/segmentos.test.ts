import { describe, expect, it } from "vitest";

import { pacotesDisponiveis } from "./index";
import { SEGMENTOS_COM_MODELO } from "./segmentos";

describe("segmentos do painel do Vix", () => {
  it("são os modelos da tela, na mesma ordem e com o mesmo nome", () => {
    expect(SEGMENTOS_COM_MODELO).toEqual(pacotesDisponiveis().map((p) => ({ id: p.id, nome: p.nome })));
  });
});
