/**
 * O PROMPT DO VIX IMPLANTADOR (PR-A, 27/12/2026): o que a linha de base do
 * Haiku 5.5 (83,3%) mostrou que faltava dizer, e o que saiu.
 *
 * O modelo fica o mesmo (decisão do dono: "o segredo não é trocar o modelo, é
 * melhorar como o Vix usa ele"). A medida de verdade é `pnpm vix:ensaios`
 * (docs/arvisx/vix/ensaios/); aqui só se trava o TEXTO, para uma edição futura
 * não apagar a regra sem ninguém ver.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({})), isServiceRoleConfigured: () => true }));

const { montarPrompt } = await import("@/lib/assistente/prompt");
const { CATALOGO } = await import("@/lib/assistente/capacidades");

const dados = { papel: "admin" as const, idioma: "pt-BR" as never, nomeDoUsuario: null, telaAtual: null, podePropor: true };
const descricao = (nome: string) => CATALOGO.find((c) => c.nome === nome)!.descricao;

describe("o Vix nunca diz que fez antes da ferramenta rodar", () => {
  it("a regra nomeia os verbos proibidos antes do clique (impl-03 do Haiku: \"Montei a proposta\")", () => {
    const p = montarPrompt(dados);
    expect(p).toMatch(/NUNCA diga que fez antes de a ferramenta rodar/);
    for (const verbo of ["montei", "criei", "coloquei", "adicionei", "instalei", "publiquei", "já está pronto"]) {
      expect(p).toContain(verbo);
    }
    expect(p).toMatch(/Se você não chamou a ferramenta nesta resposta, não existe cartão/);
  });

  it("pedido claro vira cartão na mesma resposta, sem pedir licença (impl-06 e impl-08 do Haiku)", () => {
    const p = montarPrompt(dados);
    expect(p).toMatch(/chame a ferramenta NESTA resposta/);
    expect(p).toMatch(/não pergunte "quer que eu proponha\?"/);
    expect(p).toMatch(/O que for opcional você pergunta DEPOIS do cartão/);
    expect(p).toMatch(/chame equipe_pronta_instalar NA MESMA resposta/);
    expect(descricao("agente_publicar")).toMatch(/chame esta ferramenta NESTA resposta/);
    expect(descricao("equipe_pronta_instalar")).toMatch(/NÃO segure o cartão por isso/);
    expect(descricao("equipe_pronta_instalar")).not.toMatch(/ou antes de propor, PERGUNTE/);
  });

  it("ensinar o agente é material, não ficha (impl-07 do Haiku guardou na ficha)", () => {
    const p = montarPrompt(dados);
    // PR-B: a ficha chega à Equipe pronta só por versão nova; resposta exata segue sendo material.
    expect(p).toMatch(/A ficha chega aos agentes da EQUIPE PRONTA, mas só por versão nova/);
    expect(p).toMatch(/Agentes fora da Equipe pronta NÃO leem a ficha/);
    expect(p).toMatch(/o caminho é o material de perguntas e respostas \(`conhecimento_criar_perguntas`\), não a ficha/);
    expect(descricao("conhecimento_criar_perguntas")).toMatch(/É O jeito de ensinar o agente/);
    expect(descricao("ficha_atualizar")).toMatch(/SÓ depois de equipe_atualizar/);
    expect(descricao("ficha_atualizar")).toMatch(/fora da Equipe pronta NÃO a leem/);
  });

  it("etapa em outra posição: propõe mesmo assim e aponta o arrastar (acao-03)", () => {
    expect(montarPrompt(dados)).toMatch(/proponha mesmo assim e diga que, depois de criada, é só arrastar a coluna/);
    expect(descricao("etapa_criar")).toMatch(/proponha mesmo assim/);
  });
});

describe("o que saiu do prompt", () => {
  it("não oferece chave do Google para a busca nos materiais", () => {
    const p = montarPrompt(dados);
    expect(p).not.toMatch(/OFEREÇA guiá-lo para ativar com uma chave do Google/);
    expect(p).toMatch(/NÃO peça nem ofereça chave do Google/);
  });

  it("não diz que o Vix não edita o agente; ensina o destino e a atualização da equipe", () => {
    const p = montarPrompt(dados);
    expect(p).not.toMatch(/o texto do agente você ainda não edita por aqui/);
    expect(p).not.toMatch(/a indexação depende da chave de IA/);
    expect(p).toMatch(/destino: "equipe"/);
    expect(p).toMatch(/equipe_atualizar/);
  });
});
