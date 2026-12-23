/**
 * A ETAPA 3 DO ONBOARDING (protótipo `docs/arvisx/prototipo/vix-painel/onboarding-visual.html`):
 * o mapa de estações que acende, o "Faz pra mim" só onde o Vix consegue fazer, o
 * balão ao lado do botão aceso sem cobri-lo, o cartão do funil em lista e o
 * fechamento com o funil e a primeira resposta da IA.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (texto: string) => texto }));
const navegou = vi.hoisted(() => ({ para: [] as string[] }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/connections",
  useRouter: () => ({ push: (href: string) => navegou.para.push(href) }),
}));

import { etapasDoCartao, idDaEtapa, itensForaDasEtapas, partesDoResumo } from "@/lib/assistente/cartao-do-funil";

import type { ImplantacaoDoPainel } from "./contexto";
import { DestaqueNaTela } from "./DestaqueNaTela";
import { lugarDoBalao, passosRecemFeitos, ProntoDaImplantacao, TrilhaDaImplantacao } from "./MissaoDoVix";
import { missaoDoPasso } from "./missao";

type Situ = "feito" | "pendente";
const OBRIG = ["agente", "funil", "canal", "agente_publicado", "primeira_resposta"] as const;

function implantacao(feitos: number, extra: Partial<ImplantacaoDoPainel> = {}): ImplantacaoDoPainel {
  const passos = [
    ...OBRIG.map((passo, i) => ({ passo, situacao: (i < feitos ? "feito" : "pendente") as Situ })),
    { passo: "contatos" as const, situacao: "pendente" as Situ },
    { passo: "conhecimento" as const, situacao: "pendente" as Situ },
    { passo: "equipe" as const, situacao: "feito" as Situ },
  ];
  return { completa: feitos >= OBRIG.length, feitos, total: OBRIG.length, passos, equipe_pronta: null, ...extra };
}

const semAcao = () => undefined;

describe("mapa da implantação", () => {
  it("cinco estações com pendente, atual e feito; os opcionais à parte", () => {
    render(<TrilhaDaImplantacao implantacao={implantacao(2)} aoIr={semAcao} aoFazerComigo={semAcao} aoFazerPraMim={semAcao} />);
    const mapa = screen.getByRole("list", { name: "Mapa da implantação" });
    const estacoes = within(mapa).getAllByRole("listitem");
    expect(estacoes.map((e) => e.getAttribute("data-estado"))).toEqual(["feito", "feito", "atual", "espera", "espera"]);
    expect(estacoes[0]?.textContent).toMatch(/FEITO/);
    expect(estacoes[2]?.textContent).toMatch(/AGORA/);
    expect(estacoes[3]?.textContent).toMatch(/1 min/);
    expect(screen.getByText("Opcionais · não seguram o “pronto”")).toBeTruthy();
    expect(screen.getByTestId("vix-passos").querySelector('li[data-passo="equipe"]')?.getAttribute("data-estado")).toBe("feito");
  });

  it("a estação acende só quando o passo vira feito entre leituras (nunca na primeira)", () => {
    const { rerender } = render(
      <TrilhaDaImplantacao implantacao={implantacao(2)} aoIr={semAcao} aoFazerComigo={semAcao} aoFazerPraMim={semAcao} />,
    );
    expect(document.querySelector('[data-acende="sim"]')).toBeNull();
    rerender(<TrilhaDaImplantacao implantacao={implantacao(3)} aoIr={semAcao} aoFazerComigo={semAcao} aoFazerPraMim={semAcao} />);
    expect(document.querySelector('[data-acende="sim"]')?.getAttribute("data-passo")).toBe("canal");
  });

  it("passosRecemFeitos: nada na primeira leitura, só os novos depois", () => {
    expect(passosRecemFeitos(null, ["agente"])).toEqual([]);
    expect(passosRecemFeitos(["agente"], ["agente", "funil"])).toEqual(["funil"]);
    expect(passosRecemFeitos(["agente"], ["agente"])).toEqual([]);
  });
});

describe("Faz pra mim", () => {
  it("só nos passos que o Vix consegue fazer (equipe, funil, conhecimento)", () => {
    const ctx = { equipePronta: null };
    expect(missaoDoPasso("agente", ctx).fazPraMim).not.toBeNull();
    expect(missaoDoPasso("funil", ctx).fazPraMim).not.toBeNull();
    expect(missaoDoPasso("conhecimento", ctx).fazPraMim).not.toBeNull();
    for (const passo of ["canal", "agente_publicado", "primeira_resposta", "contatos", "equipe"] as const) {
      expect(missaoDoPasso(passo, ctx).fazPraMim).toBeNull();
    }
    render(<TrilhaDaImplantacao implantacao={implantacao(2)} aoIr={semAcao} aoFazerComigo={semAcao} aoFazerPraMim={semAcao} />);
    expect(screen.queryByRole("button", { name: /Faz pra mim/ })).toBeNull();
  });

  it("abre o campo com sugestões; tocar numa sugestão ou escrever manda o pedido com o passo", async () => {
    const pedidos: [string, string][] = [];
    const user = userEvent.setup();
    render(
      <TrilhaDaImplantacao
        implantacao={implantacao(1)}
        aoIr={semAcao}
        aoFazerComigo={semAcao}
        aoFazerPraMim={(passo, pedido) => pedidos.push([passo, pedido])}
      />,
    );
    const atual = screen.getByTestId("vix-passos").querySelector('li[data-estado="atual"]') as HTMLElement;
    expect(within(atual).getAllByRole("button").map((b) => b.textContent?.trim())).toEqual([
      "Me leva até lá",
      "Faz comigo",
      "Faz pra mim",
    ]);
    await user.click(within(atual).getByRole("button", { name: /Faz pra mim/ }));
    const campo = screen.getByTestId("vix-faz-pra-mim");
    await user.click(within(campo).getByRole("button", { name: "O funil que já tenho está bom" }));
    expect(pedidos).toEqual([["funil", "O funil que já tenho está bom"]]);
    expect(screen.queryByTestId("vix-faz-pra-mim")).toBeNull();

    await user.click(within(atual).getByRole("button", { name: /Faz pra mim/ }));
    const enviar = within(screen.getByTestId("vix-faz-pra-mim")).getByRole("button", { name: "Enviar" });
    expect(enviar).toBeDisabled();
    await user.type(screen.getByRole("textbox", { name: "O que você quer que o Vix faça" }), "Vendo bolo por encomenda{Enter}");
    expect(pedidos[1]).toEqual(["funil", "Vendo bolo por encomenda"]);
  });
});

describe("balão ao lado do botão aceso", () => {
  const tela = { w: 1440, h: 900 };

  it("fica embaixo do botão, alinhado pela direita, sem cobri-lo", () => {
    const alvo = { x: 1100, y: 200, w: 220, h: 40 };
    const l = lugarDoBalao(alvo, tela)!;
    expect(l.top).toBe(256);
    expect(l.left).toBe(1000);
    expect(Number(l.top)).toBeGreaterThan(alvo.y + alvo.h);
  });

  it("sem espaço embaixo, sobe para cima do botão; na borda, não sai da tela", () => {
    const l = lugarDoBalao({ x: 10, y: 800, w: 120, h: 40 }, tela)!;
    expect(l.top).toBe("auto");
    expect(l.bottom).toBe(900 - 784);
    expect(l.left).toBe(12);
  });

  it("no celular não há lado: o balão fica no rodapé de sempre", () => {
    expect(lugarDoBalao({ x: 100, y: 100, w: 100, h: 40 }, { w: 390, h: 800 })).toBeNull();
  });
});

describe("cartão do funil proposto", () => {
  it("as etapas saem dos itens, na ordem, com ganho e perda marcados; o resumo perde as linhas numeradas", () => {
    const itens = [
      { id: "funil", rotulo: "Funil Pacientes" },
      { id: idDaEtapa(2, "won"), rotulo: "Fechou" },
      { id: idDaEtapa(1, "new"), rotulo: "Novo contato" },
      { id: idDaEtapa(3, "lost"), rotulo: "Não seguiu" },
    ];
    expect(etapasDoCartao(itens)).toEqual([
      { nome: "Novo contato", fim: null },
      { nome: "Fechou", fim: "ganho" },
      { nome: "Não seguiu", fim: "perdido" },
    ]);
    expect(itensForaDasEtapas(itens)).toEqual([{ id: "funil", rotulo: "Funil Pacientes" }]);
    expect(etapasDoCartao([{ id: "x", rotulo: "Outro cartão" }])).toBeNull();
    expect(partesDoResumo("Montar o funil “P”:\n1. Novo\n2. Fechou (fechou)\nSubstitui as etapas de hoje (A, B).")).toEqual({
      titulo: "Montar o funil “P”:",
      notas: ["Substitui as etapas de hoje (A, B)."],
    });
  });
});

describe("fechamento", () => {
  const pronto = { agentes: ["Sofia"], numero: "+55 11 90000-0000", contatos: 0, minutos: 14, funil: { nome: "Vendas", etapas: 5 } };

  it("lista o funil montado e a primeira conversa respondida pela IA, com confete", () => {
    render(<ProntoDaImplantacao implantacao={implantacao(5, { pronto })} empresa={null} tecla="Ctrl" aoVerOFunil={semAcao} aoIr={semAcao} />);
    const fim = screen.getByTestId("vix-pronto");
    expect(fim.querySelector('[data-item="funil"]')?.textContent).toMatch(/Funil montado.*5 etapas/);
    expect(fim.querySelector('[data-item="primeira_resposta"]')?.textContent).toMatch(/Primeira conversa respondida pela IA/);
    expect(screen.getByTestId("vix-confete").getAttribute("aria-hidden")).toBe("true");
  });

  it("sem a resposta da IA medida, não afirma que ela respondeu", () => {
    const i = implantacao(5, { pronto: { ...pronto, funil: null } });
    i.passos = i.passos?.map((p) => (p.passo === "primeira_resposta" ? { ...p, situacao: "pendente" as Situ } : p));
    render(<ProntoDaImplantacao implantacao={i} empresa={null} tecla="Ctrl" aoVerOFunil={semAcao} aoIr={semAcao} />);
    const fim = screen.getByTestId("vix-pronto");
    expect(fim.querySelector('[data-item="primeira_resposta"]')).toBeNull();
    expect(fim.querySelector('[data-item="funil"]')).toBeNull();
  });
});

describe("holofote", () => {
  it("escurece a tela sem etiqueta; usar o cartão de guia não o apaga, clicar na página apaga", async () => {
    // jsdom não calcula layout: sem isto o botão "não tem caixa" e o anel o trataria como escondido.
    Element.prototype.getClientRects = function () {
      return [{ x: 10, y: 100, width: 120, height: 32 }] as unknown as DOMRectList;
    };
    Element.prototype.getBoundingClientRect = function () {
      return { x: 10, y: 100, left: 10, top: 100, right: 130, bottom: 132, width: 120, height: 32, toJSON() {} } as DOMRect;
    };
    Element.prototype.scrollIntoView = vi.fn();
    const fim = vi.fn();
    const quadros: unknown[] = [];
    render(
      <>
        <button type="button">Conectar novo WhatsApp</button>
        <div data-testid="vix-cartao-guia">
          <button type="button">Travei aqui</button>
        </div>
        <DestaqueNaTela
          alvo={{ tipo: "botao", texto: "Conectar novo WhatsApp", href: "/app/connections" }}
          rotulo="Conectar novo WhatsApp"
          semPrazo
          holofote
          aoTerminar={fim}
          aoMover={(q) => quadros.push(q)}
        />
      </>,
    );
    const anel = await screen.findByTestId("vix-destaque");
    expect(anel.getAttribute("data-holofote")).toBe("sim");
    expect(anel.textContent).toBe("");
    await waitFor(() => expect(quadros.some((q) => q !== null)).toBe(true));

    fireEvent.pointerDown(screen.getByRole("button", { name: "Travei aqui" }));
    expect(fim).not.toHaveBeenCalled();
    expect(screen.getByTestId("vix-destaque")).toBeTruthy();

    fireEvent.pointerDown(document.body);
    expect(fim).toHaveBeenCalledWith("clique");
    await waitFor(() => expect(screen.queryByTestId("vix-destaque")).toBeNull());
  });
});

describe("o passo do modelo pronto (protótipo Vix › Implantação)", () => {
  const comModelo = (): ImplantacaoDoPainel => {
    const base = implantacao(0);
    return { ...base, total: base.total + 1, passos: [{ passo: "pacote", situacao: "pendente" }, ...(base.passos ?? [])] };
  };

  it("vem primeiro, e a equipe de IA e o funil aparecem como 'Vem no modelo'", () => {
    render(<TrilhaDaImplantacao implantacao={comModelo()} aoIr={semAcao} aoFazerComigo={semAcao} aoFazerPraMim={semAcao} />);
    const estacoes = within(screen.getByRole("list", { name: "Mapa da implantação" })).getAllByRole("listitem");
    expect(estacoes[0]!.getAttribute("data-passo")).toBe("pacote");
    expect(estacoes[0]!.getAttribute("data-estado")).toBe("atual");
    for (const i of [1, 2]) expect(estacoes[i]!.textContent).toContain("Vem no modelo");
    expect(estacoes[3]!.textContent).not.toContain("Vem no modelo");
  });

  it("Me leva até lá abre os Modelos prontos; Faz comigo e Faz pra mim abrem o instalador do segmento escolhido", async () => {
    navegou.para = [];
    const idas: string[] = [];
    const conversas: string[] = [];
    const user = userEvent.setup();
    render(
      <TrilhaDaImplantacao implantacao={comModelo()} aoIr={(p) => idas.push(p)} aoFazerComigo={(p) => conversas.push(p)} aoFazerPraMim={semAcao} />,
    );
    await user.click(screen.getByRole("button", { name: /Me leva até lá/ }));
    expect(idas).toEqual(["pacote"]);
    await user.click(screen.getByRole("button", { name: /Faz comigo/ }));
    expect(navegou.para.at(-1)).toBe("/app/settings/tenant/modelos-prontos/imigracao/instalar?modo=vix_comigo");
    await user.click(screen.getByRole("button", { name: /Advocacia/ }));
    expect(screen.getByRole("button", { name: /Advocacia/ }).getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: /Faz pra mim/ }));
    expect(navegou.para.at(-1)).toBe("/app/settings/tenant/modelos-prontos/advocacia/instalar?modo=vix_pra_mim");
    // "Outro": sem modelo, a conversa monta a equipe pelo que a pessoa contar.
    await user.click(screen.getByRole("button", { name: /^Outro$/ }));
    await user.click(screen.getByRole("button", { name: /Faz comigo/ }));
    expect(conversas).toEqual(["agente"]);
  });
});
