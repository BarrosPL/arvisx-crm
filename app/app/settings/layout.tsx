import type { ReactNode } from "react";

import { MolduraDasConfiguracoes } from "@/components/settings/MolduraDasConfiguracoes";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { modulosLigados } from "@/lib/instalacao/modulos";
import { capacidadesDaOrganizacao } from "@/lib/organizacao/capacidades";
import { createAdminClient } from "@/lib/supabase/admin";
import { atualizacaoPelaTelaLigada } from "@/lib/system/atualizacao-pela-tela";

/**
 * Moldura comum de Configurações (desenho "Órbita"): o menu das seções à
 * esquerda das subtelas. As permissões são as mesmas do índice
 * (`app/app/settings/page.tsx`), calculadas aqui uma vez por navegação.
 */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  const admin = createAdminClient();
  const ligados = await modulosLigados(admin, activeOrg?.orgId);
  const agencia = Boolean(
    ligados.includes("agencias") &&
      activeOrg &&
      !user.support &&
      (user.agency_org_ids ?? []).includes(activeOrg.orgId),
  );
  const capacidades = activeOrg ? await capacidadesDaOrganizacao(admin, activeOrg.orgId) : [];
  return (
    <MolduraDasConfiguracoes
      isPlatformAdmin={user.is_platform_admin && !user.support}
      role={activeOrg?.role ?? null}
      interfaceSettings={activeOrg?.interface_settings}
      modulosLigados={ligados}
      capacidadesLigadas={capacidades}
      nomeDaEmpresa={activeOrg?.name ?? null}
      agencia={agencia}
      atualizacao={Boolean(user.is_platform_admin && !user.support && atualizacaoPelaTelaLigada())}
    >
      {children}
    </MolduraDasConfiguracoes>
  );
}
