/**
 * O NEGÓCIO ABERTO DE UM CONTATO — o destino do ícone "Abrir lead" (o funil)
 * do cabeçalho da conversa (protótipo `#/inbox/c/v1`, `.chat__head`).
 *
 * O cabeçalho não tem o negócio em mãos (ele vem do `crm-summary`, lido só pelo
 * painel do contato). Em vez de mais uma leitura a cada conversa aberta, o
 * ícone é um link para cá, e a resolução acontece só no clique: o negócio
 * aberto mais recente do contato vai para o quadro dele (`?lead=`, o mesmo
 * destino de `/app/leads/[id]`); sem negócio aberto, a ficha do contato.
 *
 * O filtro de organização é explícito pelo mesmo motivo de `/app/leads/[id]`:
 * a RLS enxerga todas as organizações do usuário.
 */
import { notFound, redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function LeadAbertoDoContatoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) notFound();

  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const supabase = await createClient();
  const { data: lead } = await supabase
    .from("crm_leads")
    .select("id, pipeline_id")
    .eq("organization_id", activeOrg.orgId)
    .eq("contact_id", id)
    .eq("status", "open")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (lead?.pipeline_id) redirect(`/app/pipelines/${lead.pipeline_id}?lead=${lead.id}`);
  redirect(`/app/contacts/${id}`);
}
