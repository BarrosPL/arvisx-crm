"use client";

import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";

import { useT } from "@/hooks/i18n/useT";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Aviso } from "@/components/ui/aviso";
import { FlowArrow, Plus, Stack, UploadSimple } from "@/lib/ui/icons";
import { useFollowupFlows, type FollowupFlowPointerRow } from "@/hooks/followup/useFollowupFlows";
import type { FollowupFlowSurface } from "@/lib/followup/api-schemas";
import { filtrarFluxos } from "@/lib/followup/filtrar-fluxos";
import { ROTULO_DO_GATILHO, tipoDoGatilhoNaLista } from "@/lib/followup/rotulo-do-gatilho";
import { FlowsListFilters } from "./FlowsListFilters";
import { MenuDoFluxo } from "./MenuDoFluxo";
import { FlowStatusBadge } from "./FlowStatusBadge";
import { ImportFlowDialog } from "./ImportFlowDialog";
import { ModelosDialog } from "./ModelosDialog";
import { NewFlowDialog } from "./NewFlowDialog";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
import { AcaoPrincipalNoCelular } from "@/components/area/AcaoPrincipalNoCelular";
import { MaisAcoesDoTopo } from "@/components/area/FolhaDeOpcoes";
interface Props {
  initialData: FollowupFlowPointerRow[];
  canWrite: boolean;
  /** Recorte por superfície. Ausente = todos (comportamento atual). */
  surface?: FollowupFlowSurface;
  /**
   * 2ª passada do visual: id do lugar, no cabeçalho da página, onde os botões
   * (Importar, Começar de um modelo, Novo fluxo) moram no protótipo. Sem ele,
   * ficam na barra da lista, como antes.
   */
  alvoDasAcoes?: string;
  /** O que o protótipo põe entre a busca e a lista (ex.: o guia dos fluxos de atendimento). */
  entreFiltrosELista?: ReactNode;
}

/**
 * "Atualizado" como no protótipo: "hoje", "ontem" e, daí para trás, dia/mês
 * (com o ano só quando não é o ano corrente).
 */
export function formatUpdatedAt(
  iso: string,
  idioma: string,
  t: (texto: string) => string,
  agora: Date = new Date(),
): string {
  const d = new Date(iso);
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diferenca = Math.round((dia(agora) - dia(d)) / 86_400_000);
  if (diferenca === 0) return t("hoje");
  if (diferenca === 1) return t("ontem");
  return d.toLocaleDateString(idioma, {
    day: "2-digit",
    month: "2-digit",
    ...(d.getFullYear() === agora.getFullYear() ? {} : { year: "numeric" }),
  });
}

/**
 * A política de handoff em palavra de gente, para o cartão da lista (#3104).
 *
 * A coluna mostrava o valor CRU do banco (`pause`, `cancel`, `allow`) ao lado
 * de «Handoff» — com o perfil em espanhol, «Transferencia: pause». O `value`
 * gravado continua o mesmo; o seletor da barra de publicação mantém as frases
 * longas dele («Pausar durante handoff»), porque ali há espaço para explicar.
 */
const HANDOFF_EM_PALAVRA: Record<string, string> = {
  pause: "Pausa se uma pessoa assumir",
  cancel: "Cancela se uma pessoa assumir",
  allow: "Enviar com a conversa atribuída",
};

/** Rótulo do status na lista (o mesmo do `FlowStatusBadge`), para a busca casar com ele. */
const ROTULO_DO_STATUS: Record<string, string> = {
  draft: "Rascunho",
  active: "Publicado",
  disabled: "Desativado",
};

