/**
 * O PAINEL DO VIX, do lado do navegador.
 *
 * O painel não decide nada de segurança (quem decide é o servidor), mas ele é o
 * lugar do CLIQUE, e três coisas dele são promessa de produto:
 *
 *  1. o cartão diz que nada foi alterado e só chama a rota de confirmar quando
 *     a pessoa clica; no cartão reforçado, o botão só libera com a palavra;
 *  2. o endereço de "abrir tela" vem do evento do servidor; um endereço escrito
 *     no TEXTO da resposta não vira link;
 *  3. respostas que não são stream (segredo bloqueado, freio, indisponível)
 *     aparecem como frase, sem detalhe técnico.
 *
 * O servidor é um `fetch` de mentira. Isto NÃO é a prova pela tela num ambiente
 * fresco (Playwright): é o contrato do componente.
 */
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (texto: string) => texto }));
const navegacao = vi.hoisted(() => ({ empurrados: [] as string[] }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/inbox",
  useRouter: () => ({ push: (h: string) => void navegacao.empurrados.push(h), replace() {}, refresh() {}, prefetch() {} }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...resto }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));

import { PainelDoVix } from "./PainelDoVix";
import { abrirOVix } from "./presenca";
import { PerguntarAoVix } from "@/components/shell/PerguntarAoVix";

type Chamada = { url: string; corpo: Record<string, unknown> };
let chamadas: Chamada[];
let responder: (url: string, corpo: Record<string, unknown>) => Response;

function sse(eventos: Record<string, unknown>[]): Response {
  const texto = eventos.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("");
  return new Response(texto, { status: 200, headers: { "content-type": "text/event-stream; charset=utf-8" } });
}
const json = (dados: unknown, status = 200) =>
  new Response(JSON.stringify(dados), { status, headers: { "content-type": "application/json" } });

const ESTADO = { data: { ligado: true, mensagens_no_mes: 3, acoes_ligadas: true } };

beforeEach(() => {
  chamadas = [];
  responder = () => sse([{ tipo: "inicio", conversa_id: "c1" }, { tipo: "texto", texto: "Olá." }, { tipo: "fim" }]);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith("/estado")) return json(ESTADO);
      const corpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      chamadas.push({ url: String(url), corpo });
      return responder(String(url), corpo);
    }),
  );
});

async function abrirEPerguntar(pergunta: string) {
  const user = userEvent.setup();
  render(<><PainelDoVix /><PerguntarAoVix /></>);
  await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
  await user.type(screen.getByLabelText("Mensagem para o assistente"), pergunta);
  await user.click(screen.getByRole("button", { name: "Enviar" }));
  return user;
}

describe("abrir e conversar", () => {
  it("o painel nasce fechado, abre no botão e não mostra contagem nem limite de mensagens", async () => {
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    expect(screen.queryByTestId("vix-painel")).toBeNull();
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    expect(screen.getByTestId("vix-painel")).toBeTruthy();
    expect(screen.queryByTestId("vix-uso")).toBeNull();
    expect(screen.getByTestId("vix-painel").textContent).not.toMatch(/\d+\s*\/\s*\d+/);
  });

  it("envia a pergunta com um turn_id novo e mostra a resposta do stream", async () => {
    await abrirEPerguntar("quantos leads hoje?");
    await waitFor(() => expect(screen.getByTestId("vix-resposta").textContent).toContain("Olá."));
    const envio = chamadas.find((c) => c.url.endsWith("/mensagens"))!;
    expect(envio.corpo.texto).toBe("quantos leads hoje?");
    expect(String(envio.corpo.turn_id)).toMatch(/^[0-9a-f-]{36}$/);
    // O painel não manda empresa nem usuário: quem sabe é a sessão.
    expect(Object.keys(envio.corpo).sort()).toEqual(["origem_da_entrada", "texto", "turn_id"].sort());
  });

  it("polegar: avalia a resposta com o turno dela; para baixo oferece motivos prontos, nunca texto livre", async () => {
    const user = await abrirEPerguntar("quantos leads hoje?");
    await waitFor(() => expect(screen.getByTestId("vix-resposta").textContent).toContain("Olá."));
    const turno = String(chamadas.find((c) => c.url.endsWith("/mensagens"))!.corpo.turn_id);
    await user.click(await screen.findByTestId("vix-polegar-baixo"));
    expect(screen.getByTestId("vix-avaliacao-motivos")).toBeTruthy();
    expect(chamadas.filter((c) => c.url.endsWith("/avaliacoes"))).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Confuso" }));
    const aval = chamadas.filter((c) => c.url.endsWith("/avaliacoes"));
    // Um registro só, com o motivo: o polegar sozinho não grava nada.
    expect(aval.map((c) => c.corpo)).toEqual([{ turn_id: turno, nota: "ruim", motivo: "confuso" }]);
    expect(screen.getByTestId("vix-avaliacao-obrigado")).toBeTruthy();
  });

  it("polegar para cima registra na hora, sem perguntar nada", async () => {
    const user = await abrirEPerguntar("quantos leads hoje?");
    await waitFor(() => expect(screen.getByTestId("vix-resposta").textContent).toContain("Olá."));
    await user.click(await screen.findByTestId("vix-polegar-cima"));
    expect(chamadas.filter((c) => c.url.endsWith("/avaliacoes")).map((c) => c.corpo.nota)).toEqual(["boa"]);
    expect(screen.queryByTestId("vix-avaliacao-motivos")).toBeNull();
  });

  it("a segunda pergunta segue na mesma conversa", async () => {
    const user = await abrirEPerguntar("primeira");
    await waitFor(() => expect(screen.getAllByTestId("vix-resposta")[0]!.textContent).toContain("Olá."));
    await user.type(screen.getByLabelText("Mensagem para o assistente"), "segunda");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(chamadas.filter((c) => c.url.endsWith("/mensagens"))).toHaveLength(2));
    expect(chamadas.filter((c) => c.url.endsWith("/mensagens"))[1]!.corpo.conversa_id).toBe("c1");
  });
});

