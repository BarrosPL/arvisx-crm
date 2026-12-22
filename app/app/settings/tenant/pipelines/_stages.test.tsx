/**
 * A tela das etapas do funil — o que ela OFERECE, o que ela ENVIA e o que ela
 * pergunta ANTES de mandar.
 *
 * O que estes testes medem é só o que nasce aqui, na tela: as regras de verdade
 * (quem pode ser destino, quem pode perder a marcação, quem pode ser arquivada)
 * são da API e já têm 75 testes próprios. O que não pode falhar deste lado é
 * (a) não OFERECER o que a API recusaria — em especial mandar negócios para a
 * etapa de fechamento, que os daria por vendidos; (b) avisar CITANDO O NOME
 * antes de mover a marcação; (c) nunca deixar arquivar uma etapa com negócios
 * sem dizer para onde eles vão; e (d) reler o servidor depois de tudo.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { ApiError } from "@/lib/api/types";
import type { EstadoDoMapeamento, EtapaDoFunil } from "@/hooks/pipelines/useAgentMapping";

vi.mock("@/lib/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

import { apiClient } from "@/lib/api/client";
import { toast } from "sonner";
import {
  StagesSection,
  contagemDeNegocios,
  destinosPossiveis,
  papelDaEtapa,
  patchDePapel,
  vizinhoAoMover,
} from "./_stages";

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

const PIPE = "11111111-1111-4111-8111-111111111111";

/** O funil que o gatilho semeia — o que a clínica vê no primeiro login, encurtado. */
const ETAPAS: EtapaDoFunil[] = [
  { id: "e1", name: "Carrinho abandonado", is_won: false, is_lost: false },
  { id: "e2", name: "Aguardando pagamento", is_won: false, is_lost: false },
  { id: "e3", name: "Pago", is_won: true, is_lost: false },
  { id: "e4", name: "Cancelado", is_won: false, is_lost: true },
];

const VAZIO = {
  new: null,
  contacted: null,
  qualifying: null,
  qualified: null,
  negotiating: null,
  won: null,
  lost: null,
};

function estado(
  over: Partial<EstadoDoMapeamento["mapeamento"]> = {},
  etapas: EtapaDoFunil[] = ETAPAS,
): EstadoDoMapeamento {
  return { etapas, mapeamento: { ...VAZIO, ...over } };
}

function montar() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <StagesSection pipelineId={PIPE} ancoraMapeamento={`mapeamento-${PIPE}`} />
    </QueryClientProvider>,
  );
}

/**
 * Só as leituras do FUNIL, fora a conta das demais.
 *
 * A tela lê mais de uma coisa hoje: o mapeamento do funil e, desde a #1753, a
 * taxa histórica de ganho por etapa. Contar `apiClient.get` inteiro faria um
 * número certo de releituras virar errado no dia em que a tela ganhar
 * qualquer leitura nova — e o que estes testes querem provar é que o funil foi
 * relido, não quantas consultas a página faz.
 */
function leiturasDoFunil() {
  return vi
    .mocked(apiClient.get)
    .mock.calls.filter(([rota]) => String(rota).includes("/agent-mapping"));
}

/** Abre um seletor e devolve os rótulos oferecidos. */
async function opcoesNaTela(user: ReturnType<typeof userEvent.setup>, testid: string) {
  await user.click(screen.getByTestId(testid));
  const lista = await screen.findByRole("listbox");
  return within(lista)
    .getAllByRole("option")
    .map((o) => o.textContent);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(apiClient.get).mockResolvedValue({ data: estado() });
});

describe("patchDePapel — só o que muda viaja", () => {
  it("marcar fechamento numa etapa comum manda só is_won", () => {
    expect(patchDePapel(ETAPAS[0]!, "won")).toEqual({ is_won: true });
  });

  it("marcar fechamento na etapa de PERDA solta o papel antigo junto", () => {
    // Sem `is_lost: false` o pedido seria "ganho e perda ao mesmo tempo" e a API
    // recusaria — o usuário veria um erro sobre uma combinação que ele nunca
    // pediu. (A API ainda recusa por outro motivo, e é ela que explica.)
    expect(patchDePapel(ETAPAS[3]!, "won")).toEqual({ is_won: true, is_lost: false });
  });

  it("«nada especial» numa etapa comum não gera pedido nenhum", () => {
    // Um PATCH vazio seria 422 «Nada para alterar» — erro na cara de quem
    // reabriu a lista e escolheu o que já estava lá.
    expect(patchDePapel(ETAPAS[0]!, "nenhum")).toEqual({});
  });

  it("«nada especial» na etapa de fechamento pede a desmarcação (e a API recusa)", () => {
    expect(patchDePapel(ETAPAS[2]!, "nenhum")).toEqual({ is_won: false });
    expect(papelDaEtapa(ETAPAS[2]!)).toBe("won");
  });
});

describe("destinosPossiveis — para onde os negócios podem ir", () => {
  it("exclui a própria etapa, a de fechamento e a de perda", () => {
    expect(destinosPossiveis(ETAPAS, "e1").map((e) => e.id)).toEqual(["e2"]);
  });

  it("funil sem etapa comum sobrando não oferece destino nenhum", () => {
    expect(destinosPossiveis([ETAPAS[0]!, ETAPAS[2]!, ETAPAS[3]!], "e1")).toEqual([]);
  });

  /**
   * ⚠️ AS DUAS METADES SEPARADAS, de propósito. Os testes acima morrem se
   * `!is_won && !is_lost` sair inteiro — e sobrevivem a quem remover só um dos
   * dois. São defeitos diferentes: mandar negócios para a etapa de GANHO os
   * marca vendidos com data de fechamento (`fn_crm_lead_close_on_stage`); para a
   * de PERDA, `fn_validate_lost_reason_required` levanta `22023` e o texto do
   * Postgres chega à tela.
   */
  it("a etapa de PERDA sozinha já é excluída", () => {
    const semGanho = [ETAPAS[0]!, ETAPAS[1]!, ETAPAS[3]!];
    expect(destinosPossiveis(semGanho, "e1").map((e) => e.id)).toEqual(["e2"]);
  });

  it("a etapa de GANHO sozinha já é excluída", () => {
    const semPerda = [ETAPAS[0]!, ETAPAS[1]!, ETAPAS[2]!];
    expect(destinosPossiveis(semPerda, "e1").map((e) => e.id)).toEqual(["e2"]);
  });
});

describe("contagemDeNegocios — a tela recompõe a frase, então pluraliza", () => {
  it("um lead não vira «1 leads»", () => {
    expect(contagemDeNegocios(1)).toBe("1 lead");
  });

  it("zero e muitos ficam no plural", () => {
    expect(contagemDeNegocios(0)).toBe("0 leads");
    expect(contagemDeNegocios(38)).toBe("38 leads");
  });
});

