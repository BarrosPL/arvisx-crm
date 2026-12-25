/**
 * TODA ESCRITA FINANCEIRA NASCE NA MOEDA DA ORGANIZAÇÃO (#3379).
 *
 * Depois do #3378 o NÚMERO digitado passou a ser lido pela moeda da
 * organização, mas a LINHA continuava nascendo em BRL: quatro portas de escrita
 * não mandavam `currency` e as quatro colunas têm `default 'BRL'` no
 * `baseline.sql` — `financial_entries`, `recurring_entries`,
 * `financial_accounts` e `honorarios_parcelas` (esta última nem tinha a coluna).
 * Numa organização em USD, `1,300` gravava 130000 centavos e a lista mostrava
 * `R$ 1.300,00` — o valor certo com o rótulo de outra moeda, que é o pior dos
 * dois mundos: parece certo.
 *
 * ─── Por que o instrumento é o PAYLOAD do insert ────────────────────────────
 *
 * Mesma régua de `comanda-nasce-na-moeda-da-org.test.ts` (#2160): a resposta
 * HTTP não é o que a tela mostra. Quem mostra é a linha gravada. Então o dublê
 * do PostgREST ANOTA o que a rota mandou e a asserção é sobre essa linha — uma
 * rota que volte a omitir `currency` deixa a asserção vermelha em vez de passar.
 *
 * ─── A moeda vem do banco; o corpo só a NOMEIA (migration 9853) ─────────────
 *
 * A moeda é unidade, e a unidade de um lançamento é a da sua CONTA (a conta
 * nasce na moeda escolhida no cadastro; sem escolha, a da organização). O corpo
 * do lançamento pode nomear a moeda, mas não inventá-la: moeda diferente da
 * conta é 422 e nada é gravado. A recorrência não declara `currency` e herda a
 * da conta. Decisão do dono do produto em 25/12/2026 (euro e real na mesma
 * empresa); antes dela, nenhum corpo declarava a moeda (#3379).
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireRole } from "@/lib/auth/require-role";
import { COLUNAS_POR_ENTIDADE, contaSchema, lerAlteracao, recorrenciaSchema } from "@/lib/financeiro/catalogo";
import { createClient } from "@/lib/supabase/server";


// #5178 — a rota pergunta pela EMPRESA (instalação E empresa) antes de tocar na
// tabela do módulo. O gate tem teste próprio, com banco de verdade:
// `tests/unit/modulos-por-empresa-5178.test.ts`. Aqui ele responde "pode", para o
// caso sob teste continuar sendo o que o nome do arquivo diz.
vi.mock("@/lib/organizacao/capacidades", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/organizacao/capacidades")>()),
  moduloDaEmpresaLigado: vi.fn(async () => true),
}));

vi.mock("@/lib/auth/require-role", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => undefined) }));
vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: vi.fn(async () => null) }));

const ORG = "22222222-2222-4222-8222-222222222222";
const ORG_DE_FORA = "99999999-9999-4999-8999-999999999999";
const USER = "11111111-1111-4111-8111-111111111111";
const CONTA = "33333333-3333-4333-8333-333333333333";
const CONTRATO = "55555555-5555-4555-8555-555555555555";
const PLANO = "77777777-7777-4777-8777-777777777777";

/** A pilha de inserts que as rotas deste teste mandaram pro banco, por tabela. */
let insercoes: Record<string, Array<Record<string, unknown>>> = {};

/**
 * Dublê do PostgREST que ANOTA o que foi inserido.
 *
 * `maybeSingle` responde `organizations.currency` — é por ali que
 * `moedaDaOrganizacao` (o único leitor da moeda, `lib/catalogo/moeda-da-org.ts`)
 * resolve a unidade no servidor. As demais tabelas devolvem `null`.
 */