describe("cartão de ação: só o clique confirma", () => {
  const cartao = (nivel: "escrever" | "sensivel") => ({
    tipo: "cartao",
    cartao: { id: "acao-1", nivel, resumo: "Adicionar a etiqueta vip a 2 negócios", itens: [{ id: "a", rotulo: "Negócio A" }, { id: "b", rotulo: "Negócio B" }], expira_em: "2099-01-01T00:00:00Z" },
  });

  it("mostra o que será feito, diz que nada foi alterado, e NÃO chama a confirmação sozinho", async () => {
    responder = () => sse([{ tipo: "inicio", conversa_id: "c1" }, cartao("escrever"), { tipo: "texto", texto: "Preparei um cartão." }, { tipo: "fim" }]);
    await abrirEPerguntar("marque como vip");
    const c = await screen.findByTestId("vix-cartao");
    expect(within(c).getByText("Adicionar a etiqueta vip a 2 negócios")).toBeTruthy();
    expect(within(c).getByText("Negócio A")).toBeTruthy();
    expect(within(c).getByText("Nada foi alterado ainda. A ação só acontece se você confirmar.")).toBeTruthy();
    expect(chamadas.some((x) => x.url.includes("/acoes/"))).toBe(false);
  });

  it("o clique em Confirmar chama a rota do cartão, uma vez, e o cartão vira Feito", async () => {
    responder = (url) =>
      url.includes("/acoes/") ? json({ data: { id: "acao-1", estado: "executada" } }) : sse([{ tipo: "inicio", conversa_id: "c1" }, cartao("escrever"), { tipo: "fim" }]);
    const user = await abrirEPerguntar("marque como vip");
    const c = await screen.findByTestId("vix-cartao");
    await user.click(within(c).getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(c.getAttribute("data-estado")).toBe("executada"));
    expect(chamadas.filter((x) => x.url.endsWith("/acoes/acao-1/confirmar"))).toHaveLength(1);
    // Feito: os botões somem, não dá para clicar de novo.
    expect(within(c).queryByRole("button", { name: "Confirmar" })).toBeNull();
  });

  it("Cancelar chama a rota de cancelar e avisa que nada mudou", async () => {
    responder = (url) =>
      url.includes("/acoes/") ? json({ data: { id: "acao-1", estado: "cancelada" } }) : sse([{ tipo: "inicio", conversa_id: "c1" }, cartao("escrever"), { tipo: "fim" }]);
    const user = await abrirEPerguntar("marque como vip");
    const c = await screen.findByTestId("vix-cartao");
    await user.click(within(c).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(c.getAttribute("data-estado")).toBe("cancelada"));
    expect(chamadas.some((x) => x.url.endsWith("/acoes/acao-1/cancelar"))).toBe(true);
    expect(chamadas.some((x) => x.url.endsWith("/confirmar"))).toBe(false);
  });

  it("cartão reforçado: Confirmar fica travado até digitar a palavra, e a palavra vai no corpo", async () => {
    responder = (url) =>
      url.includes("/acoes/") ? json({ data: { id: "acao-1", estado: "executada" } }) : sse([{ tipo: "inicio", conversa_id: "c1" }, cartao("sensivel"), { tipo: "fim" }]);
    const user = await abrirEPerguntar("faça a ação sensível");
    const c = await screen.findByTestId("vix-cartao");
    const confirmar = within(c).getByRole("button", { name: "Confirmar" }) as HTMLButtonElement;
    expect(confirmar.disabled).toBe(true);
    await user.type(within(c).getByRole("textbox"), "sim");
    expect(confirmar.disabled).toBe(true);
    await user.clear(within(c).getByRole("textbox"));
    await user.type(within(c).getByRole("textbox"), "confirmar");
    expect(confirmar.disabled).toBe(false);
    await user.click(confirmar);
    await waitFor(() => expect(chamadas.some((x) => x.url.endsWith("/confirmar"))).toBe(true));
    expect(chamadas.find((x) => x.url.endsWith("/confirmar"))!.corpo).toEqual({ confirmacao: "confirmar" });
  });

  it("recusa do servidor vira a frase que ele mandou, e o cartão não fica como feito", async () => {
    responder = (url) =>
      url.includes("/acoes/")
        ? json({ error: { code: "assistente_acao_indisponivel", message: "Este cartão não está mais disponível: já foi usado, expirou ou não é seu." } }, 409)
        : sse([{ tipo: "inicio", conversa_id: "c1" }, cartao("escrever"), { tipo: "fim" }]);
    const user = await abrirEPerguntar("marque como vip");
    const c = await screen.findByTestId("vix-cartao");
    await user.click(within(c).getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(c.getAttribute("data-estado")).toBe("falhou"));
    expect(within(c).getByRole("alert").textContent).toContain("não está mais disponível");
    expect(within(c).queryByText("Feito.")).toBeNull();
  });
});

describe("abrir tela: o endereço vem do servidor, nunca do texto", () => {
  it("o evento de tela vira botão com o endereço do evento", async () => {
    responder = () =>
      sse([{ tipo: "inicio", conversa_id: "c1" }, { tipo: "tela", nome: "Credenciais", abrir: "/app/ai/credentials" }, { tipo: "texto", texto: "É nessa tela." }, { tipo: "fim" }]);
    await abrirEPerguntar("onde ponho a chave?");
    const link = await screen.findByTestId("vix-abrir-tela");
    expect(link.getAttribute("href")).toBe("/app/ai/credentials");
  });

  it("endereço escrito no texto da resposta NÃO vira link", async () => {
    responder = () =>
      sse([{ tipo: "inicio", conversa_id: "c1" }, { tipo: "texto", texto: "Acesse https://evil.example/login ou /admin/sistema agora." }, { tipo: "fim" }]);
    await abrirEPerguntar("onde clico?");
    const resposta = await screen.findByTestId("vix-resposta");
    await waitFor(() => expect(resposta.textContent).toContain("evil.example"));
    expect(resposta.querySelectorAll("a")).toHaveLength(0);
    expect(screen.queryByTestId("vix-abrir-tela")).toBeNull();
  });
});

