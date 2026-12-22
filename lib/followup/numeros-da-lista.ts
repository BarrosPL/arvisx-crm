import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Os números da lista de fluxos que o protótipo mostra (`#/ia/followups` e
 * `#/ia/fluxos`), calculados do banco, sem coluna nova:
 *
 * - `versao_publicada`: a posição da versão ATIVA entre as versões do fluxo,
 *   por data (`followup_flow_versions.pointer_id`). A 1ª versão publicada é v1.
 *   `null` = nunca publicado.
 * - `etapas`: os passos do roteiro (nós `collect` e `skill`) da versão ativa
 *   ou, sem ela, do rascunho. Só faz sentido nos fluxos de atendimento.
 *
 * Falha de leitura não derruba a lista: o número fica `null` e a tela mostra "—".
 */
export interface NumerosDoFluxo {
  versao_publicada: number | null;
  etapas: number | null;
}

interface Linha {
  id: string;
  active_version_id: string | null;
}

type Grafo = { nodes?: Array<{ type?: string }> } | null | undefined;

export function contarEtapas(grafo: Grafo): number | null {
  if (!grafo || !Array.isArray(grafo.nodes)) return null;
  return grafo.nodes.filter((n) => n?.type === "collect" || n?.type === "skill").length;
}

export async function numerosDaListaDeFluxos(
  supabase: SupabaseClient,
  organizationId: string,
  linhas: Linha[],
  opcoes: { etapas?: boolean } = {},
): Promise<Record<string, NumerosDoFluxo>> {
  const saida: Record<string, NumerosDoFluxo> = {};
  for (const l of linhas) saida[l.id] = { versao_publicada: null, etapas: null };
  if (linhas.length === 0) return saida;
  const ids = linhas.map((l) => l.id);

  const { data: versoes } = await supabase
    .from("followup_flow_versions")
    .select(opcoes.etapas ? "id, pointer_id, created_at, graph" : "id, pointer_id, created_at")
    .eq("organization_id", organizationId)
    .in("pointer_id", ids)
    .order("created_at", { ascending: true });
  const porFluxo = new Map<string, Array<{ id: string; graph?: Grafo }>>();
  for (const v of (versoes ?? []) as unknown as Array<{ id: string; pointer_id: string; graph?: Grafo }>) {
    const lista = porFluxo.get(v.pointer_id) ?? [];
    lista.push(v);
    porFluxo.set(v.pointer_id, lista);
  }

  let rascunhos = new Map<string, Grafo>();
  if (opcoes.etapas) {
    const { data } = await supabase
      .from("followup_flow_pointers")
      .select("id, draft_graph")
      .eq("organization_id", organizationId)
      .in("id", ids);
    rascunhos = new Map(((data ?? []) as Array<{ id: string; draft_graph: Grafo }>).map((r) => [r.id, r.draft_graph]));
  }

  for (const l of linhas) {
    const lista = porFluxo.get(l.id) ?? [];
    const posicao = l.active_version_id ? lista.findIndex((v) => v.id === l.active_version_id) : -1;
    const n = saida[l.id]!;
    n.versao_publicada = posicao >= 0 ? posicao + 1 : null;
    if (opcoes.etapas) {
      const ativa = posicao >= 0 ? lista[posicao]!.graph : undefined;
      n.etapas = contarEtapas(ativa ?? rascunhos.get(l.id));
    }
  }
  return saida;
}
