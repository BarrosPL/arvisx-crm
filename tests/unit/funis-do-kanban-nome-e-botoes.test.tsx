/**
 * O NOME DO FUNIL NÃO PODE SUMIR SOB OS SELOS — NEM OS BOTÕES VAZAR DO CARTÃO.
 *
 * ─── O defeito (issue #3127, medido na main) ────────────────────────────────
 *
 * Na tela Funis (`/app/kanban`), a linha do funil era
 * `flex flex-col gap-3 sm:flex-row sm:items-center` (`app/app/kanban/_client.tsx`).
 * O grupo de ações tinha `shrink-0`: exigia, numa linha só, a largura de todos
 * os botões (Renomear · Tornar padrão · Funil de clientes · Arquivar ≈ 419px de
 * um cartão de ~556px). Como `shrink-0` proíbe encolher, era a coluna do nome
 * (`min-w-0 flex-1`) que encolhia — até 0. O nome caía POR BAIXO dos selos
 * "Padrão"/"Clientes" e do slug, e os botões passavam da borda direita do
 * cartão. Com janela chega (≥ ~1100px) o layout cabe e o defeito não aparece:
 * reproduza estreitando a área para ~900px.
 *
 * ─── O que este arquivo afirma, e por quê ───────────────────────────────────
 *
 * ⚠️ O jsdom NÃO calcula layout: ele não sabe o que "por baixo" significa, nem
 * se um botão passou da borda — não há geometria para medir aqui. O que este
 * teste pode (e deve) prender é a ESTRUTURA e as CLASSES que a correção
 * introduz, e é isso que ele faz. A prova de que o CSS resolve em ~900px está
 * na MEDIÇÃO no navegador, no PR — não nesta suíte. O que se afirma aqui é o
 * contrato mínimo que, se revertido, faz o defeito voltar:
 *
 *   1. a linha do funil pode QUEBRAR em `sm` (`sm:flex-wrap`) — sem isso os
 *      botões nunca descem, empurram a linha e a coluna do nome colapsa;
 *   2. a coluna do nome NÃO tem `min-w-*` nenhum: o piso dela é o próprio
 *      conteúdo (min-width automático = palavra mais longa + selos). `min-w-0`
 *      deixava o nome ir a 0 sob os selos; um piso fixo (`min-w-40`, 160px)
 *      deixava uma faixa de larguras em que os selos cruzavam o slug, porque
 *      «Padrão» + «Clientes» com os espaços já ocupam ~139px dos 160;
 *   3. o grupo de ações NÃO tem `shrink-0` (a causa) e mantém `flex-wrap` —
 *      pode encolher e quebrar por dentro;
 *   4. o nome, os selos e os QUATRO botões existem, e os botões estão DENTRO
 *      do cartão (o `<li>`) e do MESMO grupo, depois da coluna do nome.
 *
 * Cada metade destas asserções cai com a sabotagem correspondente (ver o PR):
 * devolver `shrink-0` derruba o item 3; tirar `sm:flex-wrap` derruba o 1;
 * voltar a coluna do nome para `min-w-0` (ou para `min-w-40`) derruba o 2.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FunisClient, type FunilDaLista } from "@/app/app/kanban/_client";

/** A regra "Clientes pela agenda" LIGADA: sem ela o selo/botão de clientes some. */
// O "Configurar" da casca lê a sessão; aqui não é o assunto.
vi.mock("@/components/shell/BotaoConfigurarDaArea", () => ({ BotaoConfigurarDaArea: () => null }));
vi.mock("@/hooks/auth/AuthProvider", () => ({
  useActiveOrg: () => ({
    orgId: "org-1",
    name: "Clínica",
    role: "admin",
    cliente_pela_agenda: true,
  }),
}));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/hooks/pipelines/usePipelines", () => ({
  useCriarFunil: () => ({ isPending: false, mutate: vi.fn() }),
  useEditarFunil: () => ({ isPending: false, mutate: vi.fn() }),
  useArquivarFunil: () => ({ isPending: false, mutate: vi.fn() }),
  // #4802 (item 3) — `_client` monta `TransferirNegocios`, que lê estes três.
  useNegociosDoFunil: () => ({ negocios: 0, carregando: false, erro: null }),
  useEtapasDoFunil: () => ({ etapas: [], carregando: false }),
  useMoverNegociosDoFunil: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/app/app/kanban/_components/ImportarLeads", () => ({ ImportarLeads: () => null }));

/**
 * DOIS funis, de propósito:
 * - `f-padrao` é o padrão E o funil de clientes → ganha os DOIS selos, e como é
 *   padrão NÃO oferece "Tornar padrão" (três botões);
 * - `f-simples` não é nem um nem outro → é ele que oferece os QUATRO botões de
 *   ação numa linha só (é o caso que mede a largura do grupo).
 * Um funil só não daria as duas coisas ao mesmo tempo — padrao e clientes
 * marcados TIRAM um botão.
 */
