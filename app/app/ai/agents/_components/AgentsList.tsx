"use client";
import { useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Plus } from "@/lib/ui/icons";
import { Aviso } from "@/components/ui/aviso";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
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
  /**
   * Cabeçalho da página (2ª passada do visual): mora aqui porque o "Criar novo"
   * do protótipo fica ao lado do título e abre o diálogo desta lista.
   */
  cabecalho?: { titulo: ReactNode; sub?: ReactNode; acoes?: ReactNode };
  /** Avisos e destaque que o protótipo põe entre o cabeçalho e a lista. */
  acimaDaLista?: ReactNode;
}

type TipoFilter = "todos" | "atendimento" | "comentarios";

/** O tipo do agente na lista: comentários é `channel = comments`; o resto atende conversa. */
export function tipoDoAgente(agent: AgentRow): Exclude<TipoFilter, "todos"> {
  return agent.channel === "comments" ? "comentarios" : "atendimento";
}

export function AgentsList({ initialData, canWrite, novo = null, cabecalho, acimaDaLista }: Props) {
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

  const vazio = !isLoading && agents.length === 0;

  return (
    <div className="flex flex-col gap-6">
      {cabecalho ? (
        <CabecalhoDaPagina
          titulo={cabecalho.titulo}
          sub={cabecalho.sub}
          acoes={
            cabecalho.acoes || canWrite ? (
              <>
                {cabecalho.acoes}
                {canWrite && (
                  <Button data-testid="novo-agente" onClick={() => setCriando(true)}>
                    <Plus size={16} aria-hidden className="mr-2" /> {t("Criar novo")}
                  </Button>
                )}
              </>
            ) : null
          }
        />
      ) : null}
      {acimaDaLista}

      {vazio ? (
        <Aviso titulo={t("Nenhum agente configurado")}>
          <p>
            {t(
              "Crie um agente para responder a conversas no WhatsApp com IA. Você configura prompt, tools, gatilhos e janela de contexto.",
            )}
          </p>
          <p>{t("Ou um agente de comentários, que sugere respostas no Instagram e na página do Facebook.")}</p>
          {canWrite && !cabecalho ? (
            <Button className="mt-2" size="sm" data-testid="novo-agente" onClick={() => setCriando(true)}>
              <Plus size={14} aria-hidden className="mr-2" /> {t("Criar novo")}
            </Button>
          ) : null}
        </Aviso>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <AgentsListFilters
              status={status}
              onStatusChange={setStatus}
              query={query}
              onQueryChange={setQuery}
              showArchived={showArchived}
              onShowArchivedChange={setShowArchived}
            />
            {/* O tipo do agente não tem lugar no protótipo; fica na mesma barra
                de filtros (desvio registrado no PLANO.md). */}
            <select
              aria-label={t("Tipo do agente")}
              data-testid="filtro-tipo-do-agente"
              className="min-h-9 rounded-md border border-border-control bg-card px-2 text-sm"
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoFilter)}
            >
              <option value="todos">{t("Todos os tipos")}</option>
              <option value="atendimento">{t("Atendimento de conversas")}</option>
              <option value="comentarios">{t("Comentários")}</option>
            </select>
            {canWrite && !cabecalho && (
              <Button className="ml-auto" data-testid="novo-agente" onClick={() => setCriando(true)}>
                <Plus size={14} aria-hidden className="mr-2" /> {t("Criar novo")}
              </Button>
            )}
          </div>

          {filtered.length === 0 ? (
            <Aviso>{t("Nenhum agente corresponde aos filtros atuais.")}</Aviso>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-3">
              {filtered.map((agent) => (
                <li key={agent.id}>
                  <AgentCard agent={agent} canWrite={canWrite} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {criando && <NovoAgenteDialog open onOpenChange={setCriando} tipoInicial={novo} />}
    </div>
  );
}