function montarMundo(moedaDaOrganizacao: string, moedaDaConta?: string) {
  insercoes = {};

  vi.mocked(requireRole).mockImplementation(
    async () =>
      ({
        ok: true,
        user: { id: USER, idioma: "pt-BR" },
        org: { orgId: ORG, name: "Org", role: "manager" },
      }) as never,
  );

  const from = (tabela: string) => {
    const cadeia: Record<string, unknown> = {};

    cadeia.select = () => cadeia;
    cadeia.order = () => cadeia;
    cadeia.limit = () => cadeia;
    cadeia.eq = () => cadeia;

    cadeia.insert = (linha: Record<string, unknown>) => {
      (insercoes[tabela] ??= []).push(linha);
      const inserido = { id: `linha-${insercoes[tabela]!.length}` };
      const elo: Record<string, unknown> = {
        select: () => elo,
        single: async () => ({ data: inserido, error: null }),
        maybeSingle: async () => ({ data: inserido, error: null }),
      };
      elo.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
        Promise.resolve({ data: inserido, error: null }).then(resolve, reject);
      return elo;
    };

    cadeia.maybeSingle = async () => {
      if (tabela === "organizations") return { data: { currency: moedaDaOrganizacao }, error: null };
      // #4845 — o POST de lançamentos passou a conferir se a conta e o plano de
      // contas são da empresa ativa antes de gravar. Este arquivo mede a MOEDA,
      // não o recorte (que tem teste próprio com dublê que aplica filtros), e o
      // corpo já manda as duas linhas desta organização: o dublê responde.
      if (tabela === "financial_accounts") {
        return { data: { id: CONTA, ...(moedaDaConta ? { currency: moedaDaConta } : {}) }, error: null };
      }
      if (tabela === "account_plans") return { data: { id: PLANO }, error: null };
      return { data: null, error: null };
    };
    cadeia.single = async () => ({ data: null, error: null });
    cadeia.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve({ data: [], error: null }).then(resolve, reject);

    return cadeia;
  };

  vi.mocked(createClient).mockResolvedValue({ from } as never);
}

function pedido(url: string, corpo: Record<string, unknown>): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
}

/** A última linha que a rota sob teste mandou para `tabela`. */
function gravada(tabela: string): Record<string, unknown> {
  const linhas = insercoes[tabela] ?? [];
  expect(linhas.length, `a rota não inseriu nenhuma linha em ${tabela}`).toBeGreaterThan(0);
  return linhas[linhas.length - 1]!;
}

const VENCIMENTO = "2026-11-10";

beforeEach(() => vi.clearAllMocks());

describe("POST /api/v1/financeiro/lancamentos — o lançamento manual", () => {
  async function lancar(corpo: Record<string, unknown>) {
    const { POST } = await import("@/app/api/v1/financeiro/lancamentos/route");
    return POST(pedido("http://localhost/api/v1/financeiro/lancamentos", corpo));
  }

  const CORPO = {
    account_id: CONTA,
    direction: "in",
    amount_cents: 130000,
    description: "Consultoria",
    entry_date: "2026-11-01",
  };

  it("nasce em USD quando a organização é em dólar", async () => {
    montarMundo("USD");
    const res = await lancar(CORPO);

    expect(res.status).toBe(200);
    expect(gravada("financial_entries").currency).toBe("USD");
  });

  it("organização em BRL continua nascendo em BRL — nada muda", async () => {
    montarMundo("BRL");
    const res = await lancar(CORPO);

    expect(res.status).toBe(200);
    expect(gravada("financial_entries").currency).toBe("BRL");
  });

  it("a organização do corpo é ignorada", async () => {
    montarMundo("USD");
    const res = await lancar({ ...CORPO, organization_id: ORG_DE_FORA });

    expect(res.status).toBe(200);
    const linha = gravada("financial_entries");
    expect(linha.currency).toBe("USD");
    expect(linha.organization_id).toBe(ORG);
  });

  it("conta em EUR numa organização em BRL: o lançamento nasce em EUR (9853)", async () => {
    montarMundo("BRL", "EUR");
    const res = await lancar(CORPO);

    expect(res.status).toBe(200);
    expect(gravada("financial_entries").currency).toBe("EUR");
  });

  it("o corpo pode nomear a moeda da conta, em minúsculas inclusive", async () => {
    montarMundo("BRL", "EUR");
    const res = await lancar({ ...CORPO, currency: "eur" });

    expect(res.status).toBe(200);
    expect(gravada("financial_entries").currency).toBe("EUR");
  });

  it("moeda diferente da conta: 422 e nada gravado — o saldo da conta não mistura moedas", async () => {
    montarMundo("USD");
    const res = await lancar({ ...CORPO, currency: "EUR" });

    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toContain("EUR");
    expect(insercoes.financial_entries ?? []).toEqual([]);
  });

  it("moeda que não é ISO-4217 com centavos: 422", async () => {
    montarMundo("BRL");
    for (const currency of ["EURO", "R$", "JPY", "XYZ"]) {
      const res = await lancar({ ...CORPO, currency });
      expect(res.status, currency).toBe(422);
    }
    expect(insercoes.financial_entries ?? []).toEqual([]);
  });
});