describe("vizinhoAoMover — a coluna da esquerda depois do passo", () => {
  it("subir a terceira coluna a deixa depois da PRIMEIRA", () => {
    expect(vizinhoAoMover(ETAPAS, 2, "subir")).toBe("e1");
  });

  it("subir a segunda coluna a deixa em primeiro (sem vizinha à esquerda)", () => {
    expect(vizinhoAoMover(ETAPAS, 1, "subir")).toBeNull();
  });

  it("descer a primeira coluna a deixa depois da segunda", () => {
    expect(vizinhoAoMover(ETAPAS, 0, "descer")).toBe("e2");
  });
});

/** Toca na etapa para abri-la em «Etapa selecionada» (protótipo). */
async function selecionar(user: ReturnType<typeof userEvent.setup>, id: string) {
  const fixa = { e3: "etapa-ganho", e4: "etapa-perdido" } as Record<string, string>;
  await user.click(screen.getByTestId(fixa[id] ?? `etapa-${id}`));
  return screen.findByTestId(`etapa-selecionada-${id}`);
}

describe("StagesSection — a linha se explica sozinha", () => {
  /**
   * ⭐ ACHADO DA AVALIAÇÃO DE EXPERIÊNCIA. Sem rótulo, a linha mostra um campo
   * sem nome e uma alça muda. Na lista curta do protótipo cada controle diz o
   * que é (para quem usa leitor de tela, com o NOME da etapa), e o papel da
   * coluna tem o rótulo dele em «Etapa selecionada».
   */
  it("cada controle da linha tem rótulo, e o papel aparece com nome na etapa selecionada", async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByTestId("nome-e1");

    const linha = within(screen.getByTestId("etapa-e1"));
    expect(linha.getByLabelText("Nome da etapa 1")).toBeInTheDocument();
    expect(linha.getByLabelText("Dias para alerta de parado")).toBeInTheDocument();
    expect(screen.getByTestId("arrastar-e1")).toHaveAccessibleName(
      /Carrinho abandonado, posição 1 de 2/,
    );
    expect(screen.getByTestId("arquivar-e1")).toHaveAccessibleName("Arquivar «Carrinho abandonado»");

    // Ganho e Perdido ficam na linha fixa do fim, com o nome de cada um.
    expect(screen.getByTestId("etapa-ganho")).toHaveTextContent("Pago");
    expect(screen.getByTestId("etapa-perdido")).toHaveTextContent("Cancelado");

    expect(screen.getByTestId("papel-e1")).toHaveTextContent("Normal");
    await selecionar(user, "e3");
    expect(screen.getByTestId("papel-e3")).toHaveTextContent("De fechamento (ganho)");
    expect(screen.getByText("Papel da etapa")).toBeInTheDocument();
  });
});

describe("StagesSection — renomear, criar e reordenar", () => {
  it("renomear na lista NÃO grava a cada tecla; grava no «Salvar etapas»", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    const campo = await screen.findByTestId("nome-e1");

    await user.clear(campo);
    await user.type(campo, "Primeira consulta");
    await user.tab();
    // Letras digitadas e foco fora: zero PATCH. Um por tecla gravaria "P", "Pr"…
    expect(apiClient.patch).not.toHaveBeenCalled();

    await user.click(screen.getByTestId("salvar-etapas"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]).toEqual([
      `/api/v1/pipelines/${PIPE}/stages/e1`,
      { name: "Primeira consulta" },
    ]);
  });

  it("«Salvar etapas» sem mudar nada não manda pedido nenhum", async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByTestId("nome-e1");
    await user.click(screen.getByTestId("salvar-etapas"));
    expect(apiClient.patch).not.toHaveBeenCalled();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("os dias da linha vão em horas, no PATCH da etapa", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    await user.type(await screen.findByTestId("dias-e1"), "3");
    await user.click(screen.getByTestId("salvar-etapas"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]![1]).toEqual({ expected_duration_hours: 72 });
  });

  it("«Descartar» da lista desfaz o rascunho e não grava", async () => {
    const user = userEvent.setup();
    montar();
    const campo = await screen.findByTestId("nome-e1");
    await user.clear(campo);
    await user.type(campo, "Outro nome");
    await user.click(screen.getByTestId("descartar-etapas"));
    expect(screen.getByTestId("nome-e1")).toHaveValue("Carrinho abandonado");
    expect(apiClient.patch).not.toHaveBeenCalled();
  });

  it("«Nova etapa» na lista manda o nome para o fim do funil no «Salvar etapas» e relê", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.post).mockResolvedValue({ data: { etapas: [] } });
    montar();
    await screen.findByTestId("nome-e1");

    await user.click(screen.getByTestId("nova-etapa"));
    const nova = screen.getByTestId("nova-etapa-nome");
    await user.clear(nova);
    await user.type(nova, "Retorno");
    expect(apiClient.post).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("salvar-etapas"));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.post).mock.calls[0]).toEqual([
      `/api/v1/pipelines/${PIPE}/stages`,
      { name: "Retorno" },
    ]);
    // Releitura: a etapa nova precisa aparecer sem F5.
    await waitFor(() => expect(leiturasDoFunil()).toHaveLength(2));
  });

  it("«Acrescentar etapa ao fim» manda o nome para o fim do funil e relê", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.post).mockResolvedValue({ data: { etapas: [] } });
    montar();
    await screen.findByTestId("nome-e1");

    await user.click(screen.getByTestId("acrescentar-etapa"));
    await user.type(await screen.findByTestId("nova-etapa-dialogo"), "Retorno");
    await user.click(screen.getByTestId("nova-etapa-criar"));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.post).mock.calls[0]).toEqual([
      `/api/v1/pipelines/${PIPE}/stages`,
      { name: "Retorno" },
    ]);
    await waitFor(() => expect(leiturasDoFunil()).toHaveLength(2));
  });

  it("mover uma coluna para trás manda a VIZINHA DA ESQUERDA, não um número de posição", async () => {
    const user = userEvent.setup();
    const tres: EtapaDoFunil[] = [
      ETAPAS[0]!,
      ETAPAS[1]!,
      { id: "e5", name: "Conferência", is_won: false, is_lost: false },
      ETAPAS[2]!,
      ETAPAS[3]!,
    ];
    vi.mocked(apiClient.get).mockResolvedValue({ data: estado({}, tres) });
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    await screen.findByTestId("nome-e1");

    await selecionar(user, "e5");
    await user.click(screen.getByTestId("subir-e5"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]![1]).toEqual({ depois_de: "e1" });
  });

  it("a primeira coluna não vai para trás e a última não vai para frente", async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByTestId("nome-e1");
    expect(screen.getByTestId("subir-e1")).toBeDisabled();
    expect(screen.getByTestId("descer-e1")).toBeEnabled();
    await selecionar(user, "e2");
    expect(screen.getByTestId("descer-e2")).toBeDisabled();
  });
});

