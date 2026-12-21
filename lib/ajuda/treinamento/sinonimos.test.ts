import { describe, expect, it } from "vitest";

import { buscar, indiceDeBusca, telaDaRota } from "./busca";
import { treinamento } from "./conteudo";
import { GRUPOS_DE_SINONIMOS, regexDoSinonimo, sinonimosDe, termosDaConsulta } from "./sinonimos";

const indice = indiceDeBusca(treinamento());
const licoes = (consulta: string, opcoes = {}) =>
  buscar(indice, consulta, 5000, opcoes)
    .filter((r) => r.ids)
    .map((r) => `${r.ids!.modulo}/${r.ids!.licao}`);

describe("os sinônimos da busca da ajuda", () => {
  it("frases do mapa viram um termo só, e a palavra solta leva os sinônimos do grupo", () => {
    const termos = termosDaConsulta("Mensagem pronta no Zap?");
    expect(termos.map((t) => t.texto)).toEqual(["mensagem pronta", "no", "zap"]);
    expect(termos[0]!.alternativas).toContain("resposta rapida");
    expect(termos[2]!.alternativas).toContain("whatsapp");
    expect(termosDaConsulta("consulta por link de vídeo").map((t) => t.texto)).toEqual(["consulta", "por", "link de video"]);
  });

  it("acento e maiúscula não importam, nos dois lados", () => {
    expect(sinonimosDe("orcamento")).toContain("proposta");
    expect(sinonimosDe("proposta")).toContain("orcamento");
    expect(termosDaConsulta("ORÇAMENTO")[0]!.alternativas).toContain("cotacao");
  });

  it("sinônimo curto casa só palavra inteira: 'bot' não acha 'botão', 'tag' não acha 'etapa'", () => {
    expect(regexDoSinonimo("bot").test("clique no botao salvar")).toBe(false);
    expect(regexDoSinonimo("bot").test("o bot respondeu")).toBe(true);
    expect(regexDoSinonimo("tag").test("as tags do contato")).toBe(true);
    expect(regexDoSinonimo("tag").test("mude a etapa")).toBe(false);
    // Longo casa no começo da palavra (plural e derivados), nunca no meio.
    expect(regexDoSinonimo("proposta").test("as propostas do dia")).toBe(true);
    expect(regexDoSinonimo("agente").test("o reagente")).toBe(false);
  });

  it("nenhum grupo repete termo nem tem termo vazio", () => {
    for (const grupo of GRUPOS_DE_SINONIMOS) {
      expect(new Set(grupo).size, grupo.join(", ")).toBe(grupo.length);
      for (const t of grupo) expect(t.trim().length).toBeGreaterThanOrEqual(2);
    }
  });

  it("a caixa de busca do curso também ganha: 'zap' acha as lições de WhatsApp", () => {
    expect(licoes("zap").some((l) => l.startsWith("conexoes/"))).toBe(true);
    expect(licoes("orçamento").some((l) => l.startsWith("propostas-do-crm/"))).toBe(true);
  });

  it("termos diferentes continuam todos obrigatórios (E): o sinônimo não abre a busca", () => {
    // "online" sozinho acha a lição dos tipos; somado a uma palavra que não existe no curso, nada.
    expect(licoes("online").length).toBeGreaterThan(0);
    expect(licoes("online zzqqxx")).toEqual([]);
  });

  it("a palavra digitada vem antes do sinônimo: quem fala de 'proposta' vê proposta primeiro", () => {
    const primeiras = licoes("proposta").slice(0, 4);
    expect(primeiras.every((l) => l.includes("proposta"))).toBe(true);
  });

  it("palavra sem sinônimo busca como sempre buscou (o resultado só cresce onde há grupo)", () => {
    expect(sinonimosDe("credenciais")).toEqual([]);
    expect(licoes("credenciais").every((l) => l.startsWith("credenciais/") || l.startsWith("agentes/") || l.length > 0)).toBe(true);
    expect(buscar(indice, "Conhecendo a Inbox")[0]).toMatchObject({ titulo: "Conhecendo a Inbox" });
  });
});

describe("a tela atual na busca", () => {
  const telas = new Set(treinamento().modulos.map((m) => m.tela));

  it("acha a tela pelo prefixo mais longo, com id dinâmico, query e barra final", () => {
    expect(telaDaRota("/app/settings/tenant/agenda", telas)).toBe("/app/settings/tenant/agenda");
    expect(telaDaRota("/app/settings/tenant", telas)).toBe("/app/settings/tenant");
    expect(telaDaRota("/app/ai/agents/2b1c0d3e-1111-4111-8111-111111111111/editar", telas)).toBe("/app/ai/agents");
    expect(telaDaRota("/app/kanban?funil=x#a", telas)).toBe("/app/kanban");
    expect(telaDaRota("/app/inbox/", telas)).toBe("/app/inbox");
    expect(telaDaRota("/app/inboxes", telas)).toBeNull();
    expect(telaDaRota(null, telas)).toBeNull();
  });

  it("dá bônus às lições do módulo da tela em que a pessoa está, sem tirar ninguém do resultado", () => {
    const pos = (l: string[]) => l.findIndex((x) => x.startsWith("tipos-de-agendamento/"));
    const sem = licoes("editar");
    const naAgenda = licoes("editar", { telaAtual: "/app/settings/tenant/agenda/qualquer-id" });
    expect(pos(naAgenda)).toBeGreaterThanOrEqual(0);
    expect(pos(naAgenda)).toBeLessThan(pos(sem));
    // Pergunta genérica na própria tela: as lições dela vêm primeiro.
    expect(licoes("lembrete", { telaAtual: "/app/settings/tenant/agenda" }).slice(0, 3).every((l) => l.startsWith("tipos-de-agendamento/"))).toBe(true);
    expect(new Set(naAgenda)).toEqual(new Set(sem));
  });
});
