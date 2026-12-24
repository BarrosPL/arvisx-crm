/**
 * Ferramentas do financeiro (spec "Financeiro: 4 ajustes", item 4).
 *
 * Banco falso em memória que APLICA os filtros (`eq`, `lt`, `gte`, `lte`) — o
 * que se mede é que a organização vem do CONTEXTO (o lançamento de outra
 * empresa não aparece nem se altera), as recusas legíveis e as regras da casa:
 * pago é imutável, estorno é contra-lançamento.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { McpAuthError } from "@/lib/mcp/auth";
import type { McpContext } from "@/lib/mcp/types";

const h = vi.hoisted(() => ({ audit: vi.fn(), chave: vi.fn() }));

vi.mock("@/lib/audit", () => ({ audit: (...a: unknown[]) => h.audit(...a) }));
vi.mock("../idempotencia", () => ({
  comChaveDoPedido: (...a: unknown[]) => {
    h.chave(...a);
    return (a[3] as () => Promise<unknown>)();
  },
}));
vi.mock("@/lib/propostas/data-no-fuso", () => ({
  fusoDaOrganizacao: vi.fn(async () => "America/Sao_Paulo"),
  dataIsoNoFuso: vi.fn(() => "2026-12-24"),
}));
vi.mock("@/lib/catalogo/moeda-da-org", () => ({
  moedaDaOrganizacao: vi.fn(async () => "BRL"),
}));

import { allTools } from "./index";
import { catalogEntry } from "./catalog";
import {
  financeiroContasECategorias,
  financeiroDarBaixa,
  financeiroEstornar,
  financeiroLancar,
  financeiroListarLancamentos,
  financeiroResumo,
} from "./financeiro";

const ORG = "11111111-1111-4111-8111-111111111111";
const OUTRA = "99999999-9999-4999-8999-999999999999";
const CONTA = "aaaaaaaa-0000-4000-8000-000000000001";
const CONTA_DA_OUTRA = "aaaaaaaa-0000-4000-8000-000000000002";
const PLANO = "bbbbbbbb-0000-4000-8000-000000000001";
const PENDENTE = "cccccccc-0000-4000-8000-000000000001";
const PAGO = "cccccccc-0000-4000-8000-000000000002";
const VENCIDO = "cccccccc-0000-4000-8000-000000000003";
const DA_OUTRA = "cccccccc-0000-4000-8000-000000000004";
const DE_COMANDA = "cccccccc-0000-4000-8000-000000000005";
const CONTATO = "dddddddd-0000-4000-8000-000000000001";

type Linha = Record<string, unknown>;

function lancamento(over: Linha): Linha {
  return {
    organization_id: ORG,
    account_id: CONTA,
    account_plan_id: null,
    sale_id: null,
    direction: "in",
    amount_cents: 10000,
    currency: "BRL",
    description: "Mensalidade",
    entry_date: "2026-12-30",
    status: "pending",
    paid_at: null,
    origin: "manual",
    reverses_entry_id: null,
    created_at: "2026-12-01T00:00:00Z",
    ...over,
  };
}

let tabelas: Record<string, Linha[]>;
let rpc: ReturnType<typeof vi.fn>;
let falharInsertCom: { code: string } | null;

function semear() {
  tabelas = {
    financial_accounts: [
      { id: CONTA, organization_id: ORG, name: "Caixa", kind: "cash", currency: "BRL", is_active: true },
      { id: CONTA_DA_OUTRA, organization_id: OUTRA, name: "Banco B", kind: "bank", currency: "BRL", is_active: true },
      { id: "aaaaaaaa-0000-4000-8000-000000000003", organization_id: ORG, name: "Velha", kind: "bank", currency: "BRL", is_active: false },
    ],
    account_plans: [{ id: PLANO, organization_id: ORG, name: "Serviços", direction: "in", is_active: true }],
    financial_entries: [
      lancamento({ id: PENDENTE }),
      lancamento({ id: PAGO, status: "paid", paid_at: "2026-12-10T12:00:00Z", entry_date: "2026-12-10" }),
      lancamento({ id: VENCIDO, entry_date: "2026-12-01", direction: "out", amount_cents: 5000 }),
      lancamento({ id: DA_OUTRA, organization_id: OUTRA }),
      lancamento({ id: DE_COMANDA, status: "paid", paid_at: "2026-12-02T00:00:00Z", origin: "sale" }),
    ],
  };
  falharInsertCom = null;
}

/** Dublê do PostgREST que aplica os filtros e grava. */
function bancoFalso() {
  const from = (tabela: string) => {
    let filtros: Array<(l: Linha) => boolean> = [];
    let modo: "select" | "insert" | "update" = "select";
    let novo: Linha | null = null;
    let patch: Linha | null = null;
    let limite = Infinity;

    const resolver = () => {
      const linhas = tabelas[tabela] ?? [];
      if (modo === "insert") {
        if (falharInsertCom) return { data: null, error: falharInsertCom };
        const linha = { id: `eeeeeeee-0000-4000-8000-${String(linhas.length).padStart(12, "0")}`, ...novo };
        linhas.push(linha);
        tabelas[tabela] = linhas;
        return { data: [linha], error: null };
      }
      const alvo = linhas.filter((l) => filtros.every((f) => f(l)));
      if (modo === "update") {
        for (const l of alvo) Object.assign(l, patch);
      }
      return { data: alvo.slice(0, limite), error: null };
    };

    const cadeia: Record<string, unknown> = {
      select: () => cadeia,
      order: () => cadeia,
      limit: (n: number) => {
        limite = n;
        return cadeia;
      },
      eq: (c: string, v: unknown) => {
        filtros.push((l) => l[c] === v);
        return cadeia;
      },
      lt: (c: string, v: string) => {
        filtros.push((l) => String(l[c]) < v);
        return cadeia;
      },
      gte: (c: string, v: string) => {
        filtros.push((l) => String(l[c]) >= v);
        return cadeia;
      },
      lte: (c: string, v: string) => {
        filtros.push((l) => String(l[c]) <= v);
        return cadeia;
      },
      insert: (l: Linha) => {
        modo = "insert";
        novo = l;
        return cadeia;
      },
      update: (p: Linha) => {
        modo = "update";
        patch = p;
        return cadeia;
      },
      maybeSingle: () => {
        const r = resolver();
        return Promise.resolve({ data: (r.data as Linha[] | null)?.[0] ?? null, error: r.error });
      },
      single: () => {
        const r = resolver();
        return Promise.resolve({ data: (r.data as Linha[] | null)?.[0] ?? null, error: r.error });
      },
      then: (ok: (v: unknown) => unknown, falha?: (e: unknown) => unknown) =>
        Promise.resolve(resolver()).then(ok, falha),
    };
    void filtros;
    return cadeia;
  };
  return { from, rpc: (...a: unknown[]) => rpc(...a) };
}

