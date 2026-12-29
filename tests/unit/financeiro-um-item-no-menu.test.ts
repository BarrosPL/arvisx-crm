import { describe, expect, it } from "vitest";

/**
 * O FINANCEIRO É UM ITEM SÓ NO MENU (fase 1 do Módulo Financeiro, decisão do
 * Lucas em 30/12/2026). Faturamento, Vendas e Honorários saíram do grupo
 * Análise e viraram abas; o item aponta para a primeira aba que a pessoa
 * alcança, e some só quando nenhuma aba aparece.
 */

import {
  secaoDeAjustesDoEndereco,
  telaAtual,
  telasVisiveis,
  TELAS_DO_FINANCEIRO,
} from "@/lib/navigation/telas-do-financeiro";
import { MENU_LATERAL, menuLateral } from "@/lib/navigation/menu-lateral";

const itensDoMenu = (grupos: ReturnType<typeof menuLateral>) => grupos.flatMap((g) => g.items);

describe("telas do Financeiro", () => {
  it("as abas seguem a ordem do protótipo", () => {
    expect(TELAS_DO_FINANCEIRO.map((t) => t.label)).toEqual([
      "Visão geral",
      "A receber",
      "A pagar",
      "Vendas",
      "Honorários",
      "Relatórios",
      "Ajustes",
    ]);
  });

  it("cada aba aparece pelo destino que já decidia a tela antiga", () => {
    const soVendas = telasVisiveis((href) => href === "/app/vendas");
    expect(soVendas.map((t) => t.id)).toEqual(["vendas"]);
    expect(telasVisiveis(() => false)).toEqual([]);
  });

  it("a aba acesa é a do endereço, inclusive nas sub-telas de Ajustes", () => {
    expect(telaAtual("/app/financeiro")?.id).toBe("visao");
    expect(telaAtual("/app/financeiro/a-pagar")?.id).toBe("pagar");
    expect(telaAtual("/app/financeiro/ajustes/fornecedores")?.id).toBe("ajustes");
    expect(telaAtual("/app/vendas")?.id).toBe("vendas");
    expect(telaAtual("/app/inbox")).toBeNull();
  });

  it("o endereço de cada seção de Ajustes é próprio e o desconhecido não abre", () => {
    expect(secaoDeAjustesDoEndereco("formas-de-pagamento")).toBe("formas");
    expect(secaoDeAjustesDoEndereco("fornecedores")).toBe("fornecedores");
    expect(secaoDeAjustesDoEndereco("qualquer")).toBeNull();
  });
});

describe("menu lateral", () => {
  it("Faturamento, Vendas e Honorários não são mais itens soltos", () => {
    const hrefs = MENU_LATERAL.flatMap((g) => g.items.map((i) => i.href));
    expect(hrefs).toContain("/app/financeiro");
    for (const antigo of ["/app/faturamento", "/app/vendas", "/app/honorarios"]) expect(hrefs).not.toContain(antigo);
  });

  it("o admin vê um item Financeiro que abre a Visão geral", () => {
    const financeiro = itensDoMenu(menuLateral(false, "admin")).filter((i) => i.label === "Financeiro");
    expect(financeiro).toHaveLength(1);
    expect(financeiro[0]!.href).toBe("/app/financeiro");
  });
});
