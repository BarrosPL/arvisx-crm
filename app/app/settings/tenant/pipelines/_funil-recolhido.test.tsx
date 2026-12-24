/**
 * CADA FUNIL RECOLHIDO, UM ABERTO POR VEZ (#4083).
 *
 * ─── O defeito ──────────────────────────────────────────────────────────────
 *
 * A tela «Etapas do funil» monta um card por funil, e cada card vinha com TODAS
 * as etapas editáveis e o mapeamento do assistente abertos. Com ~10 funis (o
 * caso de quem pediu, na comunidade) a página virava um rolo: para chegar ao
 * terceiro funil era preciso atravessar dois funis inteiros de formulário.
 *
 * ─── O que estes testes trancam ────────────────────────────────────────────
 *
 * Recolhido é o padrão e o nome continua à vista; abrir um RECOLHE o outro
 * (é acordeão, não N gavetas independentes); clicar de novo no mesmo FECHA (não
 * existe funil travado aberto); com um funil só a tela nasce como era antes; o
 * cabeçalho é um botão de verdade (`Enter`/`Espaço`, `aria-expanded`); e o que
 * estava editável continua editável — o teste de edição usa a `StagesSection`
 * de VERDADE, não um dublê, porque «recolher só esconde» é a promessa que
 * precisa de prova.
 */
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import type { EstadoDoMapeamento, EtapaDoFunil } from "@/hooks/pipelines/useAgentMapping";

vi.mock("@/lib/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("@/app/actions/settings/updatePipelineConfig", () => ({
  updatePipelineConfig: vi.fn(async () => ({ ok: true })),
}));
/**
 * O MAPEAMENTO vira dublê: ele fala com a mesma rota e não é o alvo aqui — o
 * que este arquivo mede é o que o recolhimento mostra ou esconde. O resto do
 * módulo (a mensagem de erro que a seção de etapas importa) continua REAL.
 */
const dublesDoMapeamento = vi.hoisted(() => ({ usarDeVerdade: false }));
vi.mock("./_mapping", async () => {
  const real = await vi.importActual<typeof import("./_mapping")>("./_mapping");
  return {
    ...real,
    AgentMappingSection: (props: Parameters<typeof real.AgentMappingSection>[0]) =>
      dublesDoMapeamento.usarDeVerdade ? (
        <real.AgentMappingSection {...props} />
      ) : (
        <div data-testid="mapeamento-do-agente" />
      ),
  };
});

// Polyfills que o Radix Select exige e o jsdom não tem.
window.HTMLElement.prototype.scrollIntoView = vi.fn();
window.HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
window.HTMLElement.prototype.setPointerCapture = vi.fn();
window.HTMLElement.prototype.releasePointerCapture = vi.fn();
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import { toast } from "sonner";

import { apiClient } from "@/lib/api/client";
import { PipelinesClient, type PipelineRow } from "./_client";

const DONO = "11111111-1111-4111-8111-111111111111";
const FILIAL = "22222222-2222-4222-8222-222222222222";

const VAZIO = {
  new: null,
  contacted: null,
  qualifying: null,
  qualified: null,
  negotiating: null,
  won: null,
  lost: null,
};

/** As etapas do funil, prefixadas para que as duas seções não colidam em testid. */
function etapas(prefixo: string): EtapaDoFunil[] {
  return [
    { id: `${prefixo}-1`, name: "Novo contato", is_won: false, is_lost: false },
    { id: `${prefixo}-2`, name: "Em conversa", is_won: false, is_lost: false },
    { id: `${prefixo}-3`, name: "Fechado", is_won: true, is_lost: false },
  ];
}

function estado(e: EtapaDoFunil[]): EstadoDoMapeamento {
  return { etapas: e, mapeamento: { ...VAZIO } };
}

function funil(id: string, nome: string): PipelineRow {
  return {
    id,
    name: nome,
    slug: nome.toLowerCase().replace(/\s+/g, "-"),
    vocabulary: null,
    settings: null,
  };
}

const VENDAS = funil(DONO, "Vendas");
const LOCACAO = funil(FILIAL, "Locação");

