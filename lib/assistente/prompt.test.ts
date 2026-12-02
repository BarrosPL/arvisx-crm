import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { PASSOS_DO_QUESTIONARIO } from "@/lib/ai/equipe-pronta/questionario";
import { NAV_CATALOG } from "@/lib/navigation/catalogo";

import { montarPrompt } from "./prompt";

const base = { papel: "admin" as const, idioma: "pt-BR" as never, nomeDoUsuario: "Ana", telaAtual: "/app/inbox", podePropor: false };

describe("o prompt do Vix", () => {
  it("manda falar pelo que a pessoa vê e proíbe rota, Guia e mandar procurar material", () => {
    const p = montarPrompt(base);
    expect(p).toMatch(/COMO VOCÊ FALA/);
    expect(p).toMatch(/NUNCA escreva endereço, rota/);
    expect(p).toMatch(/NUNCA mande a pessoa procurar, ler ou consultar/);
  });

  it("não ensina nenhuma rota ao modelo: as telas só-pela-tela vão pelo nome do menu", () => {
    // A frase de proibição cita "/app/..." como exemplo do que NÃO escrever; tirando-a, não sobra endereço.
    const p = montarPrompt(base).replace(/\(nada com \/app\/\.\.\.\)/, "");
    expect(p).not.toMatch(/\/app\//);
  });

  it("conta em montagem: vira consultor de implantação e recebe o que já está pronto, como dado", () => {
    const p = montarPrompt({ ...base, implantacao: "- Criar o primeiro agente de IA: FALTA" });
    expect(p).toMatch(/AINDA ESTÁ MONTANDO/);
    expect(p).toMatch(/O QUE JÁ ESTÁ PRONTO NESTA EMPRESA/);
    expect(p).toContain("Criar o primeiro agente de IA: FALTA");
    expect(p).toMatch(/UM passo|um passo/);
  });

  it("conta pronta: o mesmo Vix, sem o foco de implantação", () => {
    const p = montarPrompt({ ...base, implantacao: null });
    expect(p).not.toMatch(/AINDA ESTÁ MONTANDO/);
    expect(p).toMatch(/UM assistente só/);
  });

  it.each([
    ["conta em montagem", { implantacao: "- Criar o primeiro agente de IA: FALTA" }],
    ["conta pronta", { implantacao: null }],
  ])("⭐ %s: conhece a Equipe pronta pelos nomes que a pessoa lê e a oferece antes do agente do zero", (_n, extra) => {
    const p = montarPrompt({ ...base, ...extra });
    expect(p).toMatch(/Equipe pronta: quatro agentes/);
    expect(p).toMatch(/OFEREÇA a Equipe pronta ANTES/);
    expect(p).toMatch(/Nunca diga que a Equipe pronta não existe/);
    for (const botao of ["Abrir a equipe pronta", "Salvar e continuar", "Instalar a equipe", "Ativar para todos os contatos"]) {
      expect(p).toContain(`"${botao}"`);
    }
  });

  it("⭐ WhatsApp comum: o QR é o caminho padrão, a API oficial só para quem já a usa", () => {
    const p = montarPrompt(base);
    expect(p).toContain('aba "Números por QR"');
    expect(p).toMatch(/PADRÃO; não pergunte "Business ou comum\?"/);
  });

  it("⭐ os passos do questionário no prompt são os da tela, na ordem (sem lista paralela)", () => {
    const p = montarPrompt(base);
    const nomes = [...PASSOS_DO_QUESTIONARIO.map((x) => x.titulo), "Revisar e instalar"];
    expect(p).toContain(`${nomes.length} passos, nesta ordem: ${nomes.join(", ")}`);
  });

  it("⭐ os nomes de tela e de botão citados existem no produto (trava a divergência)", () => {
    expect(NAV_CATALOG.some((n) => n.label === "Equipe pronta" && n.href === "/app/ai/equipe-pronta")).toBe(true);
    const raiz = process.cwd();
    const agentes = readFileSync(`${raiz}/app/app/ai/agents/page.tsx`, "utf8");
    const painel = readFileSync(`${raiz}/app/app/ai/equipe-pronta/_components/Painel.tsx`, "utf8");
    const revisao = readFileSync(`${raiz}/app/app/ai/equipe-pronta/_components/Revisao.tsx`, "utf8");
    const questionario = readFileSync(`${raiz}/app/app/ai/equipe-pronta/_components/Questionario.tsx`, "utf8");
    expect(agentes).toContain('"Abrir a equipe pronta"');
    expect(painel).toContain('"Ativar para todos os contatos"');
    expect(revisao).toContain('"Instalar a equipe"');
    expect(questionario).toContain('"Salvar e continuar"');
    const pareamento = readFileSync(`${raiz}/components/connections/PairingOptions.tsx`, "utf8");
    expect(pareamento).toContain('"Conectar por código"');
    expect(readFileSync(`${raiz}/content/ajuda-curso/licoes/textos/conexoes.json`, "utf8")).toContain("Números por QR");
  });

  it("só pede texto de fala quando a resposta será lida em voz alta", () => {
    expect(montarPrompt(base)).not.toMatch(/LIDA EM VOZ ALTA/);
    expect(montarPrompt({ ...base, respostaEmVoz: true })).toMatch(/LIDA EM VOZ ALTA/);
  });
});
