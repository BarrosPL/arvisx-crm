/**
 * OS LANÇAMENTOS MANUAIS — a regra, fora do HTTP.
 *
 * Quem chama: a API REST (`app/api/v1/financeiro/lancamentos{,/[id]}`) e as
 * ferramentas do MCP do financeiro. As duas portas têm de responder igual — um
 * lançamento que a tela recusa e o agente grava (ou o contrário) é o tipo de
 * divergência que o módulo existe para impedir. Por isso validação, conferência
 * de organização, moeda e tradução de erro do banco moram aqui; a porta só
 * resolve quem é a pessoa/organização, chama, audita e traduz o resultado.
 *
 * ⚠️ AUDITORIA É DE QUEM CHAMA. A ação, o ator e o `requestId` são da porta
 * (sessão ou token), e a função devolve o que a auditoria precisa citar.
 *
 * ⚠️ A ORGANIZAÇÃO NUNCA VEM DO CORPO. Toda função recebe `orgId` resolvido de
 * fonte confiável e filtra por ele em toda leitura e escrita — com client de
 * sessão (a RLS é o piso) ou com a service role (o filtro é a única cerca).
 *
 * Regras que NÃO mudam aqui: pago é imutável (trigger
 * `fn_lancamento_pago_e_imutavel`), estorno é contra-lançamento, saldo é
 * derivado das linhas.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { diaDeHojeNoFuso } from "@/lib/agenda/semana-semente";
import { moedaDaOrganizacao } from "@/lib/catalogo/moeda-da-org";
import { fusoUtilizavel } from "@/lib/tempo/fusos";

import { moedaDoPedidoSchema } from "./moeda-do-lancamento";

/**
 * Por onde o pagamento passou. Espelha o CHECK
 * `financial_entries_external_provider_check` (migration 9850) — o par está em
 * `tests/invariants/vocabulario-banco-x-typescript.test.ts`.
 */
export const PROVEDORES_EXTERNOS = ["asaas", "reduniq", "pix", "transferencia", "outro"] as const;
export type ProvedorExterno = (typeof PROVEDORES_EXTERNOS)[number];

/** A situação que o filtro aceita. `overdue` é derivada: pendente com vencimento antes de hoje. */
export const SITUACOES_DO_FILTRO = ["pending", "paid", "overdue"] as const;
export type SituacaoDoFiltro = (typeof SITUACOES_DO_FILTRO)[number];

/** O teto de linhas de uma listagem. */
export const LIMITE_DA_LISTAGEM = 500;

/** As colunas que a listagem devolve — as mesmas na API e no MCP. */
export const COLUNAS_DO_LANCAMENTO =
  "id, account_id, account_plan_id, sale_id, contact_id, crm_lead_id, direction, amount_cents, currency, description, entry_date, status, paid_at, origin, reverses_entry_id, recurring_entry_id, external_provider, external_ref, proof_url, installment_number, installment_count, source_ref, supplier_id, created_at";

const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Query string vazia (`?de=`) é ausência, não data inválida. */
const opcional = <T extends z.ZodTypeAny>(s: T) =>
  z.preprocess((v) => (v === "" || v === null ? undefined : v), s.optional());

/**
 * Endereço do comprovante: só http(s). `z.string().url()` aceitaria
 * `javascript:` — e o endereço volta para uma tela que o põe num link.
 */
const urlDoComprovante = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => /^https?:\/\//i.test(v) && URL.canParse(v), "Comprovante precisa ser um endereço http(s).");

