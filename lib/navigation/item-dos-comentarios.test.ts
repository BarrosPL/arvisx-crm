/**
 * A porta de Comentários no menu lateral fica fora do catálogo e só entra com
 * conexão direta com a Meta (decisão do dono, 15/12/2026). Aqui: sem `mostrar`
 * nada muda; com `mostrar`, o item cai logo depois do Inbox, uma vez só, e não
 * aparece se a interface da empresa tirou o grupo Atendimento.
 */
import { describe, expect, it } from "vitest";

import { ITEM_DOS_COMENTARIOS, comItemDosComentarios, sidebarGroups } from "./registry";

const grupos = () => sidebarGroups(false, "admin");
const hrefs = (gs: ReturnType<typeof grupos>) =>
  gs.find((g) => g.group.id === "atendimento")?.items.map((d) => d.href) ?? [];

describe("item Comentários no menu lateral", () => {
  it("sem conexão direta com a Meta, o menu fica igual (fora do catálogo)", () => {
    const antes = grupos();
    expect(comItemDosComentarios(antes, false)).toBe(antes);
    expect(hrefs(antes)).not.toContain(ITEM_DOS_COMENTARIOS.href);
  });

  it("com conexão direta, entra logo depois do Inbox, uma vez só, com o contador", () => {
    const depois = comItemDosComentarios(comItemDosComentarios(grupos(), true), true);
    const lista = hrefs(depois);
    expect(lista.filter((h) => h === ITEM_DOS_COMENTARIOS.href)).toHaveLength(1);
    expect(lista.indexOf(ITEM_DOS_COMENTARIOS.href)).toBe(lista.indexOf("/app/inbox") + 1);
    expect(ITEM_DOS_COMENTARIOS.contador).toBe("comentarios");
  });

  it("sem o grupo Atendimento na tela, nada entra", () => {
    const semAtendimento = grupos().filter((g) => g.group.id !== "atendimento");
    expect(comItemDosComentarios(semAtendimento, true).flatMap((g) => g.items.map((d) => d.href))).not.toContain(
      ITEM_DOS_COMENTARIOS.href,
    );
  });
});