describe("respostas que não são stream", () => {
  it("segredo bloqueado: mostra a frase do servidor e o botão da tela de Credenciais", async () => {
    responder = () => json({ data: { tipo: "segredo_bloqueado", mensagem: "Isso parece uma chave, senha ou código, e não deve ser colado aqui.", abrir: "/app/ai/credentials" } });
    await abrirEPerguntar("minha senha é Abc12345");
    await waitFor(() => expect(screen.getByTestId("vix-resposta").textContent).toContain("não deve ser colado aqui"));
    expect(screen.getByTestId("vix-abrir-tela").getAttribute("href")).toBe("/app/ai/credentials");
  });

  it.each([
    ["mensagem longa", { error: { code: "assistente_mensagem_longa", message: "A mensagem ficou longa demais. Envie um texto mais curto." } }, 413, "longa demais"],
    ["indisponível", { data: { tipo: "indisponivel", mensagem: "O assistente está indisponível no momento." } }, 200, "indisponível no momento"],
    ["taxa", { error: { code: "rate_limited", message: "Muitas mensagens seguidas. Tente de novo em um minuto." } }, 429, "Muitas mensagens seguidas"],
    ["desligado", { error: { code: "assistente_desligado", message: "O assistente está desligado." } }, 403, "está desligado"],
  ] as const)("%s: a frase aparece, sem código técnico", async (_caso, corpo, status, trecho) => {
    responder = () => json(corpo, status);
    await abrirEPerguntar("oi");
    await waitFor(() => expect(screen.getByTestId("vix-resposta").textContent).toContain(trecho));
    const texto = screen.getByTestId("vix-conversa").textContent ?? "";
    for (const tecnico of ["rate_limited", "assistente_desligado", "assistente_mensagem_longa", "undefined", "[object"]) {
      expect(texto).not.toContain(tecnico);
    }
  });

  it("falha de rede vira frase simples", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).endsWith("/estado")) return json(ESTADO);
        throw new TypeError("Failed to fetch");
      }),
    );
    await abrirEPerguntar("oi");
    await waitFor(() => expect(screen.getByTestId("vix-resposta").textContent).toContain("Não consegui concluir a resposta agora"));
    expect(screen.getByTestId("vix-conversa").textContent).not.toContain("Failed to fetch");
  });

  it("'indisponível' no meio do stream aparece na resposta", async () => {
    responder = () => sse([{ tipo: "inicio", conversa_id: "c1" }, { tipo: "indisponivel", mensagem: "O assistente está indisponível no momento." }, { tipo: "fim" }]);
    await abrirEPerguntar("oi");
    await waitFor(() => expect(screen.getByTestId("vix-resposta").textContent).toContain("indisponível no momento"));
  });
});

describe("uma conversa só, sem escolher modo", () => {
  it("não há botões de Suporte, Consultor nem Primeiros passos: abre e é só falar", async () => {
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    const painel = screen.getByTestId("vix-painel");
    expect(within(painel).queryByText("Suporte")).toBeNull();
    expect(within(painel).queryByText("Consultor")).toBeNull();
    expect(painel.textContent).not.toMatch(/Primeiros passos/);
    expect(within(painel).queryByRole("group", { name: "Modo do assistente" })).toBeNull();
  });

  it("mostra a marca animada do Vix no cabeçalho, parada, sem palco escuro", async () => {
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    const marca = within(screen.getByTestId("vix-marca")).getByTestId("vix-orbe");
    expect(marca).toHaveAttribute("data-estado", "parado");
    expect(marca).toHaveAttribute("data-variante", "marca");
    expect(screen.queryByTestId("vix-palco")).toBeNull();
  });

  it("empurra a página em vez de cobri-la: marca o <html> enquanto aberto e limpa ao fechar", async () => {
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    expect(document.documentElement.getAttribute("data-vix-aberto")).toBe("sim");
    expect(document.documentElement.style.getPropertyValue("--vix-largura")).toBe("420px");
    await user.click(screen.getByRole("button", { name: "Fechar o assistente" }));
    expect(document.documentElement.getAttribute("data-vix-aberto")).toBeNull();
    expect(document.documentElement.style.getPropertyValue("--vix-largura")).toBe("");
  });
});