describe("StagesSection — a marcação de fechamento", () => {
  async function marcarComoFechamento(user: ReturnType<typeof userEvent.setup>, id: string) {
    await selecionar(user, id);
    await user.click(screen.getByTestId(`papel-${id}`));
    await user.click(await screen.findByRole("option", { name: "De fechamento (ganho)" }));
    await user.click(screen.getByTestId(`salvar-etapa-${id}`));
  }

  it("avisa CITANDO A ETAPA que perde a marcação, e não envia antes de confirmar", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    await screen.findByTestId("nome-e1");

    await marcarComoFechamento(user, "e2");

    const aviso = await screen.findByTestId("confirmar-papel-e2");
    // O nome, não um aviso genérico: «Pago» é a coluna que vai deixar de fechar.
    expect(aviso).toHaveTextContent("Só uma etapa pode ser a de fechamento.");
    expect(aviso).toHaveTextContent("desmarca «Pago»");
    expect(apiClient.patch).not.toHaveBeenCalled();

    await user.click(screen.getByTestId("confirmar-papel-sim-e2"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]![1]).toEqual({ is_won: true });
  });

  it("cancelar o aviso não grava nada", async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByTestId("nome-e1");

    await marcarComoFechamento(user, "e2");
    await user.click(within(await screen.findByTestId("confirmar-papel-e2")).getByText("Cancelar"));

    await waitFor(() => expect(screen.queryByTestId("confirmar-papel-e2")).not.toBeInTheDocument());
    expect(apiClient.patch).not.toHaveBeenCalled();
  });

  it("funil SEM etapa de fechamento não inventa aviso — marca direto", async () => {
    const user = userEvent.setup();
    const semGanho: EtapaDoFunil[] = [
      { id: "e1", name: "Primeiro contato", is_won: false, is_lost: false },
      { id: "e2", name: "Avaliação", is_won: false, is_lost: false },
    ];
    vi.mocked(apiClient.get).mockResolvedValue({ data: estado({}, semGanho) });
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    await screen.findByTestId("nome-e2");

    await marcarComoFechamento(user, "e2");

    // Nada a desmarcar: um aviso aqui seria falso ("desmarca «undefined»").
    expect(screen.queryByTestId("confirmar-papel-e2")).not.toBeInTheDocument();
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
  });

  it("tirar a marcação: a recusa do servidor chega inteira e o seletor não mente", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockRejectedValue(
      new ApiError(
        422,
        "unprocessable_entity",
        undefined,
        "r",
        "A etapa «Pago» é a etapa de ganho deste funil e o funil precisa de uma. Marque OUTRA etapa como de ganho — a marcação se muda, não se apaga.",
      ),
    );
    montar();
    await screen.findByTestId("nome-e1");

    await selecionar(user, "e3");
    await user.click(screen.getByTestId("papel-e3"));
    await user.click(await screen.findByRole("option", { name: "Normal" }));
    await user.click(screen.getByTestId("salvar-etapa-e3"));

    expect(await screen.findByTestId("etapa-erro-e3")).toHaveTextContent(
      "a marcação se muda, não se apaga",
    );
    // O seletor volta a dizer o que o BANCO tem — deixá-lo em «Normal» faria a
    // tela afirmar um estado que não existe.
    await waitFor(() =>
      expect(screen.getByTestId("papel-e3")).toHaveTextContent("De fechamento (ganho)"),
    );
    // E releu o servidor: reenviar sobre um funil que mudou é o que o 409 pede
    // para evitar.
    await waitFor(() => expect(leiturasDoFunil()).toHaveLength(2));
  });

  /**
   * ⭐ O LINK É SOBRE O ERRO, NÃO SOBRE A LINHA. Condicionado a "esta linha tem
   * passo", um nome duplicado produzia o non sequitur "Já existe uma etapa
   * chamada «Cancelado». Ir para o mapeamento do assistente."
   */
  it("recusa de NOME não oferece o mapeamento do assistente", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.get).mockResolvedValue({ data: estado({ won: "e3" }) });
    vi.mocked(apiClient.patch).mockRejectedValue(
      new ApiError(422, "unprocessable_entity", undefined, "r", "Já existe uma etapa chamada «Cancelado» neste funil. Escolha outro nome."),
    );
    montar();
    await screen.findByTestId("nome-e1");
    await selecionar(user, "e3");
    const campo = screen.getByTestId("nome-selecionada-e3");
    await user.clear(campo);
    await user.type(campo, "Cancelado");
    await user.click(screen.getByTestId("salvar-etapa-e3"));

    const aviso = await screen.findByTestId("etapa-erro-e3");
    expect(aviso).toHaveTextContent("Escolha outro nome");
    expect(within(aviso).queryByRole("link")).toBeNull();
  });

  it("etapa que representa um passo do assistente oferece o caminho para desfazer o vínculo", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.get).mockResolvedValue({ data: estado({ won: "e3" }) });
    montar();
    await screen.findByTestId("nome-e1");
    await selecionar(user, "e3");
    const linha = await screen.findByTestId("passo-de-e3");
    expect(linha).toHaveTextContent("O assistente usa esta etapa para ganho.");
    expect(within(linha).getByRole("link")).toHaveAttribute("href", `#mapeamento-${PIPE}`);
  });
});

