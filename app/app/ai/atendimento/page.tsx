import { numerosDaListaDeFluxos } from "@/lib/followup/numeros-da-lista";
import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { traduzir } from "@/lib/i18n/dicionario";
import { ROLE_RANK } from "@/lib/auth/types";
import { createClient } from "@/lib/supabase/server";
import type { FollowupFlowPointerRow } from "@/hooks/followup/useFollowupFlows";
import { FlowsList } from "../followups/_components/FlowsList";
import { ComoUsar } from "./_components/ComoUsar";
import { AbasDoAtendimento } from "./_components/AbasDoAtendimento";
import { moduloLigado } from "@/lib/instalacao/modulos";
import { createAdminClient } from "@/lib/supabase/admin";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";

export const dynamic = "force-dynamic";

const FLOW_COLUMNS = "id, name, status, active_version_id, handoff_policy, updated_at";

/**
 * Tela dos fluxos de ATENDIMENTO (superfície `atendimento`). Diferente dos
 * Follow-ups (retomada, disparada por relógio), estes fluxos conduzem perguntas
 * durante a conversa. Reusa o mesmo editor/lista, recortado por superfície.
 */
export default async function AtendimentoFlowsPage() {
  const user = await requireAuth();
  const t = (texto: string) => traduzir(texto, user.idioma);
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");

  const supabase = await createClient();
  const { data } = await supabase
    .from("followup_flow_pointers")
    .select(FLOW_COLUMNS)
    .eq("organization_id", activeOrg.orgId)
    .eq("surface", "atendimento")
    .order("updated_at", { ascending: false });

  const linhas = (data ?? []) as unknown as FollowupFlowPointerRow[];
  const numeros = await numerosDaListaDeFluxos(supabase, activeOrg.orgId, linhas, { etapas: true });
  const flows = linhas.map((l) => ({ ...l, ...numeros[l.id] }));
  const canWrite = ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager;
  // As abas vizinhas só aparecem para quem alcança a tela delas: Setores com o
  // módulo ligado; a Distribuição (Configurações) é de gerente em diante, como no menu.
  const setores = await moduloLigado(createAdminClient(), "setores").catch(() => false);
  const distribuicao = ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager;

  return (
    <div className="flex h-full flex-col gap-6 p-6 lg:px-10 lg:py-8">
      {/* Protótipo `#/ia/fluxos`: botões à direita do título, busca, o guia
          rápido e a lista. */}
      <CabecalhoDaPagina
        titulo={t("Fluxos de atendimento")}
        sub={t(
          "Perguntas que a IA faz durante a conversa, em ordem, e o que fazer ao concluir — os dados ficam guardados por cliente.",
        )}
        acoes={<div id="acoes-dos-fluxos-de-atendimento" className="contents" />}
      />
      <AbasDoAtendimento t={t} setores={setores} distribuicao={distribuicao} />
      <FlowsList
        initialData={flows}
        canWrite={canWrite}
        surface="atendimento"
        alvoDasAcoes="acoes-dos-fluxos-de-atendimento"
        entreFiltrosELista={<ComoUsar t={t} />}
      />
    </div>
  );
}
