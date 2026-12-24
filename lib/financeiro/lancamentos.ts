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
  "id, account_id, account_plan_id, sale_id, contact_id, crm_lead_id, direction, amount_cents, currency, description, entry_date, status, paid_at, origin, reverses_entry_id, recurring_entry_id, external_provider, external_ref, proof_url, created_at";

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

export const criarLancamentoSchema = z.object({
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
});
export type CriarLancamento = z.infer<typeof criarLancamentoSchema>;

/**
 * A baixa. `pay: true` é o único caminho de mudança (pendente vira pago, nunca o
 * contrário); a prova do pagamento vai JUNTO, porque depois de pago ela não muda.
 */
export const darBaixaSchema = z
  .object({
    pay: z.literal(true),
    external_provider: z.enum(PROVEDORES_EXTERNOS).optional(),
    external_ref: z.string().trim().min(1).max(200).optional(),
    proof_url: urlDoComprovante.optional(),
  })
  .refine((d) => !d.external_ref || d.external_provider, {
    message: "Informe o provedor (external_provider) junto com a referência.",
    path: ["external_provider"],
  });
export type DarBaixa = z.infer<typeof darBaixaSchema>;

export const filtroDeLancamentosSchema = z.object({
  de: opcional(z.string().regex(DATA, "Data inicial inválida.")),
  ate: opcional(z.string().regex(DATA, "Data final inválida.")),
  status: opcional(z.enum(SITUACOES_DO_FILTRO)),
  contact_id: opcional(z.string().uuid("Contato inválido.")),
  crm_lead_id: opcional(z.string().uuid("Negócio inválido.")),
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

const recusa = (
  status: 404 | 409 | 422 | 500,
  code: "not_found" | "conflict" | "validation_failed" | "internal_error",
  message: string,
): Desfecho<never> => ({ ok: false, status, code, message });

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
  tabela: "financial_accounts" | "account_plans" | "contacts" | "crm_leads",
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
  contact_id: string | null;
  crm_lead_id: string | null;
};

/**
 * Cria um lançamento MANUAL. `origin` é sempre `'manual'` — deixar quem chama
 * escolher `'sale'` criaria venda sem comanda. A moeda é da organização, nunca do
 * corpo (#3379).
 *
 * Recusas (422): conta, plano, contato ou negócio que não são desta organização.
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
  if (!(await daOrganizacao(supabase, "financial_accounts", dados.account_id, orgId))) {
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

  const moeda = await moedaDaOrganizacao(supabase, orgId);

  const { data, error } = await supabase
    .from("financial_entries")
    .insert({
      organization_id: orgId,
      currency: moeda,
      account_id: dados.account_id,
      account_plan_id: dados.account_plan_id ?? null,
      contact_id: dados.contact_id ?? null,
      crm_lead_id: dados.crm_lead_id ?? null,
      direction: dados.direction,
      amount_cents: dados.amount_cents,
      description: dados.description,
      entry_date: dados.entry_date,
      status: dados.status,
      // `paid_at` acompanha o status e não vem do corpo.
      paid_at: dados.status === "paid" ? new Date().toISOString() : null,
      origin: "manual",
      created_by_user_id: userId,
    })
    .select("id, direction, amount_cents, currency, status, entry_date, contact_id, crm_lead_id")
    .single();

  if (error) {
    // 23503 = FK ou o trigger de vínculo (contato/negócio de outra organização).
    if (error.code === "23503") {
      return recusa(422, "validation_failed", "Conta, plano, contato ou negócio inválido.");
    }
    return recusa(500, "internal_error", error.message);
  }
  return { ok: true, data: data as LancamentoCriado };
}

export type BaixaDada = {
  id: string;
  status: "paid";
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
  const prova = {
    external_provider: dados.external_provider ?? null,
    external_ref: dados.external_ref ?? null,
    proof_url: dados.proof_url ?? null,
  };
  const { error } = await supabase
    .from("financial_entries")
    .update({ status: "paid", paid_at: agora, updated_at: agora, ...prova })
    .eq("id", id)
    .eq("organization_id", orgId);
  if (error) {
    if (error.code === "23505") {
      return recusa(
        409,
        "conflict",
        `Este pagamento (${prova.external_provider} ${prova.external_ref}) já deu baixa em outro lançamento.`,
      );
    }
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
      amount_cents: linha.amount_cents,
      direction: linha.direction,
      ...prova,
    },
  };
}