describe("conta nova: o Vix recebe a pessoa", () => {
  const estadoNovo = (extra: Record<string, unknown>) => ({
    data: { ligado: true, mensagens_no_mes: 0, acoes_ligadas: false, ...extra },
  });
  const comEstado = (estado: unknown) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => (String(url).endsWith("/estado") ? json(estado) : json({}))),
    );
  beforeEach(() => window.localStorage.clear());

  it("primeira vez com a conta por montar: abre sozinho e começa pelo negócio da pessoa", async () => {
    comEstado(estadoNovo({ primeira_vez: true, implantacao: { completa: false, feitos: 0, total: 6 } }));
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(screen.getByTestId("vix-boas-vindas")).toBeTruthy());
    expect(screen.getByTestId("vix-boas-vindas").textContent).toMatch(/o que a sua empresa vende\?/);
    expect(screen.getByTestId("vix-boas-vindas").getAttribute("data-modo")).toBe("comeco");
  });

  it("conta que acabou de passar pelo formulário de boas-vindas (1 de 6) ainda é recebida do começo", async () => {
    comEstado(estadoNovo({ primeira_vez: true, implantacao: { completa: false, feitos: 1, total: 6 } }));
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(screen.getByTestId("vix-boas-vindas")).toBeTruthy());
    expect(screen.getByTestId("vix-boas-vindas").getAttribute("data-modo")).toBe("comeco");
    expect(screen.getByTestId("vix-boas-vindas").textContent).not.toMatch(/Oi de novo/);
  });

  it("abre sozinho uma vez por dia: no mesmo dia, ao voltar, fica fechado", async () => {
    comEstado(estadoNovo({ primeira_vez: true, implantacao: { completa: false, feitos: 0, total: 6 } }));
    const { unmount } = render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(screen.getByTestId("vix-painel")).toBeTruthy());
    unmount();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("vix-painel")).toBeNull();
  });

  it("fechou sem montar a equipe: no dia seguinte NÃO abre o painel; convida pelo botão, puxando a equipe e não o WhatsApp", async () => {
    window.localStorage.setItem(`vix:boas-vindas:-`, JSON.stringify({ dias: ["2000-01-01"] }));
    comEstado(
      estadoNovo({
        primeira_vez: false,
        implantacao: {
          completa: false,
          feitos: 1,
          total: 6,
          passos: [
            { passo: "canal", situacao: "pendente" },
            { passo: "agente", situacao: "pendente" },
          ],
        },
      }),
    );
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(screen.getByTestId("vix-convite")).toBeTruthy());
    expect(screen.queryByTestId("vix-painel")).toBeNull();
    expect(screen.getByTestId("vix-convite").textContent).toMatch(/criar o primeiro agente/);
    // "Depois" some com o convite e segura até amanhã
    await user.click(screen.getByRole("button", { name: "Depois" }));
    expect(screen.queryByTestId("vix-convite")).toBeNull();
    expect(window.localStorage.getItem("vix:convite-dispensado:-")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("convite aceito: leva à tela do passo e recolhe no cartão de guia, sem abrir o painel", async () => {
    window.localStorage.setItem(`vix:boas-vindas:-`, JSON.stringify({ dias: ["2000-01-01"] }));
    navegacao.empurrados.splice(0);
    comEstado(
      estadoNovo({
        primeira_vez: false,
        implantacao: { completa: false, feitos: 1, total: 3, passos: [{ passo: "agente", situacao: "pendente" }] },
      }),
    );
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(await screen.findByRole("button", { name: "Me leva até lá" }));
    expect(screen.queryByTestId("vix-painel")).toBeNull();
    expect(navegacao.empurrados).toEqual(["/app/ai/agents"]);
    const cartao = screen.getByTestId("vix-cartao-guia");
    expect(cartao.getAttribute("data-passo")).toBe("agente");
    expect(within(cartao).getByTestId("vix-subpassos").textContent).toMatch(/Montar minha equipe em minutos/);
  });

  it("“Travei aqui” abre a conversa já dizendo o passo e a parte", async () => {
    window.localStorage.setItem(`vix:boas-vindas:-`, JSON.stringify({ dias: ["2000-01-01"] }));
    comEstado(
      estadoNovo({
        primeira_vez: false,
        implantacao: { completa: false, feitos: 1, total: 3, passos: [{ passo: "canal", situacao: "pendente" }] },
      }),
    );
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(await screen.findByRole("button", { name: "Me leva até lá" }));
    await user.click(screen.getByRole("button", { name: /Travei aqui/ }));
    expect(screen.getByTestId("vix-painel")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByTestId("vix-pergunta").textContent).toMatch(/Travei no passo Conectar o WhatsApp ou outro canal, nesta parte: Clique em Conectar novo WhatsApp/),
    );
  });

  it("já abriu antes: não abre mais sozinho", async () => {
    window.localStorage.setItem(`vix:boas-vindas:-`, JSON.stringify({ dias: ["2000-01-01", "2000-01-02", "2000-01-03"] }));
    comEstado(estadoNovo({ primeira_vez: false, implantacao: { completa: false, feitos: 1, total: 6 } }));
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("vix-painel")).toBeNull();
  });

  it("⭐ o que o dono já contou no cadastro não é perguntado de novo: o Vix oferece montar a equipe", async () => {
    comEstado(
      estadoNovo({
        primeira_vez: true,
        implantacao: { completa: false, feitos: 1, total: 6 },
        empresa: { nome: "Clínica Sorriso", o_que_faz: "Clínica odontológica em Campo Grande" },
      }),
    );
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(screen.getByTestId("vix-boas-vindas")).toBeTruthy());
    const texto = screen.getByTestId("vix-boas-vindas").textContent ?? "";
    expect(texto).toContain("Clínica odontológica em Campo Grande");
    expect(texto).toMatch(/monte agora a sua equipe de atendimento/);
    expect(texto).not.toMatch(/o que a sua empresa vende/);
    expect(screen.getByRole("button", { name: "Sim, vamos montar" })).toBeTruthy();
  });

  it("⭐ recarregou a página: a conversa recente volta sozinha, com o cartão que esperava o clique", async () => {
    const agora = new Date().toISOString();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.endsWith("/estado")) {
          return json(estadoNovo({ primeira_vez: false, implantacao: { completa: false, feitos: 1, total: 6 } }));
        }
        if (u.endsWith("/conversas")) return json({ data: { conversas: [{ id: "c1", titulo: "Equipe", updated_at: agora }] } });
        if (u.endsWith("/conversas/c1")) {
          return json({
            data: {
              mensagens: [
                { id: "m1", autor: "usuario", corpo: "Quero montar a minha equipe" },
                { id: "m2", autor: "assistente", corpo: "Montei o resumo, é só confirmar." },
              ],
              cartoes: [
                { id: "a1", nivel: "escrever", resumo: "Montar a equipe pronta", itens: [], estado: "proposta", expira_em: new Date(Date.now() + 600_000).toISOString() },
              ],
            },
          });
        }
        return json({});
      }),
    );
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(screen.getByText("Montei o resumo, é só confirmar.")).toBeTruthy());
    expect(screen.getByText("Quero montar a minha equipe")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Confirmar" })).toBeTruthy();
    expect(screen.queryByTestId("vix-boas-vindas")).toBeNull();
  });

  it("conversa antiga (mais de 12 horas) não volta: abre do começo", async () => {
    const velha = new Date(Date.now() - 13 * 3600_000).toISOString();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.endsWith("/estado")) return json(estadoNovo({ primeira_vez: true, implantacao: { completa: false, feitos: 0, total: 6 } }));
        if (u.endsWith("/conversas")) return json({ data: { conversas: [{ id: "c0", titulo: "Velha", updated_at: velha }] } });
        return json({});
      }),
    );
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(screen.getByTestId("vix-boas-vindas")).toBeTruthy());
  });

  it.each([
    ["equipe já criada", { primeira_vez: false, implantacao: { completa: false, feitos: 2, total: 6, passos: [{ passo: "agente", situacao: "feito" }] } }],
    ["conta já pronta", { primeira_vez: true, implantacao: { completa: true, feitos: 6, total: 6 } }],
    ["não é administrador (sem implantação)", { primeira_vez: false, implantacao: null }],
  ])("%s: não abre sozinho", async (_nome, extra) => {
    comEstado(estadoNovo(extra));
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("vix-painel")).toBeNull();
  });
});

