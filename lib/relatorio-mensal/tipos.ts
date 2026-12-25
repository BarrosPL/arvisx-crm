/**
 * O formato de `relatorios_mensais.conteudo` (migration 9854). SÓ números
 * agregados: nada de nome, telefone ou texto de cliente (a anonimização da
 * LGPD não alcança um jsonb guardado). `null` em qualquer número = SEM DADO
 * (não medido), nunca zero.
 */
export const VERSAO_DO_RELATORIO_MENSAL = 1;

export interface NumerosDoMes {
  contatos_novos: number | null;
  conversas_com_cliente: number | null;
  conversas_atendidas_pela_ia: number | null;
  contatos_atendidos_pela_ia: number | null;
  mensagens_da_ia: number | null;
  /** `null` = a empresa não tem horário da equipe definido (Equipe › horário da fila). */
  conversas_da_ia_fora_do_horario: number | null;
  primeira_resposta_mediana_segundos: number | null;
  primeira_resposta_ia_mediana_segundos: number | null;
  conversas_respondidas: number | null;
  conversas_respondidas_primeiro_pela_ia: number | null;
  agendamentos: number | null;
  agendamentos_pela_ia: number | null;
  agendamentos_cancelados: number | null;
  /** Do painel de vendas (`lib/relatorios/ler-vendas-do-periodo.ts`), só na moeda da organização. */
  vendas: number | null;
  vendido_centavos: number | null;
  negocios_ganhos: number | null;
}

export interface RelatorioDoMes {
  versao: number;
  /** `AAAA-MM`. */
  mes: string;
  fuso: string;
  moeda: string;
  atual: NumerosDoMes;
  anterior: NumerosDoMes;
}

export const CHAVES_DOS_NUMEROS: ReadonlyArray<keyof NumerosDoMes> = [
  "contatos_novos",
  "conversas_com_cliente",
  "conversas_atendidas_pela_ia",
  "contatos_atendidos_pela_ia",
  "mensagens_da_ia",
  "conversas_da_ia_fora_do_horario",
  "primeira_resposta_mediana_segundos",
  "primeira_resposta_ia_mediana_segundos",
  "conversas_respondidas",
  "conversas_respondidas_primeiro_pela_ia",
  "agendamentos",
  "agendamentos_pela_ia",
  "agendamentos_cancelados",
  "vendas",
  "vendido_centavos",
  "negocios_ganhos",
];

/** Normaliza o que veio do banco: número finito fica, o resto vira `null` (sem dado). */
export function numerosDe(bruto: unknown): NumerosDoMes {
  const o = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  const saida = {} as Record<keyof NumerosDoMes, number | null>;
  for (const k of CHAVES_DOS_NUMEROS) {
    const v = o[k];
    const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
    saida[k] = Number.isFinite(n) ? n : null;
  }
  return saida;
}

/** Lê `conteudo` de uma linha salva; formato desconhecido → `null` (a tela diz "sem dado"). */
export function lerRelatorioDoMes(bruto: unknown): RelatorioDoMes | null {
  if (!bruto || typeof bruto !== "object") return null;
  const o = bruto as Record<string, unknown>;
  if (typeof o.mes !== "string" || typeof o.moeda !== "string") return null;
  return {
    versao: typeof o.versao === "number" ? o.versao : VERSAO_DO_RELATORIO_MENSAL,
    mes: o.mes,
    fuso: typeof o.fuso === "string" ? o.fuso : "UTC",
    moeda: o.moeda,
    atual: numerosDe(o.atual),
    anterior: numerosDe(o.anterior),
  };
}
