"use client";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Robot, Plus } from "@/lib/ui/icons";
import { useT } from "@/hooks/i18n/useT";
import { useAgentsList } from "@/hooks/ai/useAgents";
import type { AgentRow } from "@/hooks/ai/useAgent";
import { filtrarAgentes } from "@/lib/ai/agents/filtrar-agentes";
import { AgentCard } from "./AgentCard";
import { AgentsListFilters, type StatusFilter } from "./AgentsListFilters";
import { NovoAgenteDialog } from "./NovoAgenteDialog";
import { deriveAgentStatus } from "./AgentStatusBadge";

interface Props {
  initialData: AgentRow[];
  canWrite: boolean;
  /** `comentarios` abre o "Novo agente" já neste tipo (atalho de Conexões). */
  novo?: "comentarios" | null;
}

type TipoFilter = "todos" | "atendimento" | "comentarios";

/** O tipo do agente na lista: comentários é `channel = comments`; o resto atende conversa. */
export function tipoDoAgente(agent: AgentRow): Exclude<TipoFilter, "todos"> {
  return agent.channel === "comments" ? "comentarios" : "atendimento";
}

export function AgentsList({ initialData, canWrite, novo = null }: Props) {
  const t = useT();
  const { data, isLoading } = useAgentsList({ initialData });
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [tipo, setTipo] = useState<TipoFilter>("todos");
  const [criando, setCriando] = useState(canWrite && novo === "comentarios");

  const agents = data ?? [];

  const filtered = useMemo(() => {
    // #4165: o casamento do termo é de `lib/ai/agents/filtrar-agentes.ts`, fora
    // do componente e testável sem DOM. O filtro por status e por arquivados
    // continua sendo desta tela.
    const porStatus = agents.filter((a) => {
      const s = deriveAgentStatus(a);
      if (!showArchived && s === "archived") return false;
      if (status !== "all" && s !== status) return false;
      if (tipo !== "todos" && tipoDoAgente(a) !== tipo) return false;
      return true;
    });
    return filtrarAgentes(porStatus, query);
  }, [agents, status, query, showArchived, tipo]);

  if (!isLoading && agents.length === 0) {
    return (
      <Card className="flex flex-col items-center gap-3 p-10 text-center">
        <Robot size={36} aria-hidden className="text-muted-foreground" />
        <h2 className="font-medium">{t("Nenhum agente configurado")}</h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          {t(
            "Crie um agente para responder a conversas no WhatsApp com IA. Você configura prompt, tools, gatilhos e janela de contexto.",
          )}
        </p>
        <p className="max-w-sm text-sm text-muted-foreground">
          {t("Ou um agente de comentários, que sugere respostas no Instagram e na página do Facebook.")}
        </p>
        {canWrite && (
          <Button className="mt-1" data-testid="novo-agente" onClick={() => setCriando(true)}>
            <Plus size={14} aria-hidden className="mr-2" /> {t("Criar novo")}
          </Button>
        )}
        {criando && <NovoAgenteDialog open onOpenChange={setCriando} tipoInicial={novo} />}
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AgentsListFilters
          status={status}
          onStatusChange={setStatus}
          query={query}
          onQueryChange={setQuery}
          showArchived={showArchived}
          onShowArchivedChange={setShowArchived}
        />
        <select
          aria-label={t("Tipo do agente")}
          data-testid="filtro-tipo-do-agente"
          className="rounded-md border bg-background p-2 text-sm"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoFilter)}
        >
          <option value="todos">{t("Todos os tipos")}</option>
          <option value="atendimento">{t("Atendimento de conversas")}</option>
          <option value="comentarios">{t("Comentários")}</option>
        </select>
        {canWrite && (
          <Button data-testid="novo-agente" onClick={() => setCriando(true)}>
            <Plus size={14} aria-hidden className="mr-2" /> {t("Criar novo")}
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          {t("Nenhum agente corresponde aos filtros atuais.")}
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((agent) => (
            <li key={agent.id}>
              <AgentCard agent={agent} canWrite={canWrite} />
            </li>
          ))}
        </ul>
      )}
      {criando && <NovoAgenteDialog open onOpenChange={setCriando} tipoInicial={novo} />}
    </div>
  );
}