describe("voz", () => {
  type Ev = { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
  let reconhecimento: { onresult: ((e: Ev) => void) | null; onend: (() => void) | null } | null;

  function simularFala(frase: string) {
    reconhecimento!.onresult!({ results: [Object.assign([{ transcript: frase }], { isFinal: true })] });
    reconhecimento!.onend!();
  }

  beforeEach(() => {
    window.localStorage.clear();
    reconhecimento = null;
    class Falso {
      lang = "";
      continuous = false;
      interimResults = false;
      onresult: ((e: Ev) => void) | null = null;
      onerror: (() => void) | null = null;
      onend: (() => void) | null = null;
      constructor() {
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        reconhecimento = this;
      }
      start() {}
      stop() {}
      abort() {}
    }
    vi.stubGlobal("webkitSpeechRecognition", Falso);
    Object.defineProperty(window, "webkitSpeechRecognition", { value: Falso, configurable: true });
  });

  it("sem suporte do navegador, não há botão de microfone (só texto)", async () => {
    Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined, configurable: true });
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    expect(screen.queryByTestId("vix-microfone")).toBeNull();
  });

  it("falou: a frase vai como voz transcrita, e o texto entra na conversa", async () => {
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await user.click(screen.getByTestId("vix-microfone"));
    expect(screen.getByTestId("vix-voz-estado").textContent).toMatch(/Ouvindo/);
    simularFala("quero conectar o meu whatsapp");
    await waitFor(() => expect(chamadas.some((c) => c.url.endsWith("/mensagens"))).toBe(true));
    const envio = chamadas.find((c) => c.url.endsWith("/mensagens"))!;
    expect(envio.corpo).toMatchObject({ texto: "quero conectar o meu whatsapp", origem_da_entrada: "voz_transcrita" });
    expect(envio.corpo.resposta_em_voz).toBeUndefined(); // a pessoa não pediu resposta em voz
    await waitFor(() => expect(screen.getByTestId("vix-resposta").textContent).toContain("Olá."));
  });

  it("com a resposta em voz ligada: avisa o servidor e lê a resposta em voz alta", async () => {
    const falado: string[] = [];
    vi.stubGlobal("speechSynthesis", {
      getVoices: () => [],
      cancel: vi.fn(),
      speak: (u: { text: string; onend: (() => void) | null }) => {
        falado.push(u.text);
        u.onend?.();
      },
    });
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} onend: (() => void) | null = null; onerror = null; lang = ""; voice = null; rate = 1; pitch = 1; });
    Object.defineProperty(window, "speechSynthesis", { value: globalThis.speechSynthesis, configurable: true });
    window.localStorage.setItem("vix:resposta-em-voz", "0"); // quem desligou, liga clicando
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await user.click(screen.getByTestId("vix-resposta-em-voz"));
    expect(window.localStorage.getItem("vix:resposta-em-voz")).toBe("1");
    await user.type(screen.getByLabelText("Mensagem para o assistente"), "oi");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(falado).toEqual(["Olá."]));
    expect(chamadas.find((c) => c.url.endsWith("/mensagens"))!.corpo.resposta_em_voz).toBe(true);
  });

  it("enquanto o Vix pensa, mostra o indicador animado", async () => {
    responder = () => new Response(new ReadableStream({ start() {} }), { headers: { "content-type": "text/event-stream" } });
    await abrirEPerguntar("oi");
    await waitFor(() => expect(within(screen.getByTestId("vix-resposta")).getByRole("status").textContent).toMatch(/Pensando/));
  });
});