describe("StagesSection — arquivar", () => {
  it("pede confirmação antes de tirar a coluna do quadro", async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByTestId("nome-e1");

    await user.click(screen.getByTestId("arquivar-e1"));
    // Nada foi enviado só por clicar na lixeira: uma coluna some do quadro
    // sem tela para desfazer.
    expect(apiClient.delete).not.toHaveBeenCalled();
    const painel = await screen.findByTestId("arquivar-painel-e1");
    expect(painel).toHaveTextContent("A coluna sai do quadro");
    // Honestidade: não existe tela que desarquive. Dizer isso ANTES é a
    // diferença entre uma escolha e uma armadilha.
    expect(painel).toHaveTextContent("não dá para trazer a coluna de volta por aqui");

    vi.mocked(apiClient.delete).mockResolvedValue({ data: { etapas: [] } });
    await user.click(screen.getByTestId("arquivar-confirmar-e1"));
    await waitFor(() => expect(apiClient.delete).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.delete).mock.calls[0]![0]).toBe(
      `/api/v1/pipelines/${PIPE}/stages/e1`,
    );
  });

  it("o «Arquivar» da etapa selecionada abre a MESMA confirmação", async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByTestId("nome-e1");
    await user.click(screen.getByTestId("arquivar-selecionada-e1"));
    expect(await screen.findByTestId("arquivar-painel-e1")).toHaveTextContent(
      "A coluna sai do quadro",
    );
    expect(apiClient.delete).not.toHaveBeenCalled();
  });

  it("com leads: pergunta o destino com a CONTAGEM do servidor e não deixa arquivar sem ele", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.delete).mockRejectedValueOnce(
      new ApiError(
        422,
        "unprocessable_entity",
        { negocios: 38, precisa_destino: true },
        "r",
        "A etapa «Carrinho abandonado» tem 38 negócios. Escolha para qual etapa eles vão antes de arquivá-la.",
      ),
    );
    montar();
    await screen.findByTestId("nome-e1");

    await user.click(screen.getByTestId("arquivar-e1"));
    await user.click(screen.getByTestId("arquivar-confirmar-e1"));

    expect(await screen.findByTestId("arquivar-pergunta-e1")).toHaveTextContent(
      "38 leads estão nesta etapa. Para onde eles vão?",
    );
    // ⭐ Sem destino escolhido, arquivar NÃO é oferecido: perder o rastro de 38
    // leads não pode ser um clique de distância.
    expect(screen.getByTestId("arquivar-confirmar-e1")).toBeDisabled();

    // ⭐ E o destino nunca inclui fechamento nem perda: mandar os leads para
    // «Pago» os daria por vendidos, com data de fechamento.
    expect(await opcoesNaTela(user, "destino-e1")).toEqual(["Aguardando pagamento"]);
    await user.click(await screen.findByRole("option", { name: "Aguardando pagamento" }));

    vi.mocked(apiClient.delete).mockResolvedValue({ data: { etapas: [] } });
    await waitFor(() => expect(screen.getByTestId("arquivar-confirmar-e1")).toBeEnabled());
    await user.click(screen.getByTestId("arquivar-confirmar-e1"));

    await waitFor(() => expect(apiClient.delete).toHaveBeenCalledTimes(2));
    expect(vi.mocked(apiClient.delete).mock.calls[1]![0]).toBe(
      `/api/v1/pipelines/${PIPE}/stages/e1?destino=e2`,
    );
  });

  it("com leads e SEM destino possível: diz o beco em vez de oferecer um seletor vazio", async () => {
    const user = userEvent.setup();
    const soDesfecho: EtapaDoFunil[] = [ETAPAS[0]!, ETAPAS[2]!, ETAPAS[3]!];
    vi.mocked(apiClient.get).mockResolvedValue({ data: estado({}, soDesfecho) });
    vi.mocked(apiClient.delete).mockRejectedValue(
      new ApiError(422, "unprocessable_entity", { negocios: 4, precisa_destino: true }, "r", "…tem 4 negócios…"),
    );
    montar();
    await screen.findByTestId("nome-e1");

    await user.click(screen.getByTestId("arquivar-e1"));
    await user.click(screen.getByTestId("arquivar-confirmar-e1"));

    expect(await screen.findByTestId("arquivar-sem-destino-e1")).toHaveTextContent(
      "Crie uma etapa antes de arquivar «Carrinho abandonado»",
    );
    expect(screen.queryByTestId("destino-e1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("arquivar-confirmar-e1")).not.toBeInTheDocument();
  });

  /**
   * ⚠️ A ETAPA DE FECHAMENTO TEM LEADS NA FIXTURE, E ISSO É O TESTE: com
   * `negocios: 0` o caso passaria mesmo sem a regra. «Pago» com 12 leads
   * fechados é o estado NORMAL de um funil em uso, e é aí que a diferença
   * aparece: sem a regra, a tela engole a explicação do servidor e oferece
   * mover 12 leads fechados para outra coluna.
   */
  it("arquivar a etapa de fechamento COM leads: explica, e não pergunta destino nenhum", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.delete).mockRejectedValue(
      new ApiError(
        422,
        "unprocessable_entity",
        { negocios: 12, precisa_destino: false },
        "r",
        "«Pago» é a etapa de ganho deste funil. Marque OUTRA etapa como de ganho antes de arquivar esta — senão os negócios continuariam indo parar numa coluna fora do quadro.",
      ),
    );
    montar();
    await screen.findByTestId("nome-e1");

    await selecionar(user, "e3");
    await user.click(screen.getByTestId("arquivar-selecionada-e3"));
    await user.click(screen.getByTestId("arquivar-confirmar-e3"));

    expect(await screen.findByTestId("arquivar-erro-e3")).toHaveTextContent(
      "Marque OUTRA etapa como de ganho antes de arquivar esta",
    );
    expect(screen.queryByTestId("destino-e3")).not.toBeInTheDocument();
    expect(screen.queryByTestId("arquivar-pergunta-e3")).not.toBeInTheDocument();
  });

  /**
   * ⭐ A SEGUNDA IRREVERSIBILIDADE. `validarArquivamento` NÃO olha
   * `agent_stage_hint`, e o DELETE não limpa o hint: arquivar desliga o passo
   * do assistente em silêncio. A confirmação tem de dizer isso.
   */
  it("⭐ avisa que arquivar desliga o passo do assistente — citando o passo", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.get).mockResolvedValue({ data: estado({ negotiating: "e2" }) });
    montar();
    await screen.findByTestId("nome-e1");

    await user.click(screen.getByTestId("arquivar-e2"));
    const aviso = await screen.findByTestId("arquivar-perde-passo-e2");
    expect(aviso).toHaveTextContent("assistente usa para em negociação");
    expect(aviso).toHaveTextContent("para de mover o card nesse passo");
    expect(within(aviso).getByRole("link")).toHaveAttribute("href", `#mapeamento-${PIPE}`);
  });

  it("etapa sem vínculo com o assistente não ganha aviso que não se aplica", async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByTestId("nome-e1");
    await user.click(screen.getByTestId("arquivar-e1"));
    await screen.findByTestId("arquivar-painel-e1");
    expect(screen.queryByTestId("arquivar-perde-passo-e1")).not.toBeInTheDocument();
  });

  it("com UM lead a frase não vira «1 leads estão»", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.delete).mockRejectedValue(
      new ApiError(422, "unprocessable_entity", { negocios: 1, precisa_destino: true }, "r", "…tem 1 negócio…"),
    );
    montar();
    await screen.findByTestId("nome-e1");

    await user.click(screen.getByTestId("arquivar-e1"));
    await user.click(screen.getByTestId("arquivar-confirmar-e1"));
    const pergunta = await screen.findByTestId("arquivar-pergunta-e1");
    expect(pergunta).toHaveTextContent("1 lead está nesta etapa. Para onde ele vai?");
    expect(pergunta).not.toHaveTextContent("1 leads");
  });

  /**
   * ⭐ A tela reage ao que o SERVIDOR disse, não ao que ela deduz: uma recusa
   * que não pede destino chega inteira, mesmo com leads na etapa.
   */
  it("recusa que NÃO pede destino chega inteira, mesmo com leads na etapa", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.delete).mockRejectedValue(
      new ApiError(
        409,
        "state_conflict",
        { negocios: 7, precisa_destino: false },
        "r",
        "«Carrinho abandonado» mudou de papel neste funil enquanto você editava.",
      ),
    );
    montar();
    await screen.findByTestId("nome-e1");

    await user.click(screen.getByTestId("arquivar-e1"));
    await user.click(screen.getByTestId("arquivar-confirmar-e1"));
    expect(await screen.findByTestId("arquivar-erro-e1")).toHaveTextContent("mudou de papel");
    expect(screen.queryByTestId("arquivar-pergunta-e1")).not.toBeInTheDocument();
  });

  it("erro 500 não vaza texto do Postgres para o dono da clínica", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.delete).mockRejectedValue(
      new ApiError(
        500,
        "internal_error",
        undefined,
        "r",
        'update on table "crm_leads" violates foreign key constraint',
      ),
    );
    montar();
    await screen.findByTestId("nome-e1");

    await user.click(screen.getByTestId("arquivar-e1"));
    await user.click(screen.getByTestId("arquivar-confirmar-e1"));

    const aviso = await screen.findByTestId("arquivar-erro-e1");
    expect(aviso).not.toHaveTextContent("violates");
    expect(aviso).not.toHaveTextContent("crm_leads");
    expect(aviso).toHaveTextContent("Não deu para salvar");
  });
});