function ctx(over: Partial<McpContext> = {}): McpContext {
  return {
    organizationId: ORG,
    role: "agent",
    actor: { type: "api_token", id: "tok-1" },
    apiTokenId: "tok-1",
    tokenScopes: ["mcp:read", "mcp:write", "area.financeiro.escrita"],
    requestId: "req-1",
    supabase: bancoFalso() as never,
    ...over,
  };
}

beforeEach(() => {
  semear();
  h.audit.mockReset().mockResolvedValue(undefined);
  h.chave.mockReset();
  rpc = vi.fn(async () => ({
    data: {
      entradas_cents: 30000,
      saidas_cents: 5000,
      saldo_cents: 25000,
      por_moeda: {
        USD: { entradas_cents: 10000, saidas_cents: 0, saldo_cents: 10000 },
        BRL: { entradas_cents: 20000, saidas_cents: 5000, saldo_cents: 15000, por_forma: [{ forma: "Pix" }] },
      },
    },
    error: null,
  }));
});

describe("registro, catálogo, escopo e papel", () => {
  const nomes = [
    "financeiro_contas_e_categorias",
    "financeiro_resumo",
    "financeiro_listar_lancamentos",
    "financeiro_lancar",
    "financeiro_dar_baixa",
    "financeiro_estornar",
  ];

  it.each(nomes)("%s está registrada e no catálogo, manual", (nome) => {
    expect(allTools.some((t) => t.name === nome)).toBe(true);
    expect(catalogEntry(nome)?.manual).toBe(true);
  });

  it("leitura em mcp:read, escrita em mcp:write, papel agent (paridade com a rota)", () => {
    for (const t of [financeiroContasECategorias, financeiroResumo, financeiroListarLancamentos]) {
      expect([t.category, t.requiresScope, t.requiresRole]).toEqual(["read", "mcp:read", "agent"]);
    }
    for (const t of [financeiroLancar, financeiroDarBaixa, financeiroEstornar]) {
      expect([t.category, t.requiresScope, t.requiresRole]).toEqual(["write", "mcp:write", "agent"]);
    }
  });

  it.each([
    ["financeiro_lancar", () => financeiroLancar.handler({ account_id: CONTA, direction: "in", amount_cents: 100, description: "x" }, ctx({ tokenScopes: ["mcp:read", "mcp:write"] }))],
    ["financeiro_dar_baixa", () => financeiroDarBaixa.handler({ entry_id: PENDENTE }, ctx({ tokenScopes: ["mcp:read", "mcp:write"] }))],
    ["financeiro_estornar", () => financeiroEstornar.handler({ entry_id: PAGO, motivo: "x" }, ctx({ tokenScopes: ["mcp:read", "mcp:write"] }))],
  ])("%s sem area.financeiro.escrita no token: 403 nomeado e nada gravado", async (_n, chamar) => {
    const antes = JSON.stringify(tabelas.financial_entries);
    await expect(chamar()).rejects.toThrow(McpAuthError);
    await expect(chamar()).rejects.toThrow(/area\.financeiro\.escrita/);
    expect(JSON.stringify(tabelas.financial_entries)).toBe(antes);
    expect(h.audit).not.toHaveBeenCalled();
  });

  it("no turno de atendimento as escritas e o resumo recusam", async () => {
    const turno = ctx({ contatoDoTurno: CONTATO, tokenScopes: undefined });
    for (const r of [
      await financeiroLancar.handler({ account_id: CONTA, direction: "in", amount_cents: 100, description: "x" }, turno),
      await financeiroDarBaixa.handler({ entry_id: PENDENTE }, turno),
      await financeiroEstornar.handler({ entry_id: PAGO, motivo: "x" }, turno),
      await financeiroResumo.handler({}, turno),
    ]) {
      expect(r).toMatchObject({ permitido: false, motivo: "financeiro_fora_do_atendimento" });
    }
    expect(tabelas.financial_entries!.find((l) => l.id === PENDENTE)!.status).toBe("pending");
  });
});