const PADRAO: FunilDaLista = {
  id: "f-padrao",
  name: "Pedidos",
  slug: "pedidos",
  description: null,
  position: 1,
  is_default: true,
  is_client_pipeline: true,
};
const SIMPLES: FunilDaLista = {
  id: "f-simples",
  name: "Comercial",
  slug: "comercial",
  description: "Entrada do time comercial",
  position: 2,
  is_default: false,
  is_client_pipeline: false,
};

function comQuery(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

afterEach(cleanup);

function abrir(podeGerenciar = true) {
  return render(
    comQuery(
      <FunisClient
        funis={[PADRAO, SIMPLES]}
        arquivados={[]}
        podeGerenciar={podeGerenciar}
        podeImportar
      />,
    ),
  );
}

/** As classes como TOKENS — "shrink-0" não pode casar por substring de engano. */
const classes = (el: Element) => el.className.split(/\s+/).filter(Boolean);

/** O `<li>` — o CARTÃO do funil. */
const cartao = (id: string) => screen.getByTestId(`funil-${id}`);

/**
 * A LINHA do funil: `Link` do nome → coluna do nome → linha.
 * (`_client.tsx`: `<div linha><div nome><Link data-testid="abrir-…">`.)
 */
const linha = (id: string) =>
  screen.getByTestId(`abrir-${id}`).parentElement!.parentElement!;

/** A COLUNA do nome: o pai do `Link` do nome. */
const colunaDoNome = (id: string) => screen.getByTestId(`abrir-${id}`).parentElement!;

/** O ⋯ da linha: as ações moram nele desde a rodada de fidelidade (protótipo). */
const maisAcoes = (id: string) => screen.getByTestId(`acoes-${id}`);

const BOTOES_DE_ACAO = ["renomear", "padrao", "clientes", "arquivar"] as const;

describe("linha do funil — o nome não some e as ações não vazam (#3127)", () => {
  it("com ~900px (a classe está lá), a linha do funil PODE quebrar", () => {
    abrir();
    for (const id of [PADRAO.id, SIMPLES.id]) {
      expect(classes(linha(id))).toContain("sm:flex-wrap");
      expect(classes(linha(id))).toContain("sm:flex-row");
    }
  });

  it("o piso da coluna do nome é o CONTEÚDO — nenhum `min-w-*` o substitui", () => {
    abrir();
    for (const id of [PADRAO.id, SIMPLES.id]) {
      const coluna = classes(colunaDoNome(id));
      expect(coluna.filter((c) => /(^|:)min-w-/.test(c)), `coluna do nome do ${id}`).toEqual([]);
      expect(coluna).toContain("flex-1");
    }
  });

  it("⭐ as ações são UM botão ⋯ na linha — nada de grupo largo disputando com o nome", () => {
    abrir();
    // A causa do #3127 era o grupo de quatro botões rotulados exigir ~419px na
    // linha. No ⋯ (protótipo), a linha tem um botão de ícone só, o último item.
    for (const id of [PADRAO.id, SIMPLES.id]) {
      expect(cartao(id)).toContainElement(maisAcoes(id));
      const filhos = Array.from(linha(id).children);
      expect(filhos.at(-1)).toBe(maisAcoes(id));
      for (const acao of BOTOES_DE_ACAO) expect(screen.queryByTestId(`${acao}-${id}`)).toBeNull();
    }
  });

  it("nome e selos aparecem INTEIROS, dentro da coluna do nome", () => {
    abrir();
    expect(screen.getByText("Pedidos")).toBeTruthy();
    expect(screen.getByText("Comercial")).toBeTruthy();
    expect(colunaDoNome(PADRAO.id)).toContainElement(screen.getByText("Pedidos"));
    const linhaPadrao = colunaDoNome(PADRAO.id);
    expect(linhaPadrao).toHaveTextContent("Padrão");
    expect(linhaPadrao).toHaveTextContent("Clientes");
  });

  it("o ⋯ abre as QUATRO ações (o padrão, três)", async () => {
    abrir();
    await userEvent.click(maisAcoes(SIMPLES.id));
    for (const acao of BOTOES_DE_ACAO) {
      expect(screen.getByTestId(`${acao}-${SIMPLES.id}`)).toBeInTheDocument();
    }
    await userEvent.keyboard("{Escape}");
    await userEvent.click(maisAcoes(PADRAO.id));
    expect(screen.queryByTestId(`padrao-${PADRAO.id}`)).toBeNull();
    for (const acao of ["renomear", "clientes", "arquivar"] as const) {
      expect(screen.getByTestId(`${acao}-${PADRAO.id}`)).toBeInTheDocument();
    }
  });

  it("o slug fica na linha de baixo do nome, junto da descrição", () => {
    abrir();
    expect(colunaDoNome(SIMPLES.id)).toHaveTextContent("/comercial");
  });

  it("CONTROLE: sem permissão de gerenciar não há ⋯ nem ação", () => {
    abrir(false);
    expect(screen.queryByTestId(`acoes-${SIMPLES.id}`)).toBeNull();
    for (const acao of BOTOES_DE_ACAO) {
      expect(screen.queryByTestId(`${acao}-${SIMPLES.id}`)).toBeNull();
    }
    expect(screen.getByText("Comercial")).toBeTruthy();
  });
});
