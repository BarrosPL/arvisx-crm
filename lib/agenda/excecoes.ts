/**
 * FECHAR OU ABRIR UM DIA DA AGENDA — a escrita de `POST /api/v1/agenda/excecoes`,
 * aqui para a rota e o Vix (`agenda_dia_fechar`) gravarem do MESMO jeito.
 *
 * Autorização é da RLS (`calendar_availability_exceptions_write`: dono da agenda
 * ou manager+), por isso o cliente recebido é o da SESSÃO. A organização e o
 * autor vêm de quem chama, resolvidos da sessão; `user_id` ausente é o próprio.
 * O porquê de cada regra está no cabeçalho da rota.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { audit } from "@/lib/audit";

export const COLUNAS_DA_EXCECAO = "id, user_id, exception_date, is_unavailable, start_minute, end_minute, reason";

export const criarExcecaoSchema = z
  .object({
    exception_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use uma data em AAAA-MM-DD"),
    /** Ausente = a própria pessoa. Manager+ pode informar outra (a RLS decide). */
    user_id: z.string().uuid().optional(),
    is_unavailable: z.boolean().default(true),
    start_minute: z.number().int().min(0).max(1440).default(0),
    end_minute: z.number().int().min(0).max(1440).default(1440),
    reason: z.string().trim().max(200).optional(),
  })
  .refine((v) => v.end_minute > v.start_minute, {
    message: "O fim precisa ser depois do começo.",
    path: ["end_minute"],
  });

export type ExcecaoCriada = {
  id: string;
  user_id: string;
  exception_date: string;
  is_unavailable: boolean;
  start_minute: number;
  end_minute: number;
  reason: string | null;
};

export type ResultadoDaExcecao =
  | { ok: true; data: ExcecaoCriada }
  | { ok: false; code: "conflict" | "forbidden" | "internal_error"; status: 403 | 409 | 500; message: string };

export async function criarExcecaoDaAgenda(
  supabase: SupabaseClient,
  quem: { organizationId: string; userId: string; requestId: string; t?: (texto: string) => string },
  entrada: z.infer<typeof criarExcecaoSchema>,
): Promise<ResultadoDaExcecao> {
  const t = quem.t ?? ((texto: string) => texto);
  const dono = entrada.user_id ?? quem.userId;
  const { data, error } = await supabase
    .from("calendar_availability_exceptions")
    .insert({
      organization_id: quem.organizationId,
      user_id: dono,
      exception_date: entrada.exception_date,
      is_unavailable: entrada.is_unavailable,
      start_minute: entrada.start_minute,
      end_minute: entrada.end_minute,
      reason: entrada.reason ?? null,
    })
    .select(COLUNAS_DA_EXCECAO)
    .single();

  if (error) {
    // 23505 é a UNIQUE (mesma pessoa, mesmo dia, mesma faixa): recusa esperada,
    // não erro de sistema. 42501 é a RLS dizendo que esta pessoa não escreve na
    // agenda daquela outra.
    if (error.code === "23505") {
      return { ok: false, code: "conflict", status: 409, message: t("Já existe um bloqueio para este dia e horário.") };
    }
    if (error.code === "42501") {
      return { ok: false, code: "forbidden", status: 403, message: t("Você só pode alterar a sua própria agenda.") };
    }
    return { ok: false, code: "internal_error", status: 500, message: error.message };
  }

  const linha = data as ExcecaoCriada;
  void audit({
    action: entrada.is_unavailable ? "agenda.dia_bloqueado" : "agenda.dia_aberto",
    actorUserId: quem.userId,
    organizationId: quem.organizationId,
    resourceType: "calendar_availability_exception",
    resourceId: linha.id,
    requestId: quem.requestId,
    metadata: {
      exception_date: entrada.exception_date,
      dono,
      dia_inteiro: entrada.start_minute === 0 && entrada.end_minute === 1440,
    },
  });
  return { ok: true, data: linha };
}