describe("POST /api/v1/financeiro/catalogo/contas — a conta do catálogo", () => {
  async function criarConta(corpo: Record<string, unknown>) {
    const { POST } = await import("@/app/api/v1/financeiro/catalogo/[tipo]/route");
    return POST(
      pedido("http://localhost/api/v1/financeiro/catalogo/contas", corpo),
      { params: Promise.resolve({ tipo: "contas" }) },
    );
  }

  it("nasce em USD quando a organização é em dólar", async () => {
    montarMundo("USD");
    const res = await criarConta({ name: "Conta corrente", kind: "bank" });

    expect(res.status).toBe(201);
    expect(gravada("financial_accounts").currency).toBe("USD");
  });

  it("organização em BRL continua nascendo em BRL — nada muda", async () => {
    montarMundo("BRL");
    const res = await criarConta({ name: "Caixa", kind: "cash" });

    expect(res.status).toBe(201);
    expect(gravada("financial_accounts").currency).toBe("BRL");
  });

  it("a conta pode nascer em outra moeda (9853): euro numa empresa em dólar", async () => {
    montarMundo("USD");
    const res = await criarConta({ name: "Banco em Portugal", kind: "bank", currency: "EUR" });

    expect(res.status).toBe(201);
    expect(gravada("financial_accounts").currency).toBe("EUR");
  });

  it("moeda inválida na conta: 422 e nada gravado", async () => {
    montarMundo("USD");
    const res = await criarConta({ name: "Caixa", kind: "cash", currency: "EURO" });

    expect(res.status).toBe(422);
    expect(insercoes.financial_accounts ?? []).toEqual([]);
  });
});

describe("POST /api/v1/financeiro/catalogo/recorrencias — o molde que se repete", () => {
  async function criarRecorrencia(corpo: Record<string, unknown>) {
    const { POST } = await import("@/app/api/v1/financeiro/catalogo/[tipo]/route");
    return POST(
      pedido("http://localhost/api/v1/financeiro/catalogo/recorrencias", corpo),
      { params: Promise.resolve({ tipo: "recorrencias" }) },
    );
  }

  const CORPO = {
    name: "Aluguel",
    account_id: CONTA,
    direction: "out",
    amount_cents: 130000,
    day_of_month: 5,
  };

  it("nasce em USD quando a organização é em dólar", async () => {
    montarMundo("USD");
    const res = await criarRecorrencia(CORPO);

    expect(res.status).toBe(201);
    expect(gravada("recurring_entries").currency).toBe("USD");
  });

  it("organização em BRL continua nascendo em BRL — nada muda", async () => {
    montarMundo("BRL");
    const res = await criarRecorrencia(CORPO);

    expect(res.status).toBe(201);
    expect(gravada("recurring_entries").currency).toBe("BRL");
  });

  it("a moeda do corpo é ignorada", async () => {
    montarMundo("USD");
    const res = await criarRecorrencia({ ...CORPO, currency: "EUR" });

    expect(res.status).toBe(201);
    expect(gravada("recurring_entries").currency).toBe("USD");
  });

  it("nasce na moeda da CONTA (9853): conta em EUR, recorrência em EUR", async () => {
    montarMundo("BRL", "EUR");
    const res = await criarRecorrencia(CORPO);

    expect(res.status).toBe(201);
    expect(gravada("recurring_entries").currency).toBe("EUR");
  });
});