export function FlowsList({ initialData, canWrite, surface, alvoDasAcoes, entreFiltrosELista }: Props) {
  const tagDoIdioma = useTagDeIdioma();
  const t = useT();
  const { data } = useFollowupFlows({ initialData, ...(surface ? { surface } : {}) });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [modelosOpen, setModelosOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [query, setQuery] = useState("");
  const deAtendimento = surface === "atendimento";

  const flows = useMemo(() => data ?? [], [data]);
  // #4593: o casamento do termo e do status é de `lib/followup/filtrar-fluxos.ts`,
  // fora do componente e testável sem DOM. Os modelos continuam conferindo os
  // nomes da lista INTEIRA: um nome escondido pela busca segue ocupado.
  //
  // Em Follow-ups o termo casa também com o GATILHO, no rótulo do seletor da
  // tela de edição — em português e no idioma ativo. Nos fluxos de atendimento
  // o gatilho não arma nada (é sempre o padrão), e entrar com ele faria
  // «manual» achar a lista inteira.
  const filtered = useMemo(
    () =>
      filtrarFluxos(flows, {
        busca: query,
        status: "all",
        // Rodada de fidelidade: o protótipo não tem o seletor de status; o
        // status entra na busca (buscar "rascunho" traz os rascunhos).
        textosExtras: (flow: FollowupFlowPointerRow) => {
          const rotulo = ROTULO_DO_STATUS[flow.status];
          const doStatus = rotulo ? [rotulo] : [];
          if (deAtendimento) return doStatus;
          const tipo = tipoDoGatilhoNaLista(flow.trigger_kind);
          // Índice na tabela fechada (e não `t(variavel)`): o guarda de
          // i18n confere que todo valor dela tem espanhol.
          return tipo ? [...doStatus, ROTULO_DO_GATILHO[tipo], t(ROTULO_DO_GATILHO[tipo])] : doStatus;
        },
      }),
    [flows, query, deAtendimento, t],
  );
  // Cada superfície tem a SUA rota de editor: abrir um fluxo de atendimento não
  // pode jogar o usuário na lista de Follow-ups.
  const baseHref = deAtendimento ? "/app/ai/atendimento" : "/app/ai/followups";

  // ⚠️ "Começar de um modelo" vem ANTES de "Novo fluxo", e na tela vazia é o
  // botão cheio. Quem chega aqui numa instalação nova não sabe o que é nó, ramo
  // ou prazo de graça — mandá-lo para uma tela em branco é o caminho mais curto
  // para a clínica nunca ter follow-up nenhum. Desenhar do zero continua a um
  // clique, para quem já sabe o que quer.
  const modelosButton = (
    <Button onClick={() => setModelosOpen(true)} variant="outline" className="w-full sm:w-auto">
      <Stack size={14} aria-hidden /> {t("Começar de um modelo")}
    </Button>
  );

  const newFlowButton = (
    <Button
      onClick={() => setDialogOpen(true)}
      variant="default"
      className="w-full sm:w-auto"
    >
      <Plus size={14} aria-hidden />
      {deAtendimento ? t("Novo fluxo de atendimento") : t("Novo fluxo")}
    </Button>
  );

  // Importar fica ao lado de "Novo fluxo", sempre como botão secundário: é o
  // caminho de quem JÁ tem um fluxo pronto (exportado aqui ou em outra conta).
  const importButton = (
    <Button
      onClick={() => setImportOpen(true)}
      variant="outline"
      className="w-full sm:w-auto"
      data-testid="import-followup-flow"
    >
      <UploadSimple size={14} aria-hidden /> {deAtendimento ? t("Importar") : t("Importar fluxo")}
    </Button>
  );

  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (alvoDasAcoes) setAlvo(document.getElementById(alvoDasAcoes));
  }, [alvoDasAcoes]);
  // Celular (protótipo mobile-novo): nos fluxos de atendimento (#/atendimento/fluxos)
  // o rodapé fixo tem o par Importar + Novo fluxo de atendimento; nos Follow-ups
  // (#/agentes/followups, #/automacoes/followups) só Novo fluxo, e Importar fluxo
  // e Começar de um modelo vão para o "…" do topo (as MESMAS funções).
  const botoes = canWrite ? (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      {deAtendimento ? (
        <AcaoPrincipalNoCelular par testId="rodape-dos-fluxos">
          {importButton}
          {newFlowButton}
        </AcaoPrincipalNoCelular>
      ) : (
        <>
          <span className="contents max-lg:hidden">
            {importButton}
            {modelosButton}
          </span>
          <AcaoPrincipalNoCelular testId="rodape-dos-fluxos">{newFlowButton}</AcaoPrincipalNoCelular>
          <MaisAcoesDoTopo
            testId="mais-acoes-dos-fluxos"
            opcoes={[
              { chave: "importar", rotulo: t("Importar fluxo"), icone: <UploadSimple size={20} aria-hidden />, aoEscolher: () => setImportOpen(true) },
              { chave: "modelo", rotulo: t("Começar de um modelo"), icone: <Stack size={20} aria-hidden />, aoEscolher: () => setModelosOpen(true) },
            ]}
          />
        </>
      )}
    </div>
  ) : null;
  const botoesNoCabecalho = alvo && botoes ? createPortal(botoes, alvo) : null;

  // `key` fixa: os dois ramos abaixo têm filhos em posições diferentes (o vazio
  // tem o aviso e a faixa soltos; a lista, uma <div>). Pela chave o React acha o
  // MESMO diálogo nos dois, e a primeira importação não o remonta.
  const dialogos = canWrite && (
    <Fragment key="dialogos">
      <NewFlowDialog open={dialogOpen} onOpenChange={setDialogOpen} surface={surface} />
      <ImportFlowDialog open={importOpen} onOpenChange={setImportOpen} baseHref={baseHref} />
      {!deAtendimento && (
        <ModelosDialog
          open={modelosOpen}
          onOpenChange={setModelosOpen}
          nomesExistentes={flows.map((f) => f.name)}
        />
      )}
    </Fragment>
  );

  if (flows.length === 0) {
    return (
      <>
        {botoesNoCabecalho}
        <Aviso
          titulo={deAtendimento ? t("Nenhum fluxo de atendimento ainda") : t("Nenhum fluxo de follow-up ainda")}
          acoes={!alvo ? botoes : null}
        >
          {/* Protótipo: o aviso de vazio dos follow-ups é só o título. */}
          {deAtendimento
            ? t(
                "Os fluxos de atendimento cadastram as perguntas que a IA faz durante a conversa e o que acontece ao concluir — os dados ficam guardados por cliente.",
              )
            : null}
        </Aviso>
        {entreFiltrosELista}
        {dialogos}
      </>
    );
  }

  // Os diálogos ficam no MESMO lugar da árvore nos dois ramos — segundo filho do fragmento.
  // Dentro da <div> deste ramo, a primeira importação (a lista vai de 0 para 1) remontava o diálogo e o
  // resultado sumia: o que resolver antes de publicar e o link « Abrir o fluxo » nunca apareciam.
  //
  // 2ª passada do visual: a lista virou a TABELA do protótipo (`#/ia/followups`):
  // Nome, Status, Versão publicada, Handoff, Atualizado e as ações da linha.
  return (
    <>
    {botoesNoCabecalho}
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <FlowsListFilters
          query={query}
          onQueryChange={setQuery}
          buscaPeloGatilho={!deAtendimento}
        />
        {!alvo ? botoes : null}
      </div>

      {entreFiltrosELista}

      {filtered.length === 0 ? (
        <Aviso>{t("Nenhum fluxo corresponde aos filtros atuais.")}</Aviso>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <Table className={TABELA_LISTA_NO_CELULAR}>
            <TableHeader>
              {deAtendimento ? (
                <TableRow>
                  <TableHead>{t("Fluxo")}</TableHead>
                  <TableHead>{t("Etapas")}</TableHead>
                  {canWrite ? <TableHead><span className="sr-only">{t("Ações")}</span></TableHead> : null}
                </TableRow>
              ) : (
                <TableRow>
                  <TableHead>{t("Nome")}</TableHead>
                  <TableHead>{t("Status")}</TableHead>
                  <TableHead>{t("Versão publicada")}</TableHead>
                  <TableHead>{t("Handoff")}</TableHead>
                  <TableHead>{t("Atualizado")}</TableHead>
                  {canWrite ? <TableHead><span className="sr-only">{t("Ações")}</span></TableHead> : null}
                </TableRow>
              )}
            </TableHeader>
            <TableBody>
              {filtered.map((flow) => (
                <TableRow key={flow.id}>
                  <TableCell className="font-medium">
                    {/* Upstream 1.180: sem permissão de editar, o nome não vira link para uma tela que recusaria. */}
                    {canWrite ? (
                      <Link href={`${baseHref}/${flow.id}`} className="hover:underline" title={flow.name}>
                        {flow.name}
                      </Link>
                    ) : (
                      <span title={flow.name}>{flow.name}</span>
                    )}
                  </TableCell>
                  {deAtendimento ? (
                    <TableCell className="tabular-nums" data-testid="etapas-do-fluxo">
                      {typeof flow.etapas === "number" ? flow.etapas : "—"}
                    </TableCell>
                  ) : (
                    <>
                      <TableCell>
                        <FlowStatusBadge status={flow.status} />
                      </TableCell>
                      <TableCell data-testid="versao-publicada">
                        {flow.versao_publicada ? `v${flow.versao_publicada}` : flow.active_version_id ? t("publicada") : "—"}
                      </TableCell>
                      <TableCell>{t(HANDOFF_EM_PALAVRA[flow.handoff_policy] ?? flow.handoff_policy)}</TableCell>
                      <TableCell className="whitespace-nowrap">{formatUpdatedAt(flow.updated_at, tagDoIdioma, t)}</TableCell>
                    </>
                  )}
                  {canWrite ? (
                    <TableCell className="w-12 text-right">
                      <MenuDoFluxo flowId={flow.id} flowName={flow.name} listHref={baseHref} />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
    {dialogos}
    </>
  );
}