describe("StagesSection — a etapa que avisa na Central (migration 0440)", () => {
  it("a chave vem desligada e ligá-la manda só `avisar_na_central: true` para AQUELA etapa", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    await screen.findByTestId("nome-e1");
    await selecionar(user, "e2");
    const chave = screen.getByTestId("avisar-e2");
    expect(chave).toHaveAttribute("aria-checked", "false");
    // Rótulo com o NOME da etapa: "Avisar" sozinho não diz de qual coluna é.
    expect(chave).toHaveAccessibleName(/«Aguardando pagamento»/);

    await user.click(chave);
    expect(apiClient.patch).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("salvar-etapa-e2"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]![0]).toContain(`/stages/e2`);
    expect(vi.mocked(apiClient.patch).mock.calls[0]![1]).toEqual({ avisar_na_central: true });
  });

  it("a etapa marcada no servidor aparece ligada, e desligar manda `false`", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.get).mockResolvedValue({
      data: estado({}, ETAPAS.map((e) => (e.id === "e2" ? { ...e, avisar_na_central: true } : e))),
    });
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    expect(await screen.findByTestId("avisar-e1")).toHaveAttribute("aria-checked", "false");
    await selecionar(user, "e2");
    const chave = screen.getByTestId("avisar-e2");
    expect(chave).toHaveAttribute("aria-checked", "true");

    await user.click(chave);
    await user.click(screen.getByTestId("salvar-etapa-e2"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]![1]).toEqual({ avisar_na_central: false });
  });
});

describe("StagesSection — o agente que atende em cada etapa (A15)", () => {
  const AGENTES = [
    { id: "ag-curadoria", name: "Curadoria" },
    { id: "ag-acompanhamento", name: "Acompanhamento" },
  ];
  function servidor(etapas: EtapaDoFunil[] = ETAPAS) {
    vi.mocked(apiClient.get).mockImplementation(async (rota: string) =>
      String(rota).includes("/api/v1/ai/agents") ? { data: AGENTES } : { data: estado({}, etapas) },
    );
  }

  it("a etapa sem agente mostra «O roteador decide» e escolher um agente manda só `agent_id` dessa etapa", async () => {
    const user = userEvent.setup();
    servidor();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    await screen.findByTestId("nome-e1");
    await selecionar(user, "e2");
    const seletor = screen.getByTestId("agente-e2");
    expect(seletor).toHaveTextContent("O roteador decide");

    await user.click(seletor);
    await user.click(await screen.findByRole("option", { name: "Curadoria" }));
    await user.click(screen.getByTestId("salvar-etapa-e2"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]![0]).toContain("/stages/e2");
    expect(vi.mocked(apiClient.patch).mock.calls[0]![1]).toEqual({ agent_id: "ag-curadoria" });
  });

  it("a etapa que já tem agente o mostra, e voltar para «O roteador decide» manda `agent_id: null`", async () => {
    const user = userEvent.setup();
    servidor(ETAPAS.map((e) => (e.id === "e2" ? { ...e, agent_id: "ag-acompanhamento" } : e)));
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    expect(await screen.findByTestId("agente-e1")).toHaveTextContent("O roteador decide");
    await selecionar(user, "e2");
    await waitFor(() => expect(screen.getByTestId("agente-e2")).toHaveTextContent("Acompanhamento"));

    await user.click(screen.getByTestId("agente-e2"));
    await user.click(await screen.findByRole("option", { name: "O roteador decide" }));
    await user.click(screen.getByTestId("salvar-etapa-e2"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]![1]).toEqual({ agent_id: null });
  });
});

describe("StagesSection — a janela de esfriando, em dias ou horas (#1532)", () => {
  /** A primeira etapa, já com uma janela gravada (ou sem nenhuma). */
  function comJanela(horas: number | null) {
    const etapas = ETAPAS.map((e) => (e.id === "e1" ? { ...e, expected_duration_hours: horas } : e));
    vi.mocked(apiClient.get).mockResolvedValue({ data: estado({}, etapas) });
  }

  it("2 dias vão como 48 horas, num PATCH só, no «Salvar etapa»", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    comJanela(null);
    montar();
    const campo = await screen.findByTestId("janela-e1");

    await user.type(campo, "2");
    await user.tab();
    // Sair do campo não grava: o PATCH sai inteiro no «Salvar etapa».
    expect(apiClient.patch).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("salvar-etapa-e1"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]).toEqual([
      `/api/v1/pipelines/${PIPE}/stages/e1`,
      { expected_duration_hours: 48 },
    ]);
  });

  it("em horas, 54 vai como 54", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    comJanela(null);
    montar();
    const campo = await screen.findByTestId("janela-e1");
    await user.click(screen.getByTestId("janela-unidade-e1"));
    await user.click(await screen.findByRole("option", { name: "horas" }));
    await user.type(campo, "54");
    await user.click(screen.getByTestId("salvar-etapa-e1"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]![1]).toEqual({ expected_duration_hours: 54 });
  });

  it("esvaziar a janela gravada manda null — a etapa volta ao padrão", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    comJanela(48);
    montar();
    const campo = await screen.findByTestId("janela-e1");
    expect(campo).toHaveValue("2");

    await user.clear(campo);
    await user.click(screen.getByTestId("salvar-etapa-e1"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]![1]).toEqual({ expected_duration_hours: null });
  });

  it.each([
    ["0 dias", "0"],
    ["366 dias", "366"],
  ])("%s fica fora da régua: não grava e avisa", async (_rotulo, d) => {
    const user = userEvent.setup();
    comJanela(null);
    montar();
    await user.type(await screen.findByTestId("janela-e1"), d);
    await user.click(screen.getByTestId("salvar-etapa-e1"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(apiClient.patch).not.toHaveBeenCalled();
  });

  it("«Descartar» desfaz o rascunho e não grava", async () => {
    const user = userEvent.setup();
    comJanela(48);
    montar();
    const campo = await screen.findByTestId("janela-e1");

    await user.clear(campo);
    await user.type(campo, "5");
    await user.click(screen.getByTestId("descartar-etapa-e1"));
    expect(apiClient.patch).not.toHaveBeenCalled();
    expect(screen.getByTestId("janela-e1")).toHaveValue("2");
  });
});