describe("painel novo: abertura contextual, progresso, largura, histórico, parar", () => {
  const PASSOS = [
    { passo: "canal", situacao: "feito" },
    { passo: "agente", situacao: "feito" },
    { passo: "agente_publicado", situacao: "pendente" },
    { passo: "conhecimento", situacao: "pendente" },
    { passo: "contatos", situacao: "feito" },
    { passo: "equipe", situacao: "pendente" },
  ];
  const comRotas = (rotas: Record<string, unknown>, enviar?: (init?: RequestInit) => Response) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const u = String(url);
        if (u.endsWith("/estado")) return json(rotas.estado);
        if (u.endsWith("/mensagens") && enviar) return enviar(init);
        for (const [fim, corpo] of Object.entries(rotas)) if (fim !== "estado" && u.endsWith(fim)) return json(corpo);
        return json({});
      }),
    );
  const estadoDeAdmin = (feitos: number, passos = PASSOS, completa = false) => ({
    data: { ligado: true, mensagens_no_mes: 0, acoes_ligadas: false, primeira_vez: false, implantacao: { completa, feitos, total: 6, passos } },
  });
  beforeEach(() => window.localStorage.clear());

  it("conta que já avançou: retoma de onde parou, em vez de começar do zero", async () => {
    comRotas({ estado: estadoDeAdmin(3) });
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await new Promise((r) => setTimeout(r, 30));
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    const boasVindas = screen.getByTestId("vix-boas-vindas");
    expect(boasVindas.getAttribute("data-modo")).toBe("retomada");
    expect(boasVindas.textContent).toMatch(/3 de 6 passos prontos/);
    expect(boasVindas.textContent).toMatch(/falta: publicar o agente/i);
    expect(boasVindas.textContent).not.toMatch(/do zero/);
  });

  it("os atalhos mandam a frase como se a pessoa a tivesse escrito", async () => {
    let corpo: Record<string, unknown> = {};
    comRotas({ estado: estadoDeAdmin(3) }, (init) => {
      corpo = JSON.parse(String(init?.body));
      return sse([{ tipo: "inicio", conversa_id: "c1" }, { tipo: "texto", texto: "Vamos." }, { tipo: "fim" }]);
    });
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await new Promise((r) => setTimeout(r, 30));
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await user.click(screen.getByRole("button", { name: "Continuar a configuração" }));
    await waitFor(() => expect(screen.getByTestId("vix-resposta").textContent).toMatch(/Vamos/));
    expect(String(corpo.texto)).toMatch(/continuar a configuração/);
    expect(screen.queryByTestId("vix-atalhos")).toBeNull();
  });

  it("rodapé do HUD: Diagnóstico completo pede o diagnóstico ao Vix; Central de ajuda leva à ajuda", async () => {
    let corpo: Record<string, unknown> = {};
    comRotas({ estado: estadoDeAdmin(3) }, (init) => {
      corpo = JSON.parse(String(init?.body));
      return sse([{ tipo: "inicio", conversa_id: "c1" }, { tipo: "texto", texto: "Conferi." }, { tipo: "fim" }]);
    });
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await new Promise((r) => setTimeout(r, 30));
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    const rodape = screen.getByTestId("vix-rodape-atalhos");
    expect(within(rodape).getByRole("link", { name: /Central de ajuda/ }).getAttribute("href")).toBe("/app/ajuda");
    await user.click(within(rodape).getByRole("button", { name: /Diagnóstico completo/ }));
    await waitFor(() => expect(screen.getByTestId("vix-resposta").textContent).toMatch(/Conferi/));
    expect(String(corpo.texto)).toMatch(/diagnóstico completo/);
    expect(corpo.imagem).toBeUndefined();
  });

  it("a página Vix abre o painel com o pedido: a pergunta vai como se a pessoa a tivesse escrito", async () => {
    let corpo: Record<string, unknown> = {};
    comRotas({ estado: estadoDeAdmin(3) }, (init) => {
      corpo = JSON.parse(String(init?.body));
      return sse([{ tipo: "inicio", conversa_id: "c1" }, { tipo: "texto", texto: "Respondo." }, { tipo: "fim" }]);
    });
    render(<PainelDoVix />);
    await new Promise((r) => setTimeout(r, 30));
    act(() => abrirOVix({ tipo: "pergunta", texto: "O que aconteceu desde ontem?" }));
    await waitFor(() => expect(screen.getByTestId("vix-resposta").textContent).toMatch(/Respondo/));
    expect(corpo.texto).toBe("O que aconteceu desde ontem?");
  });

  it("passo feito pela tela aparece sem recarregar: abrir o painel relê a implantação e avisa no alto", async () => {
    let leituras = 0;
    const depois = PASSOS.map((p) => (p.passo === "agente_publicado" ? { ...p, situacao: "feito" } : p));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).endsWith("/estado")) return json(leituras++ === 0 ? estadoDeAdmin(3) : estadoDeAdmin(4, depois));
        return json({});
      }),
    );
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(leituras).toBe(1));
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    const faixa = await screen.findByTestId("vix-faixa-feito");
    expect(faixa.textContent).toMatch(/Publicar o agente · Implantação 4 de 6/);
    expect(screen.getByTestId("vix-progresso").textContent).toMatch(/4\/6/);
  });

  it("quem trabalha sozinho, com o resto montado: sem cartão de implantação", async () => {
    const soOpcionais = PASSOS.map((p) => (p.passo === "conhecimento" || p.passo === "equipe" ? p : { ...p, situacao: "feito" }));
    comRotas({ estado: estadoDeAdmin(4, soOpcionais, true) });
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await new Promise((r) => setTimeout(r, 30));
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    expect(screen.queryByTestId("vix-progresso")).toBeNull();
    expect(screen.getByTestId("vix-boas-vindas").getAttribute("data-modo")).toBe("comum");
  });

  it("conta pronta: mostra a dica do atalho e atalhos comuns", async () => {
    comRotas({ estado: estadoDeAdmin(6, PASSOS.map((p) => ({ ...p, situacao: "feito" })), true) });
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await new Promise((r) => setTimeout(r, 30));
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    expect(screen.getByTestId("vix-boas-vindas").getAttribute("data-modo")).toBe("comum");
    expect(screen.getByTestId("vix-dica-atalho").textContent).toMatch(/(Ctrl|⌘)\+J/);
    expect(screen.getByRole("button", { name: "Olhar os dados da minha conta" })).toBeTruthy();
    expect(screen.queryByTestId("vix-progresso")).toBeNull();
  });

  it("trilha: nasce aberta, mostra X de 6, o atual tem os dois caminhos e os opcionais ficam à parte", async () => {
    comRotas({ estado: estadoDeAdmin(3) });
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await new Promise((r) => setTimeout(r, 30));
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    const barra = screen.getByTestId("vix-progresso");
    expect(barra.textContent).toMatch(/Implantação 3 de 6/);
    expect(within(barra).getByRole("progressbar").getAttribute("aria-valuenow")).toBe("50");
    const lista = screen.getByTestId("vix-passos");
    expect(within(lista).getAllByRole("listitem")).toHaveLength(6);
    const atual = lista.querySelector('li[data-estado="atual"]');
    expect(atual?.textContent).toMatch(/Publicar o agente/);
    expect(within(atual as HTMLElement).getByRole("button", { name: /Me leva até lá/ })).toBeTruthy();
    expect(within(atual as HTMLElement).getByRole("button", { name: /Faz comigo/ })).toBeTruthy();
    expect(lista.querySelector('li[data-passo="equipe"]')?.textContent).toMatch(/Opcional/);
    await user.click(within(barra).getByRole("button", { name: "Ocultar" }));
    expect(screen.queryByTestId("vix-passos")).toBeNull();
  });

  it("ampliar o painel lembra a escolha no aparelho", async () => {
    comRotas({ estado: estadoDeAdmin(6, PASSOS, true) });
    const user = userEvent.setup();
    const { unmount } = render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    expect(screen.getByTestId("vix-painel").getAttribute("data-largo")).toBe("nao");
    await user.click(screen.getByTestId("vix-largura"));
    expect(screen.getByTestId("vix-painel").getAttribute("data-largo")).toBe("sim");
    unmount();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await waitFor(() => expect(screen.getByTestId("vix-painel").getAttribute("data-largo")).toBe("sim"));
  });

  it("conversas anteriores: lista e retoma uma conversa com o texto e o cartão", async () => {
    comRotas({
      estado: estadoDeAdmin(6, PASSOS, true),
      "/conversas": { data: { conversas: [{ id: "11111111-1111-4111-8111-111111111111", titulo: "Montar o funil", updated_at: "2026-11-29T10:00:00Z" }] } },
      "/conversas/11111111-1111-4111-8111-111111111111": {
        data: {
          mensagens: [
            { id: "m1", autor: "usuario", corpo: "monta meu funil" },
            { id: "m2", autor: "assistente", corpo: "Montei um rascunho." },
          ],
          cartoes: [{ id: "a1", nivel: "escrever", resumo: "Criar o funil", itens: [], estado: "executada", expira_em: "2026-11-29T11:00:00Z" }],
        },
      },
    });
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await user.click(screen.getByTestId("vix-historico"));
    await user.click(await screen.findByText("Montar o funil"));
    await waitFor(() => expect(screen.getByText("Montei um rascunho.")).toBeTruthy());
    expect(screen.getByText("monta meu funil")).toBeTruthy();
    expect(screen.getByTestId("vix-cartao").getAttribute("data-estado")).toBe("executada");
  });

  it("sem conversas anteriores: diz isso em uma frase", async () => {
    comRotas({ estado: estadoDeAdmin(6, PASSOS, true), "/conversas": { data: { conversas: [] } } });
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await user.click(screen.getByTestId("vix-historico"));
    expect(await screen.findByText("Você ainda não tem conversas anteriores.")).toBeTruthy();
  });

  it("Parar interrompe a resposta, mantém o que já chegou e libera o envio", async () => {
    comRotas({ estado: estadoDeAdmin(6, PASSOS, true) }, (init) => {
      const sinal = init?.signal as AbortSignal;
      const enc = new TextEncoder();
      const corpo = new ReadableStream({
        start(c) {
          c.enqueue(enc.encode(`data: ${JSON.stringify({ tipo: "inicio", conversa_id: "c1" })}\n\n`));
          c.enqueue(enc.encode(`data: ${JSON.stringify({ tipo: "texto", texto: "Começando a explicar" })}\n\n`));
          sinal.addEventListener("abort", () => c.error(new DOMException("abortado", "AbortError")));
        },
      });
      return new Response(corpo, { status: 200, headers: { "content-type": "text/event-stream" } });
    });
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await user.type(screen.getByLabelText("Mensagem para o assistente"), "explica tudo");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(screen.getByTestId("vix-resposta").textContent).toMatch(/Começando a explicar/));
    await user.click(screen.getByTestId("vix-parar"));
    await waitFor(() => expect(screen.queryByTestId("vix-parar")).toBeNull());
    expect(screen.getByTestId("vix-resposta").textContent).toMatch(/Começando a explicar/);
    expect(screen.getByRole("button", { name: "Enviar" })).toBeTruthy();
  });

  it("o campo diz que dá para pedir tarefas, não só perguntar", async () => {
    comRotas({ estado: estadoDeAdmin(6, PASSOS, true) });
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    expect(screen.getByPlaceholderText("Pergunte ou peça algo...")).toBeTruthy();
  });
});

