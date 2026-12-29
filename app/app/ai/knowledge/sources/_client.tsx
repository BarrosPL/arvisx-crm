"use client";

import { useT } from "@/hooks/i18n/useT";
import { useCallback, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useRealtimeChannel } from "@/hooks/realtime/useRealtimeChannel";
import {
  chaveQueryKey,
  sourcesQueryKey,
  useArquivarSource,
  useEstadoDaChave,
  useKnowledgeSources,
  useReindexAll,
  useReindexSource,
  useRestaurarSource,
  type SourceRow,
} from "@/hooks/ai/useKnowledgeSources";
import { KnowledgeSourceCard } from "@/components/ai/KnowledgeSourceCard";
import { NovoMaterialDialog } from "@/components/ai/NovoMaterialDialog";
import {
  ChaveDeConhecimento,
  type EstadoDaChave,
} from "@/components/ai/ChaveDeConhecimento";
import { StatusDaBase } from "@/components/ai/StatusDaBase";
import type { AgenteQueUsa } from "@/lib/ai/knowledge/agentes-que-usam";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { ConfigurarAgentes } from "@/app/app/ai/_components/AbasDosAgentes";
import { AcaoPrincipalNoCelular } from "@/components/area/AcaoPrincipalNoCelular";
import { MaisAcoesDoTopo } from "@/components/area/FolhaDeOpcoes";

export type { AgenteQueUsa };

interface Props {
  /** Título e frase da página: o cabeçalho mora aqui por causa dos botões (protótipo `#/ia/conhecimento`). */
  titulo?: string;
  /** Abas da área Agentes de IA (servidor). */
  abas?: ReactNode;
  sub?: string;
  initialSources: SourceRow[];
  initialChave: EstadoDaChave;
  agentes: AgenteQueUsa[];
}

