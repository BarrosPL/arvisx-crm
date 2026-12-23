/**
 * Quem vê as telas dos Modelos prontos: a partir de `manager` (plano §5.1).
 * Instalar e desfazer pedem `admin`, e quem decide é a rota — a tela só
 * esconde o botão.
 */
import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";

export async function guardaDosModelos() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  if (!(user.is_platform_admin && !user.support) && ROLE_RANK[activeOrg.role] < ROLE_RANK.manager) redirect("/403");
  return { user, activeOrg };
}