function montar(
  pipelines: PipelineRow[] = [VENDAS, LOCACAO],
  { podeEditarConfig = false }: { podeEditarConfig?: boolean } = {},
) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <PipelinesClient pipelines={pipelines} podeEditarConfig={podeEditarConfig} />
    </QueryClientProvider>,
  );
}

/** O corpo de um funil — o que o seletor mostra e esconde. */
const corpoDe = (id: string) => screen.getByTestId(`corpo-do-funil-${id}`);

function comMovimentoReduzido(reduzido: boolean) {
  window.matchMedia = vi.fn(() => ({ matches: reduzido })) as never;
}

beforeEach(() => {
  vi.clearAllMocks();
  comMovimentoReduzido(false);
  vi.mocked(apiClient.get).mockImplementation((async (rota: string) => {
    if (String(rota).includes(DONO)) return { data: estado(etapas("d")) };
    if (String(rota).includes(FILIAL)) return { data: estado(etapas("f")) };
    return { data: {} };
  }) as never);
});

afterEach(() => {
  // A âncora é global: sem limpar, um caso abriria o funil do caso anterior.
  window.history.replaceState(null, "", "/");
});

/**
 * UM FUNIL POR VEZ (#4083), agora pelo SELETOR do topo (protótipo
 * `#/funil/configurar/etapas`, 22/12). O pedido continua atendido do mesmo
 * jeito: com muitos funis a tela não vira um rolo, porque só o escolhido
 * aparece; o resto fica escondido (sem desmontar) até alguém escolhê-lo.
 */
async function escolherFunil(nome: string, user = userEvent.setup()) {
  await user.click(screen.getByRole("combobox", { name: "Funil" }));
  await user.click(await screen.findByRole("option", { name: nome }));
}

describe("a tela dos funis — um funil à vista por vez, pelo seletor", () => {
  it("com mais de um funil, só o primeiro aparece — o outro fica escondido", async () => {
    montar();

    await waitFor(() => expect(screen.getByTestId("nome-d-1")).toBeInTheDocument());
    expect(screen.getByTestId("nome-d-1")).toBeVisible();
    // ⚠️ A LINHA DO DEFEITO (#4083): os dois funis abertos empurravam a tela
    // para baixo. O segundo não aparece.
    expect(screen.getByTestId("nome-f-1")).not.toBeVisible();
    expect(corpoDe(DONO).hidden).toBe(false);
    expect(corpoDe(FILIAL).hidden).toBe(true);

    // O NOME do funil à vista está no seletor.
    expect(screen.getByRole("combobox", { name: "Funil" })).toHaveTextContent("Vendas");
    // O mapeamento do agente do escondido vai junto.
    expect(within(corpoDe(FILIAL)).getByTestId("mapeamento-do-agente")).not.toBeVisible();
  });

  it("escolher outro funil ESCONDE o anterior — nunca dois à vista", async () => {
    montar();
    const user = userEvent.setup();

    await escolherFunil("Locação", user);
    expect(corpoDe(FILIAL).hidden).toBe(false);
    expect(corpoDe(DONO).hidden).toBe(true);

    await escolherFunil("Vendas", user);
    expect(corpoDe(DONO).hidden).toBe(false);
    expect(corpoDe(FILIAL).hidden).toBe(true);
    expect([corpoDe(DONO), corpoDe(FILIAL)].filter((c) => !c.hidden)).toHaveLength(1);
  });

  it("o seletor oferece TODOS os funis, pelo nome", async () => {
    montar();
    await userEvent.setup().click(screen.getByRole("combobox", { name: "Funil" }));
    const lista = await screen.findByRole("listbox");
    expect(within(lista).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Vendas",
      "Locação",
    ]);
  });

  it("com UM funil só, ele está à vista", async () => {
    montar([VENDAS]);
    expect(corpoDe(DONO).hidden).toBe(false);
    expect(within(corpoDe(DONO)).getByTestId("mapeamento-do-agente")).toBeVisible();
  });

  it("o seletor funciona pelo teclado: Enter abre, seta escolhe, Enter confirma", async () => {
    montar();
    const user = userEvent.setup();
    const seletor = screen.getByRole("combobox", { name: "Funil" });

    seletor.focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("listbox");
    await user.keyboard("{ArrowDown}{Enter}");

    await waitFor(() => expect(corpoDe(FILIAL).hidden).toBe(false));
    expect(corpoDe(DONO).hidden).toBe(true);
  });

  it("no funil escolhido, editar etapa continua gravando (o corpo não vira vitrine)", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    const user = userEvent.setup();

    await escolherFunil("Vendas", user);
    const campo = await within(corpoDe(DONO)).findByTestId("nome-d-1");
    expect(campo).toBeVisible();

    await user.clear(campo);
    await user.type(campo, "Primeiro contato");
    await user.click(within(corpoDe(DONO)).getByTestId("salvar-etapas"));

    // O mesmo PATCH, na mesma rota: esconder os outros não desliga nada.
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]).toEqual([
      `/api/v1/pipelines/${DONO}/stages/d-1`,
      { name: "Primeiro contato" },
    ]);
  });

  it("a âncora #mapeamento-<id> ESCOLHE o funil que ela aponta", async () => {
    // O hash do «Mudar isso» sobrevive a recarregar a página. Escondido, o alvo
    // estaria `hidden` e o link não levaria a lugar nenhum.
    window.location.hash = `#mapeamento-${FILIAL}`;
    montar();

    await waitFor(() => expect(corpoDe(FILIAL).hidden).toBe(false));
    expect(corpoDe(DONO).hidden).toBe(true);
  });

  it("a âncora #etapas-<id> também escolhe o funil", async () => {
    window.location.hash = `#etapas-${FILIAL}`;
    montar();

    await waitFor(() => expect(corpoDe(FILIAL).hidden).toBe(false));
    expect(corpoDe(DONO).hidden).toBe(true);
  });
});