describe("POST /api/v1/honorarios/contratos/[id]/parcelas — a parcela de honorários", () => {
  const params = { params: Promise.resolve({ id: CONTRATO }) };

  async function criarParcela(corpo: Record<string, unknown>) {
    const { POST } = await import("@/app/api/v1/honorarios/contratos/[id]/parcelas/route");
    return POST(
      pedido(`http://localhost/api/v1/honorarios/contratos/${CONTRATO}/parcelas`, corpo),
      params,
    );
  }

  it("nasce em USD quando a organização é em dólar", async () => {
    montarMundo("USD");
    const res = await criarParcela({ numero: 1, vencimento: VENCIMENTO, valor_cents: 130000 });

    expect(res.status).toBe(200);
    expect(gravada("honorarios_parcelas").currency).toBe("USD");
  });

  it("organização em BRL continua nascendo em BRL — nada muda", async () => {
    montarMundo("BRL");
    const res = await criarParcela({ numero: 1, vencimento: VENCIMENTO, valor_cents: 130000 });

    expect(res.status).toBe(200);
    expect(gravada("honorarios_parcelas").currency).toBe("BRL");
  });

  it("a moeda do corpo é ignorada", async () => {
    montarMundo("USD");
    const res = await criarParcela({
      numero: 1,
      vencimento: VENCIMENTO,
      valor_cents: 130000,
      currency: "EUR",
    });

    expect(res.status).toBe(200);
    expect(gravada("honorarios_parcelas").currency).toBe("USD");
  });
});

describe("os schemas do catálogo e a moeda de quem chama", () => {
  it("a conta sem moeda no corpo continua SEM moeda — o servidor injeta a da organização", () => {
    const lido = contaSchema.parse({ name: "Caixa", kind: "cash" });

    // Sem default no Zod (o defeito do #3379 era um default BRL aqui).
    expect(lido).not.toHaveProperty("currency");
  });

  it("a conta aceita a moeda escolhida na criação, normalizada (9853)", () => {
    expect(contaSchema.parse({ name: "Banco", kind: "bank", currency: "eur" }).currency).toBe("EUR");
  });

  it("a EDIÇÃO da conta não troca a moeda — o dinheiro já lançado está naquela unidade", () => {
    const lido = lerAlteracao("contas", { name: "Banco", currency: "EUR" });
    expect(lido.ok).toBe(true);
    if (lido.ok) expect(lido.campos).not.toHaveProperty("currency");
  });

  it("a recorrência nasce SEM moeda no corpo", () => {
    const lido = recorrenciaSchema.parse({
      name: "Aluguel",
      account_id: CONTA,
      account_plan_id: PLANO,
      direction: "out",
      amount_cents: 130000,
      day_of_month: 5,
      currency: "EUR",
    });

    expect(lido).not.toHaveProperty("currency");
  });

  it("as duas entidades com coluna de moeda continuam devolvendo a coluna nas listagens", () => {
    // A tela lê `currency` da RESPOSTA do catálogo: sem a coluna no select, a
    // lista mostraria tudo em BRL mesmo com a linha gravada certa.
    for (const tipo of ["contas", "recorrencias"] as const) {
      expect(COLUNAS_POR_ENTIDADE[tipo].split(", ")).toContain("currency");
    }
  });
});
