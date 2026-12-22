import type { Metadata } from "next";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { modulosLigados } from "@/lib/instalacao/modulos";
import { capacidadesDaOrganizacao } from "@/lib/organizacao/capacidades";
import { createAdminClient } from "@/lib/supabase/admin";
import { HubDaIa } from "./_components/HubDaIa";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Inteligência artificial" };

/**
 * Hub da área de IA.
 *
 * Substitui as abas que só apareciam para quem JÁ estava dentro de `/app/ai/*`:
 * Conhecimento, Credenciais, Uso, Casos e Alertas eram invisíveis de qualquer
 * outro lugar do sistema. Aqui as telas aparecem juntas, na jornada de quem
 * opera um agente — montar, ensinar, acompanhar.
 *
 * Desenho da 2ª passada do visual (protótipo `#/ia`): `HubDaIa`, variante local
 * do `NavHub` com a MESMA visibilidade do registro. Passa `locale`: sem isso o
 * hub inteiro ficava em português mesmo com idioma=es.
 */
export default async function AiHubPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  const idioma = user.idioma;

  return (
    <HubDaIa
      isPlatformAdmin={user.is_platform_admin && !user.support}
      role={activeOrg?.role ?? null}
      interfaceSettings={activeOrg?.interface_settings}
      modulosLigados={await modulosLigados(createAdminClient(), activeOrg?.orgId)}
      capacidadesLigadas={
        activeOrg ? await capacidadesDaOrganizacao(createAdminClient(), activeOrg.orgId) : []
      }
      locale={idioma}
    />
  );
}
