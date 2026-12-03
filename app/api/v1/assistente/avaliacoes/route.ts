/**
 * POST /api/v1/assistente/avaliacoes — o polegar para cima/baixo numa resposta do Vix.
 *
 * Serve para a plataforma medir onde o Vix acerta e onde falha, sem ler conversa de ninguém:
 * a avaliação vai para a trilha de auditoria (`assistente.avaliacao`) com a nota e um MOTIVO
 * de uma lista fixa. Texto livre não entra: a trilha é append-only e a LGPD não a alcança.
 *
 * A resposta avaliada tem de ser do Vix para ESTA pessoa, NESTA empresa (filtro da SESSÃO,
 * nunca do corpo): ninguém avalia a conversa de outro nem polui a medida de outra empresa.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { fail, ok } from "@/lib/api/wrappers";
import { estadoDoVix } from "@/lib/assistente/disponibilidade";
import { auditarVix } from "@/lib/assistente/servidor";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { traduzir } from "@/lib/i18n/dicionario";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export const MOTIVOS_DA_AVALIACAO = ["errou", "nao_ajudou", "confuso", "demorou", "outro"] as const;

const corpoDoPost = z
  .object({
    turn_id: z.string().uuid(),
    nota: z.enum(["boa", "ruim"]),
    motivo: z.enum(MOTIVOS_DA_AVALIACAO).optional(),
  })
  .strict();

export async function POST(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("viewer", { requestId, resource: "assistente" });
  if (!authz.ok) return authz.response;
  const { user, org } = authz;
  const t = (texto: string) => traduzir(texto, user.idioma);

  const lido = corpoDoPost.safeParse(await req.json().catch(() => null));
  if (!lido.success) return fail("validation_failed", t("Campos inválidos."), 422, { requestId });
  const { turn_id, nota, motivo } = lido.data;

  const admin = createAdminClient();
  const estado = await estadoDoVix(admin, org.orgId);
  if (!estado.ligado) return fail("assistente_desligado", "indisponível", 403, { requestId });

  const { data } = await admin
    .from("assistente_mensagens")
    .select("conversa_id")
    .eq("organization_id", org.orgId)
    .eq("user_id", user.id)
    .eq("turn_id", turn_id)
    .eq("autor", "assistente")
    .maybeSingle();
  const conversaId = (data as { conversa_id: string } | null)?.conversa_id ?? null;
  if (conversaId === null) return fail("not_found", t("Resposta não encontrada."), 404, { requestId });

  auditarVix(
    "assistente.avaliacao",
    { orgId: org.orgId, userId: user.id, requestId },
    {
      recursoTipo: "assistente_conversa",
      recursoId: conversaId,
      metadata: { turn_id, nota, ...(nota === "ruim" && motivo ? { motivo } : {}) },
    },
  );
  return ok({ registrado: true }, { status: 201, requestId });
}
