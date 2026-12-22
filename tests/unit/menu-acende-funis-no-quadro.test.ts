/**
 * O quadro de um funil (inclusive o arquivado) mora em `/app/pipelines/<id>`,
 * fora do `href` de "Funis" (`/app/kanban`). Sem `tambemEm`, o menu lateral
 * ficava sem item aceso nessa tela.
 */
import { describe, expect, it } from "vitest";

import { casaComOItem, menuLateral } from "@/lib/navigation/menu-lateral";

const itens = menuLateral(true, "admin", undefined, [], [], [], false).flatMap((g) => g.items);
const funis = itens.find((i) => i.href === "/app/kanban")!;

function acesoEm(pathname: string): string | undefined {
  return itens
    .map((i) => ({ href: i.href, casou: casaComOItem(i, pathname) }))
    .filter((c) => c.casou > 0)
    .sort((a, b) => b.casou - a.casou)[0]?.href;
}

describe("Funis acende no quadro do funil", () => {
  it("o item existe e declara o caminho do quadro", () => {
    expect(funis).toBeTruthy();
    expect(funis.tambemEm).toContain("/app/pipelines");
  });

  it("acende em /app/pipelines/<id>, inclusive de funil arquivado, e na lista", () => {
    expect(acesoEm("/app/pipelines/0d1f2c3b-arquivado")).toBe("/app/kanban");
    expect(acesoEm("/app/kanban")).toBe("/app/kanban");
  });

  it("não acende em caminho que só começa parecido", () => {
    expect(casaComOItem(funis, "/app/pipelinesx")).toBe(0);
    expect(acesoEm("/app/contacts")).toBe("/app/contacts");
  });
});
