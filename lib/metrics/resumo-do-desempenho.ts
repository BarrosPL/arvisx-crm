/**
 * A FILEIRA DE 4 CARTÕES do Desempenho (protótipo
 * `docs/arvisx/prototipo/ads-desempenho`): Ganhos, Perdidos, Ganhos x perdidos
 * e Conversas.
 *
 * É a SOMA da tabela "Performance por atendente" que a tela já recebeu — as
 * linhas por atendente mais a linha "Sem atendente" —, sem leitura nova. Por
 * isso o cartão e a tabela nunca discordam: são a mesma conta.
 *
 * `won_with_agent` é subset de `won` (#4918) e pode faltar num servidor ainda
 * sem a migration 9671: falta conta como zero, como a tabela já trata.
 */
import type { AttendantMetric } from "@/hooks/metrics/useAttendantMetrics";

export interface ResumoDoDesempenho {
  ganhos: number;
  perdidos: number;
  /** Dos ganhos dos atendentes, quantos tiveram o agente de IA na conversa. */
  comAgente: number;
  ganhosSemAtendente: number;
  perdidosSemAtendente: number;
  /** Ganhos ÷ (ganhos + perdidos), 0..1; `null` sem negócio fechado. */
  taxaDeGanho: number | null;
  conversas: number;
  /** Nenhuma linha na tabela: a tela some com a fileira. */
  vazio: boolean;
}

type LinhaDoAtendente = Pick<
  AttendantMetric,
  "won" | "lost" | "won_with_agent" | "conversations_handled"
>;

export function resumoDoDesempenho(
  atendentes: readonly LinhaDoAtendente[],
  semDono: { won: number; lost: number },
): ResumoDoDesempenho {
  const soma = (pegar: (a: LinhaDoAtendente) => number | undefined) =>
    atendentes.reduce((total, a) => total + (pegar(a) ?? 0), 0);
  const ganhos = soma((a) => a.won) + semDono.won;
  const perdidos = soma((a) => a.lost) + semDono.lost;
  const fechados = ganhos + perdidos;
  return {
    ganhos,
    perdidos,
    comAgente: soma((a) => a.won_with_agent),
    ganhosSemAtendente: semDono.won,
    perdidosSemAtendente: semDono.lost,
    taxaDeGanho: fechados > 0 ? ganhos / fechados : null,
    conversas: soma((a) => a.conversations_handled),
    vazio: atendentes.length === 0 && semDono.won + semDono.lost === 0,
  };
}
