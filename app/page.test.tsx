import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as ModuloDosPlanos from "@/lib/landing/planos";

const cena = vi.hoisted(() => ({
  usuario: null as { id: string } | null,
  vitrine: { planos: [] as unknown[], iva: false },
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((destino: string) => {
    throw new Error(`NEXT_REDIRECT:${destino}`);
  }),
}));
vi.mock("next/font/local", () => ({
  default: () => ({ variable: "fonte-da-vitrine", className: "", style: {} }),
}));
vi.mock("@/lib/branding/saida", () => ({
  marcaDaSaida: async () => ({ nome: "Arvisx CRM" }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: cena.usuario } }) },
  }),
}));

vi.mock("@/lib/landing/planos", async (importOriginal) => ({
  ...(await importOriginal<typeof ModuloDosPlanos>()),
  planosDaVitrine: async () => cena.vitrine,
}));
// Sem requisição não há cabeçalho de idioma para ler: a página sai no padrão, pt-BR.
vi.mock("@/lib/i18n/idiomaAnonimo", () => ({ idiomaDoVisitante: async () => "pt-BR" }));

import HomePage, { metadata } from "./page";
import { QUEM_CUIDA_DOS_AGENTES } from "@/lib/cobranca/quem-cuida-dos-agentes";
import { CADASTRO_ABERTO, LINKS, OFERTA } from "@/lib/landing/links";

async function montar() {
  return render(await HomePage());
}

/**
 * Os três planos ofertados, como o dono os cadastra (docs/arvisx/PLANOS.md): o
 * cenário usa os nomes antigos de propósito (a página não escreve nome de plano,
 * só mostra o do cadastro). Os anuais, quando o cenário os pede, são o mesmo
 * plano cobrado por ano: mesmos limites, 10× o preço.
 */
const plano = (nome: string, preco: number, canais: number | null, pessoas: number | null, telas: number, extra = {}) => ({
  id: nome, nome, preco_cents: preco, moeda: "EUR", intervalo: "mes", max_canais: canais, max_assentos: pessoas,
  franquia_conversas_ia: null as number | null,
  descricao_curta: null, para_quem: null, destaques: [], como_funciona: null, inclui_agentes_arvisx: false,
  telas: Array.from({ length: telas }, (_, i) => `/t${i}`), ...extra,
});
const TRES = [
  plano("Essencial", 14790, 3, 5, 12, { descricao_curta: "Atender e organizar.", para_quem: "Para quem começa.", franquia_conversas_ia: 300 }),
  plano("Standard", 24790, 6, 10, 31, { franquia_conversas_ia: 800 }),
  plano("Premium", 34790, 12, 25, 63, { franquia_conversas_ia: 1500 }),
];
const anual = (de: (typeof TRES)[number], preco: number, extra = {}) => ({
  ...de, id: `${de.id}-ano`, nome: `${de.nome} anual`, intervalo: "ano", preco_cents: preco, ...extra,
});
const ANUAIS = [anual(TRES[0]!, 147900), anual(TRES[1]!, 247900), anual(TRES[2]!, 347900)];
/** Um plano com a flag do serviço sob medida: nenhum é ofertado hoje, mas o ramo da landing continua. */
const COM_A_FLAG = plano("Sob medida", 49990, null, null, 63, { inclui_agentes_arvisx: true });

beforeEach(() => {
  cena.usuario = null;
  cena.vitrine = { planos: TRES, iva: true };
  localStorage.clear();
});