export function AcervoClient({ titulo, sub, initialSources, initialChave, agentes, abas }: Props) {
  const t = useT();
  const qc = useQueryClient();
  const [novoAberto, setNovoAberto] = useState(false);

  const { data: sources } = useKnowledgeSources({ initialData: initialSources });
  const { data: chave } = useEstadoDaChave(initialChave);
  const reindex = useReindexSource();
  const reindexAll = useReindexAll();
  const arquivar = useArquivarSource();
  const restaurar = useRestaurarSource();

  const recarregar = useCallback(() => {
    qc.invalidateQueries({ queryKey: sourcesQueryKey() });
    qc.invalidateQueries({ queryKey: chaveQueryKey() });
  }, [qc]);

  // Pelo hook compartilhado: `.channel()` cru assina como ANÔNIMO (o cookie de
  // sessão é httpOnly) — recebe "ok" e nunca entrega. Aqui o efeito era a lista
  // não atualizar sozinha quando o worker terminava de preparar o material, que
  // é justamente o momento em que a pessoa está olhando para a tela.
  useRealtimeChannel({
    name: "acervo-de-conhecimento",
    postgresChanges: { event: "*", schema: "public", table: "ai_knowledge_sources" },
    onChange: recarregar,
    queryKeys: [sourcesQueryKey(), chaveQueryKey()],
  });

  const lista = (sources ?? []).filter((s) => s.status !== "archived");
  const arquivados = (sources ?? []).filter((s) => s.status === "archived");
  const estado = chave ?? initialChave;

  function usadoPor(sourceId: string): string[] {
    return agentes.filter((a) => a.materiais.includes(sourceId)).map((a) => a.nome);
  }

  const botoes = (
    <>
      {/* Protótipo: "Configurar" (Credenciais e Provedores) abre a fila de ações. */}
      <ConfigurarAgentes />
      {/* Celular (protótipo `#/agentes/conhecimento`): Preparar tudo de novo no
          "…" do topo (a MESMA função); Adicionar material no rodapé fixo. */}
      {lista.length > 0 ? (
        <MaisAcoesDoTopo
          testId="acervo-mais-acoes"
          opcoes={[
            {
              chave: "reindexar-tudo",
              rotulo: reindexAll.isPending ? t("Preparando…") : t("Preparar tudo de novo"),
              icone: <RefreshCw className="h-5 w-5" aria-hidden />,
              desabilitada: reindexAll.isPending || !estado.pode_indexar,
              aoEscolher: () => reindexAll.mutate(),
            },
          ]}
        />
      ) : null}
      {lista.length > 0 ? (
        <Button
          variant="outline"
          className="max-lg:hidden"
          onClick={() => reindexAll.mutate()}
          disabled={reindexAll.isPending || !estado.pode_indexar}
          data-testid="acervo-reindexar-tudo"
        >
          <RefreshCw
            className={`mr-2 h-4 w-4 ${reindexAll.isPending ? "animate-spin" : ""}`}
            aria-hidden
          />
          {reindexAll.isPending ? t("Preparando…") : t("Preparar tudo de novo")}
        </Button>
      ) : null}
      <AcaoPrincipalNoCelular testId="rodape-do-acervo">
        <Button onClick={() => setNovoAberto(true)} data-testid="acervo-adicionar">
          <Plus className="mr-2 h-4 w-4" aria-hidden />
          {t("Adicionar material")}
        </Button>
      </AcaoPrincipalNoCelular>
    </>
  );

  // Ordem do protótipo `#/ia/conhecimento`: cabeçalho com os dois botões,
  // estado da base, quem prepara a base, os materiais e os arquivados.
  return (
    <div className="space-y-5">
      {titulo ? (
        <CabecalhoDaPagina titulo={titulo} sub={sub} acoes={botoes} />
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2">{botoes}</div>
      )}
      {abas}
      <StatusDaBase materiais={lista} podeIndexar={estado.pode_indexar} />
      <ChaveDeConhecimento estado={estado} onChaveCadastrada={recarregar} />

      <NovoMaterialDialog
        aberto={novoAberto}
        onFechar={() => setNovoAberto(false)}
        onCriado={recarregar}
        podeIndexar={estado.pode_indexar}
      />

      {lista.length === 0 ? (
        <div
          className="rounded-lg border border-dashed border-border p-8 text-center"
          data-testid="acervo-vazio"
        >
          <p className="text-sm font-medium">{t("O agente ainda não conhece o seu negócio")}</p>
          <p className="mt-1 text-sm text-text-muted">{t("Nenhum material ainda.")}</p>
          <p className="mx-auto mt-1 max-w-prose text-sm text-text-muted">
            {t(
              "Comece pelo que ele mais vai precisar: as perguntas que se repetem, e a política que você mais explica. Ele passa a consultar isso antes de responder, em vez de improvisar.",
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))] gap-3">
          {/* Cada cartão LINKAR para a leitura do material: era o que faltava
              para a equipe não precisar de um sistema externo para consultar o
              que já está guardado aqui. */}
          {lista.map((s) => (
            <KnowledgeSourceCard
              key={s.id}
              source={s}
              usadoPor={usadoPor(s.id)}
              href={`/app/ai/knowledge/sources/${s.id}`}
              isReindexing={reindex.isPending && reindex.variables === s.id}
              onReindex={() => reindex.mutate(s.id)}
              onArquivar={() => arquivar.mutate(s.id)}
              onMudou={recarregar}
            />
          ))}
        </div>
      )}

      {arquivados.length > 0 ? (
        <details className="rounded-lg border border-border bg-card p-5" data-testid="acervo-arquivados">
          <summary className="cursor-pointer text-sm font-semibold">
            {t("Arquivados")} ({arquivados.length}) {t("no acervo.")}
          </summary>
          <p className="mt-2 text-xs text-text-muted">
            {t(
              "Material arquivado não é consultado por nenhum assistente, e não é apagado — o histórico do que o agente já soube continua existindo.",
            )}
          </p>
          <ul className="mt-3 space-y-1 text-sm">
            {arquivados.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 text-text-muted">
                <span className="truncate">{s.name}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => restaurar.mutate(s.id)}
                  disabled={restaurar.isPending && restaurar.variables === s.id}
                  data-testid="acervo-restaurar"
                >
                  {restaurar.isPending && restaurar.variables === s.id
                    ? t("Tirando do arquivo…")
                    : t("Tirar do arquivo")}
                </Button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
