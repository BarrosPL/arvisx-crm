/**
 * GET /api/v1/admin/assistente/painel?dias=1|7|30|90 — o PAINEL DE USO do Vix,
 * para a ADMINISTRAÇÃO DA PLATAFORMA (Fase 1, decisão do dono de 25/12/2026).
 *
 * Só equipe da plataforma. Devolve, no período: o resumo (mensagens, empresas,
 * custo estimado, cache, aceite dos cartões), o uso por empresa, por ferramenta
 * e por cartão, e o que está em vigor (modelo, esforço e teto diário). Nenhum
 * texto de conversa: só números e nomes de ferramenta (migration 9860).
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { fail, ok } from "@/lib/api/wrappers";
import { tetoDiarioUsdCents } from "@/lib/assistente/custo";
import { esforcoDoVix, modeloDoVix, pagadorDoVix } from "@/lib/assistente/provedor";
import {
  inicioDoPeriodo,
  painelDeUso,
  PERIODOS_DO_PAINEL,
  resumirPainel,
  type PeriodoDoPainel,
} from "@/lib/assistente/uso-da-plataforma";
import { falhaDaEscritaDePlatformAdmin, requirePlatformAdmin } from "@/lib/auth/requirePlatformAdmin";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const consulta = z.object({
  dias: z.coerce
    .number()
    .int()
    .refine((n): n is PeriodoDoPainel => (PERIODOS_DO_PAINEL as readonly number[]).includes(n))
    .default(7),
});

export async function GET(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  try {
    await requirePlatformAdmin();
  } catch (erro) {
    return falhaDaEscritaDePlatformAdmin(erro, requestId);
  }

  const lido = consulta.safeParse({ dias: req.nextUrl.searchParams.get("dias") ?? undefined });
  if (!lido.success) return fail("validation_failed", "Período inválido.", 422, { requestId });
  const dias = lido.data.dias as PeriodoDoPainel;
  const desde = inicioDoPeriodo(dias);

  const admin = createAdminClient();
  const painel = await painelDeUso(admin, desde);
  if (painel === null) return fail("internal_error", "Não foi possível ler o uso do assistente.", 500, { requestId });

  const nomes = new Map<string, { nome: string; slug: string }>();
  if (painel.organizacoes.length > 0) {
    const { data: empresas } = await admin
      .from("organizations")
      .select("id, display_name, slug")
      .in(
        "id",
        painel.organizacoes.map((o) => o.organization_id),
      );
    for (const e of empresas ?? []) nomes.set(e.id, { nome: e.display_name, slug: e.slug });
  }

  const [pagador, modelo, esforco, teto] = await Promise.all([
    pagadorDoVix(),
    modeloDoVix(),
    esforcoDoVix(),
    tetoDiarioUsdCents(),
  ]);

  return ok(
    {
      periodo: { dias, desde },
      em_vigor: { pagador, modelo, esforco, teto_diario_usd_cents: teto },
      resumo: resumirPainel(painel.organizacoes, painel.cartoes),
      organizacoes: painel.organizacoes.map((o) => ({ ...o, empresa: nomes.get(o.organization_id) ?? null })),
      ferramentas: painel.ferramentas,
      cartoes: painel.cartoes,
    },
    { requestId },
  );
}
