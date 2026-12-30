import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { moedaDaOrganizacao } from "@/lib/catalogo/moeda-da-org";
import { createClient } from "@/lib/supabase/server";

import { VisaoGeral } from "./_visao";

export const dynamic = "force-dynamic";

/**
 * Financeiro › Visão geral (fase 1 do Módulo Financeiro, telas aprovadas pelo
 * Lucas em 30/12/2026): saldo por conta, o que vence em 30 dias, os vencidos,
 * o que entrou e saiu no mês e os próximos títulos. `viewer` lê; "Lançar" pede
 * `agent`, a régua da rota de lançamentos.
 */
export default async function Page() {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  const moedaDaOrg = await moedaDaOrganizacao(await createClient(), org.orgId);
  return <VisaoGeral moedaDaOrg={moedaDaOrg} podeLancar={ROLE_RANK[org.role] >= ROLE_RANK.agent} />;
}
