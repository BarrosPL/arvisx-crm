import type { Metadata } from "next";

import { montarAgenda } from "../_montar";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Histórico da agenda" };

/**
 * HISTÓRICO DA AGENDA — página própria, como no protótipo (#/agenda/historico).
 * É a tela da Agenda em modo "historico": os mesmos compromissos e os mesmos
 * painéis de remarcar e cancelar, sem a grade.
 */
export default async function HistoricoDaAgendaPage() {
  return montarAgenda("historico");
}
