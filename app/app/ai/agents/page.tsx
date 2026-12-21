import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import Link from "next/link";

import { BlocoDoGuia } from "@/app/app/_components/guia/BlocoDoGuia";
import { Button } from "@/components/ui/button";
import { agentesDaEquipeForaDoPlano } from "@/lib/cobranca/equipe-pronta-no-plano";
import { equipeProntaNoPlanoDaOrg } from "@/lib/onboarding/contexto";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { AgentRow } from "@/hooks/ai/useAgent";
import { CHAVE_DE_CONFIG } from "@/lib/ai/equipe-pronta/constantes";
import { AgentsList } from "./_components/AgentsList";
import { EquipeProntaDestaque } from "./_components/EquipeProntaDestaque";
import { Aviso } from "@/components/ui/aviso";
import { logger } from "@/lib/logger";
import { AbasDosAgentes, ConfigurarAgentes } from "../_components/AbasDosAgentes";
import { numerosDosAgentes } from "@/lib/ai/agents/numeros-dos-agentes";

export const dynamic = "force-dynamic";

/**
 * `versao_publicada` vem por join porque `ai_agents.model` é o valor do CADASTRO:
 * para `mcp_agent`, quem responde é `ai_agent_versions.model` da versão publicada,
 * e publicar não sincroniza a coluna de cima. Sem este join a lista anunciaria
 * para sempre o modelo escolhido no dia da criação.
 */
const AGENT_COLUMNS =
  "id, organization_id, name, description, model, system_prompt, is_active, is_default, kind, channel, priority, published_version_id, paused_at, operation_mode, operation_revision, archived_at, config, guardrails, active_kb_version_id, created_at, updated_at, " +
  "versao_publicada:ai_agent_versions!ai_agents_published_version_id_fkey(provider, model)";

export default async function AgentsListPage({
  searchParams,
}: {
  searchParams?: Promise<{ novo?: string }>;
}) {
  // `?novo=comentarios` (o atalho "Criar" do cartão em Conexões) abre o
  // "Novo agente" já no tipo comentários.
  const novo = (await searchParams)?.novo === "comentarios" ? "comentarios" : null;
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  if (ROLE_RANK[activeOrg.role] < ROLE_RANK.manager) {
    redirect("/403");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_agents")
    .select(AGENT_COLUMNS)
    .eq("organization_id", activeOrg.orgId)
    .order("created_at", { ascending: false });

  // Sem ler o `error`, "não consegui perguntar" e "você não tem agente nenhum"
  // pintam a MESMA tela — e a segunda é uma afirmação forte sobre o trabalho de
  // quem instalou. O join por nome de constraint (`versao_publicada`) acrescentou
  // uma causa nova de erro a esta consulta, então a distinção passou a importar.
  // Degradar para lista vazia continua sendo o comportamento (a tela não pode
  // quebrar), mas agora deixa rastro.
  if (error) {
    logger.error("[ai/agents] não consegui listar os agentes — a tela vai parecer vazia", {
      organization_id: activeOrg.orgId,
      detail: error.message.slice(0, 200),
    });
  }

  const agents = (data ?? []) as unknown as AgentRow[];
  const canWrite = ROLE_RANK[activeOrg.role] >= ROLE_RANK.admin;
  const idioma = user.idioma;
  // O atalho da Equipe de IA pronta (ArvisX, 9808): só para quem tem a tela no
  // plano e pode abri-la (manager). Falha de leitura do plano = sem atalho.
  const equipePronta =
    ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager && (await equipeProntaNoPlanoDaOrg(activeOrg.orgId));

  // O destaque some quando a equipe já foi instalada (algum agente carrega a marca
  // da equipe pronta, arquivado ou não: reinstalar é na tela dela, não aqui).
  const equipeInstalada = agents.some((a) => {
    const config = a.config as Record<string, unknown> | null;
    return config !== null && typeof config === "object" && CHAVE_DE_CONFIG in config;
  });
  const semAgentes = agents.filter((a) => !a.archived_at).length === 0;

  // Agentes da equipe pronta que o plano de AGORA não deixa agir. É a MESMA
  // pergunta que o motor faz a cada turno (`agentesDaEquipeForaDoPlano`): a
  // tela não pode dizer "pausado" de um agente que está respondendo, nem o
  // contrário. Falha de leitura = ninguém pausado, como no motor.
  const pausadosPeloPlano = await agentesDaEquipeForaDoPlano(
    createAdminClient(),
    activeOrg.orgId,
    agents.map((a) => a.id),
  );

  const t = (texto: string) => traduzir(texto, idioma);
  const numeros = await numerosDosAgentes(supabase, activeOrg.orgId, agents);

  return (
    <div className="flex h-full flex-col gap-6 p-6 lg:px-10 lg:py-8">
      <AgentsList
        initialData={agents}
        numeros={numeros}
        canWrite={canWrite}
        novo={novo}
        cabecalho={{
          titulo: t("Agentes de IA"),
          sub: t("Eles atendem junto com a equipe e passam a conversa quando precisam de alguém."),
          // O atalho da equipe pronta só aparece quando ela já foi instalada e
          // está no plano; antes disso, quem leva a ela é o destaque abaixo.
          // Protótipo `#/agentes`: "Configurar" (Credenciais e Provedores), "Abrir a
          // equipe pronta" e "Criar novo". O atalho da equipe pronta segue a regra
          // do plano: sem a tela no plano, ele não leva a lugar nenhum.
          acoes: (
            <>
              {canWrite ? <ConfigurarAgentes /> : null}
              {equipePronta ? (
                <div className="contents" data-testid="atalho-equipe-pronta">
                  <Button asChild variant="outline">
                    <Link href="/app/ai/equipe-pronta">{t("Abrir a equipe pronta")}</Link>
                  </Button>
                </div>
              ) : null}
            </>
          ),
        }}
        abas={<AbasDosAgentes atual="/app/ai/agents" />}
        acimaDaLista={
          <>
            {pausadosPeloPlano.size > 0 ? (
              <Aviso
                tipo="warning"
                role="status"
                data-testid="equipe-pronta-pausada-pelo-plano"
                data-agentes={pausadosPeloPlano.size}
                titulo={t("Os agentes da Equipe de IA pronta estão pausados")}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span>
                    {t(
                      "O plano atual da empresa não inclui a equipe. Nada foi apagado, e eles voltam a atender quando o plano incluir.",
                    )}
                  </span>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/app/settings/billing">{t("Ver planos")}</Link>
                  </Button>
                </div>
              </Aviso>
            ) : null}
            {/* Roteiro guiado (ArvisX): o passo desta tela, enquanto ele é o da vez. */}
            <BlocoDoGuia segmento="setup-ai" />
            {equipePronta && !equipeInstalada ? (
              <EquipeProntaDestaque modo={semAgentes ? "vazio" : "compacto"} />
            ) : null}
          </>
        }
      />
    </div>
  );
}
