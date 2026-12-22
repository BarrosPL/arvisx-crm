/**
 * A LISTA DE FUNIS EM CONFIGURAÇÕES GANHA BUSCA (#4593).
 *
 * Com muitos funis a tela «Etapas do funil» já nasce recolhida (#4083), mas
 * achar um funil ainda pedia ler a lista inteira. A caixa de busca segue o
 * jeito da lista de Agentes; a régua é `funisQueCasam`
 * (`lib/pipelines/filtrar-funis.ts`), testada à parte sem DOM.
 *
 * O que só a tela prova: o funil fora da busca é ESCONDIDO, não desmontado. O
 * editor do funil guarda rascunho não salvo, e a busca não pode apagá-lo em
 * silêncio — a mesma promessa de «recolher só esconde» (#3176).
 */
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("@/app/actions/settings/updatePipelineConfig", () => ({
  updatePipelineConfig: vi.fn(async () => ({ ok: true })),
}));
// As duas seções do corpo falam com a API; este arquivo é sobre a BUSCA.
// A busca mora ENTRE a lista de etapas e a etapa selecionada (protótipo), e
// chega pela prop `entre`: o dublê só a repassa.
vi.mock("./_stages", () => ({
  StagesSection: ({ entre }: { entre?: ReactNode }) => <>{entre}</>,
  ancoraDasEtapas: () => "etapas",
}));
vi.mock("./_mapping", () => ({
  AgentMappingSection: () => null,
  ancoraDoMapeamento: () => "mapeamento",
}));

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

import { PipelinesClient, type PipelineRow } from "./_client";

function funil(n: number, name: string, slug: string): PipelineRow {
  return {
    id: `00000000-0000-4000-8000-00000000000${n}`,
    name,
    slug,
    vocabulary: null,
    settings: { fields: [{ key: "origem", label: "Origem", type: "text" }] },
  };
}

const PROSPECCAO = funil(1, "Prospecção (Site)", "prospeccao-site");
const POS_VENDA = funil(2, "Pós-venda", "pos-venda");
const LOCACAO = funil(3, "Locação", "aluguel");

const cardDe = (p: PipelineRow) => screen.getByTestId(`card-do-funil-${p.id}`);
// A caixa do protótipo (`K.search`): «Buscar por nome ou etapa…».
const busca = () => screen.getByRole("searchbox", { name: "Buscar por nome ou etapa…" });
const digitar = (termo: string) => fireEvent.change(busca(), { target: { value: termo } });
/** Só UM funil fica à vista (o seletor do topo, #4083): os outros, `hidden`. */
const soAVista = (alvo: PipelineRow, todos: PipelineRow[] = [PROSPECCAO, POS_VENDA, LOCACAO]) => {
  for (const p of todos) expect(cardDe(p).hidden).toBe(p.id !== alvo.id);
};

function montar(pipelines: PipelineRow[] = [PROSPECCAO, POS_VENDA, LOCACAO]) {
  return render(<PipelinesClient pipelines={pipelines} podeEditarConfig />);
}

beforeEach(() => {
  // A âncora `#etapas-<id>` escolhe um funil na montagem; a tela daqui nasce sem ela.
  window.history.replaceState(null, "", "/");
});

/**
 * Com o seletor do topo (protótipo, 22/12), "esconder o que não casa" virou
 * LEVAR ao funil que casa: a busca troca o funil à vista e tira os outros do
 * seletor. O que ela protege é o mesmo de antes (#4593): achar sem acento, pelo
 * endereço, avisar quando nada casa e não perder rascunho.
 */
describe("Configurações › Funis: a busca da lista", () => {
  it("sem termo, a tela mostra o primeiro funil e esconde os outros", () => {
    montar();
    soAVista(PROSPECCAO);
  });

  it("acha pelo nome sem acento, e leva a tela até ele", () => {
    montar();
    digitar("POS-VENDA");
    soAVista(POS_VENDA);

    digitar("prospeccao");
    soAVista(PROSPECCAO);
  });

  it("acha pelo endereço do funil", () => {
    montar();
    digitar("aluguel");
    soAVista(LOCACAO);
  });

  it("termo que não existe mostra o aviso e mantém o funil de antes; apagar o termo tira o aviso", () => {
    montar();
    digitar("financeiro");
    expect(screen.getByText("Nenhum funil corresponde à busca.")).toBeTruthy();
    soAVista(PROSPECCAO);

    digitar("");
    expect(screen.queryByText("Nenhum funil corresponde à busca.")).toBeNull();
    soAVista(PROSPECCAO);
  });

  it("o funil que a busca esconde não perde o que foi editado e ainda não salvo", () => {
    montar();
    const rotulo = () =>
      within(cardDe(PROSPECCAO)).getByLabelText("Rótulo do campo 1") as HTMLInputElement;
    fireEvent.change(rotulo(), { target: { value: "Origem EDITADA" } });

    // A busca leva a outro funil e esconde o que estava em edição...
    digitar("locacao");
    expect(cardDe(PROSPECCAO).hidden).toBe(true);
    // ...e ao voltar ele está como a pessoa deixou: o editor não desmontou.
    digitar("");
    expect(cardDe(PROSPECCAO).hidden).toBe(false);
    expect(rotulo().value).toBe("Origem EDITADA");
  });

  it("com um funil só a busca continua na tela (protótipo) e o funil segue à vista", () => {
    montar([PROSPECCAO]);
    expect(busca()).toBeInTheDocument();
    expect(cardDe(PROSPECCAO).hidden).toBe(false);
  });
});
