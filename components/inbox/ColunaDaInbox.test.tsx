/**
 * A HIERARQUIA DAS TRÊS COLUNAS (#5472).
 *
 * O que este teste prende, e por que mede ESTRUTURA e não prosa:
 *
 * 1. ORDEM — lista, conversa, ficha, nessa ordem no DOM. `order` de CSS não
 *    entra: leitor de tela e Tab seguem o DOM, então a ordem declarada é a que
 *    vale de verdade.
 * 2. PAPEL — cada coluna publica `data-papel`: `densa`, `dominante`,
 *    `secundaria`. Uma única `dominante`; as laterais não podem repetir o peso
 *    da conversa (o defeito da issue era exatamente "as três com o mesmo peso").
 * 3. MEDIDA — a trilha da conversa, vinda de `gradeDoDesktop`, é a maior das
 *    três e pelo menos 1,25× a maior lateral (a proporção do protótipo), em
 *    `xl` (1040px de grade) e na faixa larga (1200px, a janela de 1440). Abaixo do `xl` a ficha não é coluna (é Sheet), por isso a regra
 *    de três trilhas só é exigida onde as três coexistem.
 * 4. CELULAR — o componente não impõe largura: nenhuma classe `w-[...]`; a
 *    ficha é a única declarada `somenteDesktop` e quem a esconde abaixo do `xl`
 *    é o `className` do layout, não ela.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FAIXAS } from "@/lib/inbox/larguras-do-inbox";

import { ColunaDaInbox } from "./ColunaDaInbox";
import {
  COLUNAS_DA_INBOX,
  LARGURA_DO_TRILHO_DO_PAINEL,
  colunaDeclarada,
  fracaoDaConversa,
  gradeDoDesktop,
} from "@/lib/inbox/hierarquia-da-inbox";

function faixa(id: "xl" | "2xl") {
  const achada = FAIXAS.find((f) => f.id === id);
  if (!achada) throw new Error(`faixa ${id} ausente`);
  return achada;
}

/**
 * px de cada trilha do template, com a grade já medida. `rem` só aparece no
 * trilho do painel recolhido (2.75rem = 44px), que é o caso que o teste cobre.
 */
function trilhas(template: string, larguraDaGrade: number) {
  const partes = template.split(" ");
  expect(partes).toHaveLength(3);
  expect(partes[1]).toBe("minmax(0,1fr)");

  // `noUncheckedIndexedAccess` está ligado no projeto: `partes[i]` é
  // `string | undefined`, e passar direto para `parseFloat`/`parseInt` é o
  // erro que o typecheck acusa. Tratar o ausente aqui, com a mensagem que diz
  // QUAL template estava errado, em vez de `!` (que calaria um template
  // quebrado como se fosse 0px).
  const emPx = (valor: string | undefined) => {
    if (valor === undefined) throw new Error(`trilha ausente no template "${template}"`);
    if (valor.endsWith("rem")) return Math.round(Number.parseFloat(valor) * 16);
    return Number.parseInt(valor, 10);
  };

  const lista = emPx(partes[0]);
  const ficha = emPx(partes[2]);
  return { lista, ficha, conversa: larguraDaGrade - lista - ficha };
}

function montarTres() {
  render(
    <>
      <ColunaDaInbox coluna="lista">l</ColunaDaInbox>
      <ColunaDaInbox coluna="conversa">c</ColunaDaInbox>
      <ColunaDaInbox coluna="ficha">f</ColunaDaInbox>
    </>,
  );
  return {
    lista: screen.getByText("l"),
    conversa: screen.getByText("c"),
    ficha: screen.getByText("f"),
  };
}

describe("hierarquia das colunas da Inbox (#5472)", () => {
  it("renderiza lista, conversa e ficha nesta ordem, cada uma com o seu papel", () => {
    const { lista, conversa, ficha } = montarTres();

    expect(lista.dataset.papel).toBe("densa");
    expect(conversa.dataset.papel).toBe("dominante");
    expect(ficha.dataset.papel).toBe("secundaria");

    // Ordem de DOM: o que o Tab e o leitor de tela seguem.
    expect(
      lista.compareDocumentPosition(conversa) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      conversa.compareDocumentPosition(ficha) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("declara UMA dominante e duas laterais com pesos diferentes entre si", () => {
    const papeis = COLUNAS_DA_INBOX.map((c) => c.papel);
    expect(new Set(papeis).size).toBe(3);
    expect(papeis.filter((p) => p === "dominante")).toHaveLength(1);
    expect(colunaDeclarada("conversa").papel).toBe("dominante");
  });

  it("a conversa fica com a maior trilha e >= 1,25x a maior lateral em xl e na faixa larga", () => {
    const medidas: Array<["xl" | "2xl", number]> = [
      // Viewport menos a navegação (240px): a grade ocupa a folha inteira,
      // sem o respiro do <main> (protótipo aprovado). 1280 → 1040 de grade;
      // a faixa larga medida em 1440, a largura do print de referência → 1200.
      ["xl", 1040],
      ["2xl", 1200]
    ];

    for (const [id, larguraDaGrade] of medidas) {
      const f = faixa(id);
      const t = trilhas(gradeDoDesktop(f), larguraDaGrade);
      expect(t.conversa).toBeGreaterThan(t.lista);
      expect(t.conversa).toBeGreaterThan(t.ficha);
      // 1,25×: a proporção do protótipo aprovado (480 de conversa contra 380
      // de lista em 1440). O piso de 1,4× do #5472 era da grade antiga, de
      // colunas laterais estreitas; o desenho aprovado dá mais lista.
      expect(t.conversa / Math.max(t.lista, t.ficha)).toBeGreaterThanOrEqual(1.25);

      const fracao = fracaoDaConversa(f, larguraDaGrade);
      expect(fracao).not.toBeNull();
      expect(fracao!).toBeGreaterThanOrEqual(0.4);
    }
  });

  it("painel recolhido vira trilho de 44px e a conversa continua dominante", () => {
    const t = trilhas(gradeDoDesktop(faixa("xl"), { painelRecolhido: true }), 1040);
    expect(t.ficha).toBe(44); // 2.75rem x 16px
    expect(LARGURA_DO_TRILHO_DO_PAINEL).toBe("2.75rem");
    expect(t.conversa).toBeGreaterThan(t.lista);
  });

  it("no celular nenhuma coluna impõe largura, e só a ficha é somente-desktop", () => {
    const { lista, conversa, ficha } = montarTres();

    for (const coluna of [lista, conversa, ficha]) {
      expect(coluna.className).not.toMatch(/\bw-\[/);
      expect(coluna.className).not.toMatch(/\bmd:w-/);
    }

    expect(colunaDeclarada("lista").somenteDesktop).toBe(false);
    expect(colunaDeclarada("conversa").somenteDesktop).toBe(false);
    expect(colunaDeclarada("ficha").somenteDesktop).toBe(true);
  });
});