describe("financeiro_contas_e_categorias", () => {
  it("só da organização do token e só as ativas por padrão", async () => {
    const r = (await financeiroContasECategorias.handler({}, ctx())) as { contas: Linha[]; categorias: Linha[] };
    expect(r.contas.map((c) => c.name)).toEqual(["Caixa"]);
    expect(r.categorias.map((c) => c.id)).toEqual([PLANO]);
  });

  it("incluir_inativas traz a desativada, nunca a da outra empresa", async () => {
    const r = (await financeiroContasECategorias.handler({ incluir_inativas: true }, ctx())) as { contas: Linha[] };
    expect(r.contas.map((c) => c.name).sort()).toEqual(["Caixa", "Velha"]);
  });
});

describe("financeiro_resumo", () => {
  it("chama a função da tela com a org do CONTEXTO e devolve por moeda, a da empresa primeiro", async () => {
    const r = (await financeiroResumo.handler({ de: "2026-12-01", ate: "2026-12-24" }, ctx())) as {
      por_moeda: Array<{ currency: string; saldo_cents: number }>;
    };
    expect(rpc).toHaveBeenCalledWith("fn_relatorio_financeiro", { p_org: ORG, p_de: "2026-12-01", p_ate: "2026-12-24" });
    expect(r.por_moeda.map((m) => [m.currency, m.saldo_cents])).toEqual([
      ["BRL", 15000],
      ["USD", 10000],
    ]);
  });

  it("sem datas usa o mês corrente no fuso da empresa", async () => {
    await financeiroResumo.handler({}, ctx());
    expect(rpc).toHaveBeenCalledWith("fn_relatorio_financeiro", { p_org: ORG, p_de: "2026-12-01", p_ate: "2026-12-24" });
  });

  it.each([
    [{ de: "01/12/2026" }],
    [{ de: "2026-12-10", ate: "2026-12-01" }],
    [{ de: "2024-01-01", ate: "2026-12-01" }],
    [{ de: "2026-02-30" }],
  ])("período inválido %j recusa sem consultar", async (args) => {
    const r = await financeiroResumo.handler(args, ctx());
    expect(r).toMatchObject({ permitido: false, motivo: "periodo_invalido" });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("financeiro_listar_lancamentos", () => {
  it("só os lançamentos da organização do token, com total por moeda", async () => {
    const r = (await financeiroListarLancamentos.handler({}, ctx())) as {
      lancamentos: Linha[];
      truncado: boolean;
    };
    expect(r.lancamentos.map((l) => l.id)).not.toContain(DA_OUTRA);
    expect(r.lancamentos).toHaveLength(4);
    expect(r.truncado).toBe(false);
  });

  it("vencido = pendente com data antes de hoje (fuso da empresa)", async () => {
    const r = (await financeiroListarLancamentos.handler({ situacao: "vencido" }, ctx())) as {
      lancamentos: Linha[];
      total_por_moeda: unknown;
    };
    expect(r.lancamentos.map((l) => l.id)).toEqual([VENCIDO]);
    expect(r.total_por_moeda).toEqual([{ currency: "BRL", entradas_cents: 0, saidas_cents: 5000 }]);
  });

  it("pago e pendente filtram pelo status; truncado quando passa do limite", async () => {
    const pagos = (await financeiroListarLancamentos.handler({ situacao: "pago" }, ctx())) as { lancamentos: Linha[] };
    expect(pagos.lancamentos.map((l) => l.id).sort()).toEqual([PAGO, DE_COMANDA].sort());
    const um = (await financeiroListarLancamentos.handler({ limite: 1 }, ctx())) as { lancamentos: Linha[]; truncado: boolean };
    expect(um.lancamentos).toHaveLength(1);
    expect(um.truncado).toBe(true);
  });

  it("data inválida recusa", async () => {
    expect(await financeiroListarLancamentos.handler({ de: "ontem" }, ctx())).toMatchObject({
      permitido: false,
      motivo: "filtro_invalido",
    });
  });
});

describe("financeiro_lancar", () => {
  it("grava na org do CONTEXTO, moeda da empresa, origem manual, e audita", async () => {
    const r = (await financeiroLancar.handler(
      { account_id: CONTA, account_plan_id: PLANO, direction: "in", amount_cents: 15000, description: "Honorários" },
      ctx(),
    )) as { lancado: boolean; lancamento: Linha };
    expect(r.lancado).toBe(true);
    const gravado = tabelas.financial_entries!.at(-1)!;
    expect(gravado).toMatchObject({
      organization_id: ORG,
      currency: "BRL",
      origin: "manual",
      status: "pending",
      paid_at: null,
      entry_date: "2026-12-24",
      created_by_user_id: null,
    });
    expect(h.audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "financeiro.lancamento_criado", organizationId: ORG, actorApiTokenId: "tok-1" }),
    );
    expect(h.chave).toHaveBeenCalledWith(expect.anything(), "financeiro_lancar", expect.anything(), expect.any(Function), expect.anything());
  });

  it("status paid nasce com paid_at", async () => {
    await financeiroLancar.handler(
      { account_id: CONTA, direction: "out", amount_cents: 100, description: "Taxa", status: "paid", entry_date: "2026-12-20" },
      ctx(),
    );
    const gravado = tabelas.financial_entries!.at(-1)!;
    expect(gravado.status).toBe("paid");
    expect(gravado.paid_at).toEqual(expect.any(String));
    expect(gravado.entry_date).toBe("2026-12-20");
  });

  it("conta de OUTRA empresa é recusada como inexistente e nada é gravado", async () => {
    const n = tabelas.financial_entries!.length;
    const r = await financeiroLancar.handler(
      { account_id: CONTA_DA_OUTRA, direction: "in", amount_cents: 100, description: "x" },
      ctx(),
    );
    expect(r).toMatchObject({ permitido: false, motivo: "conta_invalida" });
    expect(tabelas.financial_entries).toHaveLength(n);
    expect(h.audit).not.toHaveBeenCalled();
  });

  it("id que não é id e data torta recusam antes de tocar o banco", async () => {
    expect(await financeiroLancar.handler({ account_id: "caixa", direction: "in", amount_cents: 1, description: "x" }, ctx())).toMatchObject({ motivo: "conta_invalida" });
    expect(await financeiroLancar.handler({ account_id: CONTA, direction: "in", amount_cents: 1, description: "x", entry_date: "24/12" }, ctx())).toMatchObject({ motivo: "data_invalida" });
  });

  it("categoria inexistente recusa", async () => {
    const r = await financeiroLancar.handler(
      { account_id: CONTA, account_plan_id: "bbbbbbbb-0000-4000-8000-00000000000f", direction: "in", amount_cents: 1, description: "x" },
      ctx(),
    );
    expect(r).toMatchObject({ permitido: false, motivo: "categoria_invalida" });
  });
});

describe("financeiro_dar_baixa", () => {
  it("pendente vira pago, com paid_at, e audita", async () => {
    const r = (await financeiroDarBaixa.handler({ entry_id: PENDENTE }, ctx())) as { baixado: boolean };
    expect(r.baixado).toBe(true);
    const l = tabelas.financial_entries!.find((x) => x.id === PENDENTE)!;
    expect(l.status).toBe("paid");
    expect(l.paid_at).toEqual(expect.any(String));
    expect(h.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "financeiro.lancamento_pago", resourceId: PENDENTE }));
  });

  it("baixa dupla: o segundo pedido recebe 'ja_pago' legível e nada muda", async () => {
    await financeiroDarBaixa.handler({ entry_id: PENDENTE }, ctx());
    const pagoEm = tabelas.financial_entries!.find((x) => x.id === PENDENTE)!.paid_at;
    h.audit.mockClear();
    const r = await financeiroDarBaixa.handler({ entry_id: PENDENTE }, ctx());
    expect(r).toMatchObject({ permitido: false, motivo: "ja_pago", entry_id: PENDENTE, paid_at: pagoEm });
    expect((r as { mensagem: string }).mensagem).toMatch(/já estava pago/);
    expect(h.audit).not.toHaveBeenCalled();
  });

  it("lançamento de OUTRA empresa: não encontrado, e ele continua pendente", async () => {
    const r = await financeiroDarBaixa.handler({ entry_id: DA_OUTRA }, ctx());
    expect(r).toMatchObject({ permitido: false, motivo: "lancamento_nao_encontrado" });
    expect(tabelas.financial_entries!.find((x) => x.id === DA_OUTRA)!.status).toBe("pending");
  });
});

