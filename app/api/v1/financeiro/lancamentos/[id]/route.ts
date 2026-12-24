/**
 * Um lançamento: pagar, ou apagar enquanto ainda não é dinheiro.
 *
 * ⚠️ PAGO É IMUTÁVEL, e quem garante isso é o TRIGGER
 * `fn_lancamento_pago_e_imutavel`, não esta rota. As checagens aqui existem para
 * a recusa chegar com nome e em português; se alguém contornar a rota, o banco
 * continua recusando.
 *
 * ⚠️ A BAIXA LEVA A PROVA (migration 9850): `external_provider`, `external_ref` e
 * `proof_url` são gravados no MESMO update que marca pago, e o trigger os trava
 * dali em diante. A mesma referência do mesmo provedor não quita dois
 * lançamentos (índice único) — a recusa chega como 409, nunca 500.
 *
 * ⚠️ DELETE SÓ DE PENDENTE, e é o mesmo raciocínio do item de comanda aberta: um
 * lançamento pendente ainda não é dinheiro que passou. Depois de pago ele é
 * história, e o caminho de desfazer é um contra-lançamento — nunca o delete.
 *
 * ⚠️ LANÇAMENTO DE COMANDA NÃO SE MEXE POR AQUI. `origin <> 'manual'` é recusado
 * mesmo quando pendente: quem o criou foi a finalização, e apagá-lo deixaria a
 * comanda finalizada sem a entrada correspondente — os dois números divergindo
 * em silêncio, que é exatamente o que o módulo inteiro existe para impedir.
 */
import { randomUUID } from "node:crypto";

import type { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { darBaixa, darBaixaSchema } from "@/lib/financeiro/lancamentos";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: Ctx): Promise<Response> {
  const requestId = randomUUID();
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const authz = await requireRole("agent", { requestId, resource: "financeiro" });
  if (!authz.ok) return authz.response;

  const corpo: unknown = await req.json().catch(() => ({}));
  const lido = darBaixaSchema.safeParse(corpo);
  if (!lido.success) {
    // Sem `pay: true` a recusa é a de sempre; com ele, o problema é a prova.
    const semPay = (corpo as { pay?: unknown } | null)?.pay !== true;
    return fail(
      "validation_failed",
      semPay ? "Só é possível marcar como pago." : (lido.error.issues[0]?.message ?? "corpo inválido"),
      422,
      { requestId },
    );
  }

  const { id } = await ctx.params;
  const supabase = await createClient();

  // A regra (404 de outra empresa, duplo clique, 409 da prova que mudaria e da
  // baixa dupla do mesmo pagamento) mora em `darBaixa`, a mesma do MCP.
  const feito = await darBaixa(supabase, { orgId: authz.org.orgId, id, dados: lido.data });
  if (!feito.ok) return fail(feito.code, feito.message, feito.status, { requestId });

  if (feito.data.ja_pago) {
    // Não é erro do usuário: ele clicou duas vezes. Nada mudou, nada a auditar.
    return ok({ id, status: "paid", ja_pago: true }, { requestId });
  }

  await audit({
    action: "financeiro.lancamento_pago",
    actorUserId: authz.user.id,
    organizationId: authz.org.orgId,
    resourceType: "financial_entry",
    resourceId: id,
    requestId,
    metadata: {
      amount_cents: feito.data.amount_cents,
      direction: feito.data.direction,
      external_provider: feito.data.external_provider,
      external_ref: feito.data.external_ref,
      com_comprovante: feito.data.proof_url !== null,
    },
  });

  return ok(
    {
      id,
      status: "paid",
      external_provider: feito.data.external_provider,
      external_ref: feito.data.external_ref,
      proof_url: feito.data.proof_url,
    },
    { requestId },
  );
}

export async function DELETE(_req: NextRequest, ctx: Ctx): Promise<Response> {
  const requestId = randomUUID();
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const authz = await requireRole("agent", { requestId, resource: "financeiro" });
  if (!authz.ok) return authz.response;

  const { id } = await ctx.params;
  const supabase = await createClient();

  const { data: atual } = await supabase
    .from("financial_entries")
    .select("id, status, origin, amount_cents")
    .eq("id", id)
    // #4845 — conferência de empresa antes do DELETE, com a mesma resposta do
    // lançamento inexistente: 404, sem dizer que o id existe na outra empresa.
    .eq("organization_id", authz.org.orgId)
    .maybeSingle();
  if (!atual) return fail("not_found", "Lançamento não encontrado.", 404, { requestId });

  if (atual.status === "paid") {
    return fail(
      "conflict",
      "Lançamento pago não se apaga. Para desfazer, registre um lançamento contrário.",
      409,
      { requestId },
    );
  }
  if (atual.origin !== "manual") {
    return fail(
      "conflict",
      "Este lançamento veio de uma comanda. Para desfazer, estorne a comanda.",
      409,
      { requestId },
    );
  }

  const { error } = await supabase
    .from("financial_entries")
    .delete()
    .eq("id", id)
    .eq("organization_id", authz.org.orgId);
  if (error) return fail("internal_error", error.message, 500, { requestId });

  await audit({
    action: "financeiro.lancamento_removido",
    actorUserId: authz.user.id,
    organizationId: authz.org.orgId,
    resourceType: "financial_entry",
    resourceId: id,
    requestId,
    metadata: { amount_cents: atual.amount_cents },
  });

  return ok({ id, removed: true }, { requestId });
}