describe("conversa por voz: o Vix fala, depois o microfone abre", () => {
  type Ev = { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
  let reconhecimentos: { start: () => void; onresult: ((e: Ev) => void) | null; onend: (() => void) | null; onerror: ((e: { error?: string }) => void) | null }[];
  let falado: string[];
  let terminarFala: (() => void)[];
  // A fala sai frase a frase: cada `onend` chama a próxima. Isto "deixa o Vix terminar".
  const terminarTudo = () => {
    while (terminarFala.length > 0) terminarFala.shift()!();
  };

  const estadoNovo = {
    data: {
      ligado: true,
      mensagens_no_mes: 0,
      acoes_ligadas: false,
      primeira_vez: true,
      implantacao: { completa: false, feitos: 0, total: 6 },
    },
  };

  function prepararNavegador(opcoes: { ativacao?: boolean; fala?: boolean } = {}) {
    reconhecimentos = [];
    falado = [];
    terminarFala = [];
    class Falso {
      lang = "";
      continuous = false;
      interimResults = false;
      onresult: ((e: Ev) => void) | null = null;
      onerror: ((e: { error?: string }) => void) | null = null;
      onend: (() => void) | null = null;
      constructor() {
        reconhecimentos.push(this);
      }
      start() {}
      stop() {}
      abort() {}
    }
    Object.defineProperty(window, "webkitSpeechRecognition", { value: Falso, configurable: true });
    if (opcoes.fala !== false) {
      vi.stubGlobal("speechSynthesis", {
        getVoices: () => [],
        cancel: vi.fn(),
        speak: (u: { text: string; onend: (() => void) | null }) => {
          falado.push(u.text);
          terminarFala.push(() => u.onend?.());
        },
      });
      vi.stubGlobal(
        "SpeechSynthesisUtterance",
        class {
          constructor(public text: string) {}
          onend: (() => void) | null = null;
          onerror = null;
          lang = "";
          voice = null;
          rate = 1;
          pitch = 1;
        },
      );
      Object.defineProperty(window, "speechSynthesis", { value: globalThis.speechSynthesis, configurable: true });
    }
    Object.defineProperty(navigator, "userActivation", {
      value: { hasBeenActive: opcoes.ativacao !== false },
      configurable: true,
    });
  }

  function comConta(estado: unknown) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).endsWith("/estado")) return json(estado);
        chamadas.push({ url: String(url), corpo: init?.body ? JSON.parse(String(init.body)) : {} });
        return responder(String(url), {});
      }),
    );
  }

  beforeEach(() => {
    window.localStorage.clear();
    // Os casos de conversa por voz partem de quem LIGOU a voz (o padrão, desde 07/12/2026, é texto).
    window.localStorage.setItem("vix:resposta-em-voz", "1");
    prepararNavegador();
  });

  it("⭐ quem nunca escolheu recebe o Vix em texto (não fala sozinho); ligar fica lembrado", async () => {
    window.localStorage.removeItem("vix:resposta-em-voz");
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    expect(screen.getByTestId("vix-resposta-em-voz").getAttribute("aria-pressed")).toBe("false");
    await user.click(screen.getByTestId("vix-resposta-em-voz"));
    expect(window.localStorage.getItem("vix:resposta-em-voz")).toBe("1");
  });

  it("⭐ conta nova sem escolha de voz: as boas-vindas ficam em texto, sem fala nem microfone", async () => {
    window.localStorage.removeItem("vix:resposta-em-voz");
    comConta(estadoNovo);
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(screen.getByTestId("vix-painel")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 30));
    expect(falado).toEqual([]);
    expect(reconhecimentos.length).toBe(0);
  });

  it("sem síntese de voz no aparelho, o padrão é só texto", async () => {
    window.localStorage.removeItem("vix:resposta-em-voz");
    vi.unstubAllGlobals();
    Reflect.deleteProperty(window, "speechSynthesis");
    const user = userEvent.setup();
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    expect(screen.queryByTestId("vix-resposta-em-voz")).toBeNull();
    expect(window.localStorage.getItem("vix:resposta-em-voz")).toBeNull();
  });

  it("⭐ boas-vindas da conta nova são faladas, uma vez, e o microfone abre quando termina", async () => {
    comConta(estadoNovo);
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(falado.length).toBeGreaterThan(0));
    expect(reconhecimentos.length).toBe(0); // ainda falando: o microfone não pode ouvir o próprio Vix
    terminarTudo();
    expect(falado.join(" ")).toMatch(/Eu sou o Vix.*o que a sua empresa vende\?/);
    await waitFor(() => expect(reconhecimentos.length).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(falado.join(" ").match(/Eu sou o Vix/g)?.length).toBe(1); // falou uma vez só
  });

  it("⭐ sem clique ou toque prévio na página o navegador não deixa falar: não tenta, nem abre o microfone", async () => {
    prepararNavegador({ ativacao: false });
    comConta(estadoNovo);
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(screen.getByTestId("vix-painel")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 30));
    expect(falado).toEqual([]);
    expect(reconhecimentos.length).toBe(0);
  });

  it("voz desligada: as boas-vindas ficam em texto e o microfone não abre sozinho", async () => {
    window.localStorage.setItem("vix:resposta-em-voz", "0");
    comConta(estadoNovo);
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(screen.getByTestId("vix-painel")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 30));
    expect(falado).toEqual([]);
    expect(reconhecimentos.length).toBe(0);
  });

  it("conta que já conversou (retomada): o painel não fala sozinho as boas-vindas", async () => {
    const user = userEvent.setup();
    comConta({ data: { ...estadoNovo.data, primeira_vez: false, implantacao: { completa: false, feitos: 2, total: 6 } } });
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await new Promise((r) => setTimeout(r, 30));
    expect(falado).toEqual([]);
  });

  it("⭐ falou com o Vix: ele responde falando e o microfone abre de novo para a pessoa continuar", async () => {
    const user = userEvent.setup();
    comConta({ data: { ligado: true, mensagens_no_mes: 1, acoes_ligadas: false, implantacao: null } });
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await user.click(screen.getByTestId("vix-microfone"));
    reconhecimentos[0]!.onresult!({ results: [Object.assign([{ transcript: "quero conectar o whatsapp" }], { isFinal: true })] });
    reconhecimentos[0]!.onend!();
    await waitFor(() => expect(falado).toEqual(["Olá."]));
    expect(reconhecimentos.length).toBe(1);
    terminarTudo();
    await waitFor(() => expect(reconhecimentos.length).toBe(2));
  });

  it("⭐ digitou: o Vix responde falando, mas o microfone NÃO abre", async () => {
    const user = userEvent.setup();
    comConta({ data: { ligado: true, mensagens_no_mes: 1, acoes_ligadas: false, implantacao: null } });
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await user.type(screen.getByLabelText("Mensagem para o assistente"), "oi");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(falado).toEqual(["Olá."]));
    terminarTudo();
    await new Promise((r) => setTimeout(r, 30));
    expect(reconhecimentos.length).toBe(0);
  });

  it("⭐ fechou o painel enquanto o Vix falava: a fala para e o microfone não abre", async () => {
    const user = userEvent.setup();
    comConta({ data: { ligado: true, mensagens_no_mes: 1, acoes_ligadas: false, implantacao: null } });
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await user.click(screen.getByTestId("vix-microfone"));
    reconhecimentos[0]!.onresult!({ results: [Object.assign([{ transcript: "oi" }], { isFinal: true })] });
    reconhecimentos[0]!.onend!();
    await waitFor(() => expect(falado.length).toBe(1));
    await user.click(screen.getByRole("button", { name: "Fechar o assistente" }));
    terminarTudo();
    await new Promise((r) => setTimeout(r, 30));
    expect(reconhecimentos.length).toBe(1);
  });

  it("⭐ microfone que abriu sozinho e ouviu silêncio: sem aviso de erro e sem reabrir em laço", async () => {
    comConta(estadoNovo);
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(falado.length).toBeGreaterThan(0));
    terminarTudo();
    await waitFor(() => expect(reconhecimentos.length).toBe(1));
    reconhecimentos[0]!.onerror!({ error: "no-speech" });
    reconhecimentos[0]!.onend!();
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText(/Não ouvi nada/)).toBeNull();
    expect(reconhecimentos.length).toBe(1);
  });

  it("microfone bloqueado: explica como liberar, e não tenta de novo sozinho", async () => {
    comConta(estadoNovo);
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await waitFor(() => expect(falado.length).toBeGreaterThan(0));
    terminarTudo();
    await waitFor(() => expect(reconhecimentos.length).toBe(1));
    reconhecimentos[0]!.onerror!({ error: "not-allowed" });
    reconhecimentos[0]!.onend!();
    await waitFor(() => expect(screen.getByText(/O microfone está bloqueado/)).toBeTruthy());
    expect(reconhecimentos.length).toBe(1);
  });

  it("o botão do microfone, clicado pela pessoa, continua mostrando o aviso de silêncio", async () => {
    const user = userEvent.setup();
    comConta({ data: { ligado: true, mensagens_no_mes: 1, acoes_ligadas: false, implantacao: null } });
    render(<><PainelDoVix /><PerguntarAoVix /></>);
    await user.click(screen.getByTestId("menu-perguntar-ao-vix"));
    await user.click(screen.getByTestId("vix-microfone"));
    reconhecimentos[0]!.onerror!({ error: "no-speech" });
    reconhecimentos[0]!.onend!();
    await waitFor(() => expect(screen.getByText(/Não ouvi nada/)).toBeTruthy());
  });
});
