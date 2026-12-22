import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api/client", () => ({ apiClient: { post: vi.fn(), patch: vi.fn() } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
// A tradução não é o assunto aqui: a chave em português é o texto.
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));

import { ProdutosClient } from "@/app/app/products/_client";
import { formatCents } from "@/lib/money";
import type { Produto } from "@/lib/schemas/produtos";

/**
 * A LINHA DA LISTA DE PRODUTOS CABE NO CELULAR (#3922).
 *
 * A 375 px o `li` de cada produto media `scrollWidth` 348 contra
 * `clientWidth` 293 — 55 px a mais do que o espaço. Quem cedia era o único
 * item flexível da linha: a coluna do nome, `flex-1` com `min-w-0`, encolhia
 * até 0 px e o nome sumia. Preço e os três botões são `shrink-0`/`nowrap`,
 * então o excedente não tinha para onde ir e o «Desativar» saía cortado.
 *
 * ## A prova aqui é por CLASSE, e isso é declarado
 *
 * O jsdom não faz layout: `getBoundingClientRect` devolve zeros e `scrollWidth`
 * não reflete caixa nenhuma. Uma "medição em pixel" neste arquivo seria mentira
 * com cara de teste. O que se afirma aqui é o CONTRATO de classes que faz o
 * navegador acomodar a linha em vez de estourar.
 *
 * Rodada de fidelidade ao protótipo (frente operação): a linha virou a tabela
 * do protótipo (grade de seis colunas de `lg` para cima) e as três ações
 * (Editar, Fotos, Desativar) foram para o "⋯" (`K.more`). O contrato agora é:
 *
 *  1. abaixo de `lg` a linha é uma grade de DUAS colunas, `minmax(0,1fr)` para
 *     o produto e `auto` para o "⋯" — o nome encolhe com reticências, nunca a
 *     0 px, e o resto empilha nas fileiras de baixo;
 *  2. as três ações continuam todas lá, dentro do "⋯", que fica na primeira
 *     fileira, ao lado do nome (paridade com o computador);
 *  3. a coluna do nome segue `min-w-0` e o nome `truncate`;
 *  4. de `lg` para cima a grade é a do protótipo, e nada vira coluna única.
 *
 * A régua em pixel de verdade é `getBoundingClientRect`/`scrollWidth` numa tela
 * semeada — o modelo está em
 * `tests/e2e/contatos-em-cartao-no-celular.spec.ts`. Aqui não há navegador.
 */

const TEXTOS = { titulo: "Produtos", subtitulo: "", vazio: "vazio", vazioDica: "" };

function produto(over: Partial<Produto> = {}): Produto {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    codigo: "IP15",
    nome: "iPhone 15",
    descricao: null,
    marca: null,
    categoria: null,
    capacidade: null,
    preco_cents: 24990,
    moeda: "BRL",
    custo_cents: null,
    controla_estoque: false,
    quantidade: 0,
    ativo: true,
    origem: "manual",
    imagem_url: null,
    fotos: [],
    updated_at: "2026-09-03T00:00:00.000Z",
    ...over,
  };
}

function tela(p: Produto, podeEditar = true) {
  return render(
    <ProdutosClient
      inicial={[p]}
      total={1}
      pagina={1}
      porPagina={1}
      buscaInicial=""
      urlsDasFotos={{}}
      podeEditar={podeEditar}
      textos={TEXTOS}
    />,
  );
}

/**
 * A linha do produto: o div que abre o `li`. Ancorado na estrutura, e não num
 * `data-testid` novo — o mesmo seletor enxerga a linha antes e depois do
 * conserto, então o vermelho deste arquivo é o do layout, não o de um atributo
 * que ainda não existe.
 */
function linha(): HTMLElement {
  return screen.getByTestId("produto-IP15").firstElementChild as HTMLElement;
}

/** O "⋯" da linha (o grupo das ações): o pai do gatilho do menu. */
function acoes(): HTMLElement {
  return screen.getByTestId("acoes-IP15").parentElement as HTMLElement;
}

/** As classes de um elemento, sem repetição nem vazio. */
function classes(el: Element): string[] {
  return [...new Set(el.className.split(/\s+/).filter(Boolean))];
}

function abrirAcoes(): void {
  fireEvent.pointerDown(screen.getByTestId("acoes-IP15"), {
    button: 0,
    ctrlKey: false,
    pointerId: 1,
    pointerType: "mouse",
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("a linha do produto cabe no celular em vez de transbordar", () => {
  it("abaixo de lg a linha é grade de duas colunas — o nome encolhe, não some", () => {
    tela(produto());

    const tokens = classes(linha());
    expect(tokens).toEqual(expect.arrayContaining(["grid", "grid-cols-[minmax(0,1fr)_auto]"]));
    // Fileiras empilhadas no celular pedem respiro vertical declarado.
    expect(tokens).toContain("gap-y-1");
  });

  it("as três ações continuam no ⋯, na primeira fileira ao lado do nome", () => {
    tela(produto());

    const grupo = acoes();
    expect(grupo).not.toBe(linha());
    expect(grupo.parentElement).toBe(linha());
    expect(classes(grupo)).toEqual(expect.arrayContaining(["max-lg:col-start-2", "max-lg:row-start-1"]));

    abrirAcoes();
    for (const id of ["editar-IP15", "abrir-fotos-IP15", "alternar-IP15"]) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
    expect(screen.getByTestId("alternar-IP15")).toHaveTextContent("Desativar");
    expect(screen.getByTestId("abrir-fotos-IP15")).toHaveTextContent("Fotos (0)");
  });

  it("o nome fica na primeira coluna, em caixa que encolhe com reticências", () => {
    const p = produto();
    tela(p);

    const nome = screen.getByText(p.nome);
    expect(nome).toHaveClass("truncate");
    const caixa = nome.parentElement as HTMLElement;
    expect(classes(caixa)).toContain("min-w-0");
    const coluna = caixa.parentElement as HTMLElement;
    expect(classes(coluna)).toContain("min-w-0");
    expect(coluna.parentElement).toBe(linha());
    expect(linha().firstElementChild).toBe(coluna);

    // O preço é célula da própria linha (fileira de baixo no celular).
    const esperado = formatCents(p.preco_cents, p.moeda).replace(/\s/g, " ");
    const preco = screen.getByText(
      (_, el) =>
        el?.tagName === "SPAN" && (el.textContent ?? "").replace(/ /g, " ") === esperado,
    );
    expect(preco.parentElement).toBe(linha());
  });

  it("de lg para cima a grade é a do protótipo: nada de coluna única no desktop", () => {
    tela(produto());

    const tokens = classes(linha());
    expect(tokens.some((c) => c.startsWith("lg:grid-cols-["))).toBe(true);
    for (const token of tokens) {
      expect(["flex-col", "w-full"]).not.toContain(token);
    }
  });

  it("sem permissão de edição a linha não ganha o ⋯ — e continua cabendo", () => {
    tela(produto(), false);

    expect(screen.queryByTestId("acoes-IP15")).toBeNull();
    expect(screen.queryByTestId("alternar-IP15")).toBeNull();
    expect(classes(linha())).toContain("grid-cols-[minmax(0,1fr)_auto]");
  });
});
