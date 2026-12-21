/**
 * GRAVAR A DISPONIBILIDADE DE UMA PESSOA (chave de plantão, capacidade e a
 * jornada semanal que a Agenda usa para os horários livres) — a escrita de
 * `PATCH /api/v1/attendants/availability/[user_id]`, aqui para a rota e o Vix
 * (`agenda_horarios_definir`) gravarem do MESMO jeito.
 *
 * Quem pode (a própria pessoa, ou manager+ para outra) é decidido por quem
 * chama, com o papel da SESSÃO; a RLS de `attendant_availability` (own OR
 * manager) é o backstop, por isso o cliente é o de sessão. A organização vem de
 * fonte confiável, nunca do corpo. Upsert por unique(organization_id, user_id).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { audit } from "@/lib/audit";
import type { AvailabilityPatch } from "@/lib/schemas/routing";

export const COLUNAS_DA_DISPONIBILIDADE =
  "user_id, is_available, capacity, capacity_unlimited, online_any_time, schedule, updated_at";

export type ResultadoDaDisponibilidade =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; code: "not_found" | "internal_error"; status: 404 | 500; message: string };

export async function gravarDisponibilidade(
  supabase: SupabaseClient,
  quem: { organizationId: string; autorId: string; alvoId: string; requestId: string; t?: (texto: string) => string },
  input: AvailabilityPatch,
): Promise<ResultadoDaDisponibilidade> {
  const t = quem.t ?? ((texto: string) => texto);
  const isSelf = quem.alvoId === quem.autorId;

  // Manager alterando outro: alvo tem que ser membro da org (evita linha órfã;
  // a RLS permite manager inserir qualquer user_id da própria org).
  if (!isSelf) {
    const { data: member, error: memberErr } = await supabase
      .from("user_organizations")
      .select("user_id")
      .eq("organization_id", quem.organizationId)
      .eq("user_id", quem.alvoId)
      .is("revoked_at", null)
      .maybeSingle();
    if (memberErr) return { ok: false, code: "internal_error", status: 500, message: memberErr.message };
    if (!member) return { ok: false, code: "not_found", status: 404, message: t("Atendente não encontrado na organização.") };
  }

  const patch: Record<string, unknown> = {
    organization_id: quem.organizationId,
    user_id: quem.alvoId,
    updated_at: new Date().toISOString(),
  };
  if (input.is_available !== undefined) patch.is_available = input.is_available;
  if (input.capacity !== undefined) patch.capacity = input.capacity;
  if (input.capacity_unlimited !== undefined) patch.capacity_unlimited = input.capacity_unlimited;
  if (input.online_any_time !== undefined) patch.online_any_time = input.online_any_time;
  if (input.schedule !== undefined) patch.schedule = input.schedule;
  // `last_heartbeat_at` NÃO é escrito: ver o comentário na rota.

  const { data: row, error } = await supabase
    .from("attendant_availability")
    .upsert(patch, { onConflict: "organization_id,user_id" })
    .select(COLUNAS_DA_DISPONIBILIDADE)
    .single();
  if (error) return { ok: false, code: "internal_error", status: 500, message: error.message };

  void audit({
    action: "attendant.availability_changed",
    actorUserId: quem.autorId,
    organizationId: quem.organizationId,
    resourceType: "attendant_availability",
    resourceId: quem.alvoId,
    requestId: quem.requestId,
    metadata: {
      target_user_id: quem.alvoId,
      changed_by_self: isSelf,
      fields_changed: Object.keys(input),
      is_available: input.is_available ?? null,
    },
  });
  return { ok: true, data: row as Record<string, unknown> };
}