describe("a tela dos funis — o editor de vocabulário do funil escolhido", () => {
  it("nasce aberto no funil à vista; «Recolher» esconde e «Editar vocabulário…» volta", async () => {
    montar([VENDAS, LOCACAO], { podeEditarConfig: true });
    const user = userEvent.setup();
    const area = () => screen.getByTestId(`area-do-editor-${DONO}`);
    expect(area().hidden).toBe(false);

    await user.click(screen.getByTestId(`abrir-editor-${DONO}`)); // Recolher
    expect(area().hidden).toBe(true);
    await user.click(
      within(corpoDe(DONO)).getByRole("button", { name: /Editar vocabulário e campos deste funil/i }),
    );
    expect(area().hidden).toBe(false);
  });
});

describe("a tela dos funis — o que acontece depois de escolher", () => {
  it("salvar o funil (lista nova, hash velho na URL) não troca o funil escolhido", async () => {
    // `updatePipelineConfig` revalida a rota e a lista chega como array NOVO; o
    // hash do «Mudar isso» continua na URL. A âncora vale só na chegada à tela.
    window.location.hash = `#mapeamento-${FILIAL}`;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const tela = (lista: PipelineRow[]) => (
      <QueryClientProvider client={qc}>
        <PipelinesClient pipelines={lista} podeEditarConfig={false} />
      </QueryClientProvider>
    );
    const { rerender } = render(tela([VENDAS, LOCACAO]));
    await waitFor(() => expect(corpoDe(FILIAL).hidden).toBe(false));

    await escolherFunil("Vendas");
    expect(corpoDe(DONO).hidden).toBe(false);

    rerender(tela([{ ...VENDAS }, { ...LOCACAO }]));

    await new Promise((fim) => setTimeout(fim, 0));
    expect(corpoDe(DONO).hidden).toBe(false);
    expect(corpoDe(FILIAL).hidden).toBe(true);
  });

  it("trocar de funil não joga fora o rascunho não salvo do anterior", async () => {
    montar();
    const user = userEvent.setup();
    const campo = await within(corpoDe(DONO)).findByTestId("nome-d-1");
    await user.clear(campo);
    await user.type(campo, "Em conversa");

    await escolherFunil("Locação", user);
    await escolherFunil("Vendas", user);

    expect(within(corpoDe(DONO)).getByTestId("nome-d-1")).toHaveValue("Em conversa");
    expect(apiClient.patch).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("a tela dos funis — chegar por âncora leva até a seção", () => {
  const rolagem = vi.mocked(window.HTMLElement.prototype.scrollIntoView);
  /** Quem foi rolado até agora: o `id` de cada elemento alvo de `scrollIntoView`. */
  const alvosDaRolagem = () => rolagem.mock.contexts.map((alvo) => (alvo as HTMLElement).id);
  /**
   * Só as rolagens de CHEGADA (até uma seção do funil). O seletor do topo é um
   * Radix Select, que rola a opção escolhida para a vista ao abrir — essa não
   * move a página e não conta.
   */
  const rolagensDeChegada = () => alvosDaRolagem().filter((id) => /^(mapeamento|etapas)-/.test(id));

  /** A leitura do funil fica presa até `soltar()`: é a janela em que a seção ainda não existe. */
  function leituraPresa(trechoDaRota: string) {
    let soltar = () => {};
    const preso = new Promise<void>((fim) => {
      soltar = fim;
    });
    vi.mocked(apiClient.get).mockImplementation((async (rota: string) => {
      if (String(rota).includes(trechoDaRota)) await preso;
      return { data: estado(etapas(String(rota).includes(DONO) ? "d" : "f")) };
    }) as never);
    return soltar;
  }

  /** Dá tempo de um efeito atrasado rolar, antes de afirmar que ele não rolou. */
  const assentar = () => new Promise((fim) => setTimeout(fim, 20));

  // A seção de VERDADE: o `id` dela só nasce um render depois da leitura (o rascunho
  // vem de um efeito). Um dublê com o `id` sempre presente aprovou uma rolagem que, na
  // tela, procurava um alvo que ainda não existia.
  beforeEach(() => {
    dublesDoMapeamento.usarDeVerdade = true;
  });

  afterEach(() => {
    dublesDoMapeamento.usarDeVerdade = false;
    Reflect.deleteProperty(window, "scrollY");
  });

  it("espera as etapas carregarem e só então rola, uma vez, até o mapeamento", async () => {
    // Só o funil fica preso: a taxa responde antes, e nada mais acorda a rolagem depois
    // dela a não ser o próprio elemento aparecer.
    const soltar = leituraPresa(`${FILIAL}/agent-mapping`);
    window.location.hash = `#mapeamento-${FILIAL}`;
    montar();

    await waitFor(() => expect(corpoDe(FILIAL).hidden).toBe(false));
    await screen.findByTestId("etapas-carregando");
    await assentar();
    expect(rolagem).not.toHaveBeenCalled();

    soltar();
    await waitFor(() => expect(alvosDaRolagem()).toEqual([`mapeamento-${FILIAL}`]));
    expect(rolagem).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
  });

  it("espera também a taxa das etapas, que empurra o mapeamento para baixo", async () => {
    const soltar = leituraPresa(`${FILIAL}/stages/win-rates`);
    window.location.hash = `#mapeamento-${FILIAL}`;
    montar();

    await screen.findByTestId(`mapeamento-${FILIAL}`);
    await assentar();
    expect(rolagem).not.toHaveBeenCalled();

    soltar();
    await waitFor(() => expect(alvosDaRolagem()).toEqual([`mapeamento-${FILIAL}`]));
  });

  it("com a taxa de outro funil chegando junto, rola com a taxa deste já na tela", async () => {
    // A resposta do funil vizinho, no mesmo instante, acordava quem escuta a cache
    // inteira antes de as linhas entrarem: a seção parava 309 px longe do topo.
    let soltar = () => {};
    const preso = new Promise<void>((fim) => {
      soltar = fim;
    });
    vi.mocked(apiClient.get).mockImplementation((async (rota: string) => {
      const prefixo = String(rota).includes(DONO) ? "d" : "f";
      if (!String(rota).includes("/win-rates")) return { data: estado(etapas(prefixo)) };
      await preso;
      return {
        data: {
          inicio: "2025-10-03T12:00:00.000Z",
          fim: "2026-10-03T12:00:00.000Z",
          dias: 365,
          truncado: false,
          minimo_de_casos: 10,
          taxas: [{ etapa_id: `${prefixo}-1`, total: 20, ganhos: 8, percentual: 40, sugestao: 40 }],
        },
      };
    }) as never);
    const taxaNaHoraDeRolar: boolean[] = [];
    rolagem.mockImplementationOnce(() => {
      taxaNaHoraDeRolar.push(document.querySelector('[data-testid="taxa-f-1"]') !== null);
    });
    window.location.hash = `#mapeamento-${FILIAL}`;
    montar();
    await screen.findByTestId(`mapeamento-${FILIAL}`);

    soltar();
    await waitFor(() => expect(taxaNaHoraDeRolar).toEqual([true]));
  });

  it("a âncora #etapas-<id> também rola", async () => {
    window.location.hash = `#etapas-${DONO}`;
    montar();

    await waitFor(() => expect(alvosDaRolagem()).toEqual([`etapas-${DONO}`]));
  });

  it("com movimento reduzido chega no mesmo lugar, sem o percurso", async () => {
    comMovimentoReduzido(true);
    window.location.hash = `#mapeamento-${FILIAL}`;
    montar();

    await waitFor(() => expect(rolagem).toHaveBeenCalledTimes(1));
    expect(rolagem).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
    expect(window.matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
  });

  it("com o funil já em cache, a chegada por âncora rola do mesmo jeito", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(["agent-mapping", DONO], estado(etapas("d")));
    window.location.hash = `#mapeamento-${DONO}`;
    render(
      <QueryClientProvider client={qc}>
        <PipelinesClient pipelines={[VENDAS]} podeEditarConfig={false} />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(alvosDaRolagem()).toEqual([`mapeamento-${DONO}`]));
  });

  it("não rola de novo: lista nova e releitura com o hash velho na URL", async () => {
    window.location.hash = `#mapeamento-${FILIAL}`;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const tela = (lista: PipelineRow[]) => (
      <QueryClientProvider client={qc}>
        <PipelinesClient pipelines={lista} podeEditarConfig={false} />
      </QueryClientProvider>
    );
    const { rerender } = render(tela([VENDAS, LOCACAO]));
    await waitFor(() => expect(rolagem).toHaveBeenCalledTimes(1));

    rerender(tela([{ ...VENDAS }, { ...LOCACAO }]));
    await qc.invalidateQueries({ queryKey: ["agent-mapping", FILIAL] });
    await qc.invalidateQueries({ queryKey: ["stage-win-rates", FILIAL] });
    // Qualquer mudança de DOM depois da chegada: quem espera o elemento já parou de olhar.
    document.body.append(document.createElement("div"));
    await assentar();

    expect(rolagem).toHaveBeenCalledTimes(1);
  });

  it("quem já rolou a página enquanto carregava não é puxado", async () => {
    const soltar = leituraPresa(FILIAL);
    window.location.hash = `#mapeamento-${FILIAL}`;
    montar();
    await waitFor(() => expect(corpoDe(FILIAL).hidden).toBe(false));

    Object.defineProperty(window, "scrollY", { configurable: true, value: 300 });
    soltar();
    await screen.findByTestId(`etapas-${FILIAL}`);
    await assentar();

    expect(rolagem).not.toHaveBeenCalled();
    expect(corpoDe(FILIAL).hidden).toBe(false);
  });

  it("escolher outro funil enquanto carrega cancela: nada esconde nem rola, nem ao voltar ao da âncora", async () => {
    const usuario = userEvent.setup();
    const soltar = leituraPresa(FILIAL);
    window.location.hash = `#mapeamento-${FILIAL}`;
    montar();
    await waitFor(() => expect(corpoDe(FILIAL).hidden).toBe(false));

    await escolherFunil("Vendas", usuario);
    soltar();
    await screen.findByTestId(`etapas-${FILIAL}`);
    await assentar();

    expect(corpoDe(DONO).hidden).toBe(false);
    expect(corpoDe(FILIAL).hidden).toBe(true);
    expect(rolagensDeChegada()).toEqual([]);

    await escolherFunil("Locação", usuario);
    await assentar();
    expect(corpoDe(FILIAL).hidden).toBe(false);
    expect(rolagensDeChegada()).toEqual([]);
  });

  it("sem âncora na URL, escolher um funil não move a página", async () => {
    montar();
    await escolherFunil("Locação");
    await screen.findByTestId(`etapas-${FILIAL}`);
    await assentar();

    expect(rolagensDeChegada()).toEqual([]);
  });
});
