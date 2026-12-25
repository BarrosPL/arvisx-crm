import { addDays, format, startOfDay, startOfMonth, startOfWeek, subDays } from "date-fns";

import type { VisaoDaAgenda } from "@/components/agenda/tipos";

/**
 * O PERÍODO QUE A GRADE DESENHA — e, por ser a mesma função, o que ela BUSCA.
 *
 * ═══ O defeito ══════════════════════════════════════════════════════════════
 *
 * A visão Mês desenha SEIS semanas a partir do domingo que abre o mês — os
 * últimos dias do mês anterior na primeira linha, os primeiros do seguinte nas
 * últimas. A busca de `_client.tsx`, porém, pedia só `[dia 1, dia 1 do mês
 * seguinte)`. Os dias do mês vizinho eram DESENHADOS e nunca BUSCADOS: a célula
 * de 30/09 na grade de outubro aparecia vazia com um compromisso marcado nela.
 *
 * Achado pelo CI em 2026-09-24: `agenda-ocupacao-do-google-na-grade` marca na
 * quarta da semana seguinte (30/09) e abre a visão Mês com a âncora em 01/10.
 * Na véspera a âncora era 30/09, o mês era setembro, e o dia estava na busca.
 *
 * Desenho e busca moravam em dois arquivos com duas contas; agora os dois leem
 * daqui, e divergir de novo exige mudar esta função.
 */

/** Seis linhas sempre, mesmo quando o mês cabe em cinco — ver `VisaoDeMes`. */
export const SEMANAS_NA_VISAO_DE_MES = 6;

/** O domingo da primeira linha da visão Mês. */
export function primeiroDiaDaVisaoDeMes(ancora: Date): Date {
  return startOfWeek(startOfMonth(ancora), { weekStartsOn: 0 });
}

/** `[de, ate)` em hora local do navegador — o fim é exclusivo. */
export function recorteDaGrade(visao: VisaoDaAgenda, ancora: Date): { de: Date; ate: Date } {
  if (visao === "mes") {
    const de = primeiroDiaDaVisaoDeMes(ancora);
    return { de, ate: addDays(de, SEMANAS_NA_VISAO_DE_MES * 7) };
  }
  const de = visao === "semana" ? startOfWeek(ancora, { weekStartsOn: 0 }) : startOfDay(ancora);
  return { de, ate: addDays(de, visao === "semana" ? 7 : 1) };
}

/**
 * O primeiro e o último dia que a grade desenha, em `YYYY-MM-DD`.
 *
 * É leitura LOCAL, como a chave das colunas da grade: a âncora já é o dia da
 * organização posto ao meio-dia local (`ancoraLocalDoDia`). Passar esse recorte
 * por outro fuso desloca o dia para quem abre a Agenda de fora dele.
 */
export function diasDoRecorte(visao: VisaoDaAgenda, ancora: Date): { de: string; ate: string } {
  const { de, ate } = recorteDaGrade(visao, ancora);
  return { de: format(de, "yyyy-MM-dd"), ate: format(subDays(ate, 1), "yyyy-MM-dd") };
}

/**
 * Quantos dias para a frente a página do Histórico busca ("Próximos" e "Aguardando").
 *
 * ⚠️ O TETO É DA ROTA, não gosto: `GET /api/v1/agenda/agendamentos` recusa com
 * 422 `agenda_listagem_janela_invalida` qualquer período acima de
 * `MAXIMO_DE_DIAS` (62, em `lib/agenda/consulta.ts`). A primeira versão usava
 * 120: a rota recusava, o `useAgendamentos` ficava sem dado e a lista congelava
 * na semente do servidor — cancelar e remarcar gravavam no banco e a tela nunca
 * repintava (CI de 25/12/2026, `agenda-remarcar-e-cancelar`).
 *
 * A conta: o começo recua até 6 dias (o domingo desta semana) e uma virada de
 * horário de verão pode somar 1 hora. 6 + 55 = 61 dias + 1 h, abaixo de 62. O
 * teste de unidade trava a soma contra `MAXIMO_DE_DIAS`.
 */
export const DIAS_DO_HISTORICO_DEPOIS = 55;

/**
 * O PERÍODO QUE A PÁGINA DO HISTÓRICO BUSCA — `[de, ate)` em hora local.
 *
 * A página própria do Histórico (protótipo #/agenda/historico) não desenha
 * grade e não tem navegação de semana. Ela usava `recorteDaGrade("semana", hoje)`
 * e por isso só listava a semana corrente: o compromisso da semana seguinte
 * nunca chegava a "Próximos", e Remarcar/Cancelar pela lista não alcançava nada
 * depois de sábado. Achado pelo e2e `agenda-remarcar-e-cancelar` (25/12/2026).
 *
 * O começo continua o domingo desta semana, como antes: a rota ordena por
 * início crescente com teto de 200 linhas (`GET /api/v1/agenda/agendamentos`),
 * e recuar o começo faria os passados empurrarem os próximos para fora do teto.
 * Estender só o fim faz o teto, se um dia chegar, cortar o mais distante.
 */
export function recorteDoHistorico(hoje: Date): { de: Date; ate: Date } {
  const de = startOfWeek(hoje, { weekStartsOn: 0 });
  return { de, ate: addDays(startOfDay(hoje), DIAS_DO_HISTORICO_DEPOIS) };
}
