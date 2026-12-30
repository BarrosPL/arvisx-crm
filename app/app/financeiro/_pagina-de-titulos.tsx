import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { moedaDaOrganizacao } from "@/lib/catalogo/moeda-da-org";
import { filtroDaUrlDoFaturamento } from "@/lib/financeiro/resumo-do-vinculo";
import { createClient } from "@/lib/supabase/server";

import { situacaoDaUrl } from "./_situacao-dos-titulos";
import { TitulosDoFinanceiro } from "./_titulos";

/**
 * A página de A receber e de A pagar (as duas são a mesma tela com a direção
 * fixa). `viewer` lê; lançar, dar baixa, editar o vencimento e cancelar pedem
 * `agent`, a mesma régua da rota de lançamentos.
 *
 * O FILTRO DA URL (`?situacao=vencidos|pagos|todos`, `?contact_id=`,
 * `?crm_lead_id=`) é lido aqui, no servidor, para a primeira pintura já sair
 * filtrada: são os links da Visão geral e do bloco "Financeiro" da ficha do
 * contato e do negócio, e o endereço antigo `/app/faturamento` redireciona
 * para cá com o mesmo filtro.
 */
export async function PaginaDeTitulos({
  direcao,
  searchParams,
}: {
  direcao: "in" | "out";
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  const params = await searchParams;
  const moedaDaOrg = await moedaDaOrganizacao(await createClient(), org.orgId);
  return (
    <TitulosDoFinanceiro
      direcao={direcao}
      podeLancar={ROLE_RANK[org.role] >= ROLE_RANK.agent}
      moedaDaOrg={moedaDaOrg}
      situacaoInicial={situacaoDaUrl(params.situacao)}
      vinculoInicial={filtroDaUrlDoFaturamento(params).vinculo}
    />
  );
}
