import { numerosDaListaDeFluxos } from "@/lib/followup/numeros-da-lista";
import { ConfigurarAgentesMenu } from "@/app/app/ai/_components/ConfigurarAgentesMenu";
import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { traduzir } from "@/lib/i18n/dicionario";
import { ROLE_RANK } from "@/lib/auth/types";
import { createClient } from "@/lib/supabase/server";
import type { FollowupFlowPointerRow } from "@/hooks/followup/useFollowupFlows";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { AbasDosFollowups } from "./_components/AbasDosFollowups";
import { FlowsList } from "./_components/FlowsList";
import { QueueTab } from "./_components/QueueTab";

export const dynamic = "force-dynamic";

// As MESMAS colunas de `GET /api/v1/ai/followup-flows`: a lista nasce daqui e é
// relida de lá, e o gatilho (#4593) precisa estar nas duas para a busca não mudar
// de resposta no primeiro refetch.
const FLOW_COLUMNS =
  "id, name, status, active_version_id, handoff_policy, updated_at, trigger_kind:trigger_config->>kind";

export default async function FollowupFlowsPage() {
  const user = await requireAuth();
  // `t` local em vez do hook: esta página é componente de SERVIDOR, e lá o
  // idioma vem resolvido em `user.idioma` (a cadeia pessoa → organização →
  // padrão vive em `lib/auth/server.ts`).
  const t = (texto: string) => traduzir(texto, user.idioma);
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  // Fluxos (edição) segue exigindo manager+; a Fila (leitura) é de qualquer
  // member — o gate por tela fica dentro das abas (canWrite), não na rota.

  const supabase = await createClient();
  const { data } = await supabase
    .from("followup_flow_pointers")
    .select(FLOW_COLUMNS)
    .eq("organization_id", activeOrg.orgId)
    // Roteiro de atendimento não é follow-up (prova do #1130): tem tela própria.
    .neq("surface", "atendimento")
    .order("updated_at", { ascending: false });

  const linhas = (data ?? []) as unknown as FollowupFlowPointerRow[];
  const numeros = await numerosDaListaDeFluxos(supabase, activeOrg.orgId, linhas, { etapas: false });
  const flows = linhas.map((l) => ({ ...l, ...numeros[l.id] }));
  const canWrite = ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager;

  return (
    <div className="flex h-full flex-col gap-6 p-6 lg:px-10 lg:py-8">
      {/* Protótipo `#/ia/followups`: os botões da lista moram à direita do título
          (a lista os põe em `#acoes-dos-follow-ups`). */}
      <CabecalhoDaPagina
        titulo="Follow-ups"
        sub={t("Fluxos automáticos de reengajamento — silêncio, etapa, webhook ou resposta do contato, sem intervenção em cada mensagem.")}
        acoes={
          <>
            {/* "Configurar" da área Automações (protótipo): a tela Automações das configurações. */}
            {canWrite ? <ConfigurarAgentesMenu itens={[{ href: "/app/settings/automacoes", rotulo: "Automações" }]} /> : null}
            <div id="acoes-dos-follow-ups" className="contents" />
          </>
        }
      />
      <AbasDosFollowups
        fluxos={<FlowsList initialData={flows} canWrite={canWrite} alvoDasAcoes="acoes-dos-follow-ups" />}
        fila={<QueueTab canWrite={canWrite} />}
      />
    </div>
  );
}
