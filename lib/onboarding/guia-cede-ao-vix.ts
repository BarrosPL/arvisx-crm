/**
 * O GUIA DE MONTAGEM CEDE O LUGAR AO VIX.
 *
 * Eram dois roteiros ao mesmo tempo ("Implantação" do Vix e "Guia de montagem"),
 * e o painel do Vix cobria o guia na mesma borda da tela. Quando o Vix está ligado
 * para a empresa ele é o único condutor: o guia flutuante e os blocos dentro das
 * telas não aparecem. Nenhum estado é alterado (o onboarding continua o que era);
 * é só uma decisão de exibição, e ela volta sozinha se o Vix for desligado.
 *
 * Falha para o caminho antigo: se o estado do Vix não puder ser lido, o guia
 * continua aparecendo, e a pessoa nunca fica sem condutor nenhum.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { estadoDoVix } from "@/lib/assistente/disponibilidade";
import { logger } from "@/lib/logger";

export async function guiaCedeAoVix(admin: SupabaseClient, organizationId: string): Promise<boolean> {
  try {
    return (await estadoDoVix(admin, organizationId)).ligado === true;
  } catch (erro) {
    logger.warn("onboarding: estado do Vix ilegível — o guia continua aparecendo", {
      organization_id: organizationId,
      erro: erro instanceof Error ? erro.message : String(erro),
    });
    return false;
  }
}
