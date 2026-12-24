/**
 * Os dias da semana em que a empresa atende, para a grade da Agenda.
 *
 * O protótipo aprovado mostra a semana só com os dias de trabalho (seg–sex). O
 * app não tem "horário de funcionamento" da organização: quem diz quando se
 * atende é a jornada de cada pessoa (`attendant_availability.schedule`, janelas
 * com `dow`). A união dessas janelas é o "quando a empresa atende".
 *
 * Sem nenhuma janela em ninguém (o default da coluna é `{}`), seg–sex, como o
 * protótipo. A grade ainda mostra hoje e todo dia com compromisso fora da lista:
 * nada some (`GradeDaAgenda`, prop `diasDeAtendimento`).
 */
import { availabilityScheduleSchema } from "@/lib/schemas/routing";

export const DIAS_UTEIS: readonly number[] = [1, 2, 3, 4, 5];

export function diasDeAtendimentoDasJornadas(schedules: unknown[]): number[] {
  const dias = new Set<number>();
  for (const bruto of schedules) {
    const lido = availabilityScheduleSchema.safeParse(bruto ?? {});
    if (!lido.success) continue;
    for (const janela of lido.data.windows) dias.add(janela.dow);
  }
  if (dias.size === 0) return [...DIAS_UTEIS];
  return [...dias].sort((a, b) => a - b);
}
