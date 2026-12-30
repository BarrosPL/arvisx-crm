"use client";
/**
 * Tabs do detalhe de agent. Wave 12 (S-13.12) entrega Test, Runs e History.
 *
 * 2ª passada do visual (protótipo `#/agentes/<id>/<aba>`): seis abas — a antiga
 * "Desempenho" virou Execuções, Histórico e Melhorias sugeridas, cada uma sua — e cada
 * aba tem endereço próprio (`?aba=`), para voltar, recarregar e compartilhar.
 */
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BotaoMaisAbas, listaDeAbasSegmentadaNoCelular } from "@/components/area/FolhaDeOpcoes";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useT } from "@/hooks/i18n/useT";
import { AgentForm, type ChannelSessionLite } from "./AgentForm";
import type { CoberturaPorFunil } from "./FunisDoAgente";
import type { MaterialDoAcervo } from "./BasesDoAgente";
import type { SkillDisponivel } from "@/lib/ai/skills/skills-do-agente";
import type { FunilDaResposta } from "@/hooks/pipelines/usePipelines";
import { TestPanel } from "./TestPanel";
import { RunsTable } from "./RunsTable";
import { UsoDasCapacidades } from "./UsoDasCapacidades";
import { VersionHistory } from "./VersionHistory";
import { ProposalsPanel } from "./ProposalsPanel";
import type { AgentRow } from "@/hooks/ai/useAgent";
import type { AgentVersionRow } from "@/hooks/ai/useAgentVersions";
import type { CredentialRow } from "@/hooks/ai/useCredentials";

interface Props {
  /** Funis da org, para a marcação de escopo do agente (spec 17 passo 3). */
  funis?: FunilDaResposta[];
  /** Funis ARQUIVADOS que as versões da tela citam (#6594) — ver `AgentForm`. */
  funisArquivadosMarcados?: FunilDaResposta[];
  /** Fluxos de follow-up que as versões da tela citam — ver `AgentForm`. */
  fluxosCitados?: Array<{ id: string; name: string }>;
  /** A leitura dos itens citados falhou — ver `AgentForm`. */
  citadosIncompletos?: boolean;
  cobertura?: CoberturaPorFunil;
  /**
   * Funil de entrada por número (#4921) — ver `AgentForm`. Obrigatório aqui (a
   * página é a única que monta as abas): esquecer de passá-lo apagaria em
   * silêncio o aviso do funil de entrada por número (#4940).
   */
  funilDeEntradaPorNumero: Record<string, string | null>;
  /** Números dos roteadores ativos que levam conversa a este agente (#4940). */
  numerosDoRoteador: string[];
  /** O acervo da organização, para a seção "o que ele consulta" (0181). */
  materiais?: MaterialDoAcervo[];
  /** As skills da organização, para a seção "quais skills ele usa" (9107). */
  skills?: SkillDisponivel[];
  agent: AgentRow;
  draft: AgentVersionRow | null;
  published: AgentVersionRow | null;
  /** De onde o formulário se hidrata — ver `lib/ai/agents/versoes-da-tela.ts`. */
  base?: AgentVersionRow | null;
  /** Rascunho anterior à publicada: existe, mas não abre nem publica. */
  draftObsoleto?: AgentVersionRow | null;
  /** A impressão do conteúdo de `draft` — ver `AgentForm`. */
  impressaoDoRascunho?: string | null;
  versions: AgentVersionRow[];
  credentials: CredentialRow[];
  /** Provedores cuja chave veio na instalação — ver `AgentForm`. */
  provedoresDaInstalacao?: string[];
  /** Os provedores que a instalação oferece — ver `AgentForm`. */
  provedoresOferecidos?: readonly string[];
  /** Ninguém transcreve as notas de voz desta organização — ver `AgentForm`. */
  semOuvirAudio?: boolean;
  /** `settings.llm` da organização: decide o modo em que o editor abre — ver `AgentForm`. */
  provedorPadrao?: string;
  modeloPadrao?: string;
  channelSessions: ChannelSessionLite[];
  routerMembership?: { routerId: string; routerName: string; channelSessionId: string; channelStatus: string | null } | null;
  readOnly?: boolean;
  organizationTimezone?: string;
  /** Módulo opcional `mcp_por_agente` ligado — ver `AgentForm`. */
  mcpPorAgente?: boolean;
  /**
   * O que o protótipo põe no topo da Configuração, antes do formulário
   * (Operação do agente e, quando cabe, a recuperação do agente legado).
   */
  antesDaConfiguracao?: React.ReactNode;
  /** O gatilho da compaction do motor — ver `AgentForm`. */
  gatilhoDaCompaction?: number;
}

const ABAS = ["configuracao", "teste", "capacidades", "execucoes", "historico", "propostas"] as const;
type Aba = (typeof ABAS)[number];
const ROTULO_DA_ABA: Record<Aba, string> = {
  configuracao: "Configuração",
  teste: "Teste",
  capacidades: "Capacidades",
  execucoes: "Execuções",
  historico: "Histórico",
  propostas: "Propostas",
};

/** `?aba=` → aba; endereço desconhecido cai na Configuração. */
export function abaDoEndereco(valor: string | null | undefined): Aba {
  return (ABAS as readonly string[]).includes(valor ?? "") ? (valor as Aba) : "configuracao";
}