describe("/ — landing v2", () => {
  it("sem sessão: a promessa da hero e o teste grátis, como no protótipo aprovado", async () => {
    const { container } = await montar();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Seu WhatsApp vende e dá suporte sozinho. Sua equipe só entra quando precisa.",
    );
    const info = container.querySelector(".hero .cta-info") as HTMLElement;
    expect(info.textContent).toBe("7 dias de teste grátis" + "Sem cartão de crédito.");
  });

  it("⭐ hero de 26/12/2026: eyebrow, dois botões, o iPhone com as cenas Venda e Suporte e a faixa de prova", async () => {
    const { container } = await montar();
    const hero = container.querySelector(".hero") as HTMLElement;
    expect(hero.querySelector(".eyebrow")!.textContent).toBe("IA no WhatsApp · atendimento, vendas e suporte · 24 h");
    const botoes = [...hero.querySelectorAll(".cta-bloco a")].map((a) => [a.textContent, a.getAttribute("href")]);
    expect(botoes).toEqual([
      ["Começar o teste grátis", "/signup"],
      ["Ver a IA atendendo", "#no-seu-setor"],
    ]);
    expect([...hero.querySelectorAll(".hz-cenas button")].map((b) => b.textContent)).toEqual(["Venda", "Suporte"]);
    expect(hero.querySelectorAll(".hz-cartao")).toHaveLength(2);
    // A primeira cena começa com o cartão à vista e nenhuma mensagem: a conversa entra animada.
    expect(hero.querySelector(".hz-cartao.vis .hz-tag")!.textContent).toBe("Venda");
    expect(hero.querySelectorAll(".hz-msg.on")).toHaveLength(0);
    expect([...hero.querySelectorAll(".hz-prova li")].map((li) => li.textContent)).toEqual([
      "84%dos contatos atendidos sem ninguém da equipe",
      "53 spara responder, de dia, de noite e no fim de semana",
      "60reuniões marcadas pela IA em 11 semanas",
    ]);
    expect(hero.querySelector(".hz-nota")!.textContent).toBe(
      "Resultados reais do Arvisx CRM na nossa própria operação, de outubro a dezembro de 2026.",
    );
    expect(hero.querySelector(".faixa-recursos")).toBeNull();
  });

  it("⭐ a jornada da IA e 'Veja o Arvisx CRM funcionando no seu setor' (3 setores × 6 passos, fotos .webp locais)", async () => {
    const { container } = await montar();
    const jornada = container.querySelector("#operacao-real") as HTMLElement;
    expect(jornada.querySelector("h2")!.textContent).toBe("Do primeiro “olá” à reunião de fechamento.");
    expect([...jornada.querySelectorAll(".v2-jornada b")].map((b) => b.textContent)).toEqual([
      "Responde na hora", "Entende e qualifica", "Envia a proposta", "Marca a reunião de fechamento",
    ]);
    expect(jornada.querySelector("h3")!.textContent).toBe("Não sabe a resposta? Ela não inventa: aciona a sua equipe.");
    const setor = container.querySelector("#no-seu-setor") as HTMLElement;
    expect(setor.querySelector("h2")!.textContent).toBe("Veja o Arvisx CRM funcionando no seu setor.");
    expect([...setor.querySelectorAll("[data-nicho]")].map((b) => b.textContent)).toEqual([
      "Clínica de estética", "Imobiliária", "Advocacia",
    ]);
    expect(setor.querySelectorAll("[data-tela]")).toHaveLength(6);
    expect(setor.querySelector("img")!.getAttribute("src")).toBe("/img/landing/setor/estetica/01-conversas.webp");
  });

  it("⭐ a ordem das seções é a do protótipo v2", async () => {
    const { container } = await montar();
    const ids = [...container.querySelectorAll("main > section")].map((s) => s.id || s.className.split(" ")[0]);
    expect(ids).toEqual(["hero", "faixa", "crm", "ia", "modelos", "operacao-real", "no-seu-setor", "plano", "faq", "agentes"]);
    // A faixa logo abaixo da hero é a das empresas do grupo.
    expect(container.querySelector("main > section.hz-grupo")).toBe(container.querySelectorAll("main > section")[1]);
    // O CRM, o carrossel e as chamadas numa faixa só; a IA e as chaves numa outra.
    expect(container.querySelector("#crm #por-dentro #chamadas")).toBeTruthy();
    expect(container.querySelector("#ia #suas-chaves")).toBeTruthy();
    expect(container.querySelector("#plano #como-funciona")).toBeTruthy();
  });

  it("⭐ a navbar flutuante: links, Entrar e o botão de teste, também no menu do celular", async () => {
    const { container } = await montar();
    const topo = container.querySelector("header#topo.topo.v2nav") as HTMLElement;
    const nav = within(topo).getByRole("navigation", { name: "Principal" });
    expect([...nav.querySelectorAll("a")].map((a) => a.textContent)).toEqual([
      "O CRM", "Como funciona", "Chamadas", "IA", "Preço", "Perguntas", "Entrar", "Começar o teste grátis ↗",
    ]);
    const menu = within(topo).getByRole("button", { name: "Abrir menu" });
    expect(menu).toHaveAttribute("aria-controls", "v2-links");
    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(screen.getAllByRole("link", { name: "Entrar" }).map((a) => a.getAttribute("href"))).toEqual(["/login", "/login"]);
    expect(topo.querySelector(".topo-progresso")).toBeTruthy();
  });

  it("⭐ com o cadastro aberto, a navbar, a hero, a faixa da IA e os planos levam ao cadastro; a reunião não está em nenhum cartão", async () => {
    expect(CADASTRO_ABERTO).toBe(true);
    const { container } = await montar();
    expect(screen.queryByText(OFERTA.ctaEmBreve)).toBeNull();
    // navbar (barra + menu do celular) + hero + faixa da IA
    expect(container.querySelectorAll(`a[href="${LINKS.cadastro}"]`)).toHaveLength(4);
    expect(container.querySelectorAll(`a[href^="${LINKS.cadastro}?plano="]`)).toHaveLength(TRES.length);
    for (const card of container.querySelectorAll("[data-plano]")) {
      const links = within(card as HTMLElement).getAllByRole("link");
      expect(links).toHaveLength(1);
      expect(links[0]).toHaveTextContent(OFERTA.cta);
      expect(links[0]?.getAttribute("href")).toMatch(/^\/signup\?plano=.+/);
    }
    const paraAReuniao = [...container.querySelectorAll(`a[href="${LINKS.agendar}"]`)];
    expect(paraAReuniao.map((a) => a.textContent)).toEqual([
      "Falar com a Arvisx", "Fale com a gente.", "Agendar reunião com o time Arvisx",
    ]);
    for (const a of paraAReuniao) expect(a.closest("[data-plano]")).toBeNull();
  });

  it("⭐ os planos vêm do cadastro: preço + IVA, os textos da vitrine e as linhas Canais / Pessoas / Conversas com IA por mês", async () => {
    const { container } = await montar();
    const cards = [...container.querySelectorAll("[data-plano]")] as HTMLElement[];
    expect(cards.map((c) => c.getAttribute("data-plano"))).toEqual(["Essencial", "Standard", "Premium"]);
    const primeiro = within(cards[0]!);
    expect(primeiro.getByText("147,90 €")).toBeTruthy();
    expect(primeiro.getByText("+ IVA por mês")).toBeTruthy();
    expect(primeiro.getByText("Atender e organizar.")).toBeTruthy();
    expect(primeiro.getByText("Para quem começa.")).toBeTruthy();
    const linhas = (c: HTMLElement) =>
      [...c.querySelectorAll(".v2-linhas > div")].map((d) => [d.querySelector("dt")!.textContent, d.querySelector("dd")!.textContent]);
    expect(linhas(cards[0]!)).toEqual([["Canais", "3"], ["Pessoas", "5"], ["Conversas com IA por mês", "300"]]);
    expect(linhas(cards[2]!)).toEqual([["Canais", "12"], ["Pessoas", "25"], ["Conversas com IA por mês", "1.500"]]);
    // O do meio é o mais escolhido (e o destacado); fora ele, só "Configuramos para você" em cada cartão.
    expect(within(cards[1]!).getByText("Mais escolhido")).toBeTruthy();
    expect(cards[1]!.classList.contains("destaque")).toBe(true);
    expect(container.querySelectorAll(".pl-selo")).toHaveLength(4);
    for (const card of cards) expect(card.querySelector(".pl-selo")!.textContent).toBe("Configuramos para você");
    // Os cartões não prometem suporte nem acompanhamento (decisão do dono em 26/12/2026).
    for (const card of cards) expect(card.textContent).not.toMatch(/[Ss]uporte|[Aa]companhamento/);
    expect(container.querySelector("#plano")!.textContent).toMatch(
      /Os três planos fazem tudo o que mostramos aqui, e em todos a gente configura o CRM para a sua operação\./,
    );
  });

  it("⭐ 'Mais de N canais ou M pessoas?' sai do maior plano oferecido", async () => {
    const { container } = await montar();
    expect(container.querySelector(".v2-rodape-planos")!.textContent).toMatch(/Mais de 12 canais ou 25 pessoas\? Fale com a gente\./);
    cena.vitrine = { planos: [TRES[0]!, TRES[1]!], iva: true };
    const dois = await montar();
    expect(dois.container.querySelector(".v2-rodape-planos")!.textContent).toMatch(/Mais de 6 canais ou 10 pessoas\?/);
    expect(dois.container.querySelector("#plano")!.textContent).toMatch(/Os dois planos fazem tudo/);
  });

  it("⭐ sem plano anual no cadastro, a chave Mensal | Anual não aparece", async () => {
    const { container } = await montar();
    expect(container.querySelector("#plano .v2-ciclo")).toBeNull();
    expect(container.querySelectorAll(".so-anual")).toHaveLength(0);
    expect(container.querySelector("#plano")).toHaveAttribute("data-ciclo-ativo", "mensal");
  });

  it("⭐ com os anuais no cadastro: a chave aparece, cada cartão ganha o preço anual, o equivalente mensal e '2 meses grátis'", async () => {
    cena.vitrine = { planos: [...TRES, ...ANUAIS], iva: true };
    const { container } = await montar();
    // Os anuais não viram cartões novos: são o lado "Anual" do cartão do mensal.
    const cards = [...container.querySelectorAll("[data-plano]")] as HTMLElement[];
    expect(cards.map((c) => c.getAttribute("data-plano"))).toEqual(["Essencial", "Standard", "Premium"]);
    const chave = within(container.querySelector("#plano .v2-ciclo") as HTMLElement);
    expect(chave.getByRole("button", { name: "Mensal" })).toHaveAttribute("aria-pressed", "true");
    expect(chave.getByRole("button", { name: /Anual/ })).toHaveTextContent("Anual pague 10 meses, use 12");
    const primeiro = within(cards[0]!);
    expect(primeiro.getByText("1.479 €")).toBeTruthy();
    expect(primeiro.getByText("+ IVA por ano")).toBeTruthy();
    expect(primeiro.getByText("equivale a 123,25 € por mês")).toBeTruthy();
    expect(primeiro.getByText("2 meses grátis")).toHaveClass("so-anual");
    expect(within(cards[1]!).getByText("equivale a 206,58 € por mês")).toBeTruthy();
    expect(within(cards[2]!).getByText("equivale a 289,92 € por mês")).toBeTruthy();
    // O botão do lado anual leva o plano anual ao cadastro; o do mensal, o mensal.
    const botoes = [...cards[0]!.querySelectorAll("a")];
    expect(botoes.map((a) => [a.className.includes("so-anual") ? "anual" : "mensal", a.getAttribute("href")])).toEqual([
      ["mensal", "/signup?plano=Essencial"],
      ["anual", "/signup?plano=Essencial-ano"],
    ]);
    const faq = container.querySelector("#faq")!.textContent!;
    expect(faq).toMatch(/São 3 planos, de 147,90\s€ a 347,90\s€ \+ IVA por mês, todos com 7 dias de teste grátis\./);
    expect(faq).toMatch(/No plano anual você paga 10 meses e usa 12: de 1\.479\s€ a 3\.479\s€ \+ IVA por ano\./);
  });

  it("anual que não custa 10× o mensal: sem '2 meses grátis' e sem 'pague 10 meses'", async () => {
    cena.vitrine = { planos: [...TRES, anual(TRES[0]!, 150000)], iva: false };
    const { container } = await montar();
    expect(container.querySelector("#plano .v2-ciclo")!.textContent).toBe("MensalAnual");
    expect(container.textContent).not.toMatch(/2 meses grátis|pague 10 meses|paga 10 meses/);
    expect(container.querySelector("#faq")!.textContent).toMatch(/No plano anual: 1\.500\s€ por ano\./);
    // Só o cartão que tem par ganha o lado anual.
    expect(container.querySelectorAll('[data-plano="Standard"] .so-anual')).toHaveLength(0);
  });

  it("um plano com a flag do serviço sob medida (nenhum é ofertado hoje) ainda começa pela reunião, sem prometer quantidade", async () => {
    cena.vitrine = { planos: [...TRES, COM_A_FLAG], iva: true };
    const { container } = await montar();
    const card = container.querySelector('[data-plano="Sob medida"]') as HTMLElement;
    const links = within(card).getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent("Agendar reunião");
    expect(links[0]).toHaveAttribute("href", "/agendar");
    expect(within(card).getByText("Agentes de IA sob medida")).toBeTruthy();
    expect(container.textContent).not.toMatch(/\d+ agentes/);
  });

  it("sem IVA ligado, nada diz '+ IVA'; sem plano cadastrado, a seção fica com o teste grátis e sem 'Mais de'", async () => {
    cena.vitrine = { planos: TRES, iva: false };
    const { container, unmount } = await montar();
    expect(container.textContent).not.toMatch(/IVA/);
    unmount();
    cena.vitrine = { planos: [], iva: false };
    const vazio = await montar();
    expect(vazio.container.querySelectorAll("[data-plano]")).toHaveLength(0);
    expect(vazio.container.querySelector("#plano a[href='/signup']")).toBeTruthy();
    expect(vazio.container.querySelector(".v2-rodape-planos")!.textContent).not.toMatch(/Mais de/);
    expect(vazio.container.querySelector("#faq")!.textContent).toMatch(/Todos os planos começam com 7 dias de teste grátis\./);
  });

  it("⭐ o pacote extra e 'Em todos os planos' (com os Modelos prontos), como no protótipo", async () => {
    const { container } = await montar();
    const extra = container.querySelector(".v2-extra") as HTMLElement;
    expect([...extra.querySelectorAll(".v2-pacotes li")].map((li) => li.textContent)).toEqual([
      "+200conversas39 €+ IVA", "+500conversas79 €+ IVA", "+1.000conversas129 €+ IVA",
    ]);
    expect([...container.querySelectorAll(".v2-todos li")].map((li) => li.textContent)).toEqual([
      "CRM configurado pela nossa equipe",
      "Atendimento, funil, propostas, agenda e financeiro",
      "Equipe de IA pronta",
      "Chamadas de voz e vídeo",
      "Modelos prontos para o seu setor",
      "7 dias grátis sem cartão",
      "Cancele quando quiser",
    ]);
    expect(container.querySelector("#modelos")!.textContent).toMatch(/Um modelo pronto monta funis, etapas e agentes para o seu tipo de negócio\./);
  });

  it("⭐ a faixa dos Agentes Arvisx começa pela reunião, sem botão de cadastro e sem preço", async () => {
    const { container } = await montar();
    const secao = container.querySelector("#agentes") as HTMLElement;
    expect(within(secao).getByText("Agentes Arvisx · Soluções sob medida")).toBeTruthy();
    expect(within(secao).getByRole("heading", { level: 2 })).toHaveTextContent(
      "Quer ir além do CRM? Agentes de IA feitos para a sua operação.",
    );
    expect(within(secao).getByRole("link", { name: "Agendar reunião com o time Arvisx" })).toHaveAttribute("href", LINKS.agendar);
    expect(secao.querySelector(`a[href="${LINKS.cadastro}"]`)).toBeNull();
    expect(secao.textContent).toMatch(/Agentes Arvisx\s+são projetados do zero para o seu processo e podem trabalhar fora do CRM/);
    expect(secao.textContent).not.toMatch(/€|\d+ agentes|assinatura/);
    // O que a seção dizia antes (a reunião, o escopo, o nome do assistente) foi para a pergunta.
    const faq = container.querySelector("#faq")!.textContent!;
    expect(faq).toMatch(/Tudo começa com uma reunião de 30 minutos com o time Arvisx\./);
    expect(faq).toMatch(/O escopo, o prazo e o valor são combinados na proposta\./);
    expect(faq).toMatch(/O nome do assistente é o que\s+você quiser, e o agente se apresenta como assistente virtual\./);
  });

  it("⭐ a IA vem incluída em todos os planos, com franquia mensal; a landing não fala mais de credenciais do cliente nem de IA a partir de um plano", async () => {
    const { container } = await montar();
    const ia = container.querySelector("#ia")!.textContent!;
    const faq = container.querySelector("#faq")!.textContent!;
    for (const trecho of [ia, faq]) expect(trecho.length).toBeGreaterThan(100);
    expect(ia).toMatch(/Incluída em todos os planos/);
    expect(ia).toMatch(/Cada plano traz uma franquia mensal de conversas com IA\./);
    expect(faq).toMatch(/A IA vem incluída em todos os planos, com uma franquia mensal de conversas com IA\./);
    expect(faq).toMatch(/Usar a sua própria chave de IA é opcional\./);
    for (const trecho of [container.textContent!]) {
      for (const antiga of [
        /com as credenciais da sua empresa/,
        /a partir do (plano )?Standard/,
        /começa no Standard/,
        /O consumo é cobrado pelo seu provedor de IA, nunca pela Arvisx/,
        /Sua IA, suas chaves/,
        /Do CRM, você paga só o plano/,
      ]) {
        expect(trecho).not.toMatch(antiga);
      }
    }
  });

  it("⭐ 'Quem cuida dos agentes de IA?' e 'Posso usar a minha própria chave?' respondem com as frases da constante (as mesmas do comparativo)", async () => {
    const { container } = await montar();
    const aviso = container.querySelector("#faq [data-quem-cuida-dos-agentes]") as HTMLElement;
    expect(aviso.querySelector("summary")!.textContent).toBe("Quem cuida dos agentes de IA?");
    expect(aviso.querySelector("p")!.textContent).toBe(
      `${QUEM_CUIDA_DOS_AGENTES.itens[0].texto} ${QUEM_CUIDA_DOS_AGENTES.itens[2].texto}`,
    );
    expect(container.querySelector("#faq")!.textContent).toContain(QUEM_CUIDA_DOS_AGENTES.itens[1].texto);
    expect(container.querySelectorAll("[data-quem-cuida-dos-agentes]")).toHaveLength(1);
  });

  it("⭐ os textos novos da landing v2 têm tradução em espanhol", async () => {
    const { TEXTOS_LANDING } = await import("@/lib/i18n/landing");
    const dicionario = TEXTOS_LANDING as Record<string, { es: string }>;
    for (const nova of [
      "Escolha pelo tamanho da sua operação.",
      "Um CRM que se adapta ao seu setor.",
      "Do primeiro “olá” à reunião de fechamento.",
      "Veja o Arvisx CRM funcionando no seu setor.",
      "Configuramos para você",
      "Atenda às 22h sem contratar mais ninguém.",
      "Conversas com IA por mês",
      "Mais de {c} canais ou {p} pessoas?",
      "equivale a {preco} por mês",
    ]) {
      expect(dicionario[nova]?.es, nova).toBeTruthy();
      expect(dicionario[nova]!.es).not.toBe(nova);
    }
    for (const antiga of Object.keys(dicionario)) {
      expect(antiga).not.toMatch(/credenciais da sua empresa|a partir do (plano )?Standard|Suas credenciais|O consumo é seu/);
    }
  });

  it("⭐ a landing não oferece mais o Equipe Completa: três planos, e os agentes sob medida são o serviço à parte (também na descrição da página)", async () => {
    const { container } = await montar();
    const tudo = `${container.textContent} ${String(metadata.description)} ${String(metadata.openGraph?.description)}`;
    for (const proibida of [/Equipe Completa/, /Quatro planos/i, /\d+ agentes/, /único plano/, /desenhe e acompanhe o agente/]) {
      expect(tudo).not.toMatch(proibida);
    }
    expect(String(metadata.description)).toMatch(/Três planos, do atendimento à operação inteira com IA/);
    expect(String(metadata.description)).toMatch(/Agentes de IA sob medida são um serviço à parte, os Agentes Arvisx\./);
    expect(container.querySelector("#ia")!.textContent).toMatch(/A gestão e a configuração dos agentes são suas\./);
    const faq = container.querySelector("#faq")!.textContent!;
    expect(faq).toMatch(/Os Agentes Arvisx são um serviço à parte, orçado na\s+reunião; nos planos, você configura e gerencia os seus agentes\./);
    expect(faq).toMatch(/conectados à sua operação, no Arvisx CRM ou em outros sistemas\. É um\s+serviço contratado à parte, por reunião e proposta, e não depende de plano\./);
    expect(faq).toMatch(/Não é a Equipe pronta: ela traz quatro agentes padrão/);
    expect(tudo).not.toMatch(/integrad[oa]s ao (seu )?CRM|integramos ao seu CRM|vale para qualquer plano|Funciona com qualquer/);
  });

  it("os links para a seção dos Agentes Arvisx existem e a âncora #agentes continua no lugar", async () => {
    const { container } = await montar();
    expect(container.querySelector("section#agentes")).toBeTruthy();
    const para = [...container.querySelectorAll('a[href="#agentes"]')].map((a) => a.textContent);
    expect(para).toEqual(["Conheça os Agentes Arvisx.", "Agentes Arvisx"]);
    expect(within(screen.getByRole("navigation", { name: "Rodapé" })).getByRole("link", { name: "Para quem é" })).toHaveAttribute("href", "#modelos");
  });

  it("sem sessão: descreve o produto e traz os links de privacidade e termos (exigência do Google)", async () => {
    await montar();
    expect(
      screen.getByText(/A IA responde em segundos, de dia e de noite: tira dúvidas, envia a proposta, marca a reunião/),
    ).toBeInTheDocument();
    const legal = within(screen.getByRole("navigation", { name: "Legal" }));
    expect(legal.getByRole("link", { name: "Política de Privacidade" })).toHaveAttribute("href", "/legal/privacy");
    expect(legal.getByRole("link", { name: "Termos de Serviço" })).toHaveAttribute("href", "/legal/terms");
  });

  it("o teste grátis sai da oferta centralizada, e 'Quanto custa?' usa os preços do cadastro e o pacote extra", async () => {
    const { container } = await montar();
    expect(screen.getAllByText(OFERTA.trial).length).toBeGreaterThan(0);
    expect(OFERTA.trial).toBe("7 dias de teste grátis");
    const faq = container.querySelector("#faq")!.textContent!;
    expect(faq).toMatch(/São 3 planos, de 147,90\s€ a 347,90\s€ \+ IVA por mês, todos com 7 dias de teste grátis\./);
    expect(faq).not.toMatch(/plano anual/);
    expect(faq).toMatch(/\(\+200 conversas por 39 €, \+500 por 79 € ou \+1\.000 por 129 €, \+ IVA, válido até o fim do ciclo\)/);
  });

  it("⭐ a Equipe de IA pronta: na faixa da IA (quatro agentes) e em 'Em todos os planos', sem Black Friday", async () => {
    const { container } = await montar();
    expect(container.textContent).not.toMatch(/Black Friday|tempo limitado|promoção/i);
    const faixa = container.querySelector("#ia") as HTMLElement;
    for (const agente of ["Atendimento", "Agendamento", "Propostas", "Recuperação de vendas"]) {
      expect(within(faixa).getByText(agente)).toBeTruthy();
    }
    expect(container.querySelector("#plano")!.textContent).toMatch(/sem cartão de crédito/);
  });

  it("⭐ a página não promete usuários nem números ilimitados", async () => {
    const { container } = await montar();
    expect(container.textContent).not.toMatch(/ilimitad|uso justo/i);
    expect(container.querySelector("#faq")!.textContent).toMatch(/Cada plano tem um limite de canais \(números de WhatsApp\) e de pessoas/);
  });

  it("o carrossel tem as sete telas (a última é a das chamadas) e a primeira começa selecionada", async () => {
    const { container } = await montar();
    const abas = screen.getAllByRole("tab");
    expect(abas.map((a) => a.textContent)).toEqual([
      "Caixa de entrada", "Funis", "Cartão do lead", "Contatos", "Agenda", "Financeiro", "Chamadas",
    ]);
    expect(abas[0]).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByRole("tabpanel")).toHaveLength(7);
    expect(container.querySelector("#chamadas .slide-n")!.textContent).toBe("07 / 07 · Chamadas");
    expect(container.querySelectorAll("#chamadas .cs-item")).toHaveLength(3);
    expect(container.querySelectorAll(".car-dots i")).toHaveLength(7);
  });

  it("⭐ a demonstração do setor nasce no estado final do primeiro modelo e leva os modelos (traduzidos) para a animação", async () => {
    const { container } = await montar();
    const setor = container.querySelector("#modelos") as HTMLElement;
    expect([...setor.querySelectorAll(".v2-k-nome")].map((e) => e.textContent)).toEqual([
      "Novo contato", "Em conversa", "Proposta enviada", "Fechado",
    ]);
    expect([...setor.querySelectorAll(".v2-campo-rot")].map((e) => e.textContent)).toEqual(["Origem", "Interesse", "Valor estimado"]);
    const modelos = JSON.parse(setor.getAttribute("data-modelos")!) as Array<{ etapas: string[] }>;
    expect(modelos).toHaveLength(4);
    expect(setor.querySelector(".v2-setor-demo")).toHaveAttribute("aria-hidden", "true");
  });

  it("⭐ as empresas do grupo com o selo de cada uma (imagens locais otimizadas), na faixa logo abaixo da hero", async () => {
    const { container } = await montar();
    expect(container.querySelector(".hz-grupo .v2-selo-grupo")!.textContent).toBe(
      "Usado todos os dias nas empresas do Grupo Arvisx",
    );
    const empresas = [...container.querySelectorAll(".hz-grupo .v2-empresas li")] as HTMLElement[];
    expect(empresas.map((li) => li.querySelector("b")!.textContent)).toEqual([
      "Você na Europa", "Vem de Visto", "Perrotti Sociedade de Advogados",
    ]);
    for (const li of empresas) expect(li.querySelector("img")!.getAttribute("src")).toMatch(/^\/img\/landing\/grupo\/.+\.webp$/);
  });

  it("os ícones são <svg> do Phosphor do app (nada de fonte de ícone por CDN)", async () => {
    const { container } = await montar();
    expect(container.querySelectorAll("i.ph, i[class*='ph-']")).toHaveLength(0);
    // 26/12/2026: a faixa de recursos da hero (4 ícones) deu lugar à faixa de prova.
    expect(container.querySelectorAll("svg.ico").length).toBeGreaterThanOrEqual(26);
  });

  it("toda imagem tem texto alternativo declarado e as capturas são .webp locais", async () => {
    const { container } = await montar();
    const imgs = Array.from(container.querySelectorAll("img"));
    expect(imgs.length).toBeGreaterThan(0);
    for (const img of imgs) {
      expect(img.hasAttribute("alt")).toBe(true);
      expect(img.getAttribute("width")).toBeTruthy();
      expect(img.getAttribute("height")).toBeTruthy();
    }
    const capturas = imgs.filter((i) => i.getAttribute("src")?.startsWith("/img/landing/"));
    expect(capturas.length).toBeGreaterThan(0);
    for (const c of capturas) expect(c.getAttribute("src")).toMatch(/\.webp$/);
  });

  it("mostra o aviso de cookies a quem ainda não o dispensou", async () => {
    await montar();
    expect(await screen.findByRole("region", { name: "Aviso de cookies" })).toBeInTheDocument();
  });

  it("com sessão: segue para o painel", async () => {
    cena.usuario = { id: "u1" };
    await expect(montar()).rejects.toThrow("NEXT_REDIRECT:/app");
  });
});
