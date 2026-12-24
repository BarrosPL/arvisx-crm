import { estaAtrasada, estaEncerrada, resumoDasTarefas, type SituacaoDaTarefa, type Tarefa } from "@/lib/tarefas/tipos";
import type { Lead } from "@/lib/types/leads";

/** A linha de `crm_tasks` como o quadro a lê — só as colunas que esta regra usa. */
export interface LinhaDaTarefaNoQuadro {
  lead_id: string | null;
  /** Opcional: o quadro lê o título para o "próximo passo" do cartão. */
  title?: string | null;
  due_date: string | null;
  status: SituacaoDaTarefa;
}

/**
 * Anexa a cada negócio do quadro o resumo das tarefas presas a ele — o selo do
 * card ("3 tarefas · 1 atrasada").
 *
 * PURA de propósito, como `anexarDadosDoContato`: a rota do quadro faz UMA
 * leitura de `crm_tasks` para o quadro inteiro e entrega as linhas aqui. A
 * regra fica testável sem banco, já que um `route.ts` do Next só pode exportar
 * os métodos HTTP.
 *
 * A contagem é a de `resumoDasTarefas`, a MESMA régua da lista do dossiê: o
 * selo nunca pode dizer "1 atrasada" sobre um negócio cuja lista não mostra
 * nenhuma. Por isso as linhas encerradas podem vir junto sem estragar nada —
 * quem decide o que conta é a régua, não o filtro de quem consultou.
 *
 * Nenhuma tarefa em aberto não vira campo: o card não mostra selo de zero, e o
 * payload do quadro não engorda com `{ abertas: 0 }` em todo negócio. Negócio
 * sem tarefa passa intacto.
 */
export function anexarTarefasAosNegocios(
  leads: Lead[],
  linhas: readonly LinhaDaTarefaNoQuadro[],
  agora: Date = new Date(),
): Lead[] {
  const porNegocio = new Map<string, LinhaDaTarefaNoQuadro[]>();
  for (const linha of linhas) {
    if (!linha.lead_id) continue;
    const doNegocio = porNegocio.get(linha.lead_id);
    if (doNegocio) doNegocio.push(linha);
    else porNegocio.set(linha.lead_id, [linha]);
  }
  if (porNegocio.size === 0) return leads;

  return leads.map((lead) => {
    const tarefas = porNegocio.get(lead.id);
    if (!tarefas) return lead;
    const resumo = resumoDasTarefas(tarefas, agora);
    if (resumo.abertas === 0) return lead;
    const proxima = proximaTarefa(tarefas, agora);
    return { ...lead, tarefas: proxima ? { ...resumo, proxima } : resumo };
  });
}

/** A tarefa em aberto de prazo mais próximo (sem prazo por último), com título. */
function proximaTarefa(
  tarefas: readonly LinhaDaTarefaNoQuadro[],
  agora: Date,
): { titulo: string; due_date: string | null; atrasada: boolean } | null {
  const abertas = tarefas.filter((x) => !estaEncerrada(x) && x.title);
  if (abertas.length === 0) return null;
  const ordenadas = [...abertas].sort((a, b) => {
    if (a.due_date === b.due_date) return 0;
    if (!a.due_date) return 1;
    if (!b.due_date) return -1;
    return a.due_date < b.due_date ? -1 : 1;
  });
  const t = ordenadas[0];
  if (!t) return null;
  return { titulo: t.title as string, due_date: t.due_date, atrasada: estaAtrasada(t, agora) };
}
