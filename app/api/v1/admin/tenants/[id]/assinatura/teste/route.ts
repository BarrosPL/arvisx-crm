/**
 * /api/v1/admin/tenants/[id]/assinatura/teste — as DATAS do teste grátis,
 * escolhidas pelo dono da instalação (migration 9853).
 *
 * O caso de uso: a empresa fica isenta durante a demonstração e o teste de 7
 * dias começa no dia em que o agente entra no ar.
 *
 *  - POST {plano_id, inicio, fim?}: empresa ISENTA (sem assinatura). Início
 *    hoje ou antes → a assinatura `trial` nasce na hora com `trial_ate = fim`.
 *    Início no futuro → grava o agendamento; a empresa segue isenta até lá, e
 *    o cron `cobranca` cria a assinatura no início
 *    (`fn_cobranca_iniciar_testes_agendados`). Sem `fim`, o fim é o início +
 *    os dias de teste do plano. Empresa com assinatura → 409.
 *  - PATCH {fim}: muda o FIM do teste em andamento. Só em teste e sem provedor
 *    (com provedor o teste é dele e a releitura sobrescreveria a data) → 409.
 *  - DELETE: cancela o agendamento (a empresa continua isenta).
 *
 * Limites (Zod + regra): início entre ontem e 180 dias; teste de no máximo 90
 * dias (o mesmo teto de `cobranca_planos.trial_dias`); fim sempre no futuro.
 * Todas: escrita de platform admin, 404 com a chave desligada, audit;
 * `organization_id` só do PATH. Quem age no tempo é a régua de sempre
 * (`lib/cobranca/regua.ts`), que lê `trial_ate`.
 */
