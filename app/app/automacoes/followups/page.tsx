import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FlowsList } from "@/app/app/ai/followups/_components/FlowsList";
import { QueueTab } from "@/app/app/ai/followups/_components/QueueTab";
import { AbasDaArea } from "@/components/shell/AbasDaArea";
import { BotaoConfigurarDaArea } from "@/components/shell/BotaoConfigurarDaArea";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import type { FollowupFlowPointerRow } from "@/hooks/followup/useFollowupFlows";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Follow-ups" };

// As MESMAS colunas de `/app/ai/followups` (e de `GET /api/v1/ai/followup-flows`).
const FLOW_COLUMNS =
  "id, name, status, active_version_id, handoff_policy, updated_at, trigger_kind:trigger_config->>kind";

/**
 * Protótipo `#/automacoes/followups`: a MESMA tela de Follow-ups de
 * `/app/ai/followups`, dentro da área Automações. As abas Fluxos e Fila sobem
 * para a faixa da área (Follow-ups · Fila, `?aba=fila`) e o "Configurar" da
 * área entra antes dos botões da lista.
 */
export default async function FollowupsDaAreaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAuth();
  const t = (texto: string) => traduzir(texto, user.idioma);
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  const fila = (await searchParams).aba === "fila";
  const canWrite = ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager;

  let flows: FollowupFlowPointerRow[] = [];
  if (!fila) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("followup_flow_pointers")
      .select(FLOW_COLUMNS)
      .eq("organization_id", activeOrg.orgId)
      .neq("surface", "atendimento")
      .order("updated_at", { ascending: false });
    flows = (data ?? []) as unknown as FollowupFlowPointerRow[];
  }

  return (
    <div className="flex h-full flex-col gap-6 p-6 lg:px-10 lg:py-8">
      <CabecalhoDaPagina
        titulo="Follow-ups"
        sub={t("Fluxos automáticos de reengajamento — silêncio, etapa, webhook ou resposta do contato, sem intervenção em cada mensagem.")}
        acoes={
          <>
            <BotaoConfigurarDaArea area="automacoes" />
            <div id="acoes-dos-follow-ups" className="contents" />
          </>
        }
      />
      <AbasDaArea area="automacoes" />
      {fila ? (
        <QueueTab canWrite={canWrite} />
      ) : (
        <FlowsList initialData={flows} canWrite={canWrite} alvoDasAcoes="acoes-dos-follow-ups" />
      )}
    </div>
  );
}
