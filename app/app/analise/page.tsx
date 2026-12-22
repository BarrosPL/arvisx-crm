import type { Metadata } from "next";
import { NavHub } from "@/components/shell/NavHub";
import { hubSections } from "@/lib/navigation/registry";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { traduzir } from "@/lib/i18n/dicionario";
import { modulosLigados } from "@/lib/instalacao/modulos";
import { capacidadesDaOrganizacao } from "@/lib/organizacao/capacidades";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Análise" };

/**
 * Hub da Análise.
 *
 * Terceira vez que a mesma promessa é paga: o comentário de densidade do
 * `Sidebar.tsx` diz que grupo SEM hub que passa de quatro telas ganha um hub —
 * não mais alguns pixels de padding raspados. Atividades (PR #583) foi a quinta
 * tela do grupo e a dobra de 1280×900 estourou em 13px (`scrollHeight` 776
 * contra 763 de altura visível, com o "Audit Log" 13px abaixo da caixa da
 * `<nav>`). Nenhum valor de `Sidebar.tsx` mudou por causa disto.
 *
 * O sidebar fica com o que se pergunta toda semana (Desempenho, Meta Ads,
 * Atividades); o que se visita de propósito (Evolução da IA, Audit Log) fica
 * aqui. As duas seções são essa régua escrita por extenso — e, como nos outros
 * hubs, esta tela é INVENTÁRIO: lista as cinco, inclusive as que continuam no
 * menu.
 *
 * Passa `locale` (o padrão do `NavHub` é pt-BR): quem escolheu espanhol lê o
 * título, o subtítulo e as seções em espanhol, e não uma tela meio traduzida.
 */
export default async function AnaliseHubPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  const idioma = user.idioma;
  const isPlatformAdmin = user.is_platform_admin && !user.support;
  const modulos = await modulosLigados(createAdminClient(), activeOrg?.orgId);
  const capacidades = activeOrg ? await capacidadesDaOrganizacao(createAdminClient(), activeOrg.orgId) : [];
  // A ordem das seções do protótipo (`#/analise`): os números, o dinheiro e o
  // histórico. O registro põe Faturamento antes de Vendas, e o hub seguiria isso.
  const ORDEM = ["Os números do período", "Dinheiro", "O histórico que se consulta"];
  const secoes = hubSections("analise", isPlatformAdmin, activeOrg?.role ?? null, activeOrg?.interface_settings, modulos, capacidades)
    .slice()
    .sort((a, b) => (ORDEM.indexOf(a.section) + 1 || 99) - (ORDEM.indexOf(b.section) + 1 || 99));

  return (
    <NavHub
      group="analise"
      isPlatformAdmin={isPlatformAdmin}
      role={activeOrg?.role ?? null}
      interfaceSettings={activeOrg?.interface_settings}
      modulosLigados={modulos}
      capacidadesLigadas={capacidades}
      secoes={secoes}
      title={traduzir("Análise", idioma)}
      subtitle={traduzir("Como o negócio foi no período — e o histórico para quando alguém perguntar por quê.", idioma)}
      locale={idioma}
    />
  );
}
