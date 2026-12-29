import { notFound, redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { secaoDeAjustesDoEndereco } from "@/lib/navigation/telas-do-financeiro";
import { moduloDaEmpresaLigado } from "@/lib/organizacao/capacidades";
import { createAdminClient } from "@/lib/supabase/admin";

import { AjustesDoFinanceiro } from "../_catalogo";

export const dynamic = "force-dynamic";

/**
 * Financeiro › Ajustes › <seção> (contas, formas-de-pagamento, plano-de-contas,
 * comissao, recorrencias, fornecedores): cada lista do catálogo com endereço
 * próprio. O catálogo não movimenta dinheiro, ele define PARA ONDE ele vai.
 *
 * Escrita é de manager+ — a RLS diz isso e esta página só decide o que mostrar.
 * Comissão é do módulo `comandas` (#1907): sem ele, a seção não existe (404).
 */
export default async function Page({ params }: { params: Promise<{ secao: string }> }) {
  const secao = secaoDeAjustesDoEndereco((await params).secao);
  if (!secao) notFound();
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  const comissaoDisponivel = await moduloDaEmpresaLigado(createAdminClient(), org.orgId, "comandas");
  if (secao === "comissao" && !comissaoDisponivel) notFound();
  return (
    <AjustesDoFinanceiro
      secao={secao}
      podeEditar={ROLE_RANK[org.role] >= ROLE_RANK.manager}
      comissaoDisponivel={comissaoDisponivel}
    />
  );
}
