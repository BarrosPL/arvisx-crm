/**
 * OS PRAZOS DA AGENDA (confirmação, proteção de quem não respondeu, validade do
 * pedido pendente) — a escrita de `PATCH /api/v1/agenda/configuracao`, aqui para
 * a rota e o Vix (`agenda_prazos_alterar`) gravarem do MESMO jeito: a função do
 * banco `fn_agenda_settings`, chamada com o cliente da SESSÃO (ela confere o
 * papel por dentro: 42501 vira "sem permissão"), e a auditoria.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";

import { audit } from "@/lib/audit";
import type { agendaSettingsWriteSchema } from "@/lib/schemas/settings";

export type ResultadoDosPrazos =
  | { ok: true; data: unknown }
  | { ok: false; code: "forbidden" | "internal_error"; status: 403 | 500; message: string };

export async function gravarPrazosDaAgenda(
  supabase: SupabaseClient,
  quem: { organizationId: string; userId: string; requestId: string },
  prazos: z.infer<typeof agendaSettingsWriteSchema>,
): Promise<ResultadoDosPrazos> {
  const { data, error } = await supabase.rpc("fn_agenda_settings", { p_org: quem.organizationId, p_config: prazos });
  if (error) {
    return error.code === "42501"
      ? { ok: false, code: "forbidden", status: 403, message: "Não foi possível alterar os prazos desta organização." }
      : { ok: false, code: "internal_error", status: 500, message: "Não foi possível alterar os prazos desta organização." };
  }
  void audit({
    action: "agenda.settings_updated",
    organizationId: quem.organizationId,
    actorUserId: quem.userId,
    requestId: quem.requestId,
    resourceType: "organization",
    resourceId: quem.organizationId,
    metadata: prazos,
  });
  return { ok: true, data };
}
