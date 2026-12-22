/**
 * "Funil — calendário": a página própria do calendário do funil, como no
 * protótipo (`#/funil/calendario`, `funilCal()` em areas-crm.js).
 *
 * Até a rodada de fidelidade (22/12/2026) o calendário era uma visão dentro do
 * quadro (`?visao=calendario`). Esse endereço continua valendo: o quadro o
 * redireciona para cá com os mesmos filtros.
 *
 * Funil arquivado só tem o quadro em leitura (#1298): o calendário oferece a
 * ficha do negócio, que escreve, então aqui ele volta para o quadro.
 */
import { notFound, redirect } from "next/navigation";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import type { Pipeline } from "@/lib/kanban/types";
import { createClient } from "@/lib/supabase/server";
import { CalendarioDoFunilClient } from "./_client";

export const dynamic = "force-dynamic";

export default async function CalendarioDoFunilPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");

  const { id } = await params;
  const supabase = await createClient();
  // A RLS é piso, não escopo: sem o filtro da organização ativa, o funil de
  // OUTRA organização do mesmo usuário abriria (mesma regra do quadro).
  const { data: pipeline } = await supabase
    .from("crm_pipelines")
    .select("*")
    .eq("organization_id", activeOrg.orgId)
    .eq("id", id)
    .maybeSingle();
  if (!pipeline) notFound();
  if ((pipeline as Pipeline).is_archived) redirect(`/app/pipelines/${id}`);

  return <CalendarioDoFunilClient pipelineId={id} />;
}
