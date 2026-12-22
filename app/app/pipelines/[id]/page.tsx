import { notFound, redirect } from "next/navigation";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import type { Pipeline, Stage } from "@/lib/kanban/types";
import { createClient } from "@/lib/supabase/server";
import { FunilArquivado } from "@/components/kanban/FunilArquivado";
import { PipelinePageClient } from "./_client";

export const dynamic = "force-dynamic";

export default async function PipelinePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  /** Opcional: o teste da rota monta a página sem ele. */
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");

  const { id } = await params;
  /**
   * `?visao=calendario` (link antigo, favorito) vai para a página própria
   * "Funil — calendário", com os mesmos filtros (fidelidade, 22/12/2026).
   */
  const busca = (await searchParams) ?? {};
  if (busca.visao === "calendario") {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(busca)) {
      if (k === "visao" || k === "lead" || v === undefined) continue;
      for (const item of Array.isArray(v) ? v : [v]) p.append(k, item);
    }
    const qs = p.toString();
    redirect(`/app/pipelines/${id}/calendario${qs ? `?${qs}` : ""}`);
  }
  const supabase = await createClient();
  // Mesma razão da Agenda: a RLS é piso, não escopo. Sem este filtro o funil de
  // OUTRA organização do mesmo usuário abre, e o quadro monta com as etapas de
  // um lugar e o cabeçalho de outro.
  const { data: pipeline } = await supabase
    .from("crm_pipelines")
    .select("*")
    .eq("organization_id", activeOrg.orgId)
    .eq("id", id)
    .maybeSingle();
  if (!pipeline) notFound();
  // Fidelidade (`#/funil/arquivado`): o funil arquivado abre na página de leitura.
  if (pipeline.is_archived) return <FunilArquivado pipelineId={id} nome={pipeline.name} />;
  /**
   * ─── A LEITURA LEVE (#3172, item 4 do CR) ─────────────────────────────────
   *
   * O FUNIL e as ETAPAS vivas, sem negócio nenhum. É o que a aba Lista precisa
   * para abrir: ela é a tela que existe para o funil que NÃO cabe numa leitura
   * só, e depender da leitura que não cabe seria o defeito de volta. Aqui são
   * duas consultas por chave (a linha do funil, as etapas por `position`), e
   * não a varredura de `crm_leads` que a rota do quadro faz — a mesma que leva
   * 19 s num funil migrado e estoura o `statement_timeout`.
   *
   * Ficam no SERVIDOR e descem como prop porque a página já lê o funil para o
   * `notFound()`: é o mesmo cliente por cookie, a mesma RLS, e nenhum vaivém de
   * rede a mais na abertura da tela.
   */
  const { data: etapas } = await supabase
    .from("crm_stages")
    .select("*")
    .eq("organization_id", activeOrg.orgId)
    .eq("pipeline_id", id)
    .eq("is_archived", false)
    .order("position");
  // A lista que alimenta o seletor de troca rápida: os mesmos vivos da tela de
  // Funis (`app/app/kanban/page.tsx`), só `id` + `name`. Arquivado não entra —
  // trocar para um funil que não recebe negócio seria destino que não existe.
  const { data: funis } = await supabase
    .from("crm_pipelines")
    .select("id, name")
    .eq("organization_id", activeOrg.orgId)
    .eq("is_archived", false)
    .order("position");
  return (
    <PipelinePageClient
      pipelineId={id}
      initialName={pipeline.name}
      role={activeOrg.role}
      funis={funis ?? []}
      funilInicial={pipeline as Pipeline}
      etapasIniciais={(etapas ?? []) as Stage[]}
    />
  );
}