describe("StagesSection — «Descartar» desfaz o rascunho do nome e da chance (#2164)", () => {
  it("no nome: «Descartar» desfaz o rascunho e NÃO manda PATCH", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    const campo = await screen.findByTestId("nome-selecionada-e1");

    await user.clear(campo);
    await user.type(campo, "Carrinho abandonadoX");
    await user.click(screen.getByTestId("descartar-etapa-e1"));
    expect(apiClient.patch).not.toHaveBeenCalled();
    expect(screen.getByTestId("nome-selecionada-e1")).toHaveValue("Carrinho abandonado");
  });

  it("na chance: «Descartar» desfaz o rascunho e NÃO manda PATCH", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    const campo = await screen.findByTestId("probabilidade-e1");

    await user.type(campo, "40");
    await user.click(screen.getByTestId("descartar-etapa-e1"));
    expect(apiClient.patch).not.toHaveBeenCalled();
    expect(screen.getByTestId("probabilidade-e1")).toHaveValue("");
  });

  it("controle: «Salvar etapa» grava o nome", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    const campo = await screen.findByTestId("nome-selecionada-e1");

    await user.clear(campo);
    await user.type(campo, "Primeira consulta");
    await user.click(screen.getByTestId("salvar-etapa-e1"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]).toEqual([
      `/api/v1/pipelines/${PIPE}/stages/e1`,
      { name: "Primeira consulta" },
    ]);
  });

  it("controle: «Salvar etapa» grava a chance", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    await user.type(await screen.findByTestId("probabilidade-e1"), "40");
    await user.click(screen.getByTestId("salvar-etapa-e1"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]).toEqual([
      `/api/v1/pipelines/${PIPE}/stages/e1`,
      { win_probability: 40 },
    ]);
  });

  it("chance fora de 0 a 100 é recusada na tela", async () => {
    const user = userEvent.setup();
    montar();
    await user.type(await screen.findByTestId("probabilidade-e1"), "140");
    await user.click(screen.getByTestId("salvar-etapa-e1"));
    expect(toast.error).toHaveBeenCalledWith("A chance de fechamento vai de 0 a 100.");
    expect(apiClient.patch).not.toHaveBeenCalled();
  });

  it("apagar a chance gravada manda null (#2999: só funciona se a leitura trouxer o valor)", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    const etapas = ETAPAS.map((e) => (e.id === "e1" ? { ...e, win_probability: 40 } : e));
    vi.mocked(apiClient.get).mockResolvedValue({ data: estado({}, etapas) });
    montar();
    const campo = await screen.findByTestId("probabilidade-e1");
    expect(campo).toHaveValue("40");

    await user.clear(campo);
    await user.click(screen.getByTestId("salvar-etapa-e1"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]).toEqual([
      `/api/v1/pipelines/${PIPE}/stages/e1`,
      { win_probability: null },
    ]);
  });
});

