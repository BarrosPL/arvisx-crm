import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { moedaDaOrganizacao } from "@/lib/catalogo/moeda-da-org";
import { createClient } from "@/lib/supabase/server";

import { ResumoDoPeriodo } from "./_resumo";

export const dynamic = "force-dynamic";

/**
 * Financeiro › Relatórios › Resumo do período: o painel que era o Faturamento
 * ("quanto entrou, de que forma, e quanto cada pessoa tem a receber"). `viewer`
 * porque conferir o resultado não é privilégio de quem lança.
 *
 * A MOEDA DA ORGANIZAÇÃO vem daqui, do servidor: ela é a ordem dos blocos (a da
 * casa primeiro) e a moeda do período sem movimento.
 */
export default async function Page() {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  const moedaDaOrg = await moedaDaOrganizacao(await createClient(), org.orgId);
  return <ResumoDoPeriodo moedaDaOrg={moedaDaOrg} />;
}
