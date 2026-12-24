/**
 * Operação do dia como painel (protótipo `dashboards/operacao.html`).
 *
 * Prova que o desenho novo só REMONTA o que a tela já tinha:
 *   1. Os 2 contadores continuam (testid `operacao-contador`, que o e2e mede) e
 *      ganharam a barra por canal com as cores de canal do app.
 *   2. "O dia em números" repete as 8 contagens das seções, com os mesmos
 *      números do título de cada seção, e cada item é um link para a seção.
 *   3. Espera e falha (Aguardando, Reclamações, Falhas) ficam em vermelho só
 *      quando passam de zero.
 *   4. A nota "Negócios que mudaram de etapa no dia" continua, agora dentro
 *      da seção de propostas.
 */
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (texto: string) => texto }));
vi.mock("@/lib/i18n/IdiomaProvider", () => ({ useIdioma: () => "pt-BR" }));

import { SecoesDaOperacao } from "@/components/operacao/SecoesDaOperacao";
import type { LinhaDeConversa, OperacaoDoDia } from "@/lib/operacao/tipos";

const conversa = (id: string): LinhaDeConversa => ({
  conversation_id: id,
  contato: { contact_id: null, nome: `Cliente ${id}`, telefone: null, identidade: null },
  canal: "whatsapp",
  numero: null,
  resumo: null,
  resumo_origem: null,
  status: "open",
  comando: null,
  motivo_codigo: null,
  proxima_acao: null,
  responsavel_user_id: null,
  responsavel: null,
  responsavel_tipo: null,
  ultima_atividade_em: null,
  esperando_desde: null,
  tags: [],
});

function operacao(): OperacaoDoDia {
  return {
    versao: 1,
    dia: "2026-12-24",
    fuso: "Europe/Lisbon",
    inicio: "2026-12-24T00:00:00.000Z",
    fim: "2026-12-25T00:00:00.000Z",
    lido_em: "2026-12-24T11:04:00.000Z",
    tags: { produto: "produto", projeto: "projeto", reclamacao: "reclamação", urgente: "urgente" },
    contadores: {
      novas: { whatsapp: 29, instagram: 7, outros: 2, total: 38 },
      com_entrada: { whatsapp: 91, instagram: 17, outros: 4, total: 112 },
    },
    aguardando: [conversa("a1"), conversa("a2")],
    projetos: [conversa("p1")],
    reclamacoes: [],
    produtos: [conversa("d1"), conversa("d2"), conversa("d3")],
    funil: { ganhos: [], perdidos: [], em_proposta: [], mudaram_de_etapa: 11 },
    falhas: {
      mensagens: [],
      execucoes_da_ia: [{ run_id: "r1", conversation_id: null, contato: { contact_id: null, nome: null }, codigo: "rate_limit", quando: "2026-12-24T10:58:00.000Z" }],
      canais: [],
      avisos: [],
    },
    truncado: [],
  };
}

describe("Operação do dia como painel", () => {
  it("mantém os 2 contadores e mostra a barra por canal com a contagem de cada canal", () => {
    render(<SecoesDaOperacao operacao={operacao()} referencia="2026-12-24T11:04:00.000Z" />);
    const contadores = screen.getAllByTestId("operacao-contador");
    expect(contadores).toHaveLength(2);
    const primeiro = contadores[0]!;
    expect(within(primeiro).getByText("38")).toBeTruthy();
    expect(within(primeiro).getByRole("img").getAttribute("aria-label")).toContain("WhatsApp");
    expect(primeiro.textContent).toContain("29");
    expect(primeiro.textContent).toContain("outros");
  });

  it("O dia em números repete as 8 contagens e cada uma leva à sua seção", () => {
    render(<SecoesDaOperacao operacao={operacao()} referencia="2026-12-24T11:04:00.000Z" />);
    const resumo = screen.getByTestId("operacao-resumo");
    expect(within(resumo).getByText("O dia em números")).toBeTruthy();
    const ids = ["aguardando", "projetos", "reclamacoes", "produtos", "ganhos", "perdidos", "em-proposta", "falhas"];
    const esperado: Record<string, string> = {
      aguardando: "2", projetos: "1", reclamacoes: "0", produtos: "3", ganhos: "0", perdidos: "0", "em-proposta": "0", falhas: "1",
    };
    for (const id of ids) {
      const item = screen.getByTestId(`operacao-resumo-${id}`);
      expect(item.getAttribute("href")).toBe(`#operacao-${id}`);
      expect(item.querySelector("[data-valor]")?.textContent).toBe(esperado[id]);
      // O alvo existe: a seção com o mesmo id.
      expect(document.getElementById(`operacao-${id}`)).toBe(screen.getByTestId(`operacao-secao-${id}`));
    }
  });

  it("espera e falha ficam em vermelho só quando passam de zero", () => {
    render(<SecoesDaOperacao operacao={operacao()} referencia="2026-12-24T11:04:00.000Z" />);
    const alerta = (id: string) => screen.getByTestId(`operacao-resumo-${id}`).querySelector("[data-valor]")!.hasAttribute("data-alerta");
    expect(alerta("aguardando")).toBe(true);
    expect(alerta("falhas")).toBe(true);
    expect(alerta("reclamacoes")).toBe(false); // zero
    expect(alerta("produtos")).toBe(false); // não é espera nem falha
  });

  it("a nota das etapas continua, dentro da seção de propostas", () => {
    render(<SecoesDaOperacao operacao={operacao()} referencia="2026-12-24T11:04:00.000Z" />);
    const nota = within(screen.getByTestId("operacao-secao-em-proposta")).getByTestId("operacao-mudaram-de-etapa");
    expect(nota.textContent).toContain("Negócios que mudaram de etapa no dia");
    expect(nota.textContent).toContain("11");
  });
});
