"use client";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useT } from "@/hooks/i18n/useT";
import type { AgentRow } from "@/hooks/ai/useAgent";
import { AgentStatusBadge, deriveAgentStatus } from "./AgentStatusBadge";
import { AgentRowMenu } from "./AgentRowMenu";
import { iniciais } from "../../_components/visual";
import { estiloDoAvatar } from "@/lib/ui/cor-do-avatar";
import { formatDistanceToNowStrict } from "date-fns";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { Phone } from "@/lib/ui/icons";
import { marcaDoCanal } from "@/lib/channels/marca-do-canal";
import type { NumerosDoAgente } from "@/lib/ai/agents/numeros-dos-agentes";

interface Props {
  agent: AgentRow;
  canWrite: boolean;
  /** Conversas, versão publicada e canais (lidos no servidor; ausente = não mostra). */
  numeros?: NumerosDoAgente;
}

/**
 * A linha do modelo, dizendo o que está EM VIGOR.
 *
 * Três casos, e cada um existe por um motivo medido:
 *
 *  1. versão publicada → é ela que o runtime lê (`agent-config.ts`), então é ela
 *     que a lista mostra. `ai_agents.model` não é sincronizado ao publicar.
 *  2. `provedor/modelo` → o formato do `rag_bot` legado, onde a coluna É a fonte.
 *  3. id nu → como todo `mcp_agent` nasce (`createMcpAgentAction` grava o id do
 *     catálogo). Antes, o `split("/")[0]` devolvia o próprio modelo e a lista
 *     renderizava "claude-sonnet-4-6 · claude-sonnet-4-6".
 */
/**
 * De ONDE saiu a linha acima — para a tela poder dizer isso a quem olha.
 *
 * Enxertado do PR #267 (@Lucas-BritoDev), que trazia a mesma informação num
 * módulo próprio. A regra ficou a desta função (é a que está em vigor e trata o
 * id nu do `mcp_agent` recém-criado); o que veio de lá é a EXPLICAÇÃO, que aqui
 * não existia: "anthropic · claude-sonnet-5" sozinho não diz se é o que atende
 * o cliente ou o que ficou no rascunho — e essa é exatamente a confusão que
 * custou uma depuração no modelo errado.
 */
export function origemDoModelo(agent: AgentRow): "versao_publicada" | "cadastro" {
  return agent.versao_publicada?.model ? "versao_publicada" : "cadastro";
}

export function modeloEmVigor(agent: AgentRow): string {
  const publicada = agent.versao_publicada;
  if (publicada?.model) {
    return publicada.provider ? `${publicada.provider} · ${publicada.model}` : publicada.model;
  }
  const cadastro = agent.model?.trim() ?? "";
  if (cadastro === "") return "—";
  if (!cadastro.includes("/")) return cadastro;
  const [provedor, ...resto] = cadastro.split("/");
  return `${provedor} · ${resto.join("/")}`;
}

export function AgentCard({ agent, canWrite, numeros }: Props) {
  const t = useT();
  const localeDaData = useLocaleDeData();
  // Data ilegível (cadastro de voz sem versão vem sem `updated_at`) não derruba o
  // cartão: a linha fica só com a versão, ou com "—".
  const atualizadoEm = new Date(agent.updated_at);
  const quando = Number.isNaN(atualizadoEm.getTime())
    ? null
    : formatDistanceToNowStrict(atualizadoEm, { addSuffix: true, locale: localeDaData });
  const status = deriveAgentStatus(agent);
  const href = `/app/ai/agents/${agent.id}`;

  // Cartão de item do protótipo (`.kitem`): avatar + nome + descrição + menu;
  // etiquetas; linha de dados com fio em cima; botão no pé.
  return (
    <Card className="flex h-full flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        {agent.channel === "voice" ? (
          // Protótipo: o atendente de voz tem ícone de telefone no lugar do avatar.
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted"
          >
            <Phone size={18} />
          </span>
        ) : (
          // `.avatar--lg` do protótipo: bolinha de 48px na cor do agente (sai do ID,
          // como a do contato), letra branca; no ar, a órbita (`.avatar--orbit`).
          <span
            aria-hidden
            data-testid="avatar-do-agente"
            className="relative grid size-12 shrink-0 place-items-center rounded-full bg-surface-elevated font-display text-lg font-semibold text-text"
            style={estiloDoAvatar(agent.id)}
          >
            {iniciais(agent.name)}
            {status === "published" ? (
              <>
                <span className="pointer-events-none absolute -inset-[5px] rotate-[-20deg] rounded-full border-[1.5px] border-ouro border-b-[color-mix(in_srgb,var(--color-ouro)_35%,transparent)] border-l-transparent motion-safe:animate-[orbe-anel_6s_linear_infinite]" />
                <span className="pointer-events-none absolute -top-1 left-1/2 -ml-[3px] size-1.5 origin-[3px_28px] rounded-full bg-ouro shadow-[0_0_0_2px_var(--color-card)] motion-safe:animate-[spin_3s_linear_infinite]" />
              </>
            ) : null}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-lg leading-tight font-semibold" title={agent.name}>
            <Link href={href} className="hover:underline">
              {agent.name}
            </Link>
          </h3>
          {agent.description ? (
            <p className="line-clamp-2 text-sm text-muted-foreground">{agent.description}</p>
          ) : null}
        </div>
        {canWrite && <AgentRowMenu agent={agent} />}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <AgentStatusBadge status={status} />
        <Badge
          variant="secondary"
          className="max-w-full truncate"
          title={
            origemDoModelo(agent) === "versao_publicada"
              ? t("Modelo da versão publicada — é o que atende o cliente.")
              : t("Modelo do cadastro; nenhuma versão publicada ainda.")
          }
        >
          {modeloEmVigor(agent)}
        </Badge>
        {(numeros?.canais ?? []).map((canal) => {
          const marca = marcaDoCanal(canal);
          const Icone = marca.Icone;
          return (
            <Badge key={canal} variant="secondary" data-testid={`canal-do-agente-${canal}`}>
              {Icone ? <Icone size={14} weight="fill" aria-hidden className="mr-1" style={{ color: marca.cor }} /> : null}
              {marca.rotulo}
            </Badge>
          );
        })}
        {agent.channel === "voice" && <Badge variant="secondary">{t("Voz")}</Badge>}
        {agent.channel === "comments" && (
          <Badge variant="info" data-testid="tipo-comentarios">
            {t("Comentários")}
          </Badge>
        )}
        {agent.is_default && <Badge variant="secondary">{t("default")}</Badge>}
      </div>
      {/* Linha de dados do protótipo: "214 conversas   v7 · há 2 dias". */}
      <div
        data-testid="numeros-do-agente"
        className="flex flex-wrap gap-x-3.5 gap-y-1.5 border-t border-border pt-2.5 text-sm text-text-muted"
      >
        {typeof numeros?.conversas === "number" ? (
          <span>
            <b className="font-semibold text-text tabular-nums">{numeros.conversas}</b> {t("conversas")}
          </span>
        ) : null}
        <span>
          {numeros?.versao ? (quando ? `v${numeros.versao} · ${quando}` : `v${numeros.versao}`) : (quando ?? "—")}
        </span>
      </div>
      <div className="mt-auto flex">
        <Button asChild variant="outline" size="sm">
          <Link href={href}>{canWrite ? t("Editar") : t("Visualizar")}</Link>
        </Button>
      </div>
    </Card>
  );
}
