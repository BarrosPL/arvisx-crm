/**
 * funil_montar: o cartão do Vix que troca o funil semeado pelo funil do negócio.
 * A gravação é a MESMA do passo do wizard (`lib/onboarding/aplicar-quadro.ts`).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auditar = vi.fn();
vi.mock("@/lib/audit", () => ({ audit: (...a: unknown[]) => auditar(...a) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import { etapasDoCartao } from "@/lib/assistente/cartao-do-funil";
import { ESCRITAS_DO_FUNIL, propostaDaConversa, resumoDoFunil, trocarDependenciasDoFunil } from "@/lib/assistente/capacidades/funil";
import { frasesDoResultado } from "@/lib/assistente/resultado-do-cartao";
import type { ContextoDoAssistente } from "@/lib/assistente/tipos";

const ORG = "11111111-1111-4111-8111-111111111111";
const USER = "55555555-5555-4555-8555-555555555555";
const cap = ESCRITAS_DO_FUNIL.find((c) => c.nome === "funil_montar")!;
const ler = (o: unknown) => cap.entrada.parse(o) as never;

const ctx: ContextoDoAssistente = { orgId: ORG, userId: USER, papel: "admin", idioma: "pt-BR", requestId: "r1", db: {} as never };

const PEDIDO = {
  nome: "Pacientes",
  etapas: [
    { nome: "Novo contato", passo: "new" },
    { nome: "Avaliação agendada", passo: "qualified" },
    { nome: "Em tratamento", passo: "won" },
    { nome: "Não seguiu", passo: "lost" },
    { nome: "Retorno", passo: null },
  ],
};

const ATUAL = { pipelineId: "p1", nome: "Pedidos", colunas: ["Carrinho abandonado", "Aguardando pagamento", "Pago", "Cancelado"] };

beforeEach(() => {
  auditar.mockReset();
  trocarDependenciasDoFunil(null);
});

describe("funil_montar", () => {
  it("é escrita de administrador, com cartão, e grava pela gravação do wizard", () => {
    expect(cap.nivel).toBe("escrever");
    expect(cap.papelMinimo).toBe("admin");
    expect(typeof cap.preparar).toBe("function");
    expect(cap.origem).toEqual({ tipo: "tela", handler: "lib/onboarding/aplicar-quadro.ts#gravarQuadroAprovado" });
  });

  it("recusa na entrada: menos de 4 etapas, mais de 8, nome vazio", () => {
    expect(cap.entrada.safeParse({ ...PEDIDO, etapas: PEDIDO.etapas.slice(0, 3) }).success).toBe(false);
    expect(cap.entrada.safeParse({ ...PEDIDO, etapas: [...PEDIDO.etapas, ...PEDIDO.etapas] }).success).toBe(false);
    expect(cap.entrada.safeParse({ ...PEDIDO, nome: " " }).success).toBe(false);
  });

  it("o cartão mostra o funil inteiro, na ordem, quem fecha e quem não fecha, e o que ele substitui", async () => {
    trocarDependenciasDoFunil({ atual: async () => ATUAL });
    const r = await cap.preparar!(ler(PEDIDO), ctx);
    expect(r.resumo).toContain("“Pacientes”");
    expect(r.resumo).toContain("1. Novo contato");
    expect(r.resumo).toContain("3. Em tratamento (fechou)");
    expect(r.resumo).toContain("4. Não seguiu (não fechou)");
    expect(r.resumo).toContain("Carrinho abandonado, Aguardando pagamento, Pago, Cancelado");
    // O nome do funil e uma linha por etapa: o painel desenha a lista (lib/assistente/cartao-do-funil.ts).
    expect(r.itens[0]).toMatchObject({ id: "funil" });
    expect(etapasDoCartao(r.itens)).toEqual([
      { nome: "Novo contato", fim: null },
      { nome: "Avaliação agendada", fim: null },
      { nome: "Em tratamento", fim: "ganho" },
      { nome: "Não seguiu", fim: "perdido" },
      { nome: "Retorno", fim: null },
    ]);
    expect(auditar).not.toHaveBeenCalled();
  });

  it("proposta sem etapa de fechar não vira cartão (a regra do wizard)", async () => {
    trocarDependenciasDoFunil({ atual: async () => ATUAL });
    const semGanho = { ...PEDIDO, etapas: PEDIDO.etapas.map((e) => (e.passo === "won" ? { ...e, passo: null } : e)) };
    await expect(cap.preparar!(ler(semGanho), ctx)).rejects.toThrow(/funil_invalido/);
  });

  it("no clique: grava a proposta normalizada, audita com origem vix e devolve o que montou", async () => {
    const gravar = vi.fn(async () => ({ ok: true as const, pipelineId: "p1", etapas: 5 }));
    trocarDependenciasDoFunil({ gravar });
    const r = await cap.executar(ler(PEDIDO), ctx);
    expect(gravar).toHaveBeenCalledWith(ORG, propostaDaConversa(ler(PEDIDO)));
    expect(r).toEqual({ montado: true, etapas: 5, nome: "Pacientes" });
    expect(auditar).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "onboarding.quadro_montado",
        organizationId: ORG,
        actorUserId: USER,
        metadata: { origem: "vix", etapas: 5, nome: "Pacientes" },
      }),
    );
    expect(frasesDoResultado("funil_montar", r, (s) => s)).toBe("O funil foi montado. Ele já aparece na tela Funis.");
  });

  it("funil com clientes dentro: nada é trocado, o aviso volta e não há auditoria de montagem", async () => {
    trocarDependenciasDoFunil({
      gravar: async () => ({ ok: false as const, erro: "Este quadro já tem 3 cliente(s) dentro…", motivo: "funil_com_negocios" }),
    });
    const r = await cap.executar(ler(PEDIDO), ctx);
    expect(r).toMatchObject({ montado: false, motivo: "funil_com_negocios" });
    expect(auditar).not.toHaveBeenCalled();
    expect(frasesDoResultado("funil_montar", r, (s) => s)).toBe("O funil não foi trocado. Este quadro já tem 3 cliente(s) dentro…");
  });

  it("o resumo sem funil atual não inventa o que substitui", () => {
    const texto = resumoDoFunil(propostaDaConversa(ler(PEDIDO)), null, (s) => s);
    expect(texto).not.toContain("Substitui");
  });
});