describe("taxa histórica por etapa — a contagem ao lado do campo (#1753)", () => {
  /**
   * A proposta não é modelo: é CONTAR quantos dos que passaram por cada etapa
   * foram ganhos, mostrar a conta ao gestor e deixar a decisão de gravar com
   * quem opera. Aqui se mede o que a tela faz com esse número:
   *
   * (a) mostra G/N na etapa CERTA, com o período de onde o número veio;
   * (b) etapa sem histórico diz «sem dados» e nunca «0%»;
   * (c) abaixo da amostra (`MINIMO_DE_CASOS`) a fração aparece e o convite some;
   * (d) o convite grava pelo MESMO caminho de digitar no campo — nada de rota
   *     nova de escrita, nada de `crm_lead_scores`.
   *
   * Os dados vêm da rota `win-rates`; as outras leituras seguem devolvendo o
   * funil, e é por isso que o mock despacha pela URL — um corpo de outra rota
   * parado nesta chave não pode virar «sem dados» na tela.
   */
  const ETAPAS_TAXA: EtapaDoFunil[] = [
    { id: "e1", name: "Novo", is_won: false, is_lost: false },
    { id: "e2", name: "Proposta", is_won: false, is_lost: false },
    { id: "e5", name: "Sem histórico", is_won: false, is_lost: false },
    { id: "e3", name: "Pago", is_won: true, is_lost: false },
    { id: "e4", name: "Cancelado", is_won: false, is_lost: true },
  ];

  const RESPOSTA = {
    inicio: "2025-10-03T12:00:00.000Z",
    fim: "2026-10-03T12:00:00.000Z",
    dias: 365,
    truncado: false,
    minimo_de_casos: 10,
    taxas: [
      { etapa_id: "e1", total: 20, ganhos: 8, percentual: 40, sugestao: 40 },
      { etapa_id: "e2", total: 7, ganhos: 3, percentual: 43, sugestao: null },
      { etapa_id: "e5", total: 0, ganhos: 0, percentual: null, sugestao: null },
    ],
    // #2032 — a etapa ATUAL, que é OUTRA população da `taxas` acima.
    tempo_na_etapa: {
      medida: "etapa atual",
      ancora: "crm_leads.stage_changed_at (created_at de reserva)",
      base: "negócios que estão na etapa AGORA — fora da janela de dias",
      amostra: 3,
      limite: 1000,
      truncado: false,
      etapas: [
        // Quem está NA etapa: 2 há 216 h (9 dias) — a frase é destes.
        { etapa_id: "e1", quantidade: 2, horas_media: 216, horas_mediana: 216, com_carimbo: 2, sem_carimbo: 0 },
        // Vazia: sem frase, e nunca «0 h».
        { etapa_id: "e2", quantidade: 0, horas_media: null, horas_mediana: null, com_carimbo: 0, sem_carimbo: 0 },
        // Ganho: tem gente, mas a coluna não segura trabalho em curso.
        { etapa_id: "e3", quantidade: 5, horas_media: 10, horas_mediana: 10, com_carimbo: 5, sem_carimbo: 0 },
      ],
    },
  };

  /**
   * `Partial` porque o corpo pode ser o de uma leitura em CACHE anterior ao
   * bloco `tempo_na_etapa` (#2032) — a tela tem de ler ambos sem erro de tipo.
   */
  function montarTaxa(resposta: Partial<typeof RESPOSTA> = RESPOSTA) {
    vi.mocked(apiClient.get).mockImplementation((async (rota: string) =>
      rota.includes("/win-rates")
        ? { data: resposta }
        : { data: estado({}, ETAPAS_TAXA) }) as never);
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return render(
      <QueryClientProvider client={qc}>
        <StagesSection pipelineId={PIPE} ancoraMapeamento={`mapeamento-${PIPE}`} />
      </QueryClientProvider>,
    );
  }

  it("lê a taxa pela rota nova, e não pela leitura do funil", async () => {
    montarTaxa();
    await screen.findByTestId("taxa-e1");
    const urls = vi.mocked(apiClient.get).mock.calls.map(([rota]) => String(rota));
    expect(urls.some((u) => u.includes(`/api/v1/pipelines/${PIPE}/stages/win-rates`))).toBe(true);
  });

  it("mostra G/N na etapa certa, com a origem do número (o período)", async () => {
    montarTaxa();
    const linha = await screen.findByTestId("taxa-e1");
    expect(linha).toHaveTextContent(
      "20 leads encerrados passaram por esta etapa; 8 foram ganhos (40%).",
    );
    expect(linha).toHaveTextContent("Período: de 03/10/2025 a 03/10/2026");
    // A etapa certa: a de Proposta (e2) tem a conta DELA, não esta.
    await selecionar(userEvent.setup(), "e2");
    expect(screen.getByTestId("taxa-e2")).toHaveTextContent("7 leads");
    expect(screen.getByTestId("taxa-e2")).not.toHaveTextContent("20 leads");
  });

  it("abaixo da amostra a contagem fica e o convite some", async () => {
    montarTaxa();
    expect(await screen.findByTestId("usar-taxa-e1")).toBeInTheDocument();
    await selecionar(userEvent.setup(), "e2");
    const linha = await screen.findByTestId("taxa-e2");
    expect(linha).toHaveTextContent(
      "7 leads encerrados passaram por esta etapa; 3 foram ganhos (43%). Poucos casos para sugerir.",
    );
    expect(screen.queryByTestId("usar-taxa-e2")).not.toBeInTheDocument();
  });

  it("etapa sem histórico diz «sem dados», nunca 0%", async () => {
    montarTaxa();
    await screen.findByTestId("taxa-e1");
    await selecionar(userEvent.setup(), "e5");
    const semDados = await screen.findByTestId("taxa-e5");
    expect(semDados).toHaveTextContent(
      "Sem dados no período — nenhum lead encerrado passou por esta etapa.",
    );
    expect(semDados).not.toHaveTextContent("0%");
    expect(screen.queryByTestId("usar-taxa-e5")).not.toBeInTheDocument();
  });

  it("leitura truncada avisa que o número é amostra", async () => {
    montarTaxa({ ...RESPOSTA, truncado: true });
    expect(await screen.findByTestId("taxa-e1")).toHaveTextContent(
      "Amostra limitada: este número cobre só parte do período.",
    );
  });

  /**
   * #2032 — a etapa ATUAL, publicada AO LADO da taxa e com o nome de qual é.
   * A frase tem de dizer a fonte (`stage_changed_at`) porque a taxa acima é de
   * outra população: sem isso o leitor soma medida que não se soma.
   */
  it("mostra quem está NA etapa agora, com a fonte escrita, e só nas colunas de espera", async () => {
    montarTaxa();
    const linha = await screen.findByTestId("tempo-etapa-e1");
    expect(linha).toHaveTextContent(
      "2 leads nesta etapa agora — mediana de 216 h desde a entrada (stage_changed_at).",
    );
    // E nada disso muda a taxa histórica da mesma etapa.
    expect(screen.getByTestId("taxa-e1")).toHaveTextContent("20 leads encerrados passaram");
    const user = userEvent.setup();
    // Etapa vazia: sem frase, e nunca «0 h».
    await selecionar(user, "e2");
    expect(screen.queryByTestId("tempo-etapa-e2")).not.toBeInTheDocument();
    // Ganho/perda não esperam: a coluna não segura trabalho em curso.
    await selecionar(user, "e3");
    expect(screen.queryByTestId("tempo-etapa-e3")).not.toBeInTheDocument();
  });

  /**
   * O bloco bateu o teto de leitura: a frase avisa que é amostra — com a frase
   * DELE, sem «período», porque esta medida não tem janela.
   */
  it("bloco truncado avisa que cobre só parte dos leads abertos, sem falar em período", async () => {
    montarTaxa({ ...RESPOSTA, tempo_na_etapa: { ...RESPOSTA.tempo_na_etapa, truncado: true } });
    const linha = await screen.findByTestId("tempo-etapa-e1");
    expect(linha).toHaveTextContent("Amostra limitada: este número cobre só parte dos leads abertos do funil.");
    expect(linha).not.toHaveTextContent("período");
  });

  it("bloco inteiro não fala em amostra limitada", async () => {
    montarTaxa();
    const linha = await screen.findByTestId("tempo-etapa-e1");
    expect(linha).not.toHaveTextContent("Amostra limitada");
  });

  /** Corpo de uma leitura em cache anterior a este PR: sem o bloco, sem erro. */
  it("sem o bloco tempo_na_etapa a tela segue mostrando a taxa", async () => {
    montarTaxa({ ...RESPOSTA, tempo_na_etapa: undefined });
    await screen.findByTestId("taxa-e1");
    expect(screen.queryByTestId("tempo-etapa-e1")).not.toBeInTheDocument();
  });

  it("ganho e perda não recebem sugestão: lá a chance vale 100 e 0 na regra", async () => {
    montarTaxa();
    await screen.findByTestId("taxa-e1");
    const user = userEvent.setup();
    await selecionar(user, "e3");
    expect(screen.queryByTestId("taxa-e3")).not.toBeInTheDocument();
    await selecionar(user, "e4");
    expect(screen.queryByTestId("taxa-e4")).not.toBeInTheDocument();
  });

  it("aceitar grava pelo caminho de edição que já existe — e só assim", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montarTaxa();

    // Antes de clicar: nenhum PATCH.
    await screen.findByTestId("taxa-e1");
    expect(apiClient.patch).not.toHaveBeenCalled();

    // Aceitar põe o número no campo da chance; grava no «Salvar etapa», como digitar.
    await user.click(await screen.findByTestId("usar-taxa-e1"));
    expect(screen.getByTestId("probabilidade-e1")).toHaveValue("40");
    expect(apiClient.patch).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("salvar-etapa-e1"));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]).toEqual([
      `/api/v1/pipelines/${PIPE}/stages/e1`,
      { win_probability: 40 },
    ]);
    // A escrita é a MESMA de digitar no campo: uma rota só, sem caminho novo.
    const urls = vi.mocked(apiClient.patch).mock.calls.map(([rota]) => String(rota));
    expect(new Set(urls).size).toBe(1);
  });
});