export function AgentTabs(props: Props) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const busca = useSearchParams();
  const hasVersion = !!(props.draft || props.published);
  const doEndereco = abaDoEndereco(busca?.get("aba"));
  // Teste sem versão fica desabilitado: o endereço não abre aba desabilitada.
  const [tab, setTab] = React.useState<Aba>(doEndereco === "teste" && !hasVersion ? "configuracao" : doEndereco);

  function trocar(v: string) {
    const aba = abaDoEndereco(v);
    setTab(aba);
    const qs = new URLSearchParams(busca?.toString() ?? "");
    if (aba === "configuracao") qs.delete("aba");
    else qs.set("aba", aba);
    const sufixo = qs.toString();
    router.replace(`${pathname}${sufixo ? `?${sufixo}` : ""}`, { scroll: false });
  }

  return (
    <Tabs value={tab} onValueChange={trocar} className="flex flex-col gap-6">
      {/* Celular (protótipo `#/agentes/<id>`): segmentado com Configuração, Teste e
          Capacidades; as outras abas no "…" (Mais abas) → folha. Desktop igual. */}
      <TabsList aria-label={t("Seções do agente")} className={listaDeAbasSegmentadaNoCelular(3)}>
        <TabsTrigger value="configuracao">{t("Configuração")}</TabsTrigger>
        <TabsTrigger value="teste" disabled={!hasVersion}>
          {t("Teste")}
        </TabsTrigger>
        <TabsTrigger value="capacidades">{t("Capacidades")}</TabsTrigger>
        <TabsTrigger value="execucoes">{t("Execuções")}</TabsTrigger>
        <TabsTrigger value="historico">{t("Histórico")}</TabsTrigger>
        <TabsTrigger value="propostas">{t("Propostas")}</TabsTrigger>
        <BotaoMaisAbas
          testId="agente-mais-abas"
          titulo={t("Seções do agente")}
          aoEscolher={trocar}
          abas={ABAS.map((aba) => ({
            valor: aba,
            rotulo: t(ROTULO_DA_ABA[aba]),
            atual: tab === aba,
            desabilitada: aba === "teste" && !hasVersion,
          }))}
        />
      </TabsList>

      <TabsContent value="configuracao" className="m-0 flex flex-col gap-4">
        {props.antesDaConfiguracao}
        <AgentForm
          mode="edit"
          cabecalhoNaPagina
          agent={props.agent}
          draft={props.draft}
          published={props.published}
          base={props.base}
          draftObsoleto={props.draftObsoleto}
          impressaoDoRascunho={props.impressaoDoRascunho}
          credentials={props.credentials}
          provedoresDaInstalacao={props.provedoresDaInstalacao}
          provedoresOferecidos={props.provedoresOferecidos}
          semOuvirAudio={props.semOuvirAudio}
          provedorPadrao={props.provedorPadrao}
          modeloPadrao={props.modeloPadrao}
          channelSessions={props.channelSessions}
          funis={props.funis}
          funisArquivadosMarcados={props.funisArquivadosMarcados}
          fluxosCitados={props.fluxosCitados}
          citadosIncompletos={props.citadosIncompletos}
          cobertura={props.cobertura}
          funilDeEntradaPorNumero={props.funilDeEntradaPorNumero}
          numerosDoRoteador={props.numerosDoRoteador}
          materiais={props.materiais}
          skills={props.skills}
          routerMembership={props.routerMembership}
          readOnly={props.readOnly}
          organizationTimezone={props.organizationTimezone}
          mcpPorAgente={props.mcpPorAgente}
          gatilhoDaCompaction={props.gatilhoDaCompaction}
        />
      </TabsContent>

      <TabsContent value="teste" className="m-0">
        <TestPanel
          agent={props.agent}
          draft={props.draft}
          published={props.published}
          readOnly={props.readOnly}
          channelSessions={props.channelSessions}
        />
      </TabsContent>

      <TabsContent value="capacidades" className="m-0">
        <UsoDasCapacidades agentId={props.agent.id} active={tab === "capacidades"} />
      </TabsContent>

      <TabsContent value="execucoes" className="m-0">
        <section aria-label={t("Execuções")} className="rounded-lg border border-border bg-card p-5">
          <RunsTable agentId={props.agent.id} active={tab === "execucoes"} />
        </section>
      </TabsContent>

      <TabsContent value="historico" className="m-0">
        <section aria-label={t("Histórico de versões")} className="rounded-lg border border-border bg-card p-5">
          <VersionHistory agentId={props.agent.id} versions={props.versions} readOnly={props.readOnly} />
        </section>
      </TabsContent>

      {/* "Melhorias sugeridas", e não "Propostas": o nome colidia com as
          propostas comerciais do CRM. */}
      <TabsContent value="propostas" className="m-0">
        <section aria-label={t("Melhorias sugeridas")} className="rounded-lg border border-border bg-card p-5">
          <ProposalsPanel agentId={props.agent.id} active={tab === "propostas"} readOnly={props.readOnly} />
        </section>
      </TabsContent>
    </Tabs>
  );
}