/** Uma data `AAAA-MM-DD` que existe no calendário (2026-02-30 não passa). */
const dataDoCalendario = (mensagem: string) =>
  z
    .string()
    .regex(DATA, mensagem)
    .refine((v) => {
      const d = new Date(`${v}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
    }, mensagem);

/** A referência de origem (migration 9854): o id do título no sistema de onde ele veio. */
const referenciaDeOrigem = z.string().trim().min(1).max(200);

export const criarLancamentoSchema = z
  .object({
  account_id: z.string().uuid(),
  account_plan_id: z.string().uuid().nullish(),
  direction: z.enum(["in", "out"]),
  // O CHECK do banco exige positivo, e quem dá o sinal é `direction`. Recusar
  // zero aqui é o mesmo motivo: um lançamento de R$ 0,00 não é dinheiro, é ruído
  // no extrato.
  amount_cents: z.number().int().min(1).max(1_000_000_000),
  description: z.string().min(1).max(300),
  entry_date: z.string().regex(DATA, "Data inválida."),
  status: z.enum(["pending", "paid"]).default("pending"),
  /** O cliente. Conferido contra a organização antes de gravar (422 se não for dela). */
  contact_id: z.string().uuid().nullish(),
  /** O negócio. Conferido contra a organização; sem `contact_id`, o banco herda o contato do negócio. */
  crm_lead_id: z.string().uuid().nullish(),
  /**
   * O fornecedor (migration 9904): do cadastro próprio do Financeiro, só em
   * SAÍDA. Conferido contra a organização antes de gravar (422 se não for dela).
   */
  supplier_id: z.string().uuid().nullish(),
  /**
   * A moeda (migration 9854). Opcional: sem ela, o lançamento nasce na moeda da
   * CONTA. Com ela, precisa ser a moeda da conta — o saldo de uma conta nunca
   * mistura moedas (422 nomeando as duas).
   */
  currency: moedaDoPedidoSchema.optional(),
  /** Parcela "n de m": os dois juntos ou nenhum. */
  installment_number: z.number().int().min(1).max(600).optional(),
  installment_count: z.number().int().min(1).max(600).optional(),
  /** O id do título no sistema de origem (XFIN, Asaas). Único por organização: a mesma importação não entra duas vezes. */
  source_ref: referenciaDeOrigem.optional(),
  /** Só com `status: "paid"`: o dia em que foi pago (pode ser passado, nunca futuro). Padrão: agora. */
  paid_on: dataDoCalendario("Data de pagamento inválida.").optional(),
  /** Só com `status: "paid"`: a prova do pagamento, como na baixa. */
  external_provider: z.enum(PROVEDORES_EXTERNOS).optional(),
  external_ref: z.string().trim().min(1).max(200).optional(),
  proof_url: urlDoComprovante.optional(),
})
  .refine((d) => (d.installment_number === undefined) === (d.installment_count === undefined), {
    message: "Parcela: informe installment_number e installment_count juntos.",
    path: ["installment_count"],
  })
  .refine((d) => d.installment_number === undefined || d.installment_number <= (d.installment_count ?? 0), {
    message: "Parcela: o número da parcela não pode passar do total.",
    path: ["installment_number"],
  })
  .refine(
    (d) =>
      d.status === "paid" ||
      (d.paid_on === undefined && d.external_provider === undefined && d.external_ref === undefined && d.proof_url === undefined),
    {
      message: "Data de pagamento e prova do pagamento só valem para lançamento já pago (status paid).",
      path: ["status"],
    },
  )
  .refine((d) => !d.external_ref || d.external_provider, {
    message: "Informe o provedor (external_provider) junto com a referência.",
    path: ["external_provider"],
  })
  .refine((d) => !d.supplier_id || d.direction === "out", {
    message: "Fornecedor só vale para lançamento de saída (a pagar).",
    path: ["supplier_id"],
  });
export type CriarLancamento = z.infer<typeof criarLancamentoSchema>;

/**
 * A baixa. `pay: true` é o único caminho de mudança (pendente vira pago, nunca o
 * contrário); a prova do pagamento vai JUNTO, porque depois de pago ela não muda.
 */
export const darBaixaSchema = z
  .object({
    pay: z.literal(true),
    /** O dia em que foi pago (migration 9854): pode ser passado, nunca futuro. Padrão: agora. */
    paid_on: dataDoCalendario("Data de pagamento inválida.").optional(),
    external_provider: z.enum(PROVEDORES_EXTERNOS).optional(),
    external_ref: z.string().trim().min(1).max(200).optional(),
    proof_url: urlDoComprovante.optional(),
  })
  .refine((d) => !d.external_ref || d.external_provider, {
    message: "Informe o provedor (external_provider) junto com a referência.",
    path: ["external_provider"],
  });
export type DarBaixa = z.infer<typeof darBaixaSchema>;

/**
 * A EDIÇÃO DE UM PENDENTE (migration 9854): o vencimento e a descrição. Pago é
 * imutável (trigger) e valor, conta e moeda não mudam por aqui — título com valor
 * errado se cancela e se lança de novo, e o histórico fica no registro.
 */
export const editarPendenteSchema = z
  .object({
    entry_date: dataDoCalendario("Data inválida.").optional(),
    description: z.string().trim().min(1).max(300).optional(),
  })
  .strict()
  .refine((d) => d.entry_date !== undefined || d.description !== undefined, {
    message: "Nada para alterar: informe entry_date (vencimento) ou description.",
  });
export type EditarPendente = z.infer<typeof editarPendenteSchema>;

export const filtroDeLancamentosSchema = z.object({
  de: opcional(z.string().regex(DATA, "Data inicial inválida.")),
  ate: opcional(z.string().regex(DATA, "Data final inválida.")),
  status: opcional(z.enum(SITUACOES_DO_FILTRO)),
  contact_id: opcional(z.string().uuid("Contato inválido.")),
  crm_lead_id: opcional(z.string().uuid("Negócio inválido.")),
  /** Só os lançamentos desta moeda (migration 9854). */
  currency: opcional(moedaDoPedidoSchema),
  /** Entrada (a receber) ou saída (a pagar) — as duas listas do Financeiro. */
  direction: opcional(z.enum(["in", "out"], { message: "Direção inválida: use in ou out." })),
  /** Só os lançamentos desta conta. */
  account_id: opcional(z.string().uuid("Conta inválida.")),
  /** Só os lançamentos deste fornecedor (migration 9904). */
  supplier_id: opcional(z.string().uuid("Fornecedor inválido.")),
});
export type FiltroDeLancamentos = z.infer<typeof filtroDeLancamentosSchema>;

/** Desfecho de uma operação: o `status` HTTP é o mesmo que a API devolve. */
export type Desfecho<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: 404 | 409 | 422 | 500;
      code: "not_found" | "conflict" | "validation_failed" | "internal_error";
      message: string;
    };

/** O lado recusado de um `Desfecho`. */
export type Recusa = Extract<Desfecho<never>, { ok: false }>;

const recusa = (
  status: 404 | 409 | 422 | 500,
  code: "not_found" | "conflict" | "validation_failed" | "internal_error",
  message: string,
): Recusa => ({ ok: false, status, code, message });

/**
 * O DIA DE HOJE no fuso da organização (`yyyy-MM-dd`).
 *
 * "Vencido" é pergunta de dia civil: às 22h de São Paulo já é amanhã em UTC, e
 * a conta que vence hoje apareceria vencida três horas antes da hora. O fuso é
 * `organizations.timezone` (a mesma fonte do faturamento, migration 9682) e
 * degrada para o padrão do produto quando ilegível — falha aberta, como
 * `fusoDaOrganizacao`.
 */
export async function hojeNaOrganizacao(
  supabase: SupabaseClient,
  orgId: string,
  agora: Date = new Date(),
): Promise<string> {
  const { data } = await supabase
    .from("organizations")
    .select("timezone")
    .eq("id", orgId)
    .maybeSingle();
  const fuso = fusoUtilizavel((data as { timezone?: string | null } | null)?.timezone);
  return diaDeHojeNoFuso(agora, fuso);
}

/** O mínimo do construtor do PostgREST que o filtro usa. */
interface ConsultaFiltravel<Q> {
  eq(coluna: string, valor: unknown): Q;
  gte(coluna: string, valor: unknown): Q;
  lte(coluna: string, valor: unknown): Q;
  lt(coluna: string, valor: unknown): Q;
}

/**
 * Aplica o filtro a uma consulta de `financial_entries` JÁ escopada pela
 * organização. `hoje` só é usado em `status=overdue` (resolva com
 * `hojeNaOrganizacao`).
 */
export function aplicarFiltroDeLancamentos<Q extends ConsultaFiltravel<Q>>(
  q: Q,
  filtro: FiltroDeLancamentos,
  hoje: string | null,
): Q {
  let c = q;
  if (filtro.de) c = c.gte("entry_date", filtro.de);
  if (filtro.ate) c = c.lte("entry_date", filtro.ate);
  if (filtro.contact_id) c = c.eq("contact_id", filtro.contact_id);
  if (filtro.crm_lead_id) c = c.eq("crm_lead_id", filtro.crm_lead_id);
  if (filtro.currency) c = c.eq("currency", filtro.currency);
  if (filtro.direction) c = c.eq("direction", filtro.direction);
  if (filtro.account_id) c = c.eq("account_id", filtro.account_id);
  if (filtro.supplier_id) c = c.eq("supplier_id", filtro.supplier_id);
  if (filtro.status === "pending" || filtro.status === "paid") c = c.eq("status", filtro.status);
  if (filtro.status === "overdue") {
    if (!hoje) throw new Error("aplicarFiltroDeLancamentos: status=overdue exige `hoje`.");
    c = c.eq("status", "pending").lt("entry_date", hoje);
  }
  return c;
}

/** Uma linha da listagem (as colunas de `COLUNAS_DO_LANCAMENTO`). */
export type LinhaDeLancamento = {
  id: string;
  account_id: string;
  account_plan_id: string | null;
  sale_id: string | null;
  contact_id: string | null;
  crm_lead_id: string | null;
  direction: "in" | "out";
  amount_cents: number;
  currency: string;
  description: string | null;
  entry_date: string;
  status: "pending" | "paid";
  paid_at: string | null;
  origin: string;
  reverses_entry_id: string | null;
  recurring_entry_id: string | null;
  external_provider: ProvedorExterno | null;
  external_ref: string | null;
  proof_url: string | null;
  installment_number: number | null;
  installment_count: number | null;
  source_ref: string | null;
  supplier_id: string | null;
  created_at: string;
};

/**
 * A listagem do extrato da organização, mais recente primeiro, até
 * `LIMITE_DA_LISTAGEM` linhas. Para o MCP; a rota GET monta a MESMA consulta
 * inline (a cerca `tests/unit/rotas-de-lista-filtram-a-organizacao.test.ts` lê a
 * leitura no arquivo da rota) com estas mesmas peças.
 */
export async function listarLancamentos(
  supabase: SupabaseClient,
  orgId: string,
  filtro: FiltroDeLancamentos,
  agora: Date = new Date(),
): Promise<Desfecho<LinhaDeLancamento[]>> {
  const hoje = filtro.status === "overdue" ? await hojeNaOrganizacao(supabase, orgId, agora) : null;
  const q = aplicarFiltroDeLancamentos(
    supabase
      .from("financial_entries")
      .select(COLUNAS_DO_LANCAMENTO)
      .eq("organization_id", orgId)
      .order("entry_date", { ascending: false })
      .limit(LIMITE_DA_LISTAGEM),
    filtro,
    hoje,
  );
  const { data, error } = await q;
  if (error) return recusa(500, "internal_error", error.message);
  return { ok: true, data: (data ?? []) as unknown as LinhaDeLancamento[] };
}

/** Existe nesta organização? (`maybeSingle` por id + organização.) */
async function daOrganizacao(
  supabase: SupabaseClient,
  tabela: "financial_accounts" | "account_plans" | "contacts" | "crm_leads" | "financial_suppliers",
  id: string,
  orgId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from(tabela)
    .select("id")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  return Boolean(data);
}

export type LancamentoCriado = {
  id: string;
  direction: "in" | "out";
  amount_cents: number;
  currency: string;
  status: "pending" | "paid";
  entry_date: string;
  paid_at: string | null;
  contact_id: string | null;
  crm_lead_id: string | null;
  installment_number: number | null;
  installment_count: number | null;
  source_ref: string | null;
  supplier_id: string | null;
  external_provider: ProvedorExterno | null;
  external_ref: string | null;
};

/**
 * O instante do pagamento a partir do dia informado (`paid_on`). Sem dia, ou com
 * o dia de hoje, é agora. Dia passado vira meio-dia UTC daquele dia — o mesmo
 * dia civil em todo fuso de -11h a +11h, sem inventar hora. Dia futuro é recusa:
 * pagamento que ainda não aconteceu é lançamento pendente.
 */
async function instanteDoPagamento(
  supabase: SupabaseClient,
  orgId: string,
  paidOn: string | undefined,
  agora: Date = new Date(),
): Promise<{ ok: true; paid_at: string } | { ok: false }> {
  if (!paidOn) return { ok: true, paid_at: agora.toISOString() };
  const hoje = await hojeNaOrganizacao(supabase, orgId, agora);
  if (paidOn > hoje) return { ok: false };
  if (paidOn === hoje) return { ok: true, paid_at: agora.toISOString() };
  return { ok: true, paid_at: `${paidOn}T12:00:00.000Z` };
}

const PAGAMENTO_NO_FUTURO = "A data de pagamento não pode ser depois de hoje. Pagamento futuro é lançamento pendente.";

/** O 23505 da escrita: qual dos dois índices únicos recusou. */
function recusaDaDuplicidade(
  mensagem: string,
  dados: { source_ref?: string | null; external_provider?: string | null; external_ref?: string | null },
): Recusa {
  if (mensagem.includes("source_ref") && dados.source_ref) {
    return recusa(
      409,
      "conflict",
      `Já existe um lançamento com a referência de origem "${dados.source_ref}" nesta empresa; nada foi lançado.`,
    );
  }
  return recusa(
    409,
    "conflict",
    `Este pagamento (${dados.external_provider} ${dados.external_ref}) já deu baixa em outro lançamento.`,
  );
}

/**
 * Cria um lançamento MANUAL. `origin` é sempre `'manual'` — deixar quem chama
 * escolher `'sale'` criaria venda sem comanda.
 *
 * A MOEDA É A DA CONTA (migration 9854). A conta nasce na moeda escolhida no
 * cadastro (padrão: a da organização, #3379), e o lançamento herda a dela. O
 * pedido pode NOMEAR a moeda (`currency`), e então ela tem de ser a da conta:
 * lançar euro numa conta em reais faria o saldo da conta somar moedas.
 *
 * Recusas (422): conta, plano, contato ou negócio que não são desta organização;
 * moeda diferente da conta; data de pagamento no futuro. (409): a referência de
 * origem ou a prova do pagamento já estão em outro lançamento desta empresa.
 */
export async function criarLancamento(
  supabase: SupabaseClient,
  entrada: { orgId: string; userId: string | null; dados: CriarLancamento },
): Promise<Desfecho<LancamentoCriado>> {
  const { orgId, userId, dados } = entrada;

  // ─── A CONTA E O PLANO SÃO DESTA EMPRESA (#4845) ───────────────────────
  // A FK só exige que a conta EXISTA, e a RLS de escrita confere a empresa da
  // LINHA — não a da conta apontada. Para quem é membro de duas empresas, o
  // lançamento da A saía apontando para o caixa da B.
  const { data: conta } = await supabase
    .from("financial_accounts")
    .select("id, currency")
    .eq("id", dados.account_id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!conta) {
    return recusa(422, "validation_failed", "Conta ou plano de contas inválido.");
  }
  if (dados.account_plan_id && !(await daOrganizacao(supabase, "account_plans", dados.account_plan_id, orgId))) {
    return recusa(422, "validation_failed", "Conta ou plano de contas inválido.");
  }
  // O mesmo para o cliente e o negócio (migration 9850). O trigger
  // `fn_lancamento_vinculo_da_organizacao` recusa igual no banco; aqui a
  // recusa chega com nome.
  if (dados.contact_id && !(await daOrganizacao(supabase, "contacts", dados.contact_id, orgId))) {
    return recusa(422, "validation_failed", "Contato não encontrado nesta organização.");
  }
  if (dados.crm_lead_id && !(await daOrganizacao(supabase, "crm_leads", dados.crm_lead_id, orgId))) {
    return recusa(422, "validation_failed", "Negócio não encontrado nesta organização.");
  }
  // O fornecedor (migration 9904): do cadastro desta organização. O trigger
  // `fn_lancamento_fornecedor_da_organizacao` recusa igual no banco.
  if (dados.supplier_id && !(await daOrganizacao(supabase, "financial_suppliers", dados.supplier_id, orgId))) {
    return recusa(422, "validation_failed", "Fornecedor não encontrado nesta organização.");
  }

  // A conta sempre tem moeda no banco (NOT NULL + CHECK); a da organização é só
  // o piso de quem leu a linha sem a coluna.
  const moeda =
    (conta as { currency?: string | null }).currency?.toUpperCase() || (await moedaDaOrganizacao(supabase, orgId));
  if (dados.currency && dados.currency !== moeda) {
    return recusa(
      422,
      "validation_failed",
      `A conta escolhida é em ${moeda}, e o lançamento foi pedido em ${dados.currency}. Lance na moeda da conta ou escolha uma conta em ${dados.currency}.`,
    );
  }

  let paidAt: string | null = null;
  if (dados.status === "paid") {
    const instante = await instanteDoPagamento(supabase, orgId, dados.paid_on);
    if (!instante.ok) return recusa(422, "validation_failed", PAGAMENTO_NO_FUTURO);
    paidAt = instante.paid_at;
  }

  const { data, error } = await supabase
    .from("financial_entries")
    .insert({
      organization_id: orgId,
      currency: moeda,
      account_id: dados.account_id,
      account_plan_id: dados.account_plan_id ?? null,
      contact_id: dados.contact_id ?? null,
      crm_lead_id: dados.crm_lead_id ?? null,
      supplier_id: dados.supplier_id ?? null,
      direction: dados.direction,
      amount_cents: dados.amount_cents,
      description: dados.description,
      entry_date: dados.entry_date,
      status: dados.status,
      // `paid_at` acompanha o status; o dia vem de `paid_on` (passado ou hoje).
      paid_at: paidAt,
      installment_number: dados.installment_number ?? null,
      installment_count: dados.installment_count ?? null,
      source_ref: dados.source_ref ?? null,
      external_provider: dados.external_provider ?? null,
      external_ref: dados.external_ref ?? null,
      proof_url: dados.proof_url ?? null,
      origin: "manual",
      created_by_user_id: userId,
    })
    .select(
      "id, direction, amount_cents, currency, status, entry_date, paid_at, contact_id, crm_lead_id, installment_number, installment_count, source_ref, supplier_id, external_provider, external_ref",
    )
    .single();

  if (error) {
    if (error.code === "23505") return recusaDaDuplicidade(error.message, dados);
    // 23503 = FK ou o trigger de vínculo (contato/negócio de outra organização).
    if (error.code === "23503") {
      return recusa(422, "validation_failed", "Conta, plano, contato, negócio ou fornecedor inválido.");
    }
    return recusa(500, "internal_error", error.message);
  }
  return { ok: true, data: data as LancamentoCriado };
}

export type BaixaDada = {
  id: string;
  status: "paid";
  /** O instante gravado (ausente no duplo clique). */
  paid_at?: string;
  /** `true` quando o lançamento já estava pago com a MESMA prova (duplo clique). */
  ja_pago?: true;
  amount_cents: number;
  direction: "in" | "out";
  external_provider: ProvedorExterno | null;
  external_ref: string | null;
  proof_url: string | null;
};

/**
 * Dá baixa: pendente vira pago, com a prova do pagamento gravada no MESMO
 * UPDATE. Recusas:
 *   - 404: o lançamento não existe nesta organização;
 *   - 409: já pago com OUTRA prova (pago é imutável), ou a referência externa já
 *     quitou outro lançamento desta organização (índice
 *     `financial_entries_ref_externa_uidx` — a baixa dupla do mesmo pagamento).
 *
 * Já pago e sem prova nova (ou com a mesma) devolve `ja_pago: true` — é o duplo
 * clique, não erro.
 */
export async function darBaixa(
  supabase: SupabaseClient,
  entrada: { orgId: string; id: string; dados: DarBaixa },
): Promise<Desfecho<BaixaDada>> {
  const { orgId, id, dados } = entrada;

  const { data: atual } = await supabase
    .from("financial_entries")
    .select("id, status, origin, amount_cents, direction, external_provider, external_ref, proof_url")
    .eq("id", id)
    // #4845 — o lançamento tem de ser desta empresa ANTES da escrita.
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!atual) return recusa(404, "not_found", "Lançamento não encontrado.");

  const linha = atual as {
    status: string;
    amount_cents: number;
    direction: "in" | "out";
    external_provider: ProvedorExterno | null;
    external_ref: string | null;
    proof_url: string | null;
  };

  if (linha.status === "paid") {
    const mudaria =
      (dados.external_provider !== undefined && dados.external_provider !== linha.external_provider) ||
      (dados.external_ref !== undefined && dados.external_ref !== linha.external_ref) ||
      (dados.proof_url !== undefined && dados.proof_url !== linha.proof_url);
    if (mudaria) {
      return recusa(
        409,
        "conflict",
        "Este lançamento já está pago, e a prova do pagamento não muda depois da baixa. Para corrigir, estorne com um lançamento contrário.",
      );
    }
    return {
      ok: true,
      data: {
        id,
        status: "paid",
        ja_pago: true,
        amount_cents: linha.amount_cents,
        direction: linha.direction,
        external_provider: linha.external_provider,
        external_ref: linha.external_ref,
        proof_url: linha.proof_url,
      },
    };
  }

  const agora = new Date().toISOString();
  const instante = await instanteDoPagamento(supabase, orgId, dados.paid_on);
  if (!instante.ok) return recusa(422, "validation_failed", PAGAMENTO_NO_FUTURO);
  const prova = {
    external_provider: dados.external_provider ?? null,
    external_ref: dados.external_ref ?? null,
    proof_url: dados.proof_url ?? null,
  };
  const { error } = await supabase
    .from("financial_entries")
    .update({ status: "paid", paid_at: instante.paid_at, updated_at: agora, ...prova })
    .eq("id", id)
    .eq("organization_id", orgId);
  if (error) {
    if (error.code === "23505") return recusaDaDuplicidade(error.message, prova);
    if (error.code === "42501") {
      return recusa(409, "conflict", "Este lançamento já está pago e não muda.");
    }
    return recusa(500, "internal_error", error.message);
  }

  return {
    ok: true,
    data: {
      id,
      status: "paid",
      paid_at: instante.paid_at,
      amount_cents: linha.amount_cents,
      direction: linha.direction,
      ...prova,
    },
  };
}

/** O que a recusa de pendente diz, por motivo: a porta traduz em código para o agente. */
export type MotivoDoPendente = "ja_pago" | "nao_manual";

export type PendenteEditado = {
  id: string;
  entry_date: string;
  description: string | null;
  /** O vencimento antes da edição — vai na auditoria. */
  entry_date_anterior: string;
};

/**
 * O pendente desta organização, ou a recusa: 404 se não existe aqui; 409 se já
 * está pago (pago é imutável) ou se não nasceu à mão nem da recorrência (o de
 * comanda pertence à comanda).
 */
async function pendenteEditavel(
  supabase: SupabaseClient,
  orgId: string,
  id: string,
  aceitaRecorrente: boolean,
): Promise<
  | { ok: true; linha: { id: string; status: string; origin: string; amount_cents: number; currency: string; entry_date: string; description: string | null } }
  | (Recusa & { motivo?: MotivoDoPendente })
> {
  const { data } = await supabase
    .from("financial_entries")
    .select("id, status, origin, amount_cents, currency, entry_date, description")
    .eq("id", id)
    // #4845 — conferência de empresa antes da escrita, com a mesma resposta do
    // lançamento inexistente: 404, sem dizer que o id existe na outra empresa.
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!data) return recusa(404, "not_found", "Lançamento não encontrado.");
  const linha = data as {
    id: string;
    status: string;
    origin: string;
    amount_cents: number;
    currency: string;
    entry_date: string;
    description: string | null;
  };
  if (linha.status === "paid") {
    return {
      ...recusa(
        409,
        "conflict",
        "Lançamento pago não muda nem se apaga. Para desfazer, registre um lançamento contrário (estorno).",
      ),
      motivo: "ja_pago",
    };
  }
  const aceitos = aceitaRecorrente ? ["manual", "recurring"] : ["manual"];
  if (!aceitos.includes(linha.origin)) {
    return {
      ...recusa(
        409,
        "conflict",
        "Este lançamento veio de uma comanda. Para desfazer, estorne a comanda.",
      ),
      motivo: "nao_manual",
    };
  }
  return { ok: true, linha };
}

/**
 * Edita o VENCIMENTO e/ou a DESCRIÇÃO de um lançamento pendente (migration 9854).
 * Manual e recorrente; o de comanda, não. O trigger de imutabilidade continua
 * sendo a cerca final do pago.
 */
export async function editarPendente(
  supabase: SupabaseClient,
  entrada: { orgId: string; id: string; dados: EditarPendente },
): Promise<Desfecho<PendenteEditado> & { motivo?: MotivoDoPendente }> {
  const { orgId, id, dados } = entrada;
  const atual = await pendenteEditavel(supabase, orgId, id, true);
  if (!atual.ok) return atual;

  const campos: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (dados.entry_date !== undefined) campos.entry_date = dados.entry_date;
  if (dados.description !== undefined) campos.description = dados.description;

  const { data, error } = await supabase
    .from("financial_entries")
    .update(campos)
    .eq("id", id)
    .eq("organization_id", orgId)
    // Pago entre a leitura e a escrita: o filtro não casa e nada muda.
    .eq("status", "pending")
    .select("id, entry_date, description")
    .maybeSingle();
  if (error) {
    if (error.code === "42501") return { ...recusa(409, "conflict", "Este lançamento já está pago e não muda."), motivo: "ja_pago" };
    return recusa(500, "internal_error", error.message);
  }
  if (!data) return { ...recusa(409, "conflict", "Este lançamento já está pago e não muda."), motivo: "ja_pago" };
  const linha = data as { id: string; entry_date: string; description: string | null };
  return { ok: true, data: { ...linha, entry_date_anterior: atual.linha.entry_date } };
}

export type LancamentoCancelado = { id: string; removed: true; amount_cents: number; currency: string };

/**
 * CANCELA um lançamento pendente e manual: a linha sai. Pendente ainda não é
 * dinheiro que passou (o mesmo raciocínio do item de comanda aberta), e a
 * auditoria guarda que existiu. Depois de pago, o caminho é o estorno.
 */
export async function cancelarLancamento(
  supabase: SupabaseClient,
  entrada: { orgId: string; id: string },
): Promise<Desfecho<LancamentoCancelado> & { motivo?: MotivoDoPendente }> {
  const { orgId, id } = entrada;
  const atual = await pendenteEditavel(supabase, orgId, id, false);
  if (!atual.ok) return atual;

  const { error } = await supabase
    .from("financial_entries")
    .delete()
    .eq("id", id)
    .eq("organization_id", orgId);
  if (error) return recusa(500, "internal_error", error.message);

  return {
    ok: true,
    data: { id, removed: true, amount_cents: atual.linha.amount_cents, currency: atual.linha.currency },
  };
}
