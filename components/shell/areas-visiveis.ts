"use client";

import { useAuth } from "@/hooks/auth/AuthProvider";
import { NAV_CATALOG } from "@/lib/navigation/catalogo";
import { destinosDaInterface } from "@/lib/navigation/interface";

const DO_CATALOGO = new Set(NAV_CATALOG.map((d) => d.href));

/** Os destinos do catálogo que quem está vendo alcança (mesma régua do menu). */
export function useDestinosVisiveis(): { visiveis: Set<string>; doCatalogo: ReadonlySet<string> } {
  const { user, activeOrg } = useAuth();
  const visiveis = new Set(
    destinosDaInterface(
      activeOrg?.interface_settings,
      user.is_platform_admin && !user.support,
      activeOrg?.role ?? null,
      activeOrg?.modulos_ligados ?? [],
      activeOrg?.capacidades_ligadas ?? [],
    ).map((d) => d.href),
  );
  return { visiveis, doCatalogo: DO_CATALOGO };
}
