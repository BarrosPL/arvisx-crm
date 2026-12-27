/**
 * A MEDIÇÃO DO VIX (Fase 1, decisão do dono de 25/12/2026): o que vai para as
 * colunas novas de `assistente_usos` (migration 9860), o teto de custo por
 * empresa por dia e o resumo do painel da plataforma.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const instalacao = vi.hoisted(() => ({ valores: {} as Record<string, string> }));
vi.mock("@/lib/instalacao/config", () => ({
  valorDaInstalacao: vi.fn(async (chave: string) => ({ valor: instalacao.valores[chave] ?? null, fonte: "nenhuma" })),
}));

import {
  conferirTetoDoDia,
  custoGravavel,
  ferramentasGravaveis,
  TETO_DIARIO_USD_CENTS_PADRAO,
  tetoDiarioUsdCents,
} from "./custo";
import { inicioDoPeriodo, resumirPainel, type UsoDetalhadoDaOrganizacao } from "./uso-da-plataforma";

beforeEach(() => {
  instalacao.valores = {};
});

function bancoComCusto(custo: number | null) {
  const chamadas: { nome: string; args: unknown }[] = [];
  const admin = {
    rpc: async (nome: string, args: unknown) => {
      chamadas.push({ nome, args });
      return custo === null ? { data: null, error: { message: "fora" } } : { data: custo, error: null };
    },
  } as unknown as SupabaseClient;
  return { admin, chamadas };
}

describe("o que é gravado", () => {
  it("custo: quatro casas; inválido, negativo ou desconhecido vira null (nunca zero inventado)", () => {
    expect(custoGravavel(1.234567)).toBe(1.2346);
    expect(custoGravavel(0)).toBe(0);
    expect(custoGravavel(null)).toBeNull();
    expect(custoGravavel(-1)).toBeNull();
    expect(custoGravavel(Number.NaN)).toBeNull();
    expect(custoGravavel(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it("ferramentas: só nomes de ferramenta, nunca texto livre, no máximo 64", () => {
    expect(ferramentasGravaveis(["ajuda_buscar", "crm_list_leads", "Texto Livre!", "a".repeat(65), ""])).toEqual([
      "ajuda_buscar",
      "crm_list_leads",
    ]);
    expect(ferramentasGravaveis(Array.from({ length: 80 }, () => "telas_apontar"))).toHaveLength(64);
  });
});

describe("teto de custo por empresa por dia", () => {
  it("padrão de US$ 5 (500 centavos); a instalação muda; vazio ou inválido vale o padrão", async () => {
    expect(TETO_DIARIO_USD_CENTS_PADRAO).toBe(500);
    expect(await tetoDiarioUsdCents()).toBe(500);
    instalacao.valores.VIX_TETO_DIARIO_USD_CENTS = "1200";
    expect(await tetoDiarioUsdCents()).toBe(1200);
    for (const ruim of ["", "abc", "0", "-3", "1000000"]) {
      instalacao.valores.VIX_TETO_DIARIO_USD_CENTS = ruim;
      expect(await tetoDiarioUsdCents()).toBe(500);
    }
  });

  it("abaixo do teto passa; no teto recusa; a leitura é da organização pedida", async () => {
    const abaixo = bancoComCusto(499.99);
    expect(await conferirTetoDoDia(abaixo.admin, "org-1")).toEqual({ ok: true });
    expect(abaixo.chamadas).toEqual([{ nome: "fn_assistente_custo_do_dia", args: { p_org: "org-1" } }]);
    expect(await conferirTetoDoDia(bancoComCusto(500).admin, "org-1")).toEqual({ ok: false, motivo: "teto_do_dia" });
  });

  it("leitura que falha: falha FECHADA (não chama o modelo sem saber quanto já gastou)", async () => {
    expect(await conferirTetoDoDia(bancoComCusto(null).admin, "org-1")).toEqual({ ok: false, motivo: "leitura_falhou" });
  });
});

function org(sobre: Partial<UsoDetalhadoDaOrganizacao>): UsoDetalhadoDaOrganizacao {
  return {
    organization_id: "o",
    mensagens: 0,
    pessoas: 0,
    conversas: 0,
    falhas: 0,
    tokens_de_entrada: 0,
    tokens_de_saida: 0,
    tokens_cache_leitura: 0,
    tokens_cache_escrita: 0,
    custo_usd_cents: 0,
    sem_custo: 0,
    chamadas_de_ferramenta: 0,
    cartoes_propostos: 0,
    modelos: [],
    ...sobre,
  };
}

describe("painel da plataforma", () => {
  it("o período começa à meia-noite UTC: 'hoje' é o dia corrente, '7 dias' inclui hoje", () => {
    const agora = new Date("2026-12-25T15:30:00Z");
    expect(inicioDoPeriodo(1, agora)).toBe("2026-12-25T00:00:00.000Z");
    expect(inicioDoPeriodo(7, agora)).toBe("2026-12-19T00:00:00.000Z");
  });

  it("resume: custo médio só sobre mensagens com custo, cache sobre a entrada, aceite sobre os cartões com desfecho", () => {
    const r = resumirPainel(
      [
        org({ organization_id: "a", mensagens: 10, pessoas: 2, custo_usd_cents: 20, sem_custo: 0, tokens_de_entrada: 1000, tokens_cache_leitura: 800, falhas: 1 }),
        org({ organization_id: "b", mensagens: 5, pessoas: 1, custo_usd_cents: 10, sem_custo: 5, tokens_de_entrada: 1000 }),
        org({ organization_id: "c" }),
      ],
      [
        { capacidade: "etapa_criar", propostos: 6, executados: 3, recusados: 1, falharam: 0, expirados: 0 },
        { capacidade: "funil_montar", propostos: 2, executados: 0, recusados: 0, falharam: 0, expirados: 0 },
      ],
    );
    expect(r).toMatchObject({
      mensagens: 15,
      empresas: 2,
      pessoas: 3,
      custo_usd_cents: 30,
      custo_medio_por_mensagem_usd_cents: 3,
      fracao_do_cache: 0.4,
      falhas: 1,
      cartoes_propostos: 8,
      cartoes_executados: 3,
      taxa_de_aceite: 0.75,
    });
  });

  it("sem uso: zeros e aceite desconhecido (não 0%)", () => {
    expect(resumirPainel([], [])).toMatchObject({ mensagens: 0, custo_medio_por_mensagem_usd_cents: 0, taxa_de_aceite: null });
  });
});
