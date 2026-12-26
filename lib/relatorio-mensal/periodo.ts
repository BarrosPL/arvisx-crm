/**
 * O CALENDÁRIO do relatório mensal, puro (sem banco; `agora` injetado).
 *
 * O relatório do mês M sai no 1º DIA ÚTIL de M+1 (segunda a sexta, fora dos
 * feriados nacionais), a partir das 8h na parede da organização. Se a
 * instalação estava parada nessa hora, sai na primeira rodada em que ela
 * estiver de pé, ainda dentro de M+1. Mês que já tem linha não é refeito pelo
 * cron.
 */
import { isHolidayBR } from "@/lib/lgpd/holidays-br";
import { diaNoFuso, horaNoFuso } from "@/lib/operacao/regras";
import { janelaDoRelatorio, type JanelaDoRelatorio } from "@/lib/relatorios/janela";

export const HORA_DO_ENVIO = 8;

const dois = (n: number) => String(n).padStart(2, "0");

/** `AAAA-MM` do mês anterior ao de `dia` (`AAAA-MM-DD`). */
export function mesAnterior(mes: string): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  return m === 1 ? `${a - 1}-12` : `${a}-${dois(m - 1)}`;
}

/** Último dia (`AAAA-MM-DD`) do mês `AAAA-MM`. */
export function ultimoDiaDoMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${mes}-${dois(dias)}`;
}

/** A janela `[from, to)` do mês inteiro no fuso da organização. */
export function janelaDoMes(mes: string, fuso: string): JanelaDoRelatorio {
  return janelaDoRelatorio(`${mes}-01`, ultimoDiaDoMes(mes), fuso);
}

/** 1º dia útil (`AAAA-MM-DD`) do mês `AAAA-MM`: segunda a sexta, fora de feriado nacional. */
export function primeiroDiaUtil(mes: string): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  for (let d = 1; d <= 10; d++) {
    const meioDia = new Date(Date.UTC(a, m - 1, d, 12));
    const dow = meioDia.getUTCDay();
    if (dow === 0 || dow === 6 || isHolidayBR(meioDia)) continue;
    return `${mes}-${dois(d)}`;
  }
  return `${mes}-01`;
}

/**
 * Qual mês o cron deve gerar agora para esta organização — ou `null`.
 * `existe` diz se o relatório daquele mês já tem linha.
 */
export function mesParaGerar(p: { agora: Date; fuso: string; existe: (mes: string) => boolean }): string | null {
  const hoje = diaNoFuso(p.agora, p.fuso);
  const mesAtual = hoje.slice(0, 7);
  const alvo = mesAnterior(mesAtual);
  if (p.existe(alvo)) return null;
  const dia = primeiroDiaUtil(mesAtual);
  if (hoje < dia) return null;
  if (hoje === dia && horaNoFuso(p.agora, p.fuso) < HORA_DO_ENVIO) return null;
  return alvo;
}

/** O mês fechado mais recente (`AAAA-MM`) na parede da organização — o do botão "Gerar agora". */
export function ultimoMesFechado(agora: Date, fuso: string): string {
  return mesAnterior(diaNoFuso(agora, fuso).slice(0, 7));
}