describe("financeiro_estornar", () => {
  it("cria o contra-lançamento pago, direção oposta, ligado à original — que não muda", async () => {
    const original = { ...tabelas.financial_entries!.find((x) => x.id === PAGO)! };
    const r = (await financeiroEstornar.handler({ entry_id: PAGO, motivo: "cobrado em dobro" }, ctx())) as {
      estornado: boolean;
      lancamento_original_id: string;
    };
    expect(r).toMatchObject({ estornado: true, lancamento_original_id: PAGO });
    const estorno = tabelas.financial_entries!.at(-1)!;
    expect(estorno).toMatchObject({
      organization_id: ORG,
      account_id: CONTA,
      direction: "out",
      amount_cents: 10000,
      currency: "BRL",
      status: "paid",
      origin: "reversal",
      reverses_entry_id: PAGO,
      entry_date: "2026-12-24",
    });
    expect(estorno.description).toBe("Estorno: Mensalidade — cobrado em dobro");
    expect(tabelas.financial_entries!.find((x) => x.id === PAGO)).toEqual(original);
    expect(h.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "financeiro.lancamento_estornado" }));
  });

  it("estornar de novo recusa com 'ja_estornado' e o id do estorno", async () => {
    await financeiroEstornar.handler({ entry_id: PAGO, motivo: "x" }, ctx());
    const n = tabelas.financial_entries!.length;
    const r = await financeiroEstornar.handler({ entry_id: PAGO, motivo: "x" }, ctx());
    expect(r).toMatchObject({ permitido: false, motivo: "ja_estornado", entry_id: PAGO });
    expect(tabelas.financial_entries).toHaveLength(n);
  });

  it.each([
    [PENDENTE, "pendente_nao_se_estorna"],
    [DE_COMANDA, "lancamento_de_comanda"],
    [DA_OUTRA, "lancamento_nao_encontrado"],
    ["nao-e-id", "lancamento_nao_encontrado"],
  ])("%s recusa com %s, sem gravar", async (id, motivo) => {
    const n = tabelas.financial_entries!.length;
    expect(await financeiroEstornar.handler({ entry_id: id, motivo: "x" }, ctx())).toMatchObject({ permitido: false, motivo });
    expect(tabelas.financial_entries).toHaveLength(n);
  });

  it("um estorno não se estorna", async () => {
    await financeiroEstornar.handler({ entry_id: PAGO, motivo: "x" }, ctx());
    const estorno = tabelas.financial_entries!.at(-1)!;
    expect(await financeiroEstornar.handler({ entry_id: estorno.id as string, motivo: "y" }, ctx())).toMatchObject({
      motivo: "estorno_nao_se_estorna",
    });
  });
});