describe("StagesSection — os fluxos armados na etapa, só leitura (#3603)", () => {
  /** O funil com o campo `fluxos` preenchido etapa por etapa. */
  function comFluxos(porEtapa: Record<string, EtapaDoFunil["fluxos"]>) {
    const etapas = ETAPAS.map((e) => ({ ...e, fluxos: porEtapa[e.id] }));
    vi.mocked(apiClient.get).mockResolvedValue({ data: estado({}, etapas) });
  }

  /**
   * ⭐ A LINHA DA FATIA. O gatilho por etapa já existia e já armava; a tela do
   * funil era o único lugar onde ele não aparecia — quem suspeitava de mensagem
   * automática não tinha onde conferir.
   */
  it("mostra o NOME do fluxo armado na etapa e diz quando não há nenhum", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    comFluxos({ e1: [{ id: "f1", name: "Retomada da proposta", sem_agente: false }], e2: [] });
    montar();

    const linha = await screen.findByTestId("fluxos-de-e1");
    expect(linha).toHaveTextContent("Retomada da proposta");
    // `[]` é afirmação: «não há nenhum». É diferente do campo ausente (abaixo).
    await selecionar(userEvent.setup(), "e2");
    expect(screen.getByTestId("fluxos-de-e2")).toHaveTextContent(
      "Nenhum fluxo de follow-up armado nesta etapa.",
    );
  });

  /**
   * O fluxo que o motor barra por falta de agente aparece, mas com o aviso:
   * a linha diz que ele existe e que está parado, nunca que vai disparar.
   */
  it("marca o fluxo que nenhum agente com follow-up ligado arma", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    comFluxos({
      e1: [
        { id: "f1", name: "Retomada da proposta", sem_agente: true },
        { id: "f2", name: "Lembrete fixo", sem_agente: false },
      ],
      e2: [],
    });
    montar();

    const linha = await screen.findByTestId("fluxos-de-e1");
    // A lista do protótipo: um item por fluxo, e o aviso SÓ no que está parado.
    const itens = within(linha).getAllByRole("listitem");
    expect(itens).toHaveLength(2);
    expect(itens[0]).toHaveTextContent("Retomada da proposta");
    expect(itens[0]).toHaveTextContent("não dispara: nenhum agente com follow-up ligado arma este fluxo");
    expect(itens[1]).toHaveTextContent("Lembrete fixo");
    expect(itens[1]).not.toHaveTextContent("não dispara");
  });

  /**
   * «Texto, não editor». Este teste é a cerca contra a tentação de transformar a
   * linha num segundo lugar para armar/desarmar gatilho: o fluxo se configura no
   * editor de follow-up, e duas superfícies escrevendo o mesmo `trigger_config`
   * divergiriam no primeiro ajuste.
   */
  it("é LEITURA: a linha não traz campo, seletor nem botão", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    comFluxos({ e1: [{ id: "f1", name: "Retomada da proposta", sem_agente: false }], e2: [] });
    montar();

    const linha = await screen.findByTestId("fluxos-de-e1");
    expect(within(linha).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(linha).queryByRole("combobox")).not.toBeInTheDocument();
    expect(within(linha).queryByRole("button")).not.toBeInTheDocument();
    expect(within(linha).queryByRole("checkbox")).not.toBeInTheDocument();
    // Renderizar não fala com rota de escrita nenhuma.
    expect(apiClient.patch).not.toHaveBeenCalled();
    expect(apiClient.post).not.toHaveBeenCalled();
    expect(apiClient.put).not.toHaveBeenCalled();
    expect(apiClient.delete).not.toHaveBeenCalled();
  });

  /**
   * Campo ausente = a consulta dos fluxos falhou (ou é cache de uma leitura
   * anterior). A tela então NÃO afirma nada — dizer «nenhum fluxo» aqui seria
   * transformar um erro de leitura em informação tranquilizadora, que é o pior
   * jeito de mentir numa tela de configuração.
   */
  it("sem o campo, a tela não diz nem «tem» nem «não tem»", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    vi.mocked(apiClient.get).mockResolvedValue({ data: estado() });
    montar();

    await screen.findByTestId("nome-e1");
    expect(screen.queryByTestId("fluxos-de-e1")).not.toBeInTheDocument();
    await selecionar(userEvent.setup(), "e2");
    expect(screen.queryByTestId("fluxos-de-e2")).not.toBeInTheDocument();
  });
});

/**
 * #4836 — O CRITÉRIO DA ETAPA, na tela.
 *
 * O agente já lia `crm_stages.description` e não havia onde escrevê-lo. O que
 * se mede aqui é o que nasce DESTE lado — o campo aparece com o texto gravado,
 * o «Salvar etapa» manda o texto aparado, vazio manda `null`, e o teto é
 * recusado na TELA com a mesma régua da API (sem depender de um 422).
 */
describe("StagesSection — o critério da etapa (#4836)", () => {
  it("o campo aparece por etapa, com o rótulo, a ajuda e o texto já gravado", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: estado({}, [
        { id: "e1", name: "Carrinho abandonado", is_won: false, is_lost: false, description: "Entra aqui quando o carrinho fica 24 h parado." },
        { id: "e2", name: "Aguardando pagamento", is_won: false, is_lost: false, description: null },
      ]),
    });
    montar();
    await screen.findByTestId("criterio-e1");

    expect(screen.getByTestId("criterio-e1")).toHaveValue("Entra aqui quando o carrinho fica 24 h parado.");
    // O rótulo e a ajuda moram NA etapa selecionada (o campo é por etapa).
    const etapa = within(screen.getByTestId("etapa-selecionada-e1"));
    expect(etapa.getByText("Critério da etapa")).toBeInTheDocument();
    expect(
      etapa.getByText("O assistente lê este texto para decidir quando mover o lead para esta etapa."),
    ).toBeInTheDocument();

    await selecionar(userEvent.setup(), "e2");
    expect(screen.getByTestId("criterio-e2")).toHaveValue("");
  });

  it("digitar e salvar → PATCH com o texto APARADO", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    await screen.findByTestId("nome-e1");
    await selecionar(user, "e2");

    await user.type(screen.getByTestId("criterio-e2"), "  Entra aqui quando o cliente aprova.  ");
    await user.tab();
    expect(apiClient.patch).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("salvar-etapa-e2"));

    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]![0]).toContain("/stages/e2");
    expect(vi.mocked(apiClient.patch).mock.calls[0]![1]).toEqual({
      description: "Entra aqui quando o cliente aprova.",
    });
  });

  it("apagar o texto → PATCH com `null` (vazio NÃO vira string vazia)", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.get).mockResolvedValue({
      data: estado({}, [
        { id: "e2", name: "Aguardando pagamento", is_won: false, is_lost: false, description: "Critério antigo" },
      ]),
    });
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    const campo = await screen.findByTestId("criterio-e2");

    await user.clear(campo);
    await user.click(screen.getByTestId("salvar-etapa-e2"));

    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
    expect(vi.mocked(apiClient.patch).mock.calls[0]![1]).toEqual({ description: null });
  });

  it("acima do teto → a TELA recusa, avisa e não chama a API", async () => {
    const user = userEvent.setup();
    vi.mocked(apiClient.patch).mockResolvedValue({ data: { etapas: [] } });
    montar();
    await screen.findByTestId("nome-e1");
    await selecionar(user, "e2");
    const campo = screen.getByTestId("criterio-e2");

    // 501 caracteres: um a mais que o teto da constante compartilhada.
    await user.click(campo);
    await user.paste("x".repeat(501));
    await user.click(screen.getByTestId("salvar-etapa-e2"));

    expect(apiClient.patch).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("O critério da etapa vai até 500 caracteres.");
  });

  it("o contador aparece só no excesso, e marca quanto passou", async () => {
    const user = userEvent.setup();
    montar();
    await screen.findByTestId("nome-e1");
    await selecionar(user, "e2");
    const campo = screen.getByTestId("criterio-e2");

    await user.type(campo, "abc");
    expect(screen.queryByTestId("criterio-contagem-e2")).not.toBeInTheDocument();

    await user.clear(campo);
    await user.click(campo);
    await user.paste("y".repeat(520));
    expect(screen.getByTestId("criterio-contagem-e2")).toHaveTextContent("520/500");
  });
});
