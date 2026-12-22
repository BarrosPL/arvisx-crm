/**
 * GET /api/v1/assistente/painel — os cartões do HUD do Vix: teste grátis,
 * saúde do sistema, agentes com as conversas da semana e os últimos pedidos.
 *
 * Só leitura. Teste, saúde e agentes de gerente para cima (a mesma régua dos
 * avisos do painel); os pedidos são as conversas do próprio usuário com o Vix.
 */
import { randomUUID } from "node:crypto";

import { ok } from "@/lib/api/wrappers";
import { estadoDoVix } from "@/lib/assistente/disponibilidade";
import { lerPainelDoHud } from "@/lib/assistente/painel-do-hud";
import { requireRole } from "@/lib/auth/require-role";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("viewer", { requestId, resource: "assistente" });
  if (!authz.ok) return authz.response;

  const admin = createAdminClient();
  const estado = await estadoDoVix(admin, authz.org.orgId);
  if (!estado.ligado) return ok({ teste: null, saude: null, agentes: null, pedidos: null }, { requestId });

  const veSaude = authz.org.role === "admin" || authz.org.role === "manager";
  const painel = await lerPainelDoHud(admin, { orgId: authz.org.orgId, userId: authz.user.id, veSaude });
  return ok(painel, { requestId });
}
