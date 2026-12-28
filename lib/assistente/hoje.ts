/**
 * "Que dia é hoje" para o Vix, no fuso da EMPRESA.
 *
 * Sem isto o Vix não sabia a data: pedido como "cria uma tarefa para amanhã às
 * 9h" virava pergunta ("qual é a data de amanhã?"), ensaio acao-04 em
 * 27/12/2026. Vai na parte VARIÁVEL do prompt (muda a cada minuto), para não
 * quebrar o cache da parte fixa.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { tagDeIdioma } from "@/lib/i18n/datas";
import { IDIOMA_PADRAO, type Idioma } from "@/lib/i18n/idiomas";

const FUSO_PADRAO = "America/Sao_Paulo";

/** O fuso da empresa (`organizations.timezone`). Falha vira rejeição: quem chama decide (a rota cai no padrão). */
export async function lerFusoDaEmpresa(db: SupabaseClient, orgId: string): Promise<string | null> {
  const { data, error } = await db.from("organizations").select("timezone").eq("id", orgId).maybeSingle();
  if (error) throw new Error("falha_ao_ler_o_fuso");
  return (data as { timezone?: string | null } | null)?.timezone ?? null;
}

/** Fuso aceito pelo Intl; inválido ou vazio vale o padrão. */
function fusoValido(fuso: string | null | undefined): string {
  if (!fuso) return FUSO_PADRAO;
  try {
    // Só valida o fuso: o idioma aqui não muda nada.
    new Intl.DateTimeFormat(undefined, { timeZone: fuso });
    return fuso;
  } catch {
    return FUSO_PADRAO;
  }
}

/**
 * Ex.: "sábado, 27/12/2026, 10:00 (fuso America/Sao_Paulo); amanhã é domingo, 28/12/2026".
 * A data sai no idioma de quem conversa com o Vix (`tagDeIdioma`), como o resto da interface.
 */
export function descreverHoje(agora: Date, fuso: string | null | undefined, idioma: Idioma = IDIOMA_PADRAO): string {
  const timeZone = fusoValido(fuso);
  const tag = tagDeIdioma(idioma);
  const dia = (d: Date) =>
    new Intl.DateTimeFormat(tag, { timeZone, weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
  const hora = new Intl.DateTimeFormat(tag, { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(agora);
  const amanha = new Date(agora.getTime() + 24 * 60 * 60 * 1000);
  return `${dia(agora)}, ${hora} (fuso ${timeZone}); amanhã é ${dia(amanha)}`;
}