import { type NextRequest, type NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { fail, ok, type ApiError } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import type { AuditAction } from "@/lib/audit/actions";
import {
  falhaDaEscritaDePlatformAdmin,
  requirePlatformAdminEscrita,
  type PlatformAdminContext,
} from "@/lib/auth/requirePlatformAdmin";
import { lerOrgDoTenant, lerPlano } from "@/lib/cobranca/dono";
import { decidirDatasDoTeste, validarNovoFimDoTeste } from "@/lib/cobranca/teste-agendado";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { moduloLigado } from "@/lib/instalacao/modulos";
import { createAdminClient } from "@/lib/supabase/admin";

const instante = z.string().datetime({ offset: true });
const agendarSchema = z.strictObject({ plano_id: z.string().uuid(), inicio: instante, fim: instante.optional() });
const fimSchema = z.strictObject({ fim: instante });

type Rota = { params: Promise<{ id: string }> };
type Aberta = { admin: SupabaseClient; ator: string; tenantId: string; requestId: string };

/** Portão das três (mesmo molde de `../route.ts`): escrita de platform admin, chave, id. */
async function abrir({ params }: Rota): Promise<Aberta | { resposta: NextResponse<ApiError> }> {
  const { id: tenantId } = await params;
  const requestId = randomUUID();
  let adminCtx: PlatformAdminContext;
  try {
    adminCtx = await requirePlatformAdminEscrita();
  } catch (err) {
    return { resposta: falhaDaEscritaDePlatformAdmin(err, requestId) };
  }
  const admin = createAdminClient();
  if (!(await moduloLigado(admin, "cobranca")) || !z.string().uuid().safeParse(tenantId).success) {
    return { resposta: fail("not_found", "Not found", 404, { requestId }) };
  }
  return { admin, ator: adminCtx.user.id, tenantId, requestId };
}

function auditar(a: Aberta, action: AuditAction, metadata: Record<string, unknown>) {
  void audit({
    action,
    actorUserId: a.ator,
    actingAsPlatformAdmin: true,
    bypassedRls: true,
    organizationId: a.tenantId,
    resourceType: "cobranca_assinatura",
    resourceId: a.tenantId,
    requestId: a.requestId,
    metadata,
  });
}

export async function POST(req: NextRequest, rota: Rota) {
  const supportDenied = await requireSupportWrite((await rota.params).id);
  if (supportDenied) return supportDenied;
  const a = await abrir(rota);
  if ("resposta" in a) return a.resposta;
  const { admin, tenantId, requestId } = a;

  const corpo = agendarSchema.safeParse(await req.json().catch(() => null));
  if (!corpo.success) {
    return fail("validation_failed", "Informe o plano e a data de início do teste", 400, { requestId, details: corpo.error.flatten() });
  }
  const org = await lerOrgDoTenant(admin, tenantId);
  if (org === "erro") return fail("internal_error", "Não foi possível ler a empresa", 500, { requestId });
  if (!org) return fail("not_found", "Tenant not found", 404, { requestId });
  const plano = await lerPlano(admin, corpo.data.plano_id);
  if (plano === "erro") return fail("internal_error", "Não foi possível ler o plano", 500, { requestId });
  if (!plano || plano.arquivado_em !== null) {
    return fail("plano_invalido", "Plano não encontrado ou arquivado.", 422, { requestId });
  }

  const datas = decidirDatasDoTeste({
    agora: new Date(),
    inicio: new Date(corpo.data.inicio),
    fim: corpo.data.fim ? new Date(corpo.data.fim) : null,
    diasDoPlano: plano.trial_dias,
  });
  if (!datas.ok) return fail("validation_failed", datas.mensagem, 422, { requestId });

  const { data: existente, error: erroDeLeitura } = await admin
    .from("cobranca_assinaturas")
    .select("organization_id")
    .eq("organization_id", tenantId)
    .maybeSingle();
  if (erroDeLeitura) return fail("internal_error", "Não foi possível ler a assinatura", 500, { requestId });
  if (existente) {
    return fail("state_conflict", "Esta empresa já tem assinatura. Para mudar o fim do teste, use Mudar fim do teste.", 409, { requestId });
  }

  const inicio = datas.inicio.toISOString();
  const fim = datas.fim.toISOString();

  if (datas.comecaJa) {
    const { data: linha, error } = await admin
      .from("cobranca_assinaturas")
      .insert({ organization_id: tenantId, plano_id: plano.id, estado: "trial", trial_ate: fim })
      .select("organization_id, plano_id, estado, trial_ate")
      .single();
    if (error?.code === "23505") {
      return fail("state_conflict", "Esta empresa já tem assinatura. Recarregue a página.", 409, { requestId });
    }
    if (error || !linha) return fail("internal_error", "Não foi possível iniciar o teste", 500, { requestId });
    // Um agendamento antigo para a mesma empresa perde o sentido: o teste já começou.
    await admin.from("cobranca_testes_agendados").delete().eq("organization_id", tenantId);
    auditar(a, "cobranca.plano_trocado", { de: null, para: plano.id, quando: "atribuido", trial_ate: fim });
    return ok({ agendado: false, inicio, fim, plano_id: plano.id }, { status: 201, requestId });
  }

  const { error } = await admin.from("cobranca_testes_agendados").upsert(
    { organization_id: tenantId, plano_id: plano.id, inicia_em: inicio, termina_em: fim, agendado_por: a.ator },
    { onConflict: "organization_id" },
  );
  if (error) return fail("internal_error", "Não foi possível agendar o teste", 500, { requestId });
  auditar(a, "cobranca.teste_agendado", { plano_id: plano.id, inicio, fim });
  return ok({ agendado: true, inicio, fim, plano_id: plano.id }, { status: 201, requestId });
}

export async function PATCH(req: NextRequest, rota: Rota) {
  const supportDenied = await requireSupportWrite((await rota.params).id);
  if (supportDenied) return supportDenied;
  const a = await abrir(rota);
  if ("resposta" in a) return a.resposta;
  const { admin, tenantId, requestId } = a;

  const corpo = fimSchema.safeParse(await req.json().catch(() => null));
  if (!corpo.success) {
    return fail("validation_failed", "Informe a data de fim do teste", 400, { requestId, details: corpo.error.flatten() });
  }
  const { data: lida, error: erroDeLeitura } = await admin
    .from("cobranca_assinaturas")
    .select("estado, provedor, trial_ate, created_at")
    .eq("organization_id", tenantId)
    .maybeSingle();
  if (erroDeLeitura) return fail("internal_error", "Não foi possível ler a assinatura", 500, { requestId });
  const linha = lida as { estado: string; provedor: string | null; trial_ate: string | null; created_at: string } | null;
  if (!linha) return fail("not_found", "Esta empresa não tem assinatura (é isenta). Use Agendar teste.", 404, { requestId });
  if (linha.estado !== "trial" || linha.provedor !== null) {
    return fail(
      "state_conflict",
      linha.provedor !== null
        ? "O teste desta empresa está no provedor de pagamento: a data é mudada lá."
        : "A empresa não está em teste grátis. Para dar mais tempo a quem deve, use Dar prazo.",
      409,
      { requestId },
    );
  }
  const novoFim = new Date(corpo.data.fim);
  const validacao = validarNovoFimDoTeste({ agora: new Date(), inicioDoTeste: new Date(linha.created_at), fim: novoFim });
  if (!validacao.ok) return fail("validation_failed", validacao.mensagem, 422, { requestId });

  const fim = novoFim.toISOString();
  // O filtro repete o que foi lido: se a releitura ou a régua mudou o estado no meio, nada é gravado.
  const { data: gravada, error } = await admin
    .from("cobranca_assinaturas")
    .update({ trial_ate: fim, ultimo_aviso: null, ultimo_aviso_em: null, updated_at: new Date().toISOString() })
    .eq("organization_id", tenantId)
    .eq("estado", "trial")
    .is("provedor", null)
    .select("organization_id")
    .maybeSingle();
  if (error) return fail("internal_error", "Não foi possível mudar o fim do teste", 500, { requestId });
  if (!gravada) return fail("state_conflict", "A assinatura mudou enquanto você editava. Recarregue e tente de novo.", 409, { requestId });
  auditar(a, "cobranca.teste_ajustado", { de: linha.trial_ate, para: fim });
  return ok({ trial_ate: fim }, { requestId });
}

export async function DELETE(_req: NextRequest, rota: Rota) {
  const supportDenied = await requireSupportWrite((await rota.params).id);
  if (supportDenied) return supportDenied;
  const a = await abrir(rota);
  if ("resposta" in a) return a.resposta;
  const { admin, tenantId, requestId } = a;

  const { data, error } = await admin
    .from("cobranca_testes_agendados")
    .delete()
    .eq("organization_id", tenantId)
    .select("plano_id, inicia_em, termina_em")
    .maybeSingle();
  if (error) return fail("internal_error", "Não foi possível cancelar o agendamento", 500, { requestId });
  if (!data) return ok({ changed: false }, { requestId });
  auditar(a, "cobranca.teste_agendado_cancelado", { ...(data as Record<string, unknown>) });
  return ok({ changed: true }, { requestId });
}
