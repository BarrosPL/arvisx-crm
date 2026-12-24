/**
 * O ESTORNO AVULSO — o contra-lançamento de um lançamento manual pago.
 *
 * A regra é a mesma de `fn_estornar_comanda` (baseline): a original NÃO é tocada
 * (está paga e o trigger `fn_lancamento_pago_e_imutavel` recusaria), e nasce uma
 * linha nova, já paga, com o mesmo valor, conta, categoria e moeda e a direção
 * oposta, `origin = 'reversal'` e `reverses_entry_id` apontando para a original.
 * O saldo é derivado das linhas, então volta ao que era sem ninguém editar nada.
 *
 * O cliente e o negócio da original vão junto (migration 9850): o bloco
 * "Financeiro" do card e da ficha mostra o pago e o estornado lado a lado. A
 * referência externa e o comprovante NÃO vão: são do pagamento, não do estorno —
 * e repetir a referência bateria no índice único que impede a baixa dupla.
 *
 * Recusas (o `status` é o que uma rota HTTP devolveria):
 *   - 404: não existe nesta organização;
 *   - 409: pendente (ainda não é dinheiro — o caminho é apagar), já é um estorno,
 *     veio de comanda (o estorno é da comanda inteira) ou já foi estornado.
 *
 * ⚠️ AUDITORIA É DE QUEM CHAMA, como em `lancamentos.ts`. A ORGANIZAÇÃO NUNCA
 * VEM DO CORPO: `orgId` resolvido de fonte confiável e filtrado em toda consulta.
 *
 * Limite conhecido: dois estornos simultâneos do mesmo lançamento passariam os
 * dois pela conferência de "já estornado" (não há índice único em
 * `reverses_entry_id`). A porta do MCP usa a chave de idempotência do pedido, que
 * fecha a repetição do mesmo agente; o índice é uma migration à parte.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Desfecho } from "./lancamentos";
import { hojeNaOrganizacao } from "./lancamentos";

export type EstornoFeito = {
  id: string;
  direction: "in" | "out";
  amount_cents: number;
  currency: string;
  status: "paid";
  entry_date: string;
  paid_at: string;
  reverses_entry_id: string;
  contact_id: string | null;
  crm_lead_id: string | null;
};

/** Por que a recusa aconteceu — para a porta dar um nome próprio a cada caso. */
export type MotivoDaRecusaDoEstorno =
  | "nao_encontrado"
  | "pendente"
  | "ja_e_estorno"
  | "de_comanda"
  | "ja_estornado";

export type DesfechoDoEstorno =
  | { ok: true; data: EstornoFeito }
  | (Extract<Desfecho<never>, { ok: false }> & {
      motivo?: MotivoDaRecusaDoEstorno;
      /** Em `ja_estornado`: o id do estorno que já existe. */
      estorno_id?: string;
    });

export async function estornarLancamento(
  supabase: SupabaseClient,
  entrada: { orgId: string; userId: string | null; id: string; motivo: string; agora?: Date },
): Promise<DesfechoDoEstorno> {
  const { orgId, userId, id, motivo } = entrada;
  const agora = entrada.agora ?? new Date();

  const { data: orig, error: origErr } = await supabase
    .from("financial_entries")
    .select(
      "id, account_id, account_plan_id, contact_id, crm_lead_id, direction, amount_cents, currency, description, status, origin",
    )
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (origErr) return { ok: false, status: 500, code: "internal_error", message: origErr.message };
  if (!orig) {
    return { ok: false, status: 404, code: "not_found", message: "Lançamento não encontrado.", motivo: "nao_encontrado" };
  }

  const linha = orig as {
    id: string;
    account_id: string;
    account_plan_id: string | null;
    contact_id: string | null;
    crm_lead_id: string | null;
    direction: "in" | "out";
    amount_cents: number;
    currency: string;
    description: string | null;
    status: string;
    origin: string;
  };

  if (linha.status !== "paid") {
    return {
      ok: false,
      status: 409,
      code: "conflict",
      message: "Lançamento pendente não se estorna: ainda não é dinheiro. Se foi lançado por engano, apague-o.",
      motivo: "pendente",
    };
  }
  if (linha.origin === "reversal") {
    return {
      ok: false,
      status: 409,
      code: "conflict",
      message: "Este lançamento já é um estorno. Para refazer o valor, registre um lançamento novo.",
      motivo: "ja_e_estorno",
    };
  }
  if (linha.origin === "sale") {
    return {
      ok: false,
      status: 409,
      code: "conflict",
      message: "Este lançamento veio de uma comanda. Para desfazer, estorne a comanda.",
      motivo: "de_comanda",
    };
  }

  const { data: anterior, error: anteriorErr } = await supabase
    .from("financial_entries")
    .select("id")
    .eq("organization_id", orgId)
    .eq("reverses_entry_id", linha.id)
    .limit(1)
    .maybeSingle();
  if (anteriorErr) return { ok: false, status: 500, code: "internal_error", message: anteriorErr.message };
  if (anterior) {
    return {
      ok: false,
      status: 409,
      code: "conflict",
      message: "Este lançamento já foi estornado.",
      motivo: "ja_estornado",
      estorno_id: (anterior as { id: string }).id,
    };
  }

  const prefixo = linha.description ? `${linha.description} — ` : "";
  const { data, error } = await supabase
    .from("financial_entries")
    .insert({
      organization_id: orgId,
      account_id: linha.account_id,
      account_plan_id: linha.account_plan_id,
      contact_id: linha.contact_id,
      crm_lead_id: linha.crm_lead_id,
      direction: linha.direction === "in" ? "out" : "in",
      amount_cents: linha.amount_cents,
      currency: linha.currency,
      description: `Estorno: ${prefixo}${motivo}`.slice(0, 300),
      // O estorno acontece HOJE (no fuso da organização); a original fica na data dela.
      entry_date: await hojeNaOrganizacao(supabase, orgId, agora),
      status: "paid",
      paid_at: agora.toISOString(),
      origin: "reversal",
      reverses_entry_id: linha.id,
      created_by_user_id: userId,
    })
    .select(
      "id, direction, amount_cents, currency, status, entry_date, paid_at, reverses_entry_id, contact_id, crm_lead_id",
    )
    .single();
  if (error) return { ok: false, status: 500, code: "internal_error", message: error.message };
  return { ok: true, data: data as EstornoFeito };
}
