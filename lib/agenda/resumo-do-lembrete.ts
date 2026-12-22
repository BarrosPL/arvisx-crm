/**
 * O RESUMO DOS LEMBRETES DE UM TIPO — leitura, para a tela dizer em uma linha o
 * que já está configurado (cartão "Lembretes" em Tipos, frase do "Marcar
 * horário"). Quem edita continua sendo o formulário do tipo.
 *
 * Só lê as colunas que existem: `reminder_enabled`, `reminder_minutes_before`
 * (o degrau principal) e `reminder_extra_offsets_minutes` (os demais).
 */
import { deMinutos } from "./lembretes";

export function degrausDoLembrete(tipo: {
  reminder_enabled?: boolean | null;
  reminder_minutes_before?: number | null;
  reminder_extra_offsets_minutes?: number[] | null;
}): number[] {
  if (!tipo.reminder_enabled) return [];
  const todos = [tipo.reminder_minutes_before, ...(tipo.reminder_extra_offsets_minutes ?? [])].filter(
    (m): m is number => typeof m === "number" && m > 0,
  );
  return [...new Set(todos)].sort((a, b) => b - a);
}

/** "1 dia", "3 horas", "30 min" — a antecedência como gente fala. */
export function antecedenciaLegivel(minutos: number, t: (s: string) => string): string {
  const { quantidade, unidade } = deMinutos(minutos);
  if (unidade === "dias") return `${quantidade} ${quantidade === 1 ? t("dia") : t("dias")}`;
  if (unidade === "horas") return `${quantidade} ${quantidade === 1 ? t("hora") : t("horas")}`;
  return `${quantidade} min`;
}

/** "1 dia, 3 horas e 30 min" — a lista de degraus, do mais cedo ao mais perto. */
export function listaDeAntecedencias(degraus: number[], t: (s: string) => string): string {
  const partes = degraus.map((m) => antecedenciaLegivel(m, t));
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} ${t("e")} ${partes[partes.length - 1]}`;
}
