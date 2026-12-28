"use client";
import { useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useT } from "@/hooks/i18n/useT";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { CaretDown, DotsThree, FileText, PencilSimple, Users } from "@/lib/ui/icons";
import { useWinLead, useEditLead } from "@/hooks/kanban/useUpdateLead";
import { useRegraDoMotivoDeGanho } from "@/hooks/kanban/useRegraDoMotivoDeGanho";
import { useBulkAction } from "@/hooks/kanban/useBulkAction";
import { usePropostaEnviadaDoLead } from "@/hooks/kanban/usePropostaEnviadaDoLead";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useAssignableAgents } from "@/hooks/kanban/useAssignableAgents";
import { usePermission } from "@/hooks/auth/AuthProvider";
import { RegistrarVendaDialog } from "@/components/vendas/RegistrarVendaDialog";
import { MOEDA_PADRAO } from "@/lib/money";
import { LoseLeadDialog } from "./LoseLeadDialog";
import { WinLeadDialog } from "./WinLeadDialog";
import { MoveToOtherPipelineDialog } from "./MoveToOtherPipelineDialog";
import { useChatFlutuante } from "./chat-flutuante/contexto";
import { EditLeadDialog } from "./EditLeadDialog";
import { RetomarComoNovoNegocioDialog } from "./RetomarComoNovoNegocioDialog";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import type { Lead } from "@/lib/types/leads";
import type { Stage } from "@/lib/kanban/types";
import type { EtapaDaBarra } from "@/lib/kanban/barra-de-etapas";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";
import { etapasParaMover, ordenarEtapasDoFunil } from "@/lib/kanban/ordem-das-etapas";
import { useQueryClient } from "@tanstack/react-query";
import { chaveDoQuadro } from "@/hooks/kanban/useBoard";
import type { BoardData } from "@/lib/kanban/types";
import { Folha, GrupoDaFolha, OpcaoDaFolha } from "@/components/crm-celular/Folha";
import { IconeDoCelular } from "@/components/crm-celular/icones";

interface KanbanCardActionsProps {
  lead: Lead;
  pipelineId: string;
  /** As etapas do funil para o "Mover para…" — o gesto do celular, onde arrastar disputa com a rolagem. */
  etapas?: Stage[];
  /** O mesmo caminho do arrasto (KanbanBoard), para cair nas mesmas janelas de campos e de motivo. */
  onMoverPara?: (lead: Lead, stageId: string) => void;
  /** "Abrir dossiê", o primeiro item do menu do protótipo: o mesmo gesto do clique no cartão. */
  onAbrirDossie?: () => void;
  /**
   * Onde as ações aparecem (fidelidade ao protótipo):
   * - `menu` (padrão): o "⋯" do cartão do funil;
   * - `gaveta`: a fileira da gaveta do lead — Editar, Responsável, Outro funil,
   *   Dossiê completo e o "⋯" com o resto (`DEAL_EXTRA` do protótipo);
   * - `desfecho`: os botões Perdido e Ganho do pé da gaveta.
   * As janelas (editar, perder, ganhar, outro funil, excluir) são as mesmas.
   */
  forma?: "menu" | "gaveta" | "desfecho" | "pagina" | "responsavel";
  /** `responsavel`: o nome de quem cuida hoje, no gatilho do seletor. */
  rotuloDoResponsavel?: string | null;
  /** Gaveta: o endereço do "Dossiê completo" (a página inteira do lead). */
  dossieHref?: string;
  /** Gaveta: a etapa onde "Retomar como novo" recomeça o negócio encerrado. */
  etapaDeRetomada?: string | null;
  /**
   * O cartão do funil no celular (protótipo `mobile-novo`): no lugar do menu,
   * duas folhas de baixo — "⋯" abre as ações do lead (título = nome) e o ícone
   * "Mover" abre "Mover {nome} para…", com as etapas e a contagem de cada uma e,
   * no grupo "Encerrar", Ganho e Perdido. Só vale com `forma="menu"`.
   */
  celular?: boolean;
  /**
   * Gaveta no celular (protótipo `mobile-novo`, "Mais ações do lead"): o "⋯"
   * sai da fileira e entra no topo da página do lead, neste elemento. O que ele
   * abre é o mesmo menu (Retomar como novo, Registrar venda, Excluir lead).
   */
  alvoDoMenuNoTopo?: HTMLElement | null;
  /** "Campos obrigatórios" do "⋯" do topo: abre e rola até os campos do lead. */
  aoAbrirCampos?: () => void;
}

export function KanbanCardActions({
  lead,
  pipelineId,
  etapas,
  onMoverPara,
  onAbrirDossie,
  forma = "menu",
  dossieHref,
  etapaDeRetomada,
  rotuloDoResponsavel,
  celular = false,
  alvoDoMenuNoTopo = null,
  aoAbrirCampos,
}: KanbanCardActionsProps) {
  const t = useT();
  const qc = useQueryClient();
  // Na tela do funil há o chat flutuante (`ChatFlutuanteProvider`); fora dela, `null`.
  const chat = useChatFlutuante();
  const [folhaAcoes, setFolhaAcoes] = useState(false);
  const [folhaDoTopo, setFolhaDoTopo] = useState(false);
  const [folhaMover, setFolhaMover] = useState(false);
  const [folhaResponsavel, setFolhaResponsavel] = useState(false);
  const [retomarOpen, setRetomarOpen] = useState(false);
  const [loseOpen, setLoseOpen] = useState(false);
  const [winOpen, setWinOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [vendaOpen, setVendaOpen] = useState(false);
  // B6 (teste da conta modelo): o servidor exigiu o motivo que a tela não
  // sabia que era exigido — a caixa abre, já exigindo, em vez do aviso sem saída.
  const [motivoExigidoPeloServidor, setMotivoExigidoPeloServidor] = useState(false);
  const winMutation = useWinLead(pipelineId, {
    onMotivoFaltando: () => {
      setMotivoExigidoPeloServidor(true);
      setWinOpen(true);
    },
  });
  // #5181: o funil manda no "pede o motivo?". Com lista cadastrada, a caixa
  // oferece a lista; com `won_reason_required`, ela não deixa fechar vazia;
  // sem um nem outro, o item fecha em um clique, como sempre fechou.
  const regraDoGanho = useRegraDoMotivoDeGanho(pipelineId);
  const editMutation = useEditLead(pipelineId);
  // Excluir um card é a mesma ação da barra de seleção, com um id só: mesma
  // rota, mesmo gate de papel, mesmo evento e auditoria.
  const bulk = useBulkAction(pipelineId);
  // D10: só consulta quando o diálogo de excluir abre — não é gasto em toda
  // renderização do card.
  const { data: propostaEnviada } = usePropostaEnviadaDoLead(lead.id, deleteOpen);
  // spec 13 §4: escrita no funil é agent+ — viewer não reatribui (a rota
  // PATCH também recusa; aqui é só não oferecer o que seria negado).
  const canAssign = usePermission("pipeline.move_card");
  const { data: members } = useAssignableMembers(canAssign);
  // A rota já devolve só agente ativo e não arquivado — é o picker.
  const { data: agents } = useAssignableAgents(canAssign);
  // Registrar venda: o piso do `POST /api/v1/vendas` (`requireRole("agent")`).
  // Abaixo dele o "+" levava a um diálogo que só terminava em 403.
  const podeRegistrarVenda = usePermission("vendas.registrar");
  /**
   * «Mover para…» — as MESMAS colunas do quadro, na MESMA ordem (#3874).
   *
   * Antes esta linha era `etapas.filter(e => e.id !== lead.stage_id)`: a ordem
   * era a do array que chegasse. Com a régua em `lib/kanban/ordem-das-etapas`,
   * reordenar em Configurações muda o quadro E este menu — e etapa desativada
   * (arquivada) deixa de ser oferecida como destino, porque reativá-la por aqui
   * seria desfazer o «desativar» do gestor sem ele ver.
   */
  const destinos = etapasParaMover(etapas ?? [], lead.stage_id);

  const reassignToUser = (ownerUserId: string | null) => {
    if (ownerUserId === lead.owner_user_id) return;
    editMutation.mutate({ leadId: lead.id, patch: { owner_user_id: ownerUserId } });
  };

  /** Transferir para um agente: o handler zera o dono humano e deriva owner_kind. */
  const reassignToAgent = (agentId: string) => {
    if (agentId === lead.owner_agent_id) return;
    editMutation.mutate({ leadId: lead.id, patch: { owner_agent_id: agentId } });
  };

  const marcarComoGanho = () => {
    // #5181: com lista ou com `won_reason_required`, a pergunta vem ANTES do
    // POST — é o que evita o 422 depois do clique.
    if (regraDoGanho.pergunta) {
      setWinOpen(true);
      return;
    }
    winMutation.mutate({ leadId: lead.id });
  };

  const clearOwner = () => {
    if (lead.owner_user_id === null && lead.owner_agent_id === null) return;
    editMutation.mutate({
      leadId: lead.id,
      patch: lead.owner_agent_id ? { owner_agent_id: null } : { owner_user_id: null },
    });
  };

  const itensDoResponsavel = (
    <>
      <DropdownMenuItem
        disabled={
          editMutation.isPending ||
          (lead.owner_user_id === null && lead.owner_agent_id === null)
        }
        onSelect={clearOwner}
      >
        {t("Sem responsável")}
      </DropdownMenuItem>
      {(members ?? []).length > 0 && <DropdownMenuSeparator />}
      {(members ?? []).map((m) => (
        <DropdownMenuItem
          key={m.user_id}
          disabled={editMutation.isPending || m.user_id === lead.owner_user_id}
          onSelect={() => reassignToUser(m.user_id)}
        >
          {rotuloDoMembro(m, t)}
        </DropdownMenuItem>
      ))}
      {(agents ?? []).length > 0 && <DropdownMenuSeparator />}
      {(agents ?? []).map((a) => (
        <DropdownMenuItem
          key={a.agent_id}
          disabled={editMutation.isPending || a.agent_id === lead.owner_agent_id}
          onSelect={() => reassignToAgent(a.agent_id)}
        >
          {a.name}
          {a.version_number != null && (
            <span className="ml-1.5 font-mono text-[10px] text-text-muted">
              v{a.version_number}
            </span>
          )}
        </DropdownMenuItem>
      ))}
    </>
  );

  const fileiraDaGaveta = (
    <div className="flex flex-wrap gap-1.5" data-testid="acoes-da-gaveta">
      <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
        <PencilSimple aria-hidden className="mr-1.5 !size-4" />
        {t("Editar")}
      </Button>
      {canAssign && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              <IconeDoMenu nome="user" pequeno className="mr-1.5" />
              {t("Responsável")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">{itensDoResponsavel}</DropdownMenuContent>
        </DropdownMenu>
      )}
      {canAssign && (
        <Button variant="outline" size="sm" onClick={() => setMoveOpen(true)}>
          <IconeDoMenu nome="route" pequeno className="mr-1.5" />
          {t("Outro funil")}
        </Button>
      )}
      {dossieHref && (
        <Button variant="outline" size="sm" asChild>
          <Link href={dossieHref} data-testid="dossie-expandir">
            <IconeDoMenu nome="file" pequeno className="mr-1.5" />
            {t("Dossiê completo")}
          </Link>
        </Button>
      )}
      {!alvoDoMenuNoTopo && (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" aria-label={t("Mais ações do lead")} className="px-2">
            <DotsThree size={18} weight="bold" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canAssign && lead.status && lead.status !== "open" && etapaDeRetomada && (
            <DropdownMenuItem onSelect={() => setRetomarOpen(true)}>
              {t("Retomar como novo")}
            </DropdownMenuItem>
          )}
          {podeRegistrarVenda && (
            <DropdownMenuItem data-testid="card-registrar-venda" onSelect={() => setVendaOpen(true)}>
              {t("Registrar venda")}
            </DropdownMenuItem>
          )}
          {canAssign && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-error-fg"
                disabled={bulk.isPending}
                onSelect={() => setDeleteOpen(true)}
              >
                {t("Excluir lead")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      )}
      {alvoDoMenuNoTopo &&
        createPortal(
          <button
            type="button"
            aria-label={t("Mais ações do lead")}
            data-testid="lead-mais-acoes-no-topo"
            onClick={() => setFolhaDoTopo(true)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-text hover:bg-surface-elevated"
          >
            <DotsThree size={22} weight="bold" aria-hidden />
          </button>,
          alvoDoMenuNoTopo,
        )}
      {alvoDoMenuNoTopo && (
        <Folha aberta={folhaDoTopo} aoMudar={setFolhaDoTopo} titulo={t("Mais ações do lead")}>
          {aoAbrirCampos && (
            <OpcaoDaFolha
              icone={<IconeDoMenu nome="list" />}
              rotulo={t("Campos obrigatórios")}
              aoTocar={() => {
                setFolhaDoTopo(false);
                aoAbrirCampos();
              }}
            />
          )}
          {canAssign && lead.status && lead.status !== "open" && etapaDeRetomada && (
            <OpcaoDaFolha
              icone={<IconeDoMenu nome="route" />}
              rotulo={t("Retomar como novo")}
              aoTocar={() => {
                setFolhaDoTopo(false);
                setRetomarOpen(true);
              }}
            />
          )}
          {podeRegistrarVenda && (
            <OpcaoDaFolha
              icone={<IconeDoMenu nome="plus" />}
              rotulo={t("Registrar venda")}
              testid="card-registrar-venda"
              aoTocar={() => {
                setFolhaDoTopo(false);
                setVendaOpen(true);
              }}
            />
          )}
          {canAssign && (
            <OpcaoDaFolha
              perigo
              icone={<IconeDoMenu nome="trash" />}
              rotulo={t("Excluir lead")}
              desabilitada={bulk.isPending}
              aoTocar={() => {
                setFolhaDoTopo(false);
                setDeleteOpen(true);
              }}
            />
          )}
        </Folha>
      )}
    </div>
  );

  const botoesDoDesfecho = canAssign && (lead.status ?? "open") === "open" ? (
    <div className="flex gap-2 border-t border-border pt-2" data-testid="desfecho-da-gaveta">
      <Button
        variant="outline"
        className="flex-1 text-error-fg"
        onClick={() => setLoseOpen(true)}
      >
        {t("Perdido")}
      </Button>
      <Button
        variant="outline"
        className="flex-1 text-success-fg"
        disabled={winMutation.isPending}
        onClick={marcarComoGanho}
      >
        <IconeDoMenu nome="trophy" pequeno className="mr-1.5" />
        {t("Ganho")}
      </Button>
    </div>
  ) : null;

  /** Cabeçalho do "Dossiê do lead": "Marcar como perdido" e "Ganho" (protótipo). */
  const botoesDaPagina =
    canAssign && (lead.status ?? "open") === "open" ? (
      <>
        <Button variant="outline" onClick={() => setLoseOpen(true)}>
          {t("Marcar como perdido")}
        </Button>
        <Button variant="primary" disabled={winMutation.isPending} onClick={marcarComoGanho}>
          <IconeDoMenu nome="trophy" className="mr-1.5" />
          {t("Ganho")}
        </Button>
      </>
    ) : null;

  /** O "Responsável" do dossiê: um seletor com quem cuida hoje. */
  const seletorDoResponsavel = canAssign ? (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-testid="dossie-responsavel"
          className="flex h-10 w-full items-center justify-between rounded-md border border-border-control bg-surface px-3 text-sm text-text hover:bg-surface-elevated"
        >
          <span className="truncate">{rotuloDoResponsavel || t("Sem responsável")}</span>
          <CaretDown size={16} aria-hidden className="shrink-0 text-text-muted" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">{itensDoResponsavel}</DropdownMenuContent>
    </DropdownMenu>
  ) : (
    <span className="text-sm">{rotuloDoResponsavel || t("Sem responsável")}</span>
  );

  return (
    /*
      A BARREIRA DE CLIQUE DO CARD — `display: contents`, não uma caixa.
      O card inteiro tem `onClick={handleClick}`
      (`components/kanban/KanbanCard.tsx`), e `decidirClique` NÃO inspeciona o
      alvo: qualquer clique que suba até lá abre o dossiê do lead. Os três
      diálogos daqui e o menu são renderizados em PORTAL, e portal do React
      propaga evento pela ÁRVORE REACT — ou seja, pelo card. Medido em jsdom
      antes desta linha: clicar no overlay da confirmação de excluir — o gesto
      padrão de desistir — abria o dossiê ATRÁS de uma janela que nem fecha (o
      `AlertDialog` não fecha por clique fora, de propósito).
      `display: contents` não cria caixa: o layout do card não muda, e a árvore
      React passa a interceptar os cliques de todo overlay portado daqui.
      Vigiado por `tests/unit/kanban-card-excluir.test.tsx`, com o controle
      positivo de que clicar no CARD continua abrindo o dossiê.
    */
    <span className="contents" onClick={(e) => e.stopPropagation()}>
      {forma === "gaveta" && fileiraDaGaveta}
      {forma === "desfecho" && botoesDoDesfecho}
      {forma === "pagina" && botoesDaPagina}
      {forma === "responsavel" && seletorDoResponsavel}
      {forma === "menu" && celular && (
        <>
          <button
            type="button"
            aria-label={t("Ações do negócio")}
            onClick={() => setFolhaAcoes(true)}
            className="relative z-[1] grid size-11 place-items-center rounded-full text-text-subtle active:bg-surface-elevated"
          >
            <IconeDoMenu nome="more" pequeno />
          </button>
          {onMoverPara && (etapas?.length ?? 0) > 1 && (
            <button
              type="button"
              data-testid="card-mover"
              aria-label={`${t("Mover")} ${lead.title} ${t("para outra etapa")}`}
              onClick={() => setFolhaMover(true)}
              className="relative grid size-11 place-items-center rounded-full text-text-subtle active:bg-surface-elevated"
            >
              <IconeDoCelular nome="move" tamanho={16} />
            </button>
          )}
          <Folha aberta={folhaAcoes} aoMudar={setFolhaAcoes} titulo={lead.contact_name ?? lead.title}>
            <div role="menu" aria-label={t("Ações do negócio")}>
              {onAbrirDossie && (
                <OpcaoDaFolha
                  icone={<IconeDoMenu nome="file" />}
                  rotulo={t("Abrir dossiê")}
                  aoTocar={() => {
                    setFolhaAcoes(false);
                    onAbrirDossie();
                  }}
                />
              )}
              <OpcaoDaFolha
                icone={<IconeDoCelular nome="edit" />}
                rotulo={t("Editar")}
                aoTocar={() => {
                  setFolhaAcoes(false);
                  setEditOpen(true);
                }}
              />
              {canAssign && (
                <OpcaoDaFolha
                  icone={<IconeDoMenu nome="user" />}
                  rotulo={t("Responsável")}
                  aoTocar={() => {
                    setFolhaAcoes(false);
                    setFolhaResponsavel(true);
                  }}
                />
              )}
              <OpcaoDaFolha
                icone={<IconeDoMenu nome="trophy" />}
                rotulo={t("Marcar como ganho")}
                desabilitada={winMutation.isPending}
                aoTocar={() => {
                  setFolhaAcoes(false);
                  marcarComoGanho();
                }}
              />
              <OpcaoDaFolha
                icone={<IconeDoCelular nome="x" />}
                rotulo={t("Marcar como perdido")}
                aoTocar={() => {
                  setFolhaAcoes(false);
                  setLoseOpen(true);
                }}
              />
              {podeRegistrarVenda && (
                <OpcaoDaFolha
                  icone={<IconeDoMenu nome="money" />}
                  rotulo={t("Registrar venda")}
                  testid="card-registrar-venda"
                  aoTocar={() => {
                    setFolhaAcoes(false);
                    setVendaOpen(true);
                  }}
                />
              )}
              {canAssign && (
                <OpcaoDaFolha
                  icone={<IconeDoMenu nome="route" />}
                  rotulo={t("Levar para outro funil")}
                  aoTocar={() => {
                    setFolhaAcoes(false);
                    setMoveOpen(true);
                  }}
                />
              )}
              {lead.conversa && (
                <OpcaoDaFolha
                  icone={<IconeDoMenu nome="inbox" />}
                  rotulo={t("Abrir conversa no Inbox")}
                  href={`/app/inbox?id=${lead.conversa.id}`}
                />
              )}
              {canAssign && (
                <OpcaoDaFolha
                  icone={<IconeDoCelular nome="trash" />}
                  rotulo={t("Excluir")}
                  perigo
                  desabilitada={bulk.isPending}
                  aoTocar={() => {
                    setFolhaAcoes(false);
                    setDeleteOpen(true);
                  }}
                />
              )}
            </div>
          </Folha>
          {canAssign && (
            <Folha aberta={folhaResponsavel} aoMudar={setFolhaResponsavel} titulo={t("Responsável pelo lead")}>
              <GrupoDaFolha>{t("Quem cuida")}</GrupoDaFolha>
              <div role="menu" aria-label={t("Responsável pelo lead")}>
                {(members ?? []).map((m) => (
                  <OpcaoDaFolha
                    key={m.user_id}
                    icone={<IconeDoMenu nome="user" />}
                    rotulo={rotuloDoMembro(m, t)}
                    atual={m.user_id === lead.owner_user_id}
                    desabilitada={editMutation.isPending}
                    aoTocar={() => {
                      reassignToUser(m.user_id);
                      setFolhaResponsavel(false);
                    }}
                  />
                ))}
                {(agents ?? []).map((a) => (
                  <OpcaoDaFolha
                    key={a.agent_id}
                    icone={<IconeDoMenu nome="agentes" />}
                    rotulo={a.name}
                    detalhe={t("agente de IA")}
                    atual={a.agent_id === lead.owner_agent_id}
                    desabilitada={editMutation.isPending}
                    aoTocar={() => {
                      reassignToAgent(a.agent_id);
                      setFolhaResponsavel(false);
                    }}
                  />
                ))}
                <OpcaoDaFolha
                  icone={<IconeDoCelular nome="x" />}
                  rotulo={t("Sem responsável")}
                  atual={lead.owner_user_id === null && lead.owner_agent_id === null}
                  desabilitada={editMutation.isPending}
                  aoTocar={() => {
                    clearOwner();
                    setFolhaResponsavel(false);
                  }}
                />
              </div>
            </Folha>
          )}
          {onMoverPara && (
            <FolhaMover
              aberta={folhaMover}
              aoMudar={setFolhaMover}
              lead={lead}
              etapas={etapas ?? []}
              leadsDoFunil={qc.getQueryData<BoardData>(chaveDoQuadro(pipelineId))?.leads ?? []}
              aoMover={(stageId) => {
                setFolhaMover(false);
                onMoverPara(lead, stageId);
              }}
              aoGanhar={() => {
                setFolhaMover(false);
                marcarComoGanho();
              }}
              aoPerder={() => {
                setFolhaMover(false);
                setLoseOpen(true);
              }}
            />
          )}
        </>
      )}
      {forma === "menu" && !celular && (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            // Visível por padrão e escondido até o hover SÓ onde existe hover:
            // no toque não há hover, e `opacity-0` deixava o menu inalcançável.
            // Mesmo padrão de `components/inbox/MessageBubble.tsx`.
            // Abaixo de `lg` a área de toque cresce 8px para cada lado (28 → 44px)
            // sem o card crescer: o respiro do card (10px em cima, 12px à
            // direita) é maior que a expansão, então o `overflow-hidden` não a corta.
            className="relative h-7 w-7 shrink-0 max-lg:before:absolute max-lg:before:-inset-2 max-lg:before:content-['']"
            onClick={(e) => e.stopPropagation()}
            aria-label={t("Ações do negócio")}
          >
            <DotsThree size={16} weight="bold" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          onClick={(e) => e.stopPropagation()}
        >
          {onAbrirDossie && (
            <DropdownMenuItem onSelect={onAbrirDossie}>
              <FileText size={14} className="mr-2" /> {t("Abrir dossiê")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onSelect={() => {
              setEditOpen(true);
            }}
          >
            <PencilSimple size={14} className="mr-2" /> {t("Editar")}
          </DropdownMenuItem>
          {canAssign && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <Users size={14} className="mr-2" /> {t("Responsável")}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {itensDoResponsavel}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          <DropdownMenuItem
            disabled={winMutation.isPending}
            onSelect={marcarComoGanho}
          >
            {t("Marcar como ganho")}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setLoseOpen(true);
            }}
          >
            {t("Marcar como perdido")}
          </DropdownMenuItem>
          {/* O "+" de registrar venda saiu da face do cartão (o protótipo não
              o tem) e mora aqui, atrás do mesmo piso de papel. */}
          {podeRegistrarVenda && (
            <DropdownMenuItem data-testid="card-registrar-venda" onSelect={() => setVendaOpen(true)}>
              {t("Registrar venda")}
            </DropdownMenuItem>
          )}
          {canAssign && onMoverPara && destinos.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{t("Mover para…")}</DropdownMenuLabel>
              {destinos.map((e) => (
                <DropdownMenuItem
                  key={e.id}
                  className="min-h-11 lg:min-h-0"
                  onSelect={() => onMoverPara(lead, e.id)}
                >
                  {e.name}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
            </>
          )}
          {/*
            `canAssign` já É `usePermission("pipeline.move_card")` — a MESMA
            permissão que `POST /api/v1/leads/[id]/clone` exige no servidor
            (`requireRole("agent")`). Mostrar o item a quem o servidor
            recusaria seria prometer o que não se cumpre.
          */}
          {canAssign && (
            <DropdownMenuItem
              onSelect={() => {
                setMoveOpen(true);
              }}
            >
              {t("Levar para outro funil")}
            </DropdownMenuItem>
          )}
          {/* "Abrir conversa" do protótipo: a conversa mais recente do contato.
              ArvisX: o cartão Órbita não tem a prévia da última mensagem do
              upstream (ela mora na gaveta, ver docs/arvisx/visual/PLANO.md), então
              o chat flutuante do upstream (v1.160) entra por AQUI: no funil o item
              abre a janela por cima do quadro, sem navegar; fora dele (sem o
              provider) segue o elo para o Inbox de sempre. */}
          {lead.conversa && chat && (
            <DropdownMenuItem
              data-abre="chat-flutuante"
              title={t("Abrir esta conversa aqui, sem sair do funil")}
              onSelect={() => {
                if (lead.conversa) chat.abrir(lead.conversa.id);
              }}
            >
              {t("Abrir conversa")}
            </DropdownMenuItem>
          )}
          {lead.conversa && !chat && (
            <DropdownMenuItem asChild>
              <Link href={`/app/inbox?id=${lead.conversa.id}`} data-abre="inbox">
                {t("Abrir conversa")}
              </Link>
            </DropdownMenuItem>
          )}
          {canAssign && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-error-fg"
                disabled={bulk.isPending}
                onSelect={() => {
                  setDeleteOpen(true);
                }}
              >
                {t("Excluir")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      )}

      {/*
        `AlertDialog`, e não `Dialog`: é o padrão que
        `docs/doctrine/destrutivo-pede-confirmacao.md` (§Como aplicar) fixa para
        o clique que apaga trabalho, o mesmo de `DeleteFollowupFlowButton`. A
        diferença não é cosmética — o `Dialog` comum fecha ao clicar fora, e
        fechar por engano é justamente o gesto que a confirmação existe para
        impedir.
      */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            {/*
              A pergunta inteira mora no dicionário: o "¿" de abertura do
              espanhol não existe no português, então colar `t("Excluir")` num
              `"?"` no componente deixava a tela em espanhol só com o
              fechamento. Mesma forma da confirmação do lote (#5385).
            */}
            <AlertDialogTitle>{t('Excluir "{titulo}"?').replace("{titulo}", () => lead.title)}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "O card sai do funil com o histórico de atividades. O contato e as conversas continuam. Esta ação não pode ser desfeita.",
              )}
              {propostaEnviada && (
                <>
                  {" "}
                  {t("O negócio some; a proposta")} {String(propostaEnviada.numero).padStart(4, "0")}/
                  {propostaEnviada.ano} {t("continua em Propostas")}.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            {/*
              `preventDefault` porque o `AlertDialogAction` fecha o diálogo no
              próprio clique: sem ele a janela sumiria ANTES de o servidor
              responder, e um erro chegaria sobre uma tela que já diz "pronto".
              Quem fecha é o `onSuccess`; quem impede o envio em dobro enquanto
              isso é o `disabled`.
            */}
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              disabled={bulk.isPending}
              onClick={(e) => {
                e.preventDefault();
                bulk.mutate(
                  { action: "delete", lead_ids: [lead.id], params: {} },
                  { onSuccess: () => setDeleteOpen(false) },
                );
              }}
            >
              {t("Excluir")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Cada diálogo só existe aberto (#4788): fechados, eram três diálogos
          com hooks próprios em CADA card do quadro. */}
      {loseOpen && (
        <LoseLeadDialog
          open={loseOpen}
          onOpenChange={setLoseOpen}
          leadId={lead.id}
          leadLabel={lead.title}
          pipelineId={pipelineId}
        />
      )}
      {winOpen && (
        <WinLeadDialog
          open={winOpen}
          onOpenChange={setWinOpen}
          leadId={lead.id}
          pipelineId={pipelineId}
          leadLabel={lead.title}
          motivos={regraDoGanho.motivos}
          exigido={regraDoGanho.exigido || motivoExigidoPeloServidor}
        />
      )}
      {moveOpen && (
        <MoveToOtherPipelineDialog
          open={moveOpen}
          onOpenChange={setMoveOpen}
          leadId={lead.id}
          pipelineId={pipelineId}
        />
      )}
      {vendaOpen && (
        <RegistrarVendaDialog
          open
          onOpenChange={setVendaOpen}
          leadId={lead.id}
          titulo={lead.title}
          moeda={(lead.currency ?? MOEDA_PADRAO).toUpperCase()}
        />
      )}
      {retomarOpen && etapaDeRetomada && (
        <RetomarComoNovoNegocioDialog
          open
          onOpenChange={setRetomarOpen}
          leadId={lead.id}
          stageId={etapaDeRetomada}
          pipelineId={pipelineId}
        />
      )}
      {editOpen && (
        <EditLeadDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          lead={lead}
          pipelineId={pipelineId}
        />
      )}
    </span>
  );
}

/**
 * "Mover {nome} para…" (folha do protótipo de celular): as etapas abertas do
 * funil, cada uma com quantos leads tem; a atual marcada e sem toque. No grupo
 * "Encerrar", Ganho e Perdido. Quando o funil tem etapa de ganho (ou de perda),
 * o toque MOVE para ela, pelo mesmo caminho do "Mover para…" do computador
 * (campos obrigatórios, motivo da perda); sem essa etapa, abre o ganho e a
 * perda do próprio lead.
 */
export function FolhaMover({
  aberta,
  aoMudar,
  lead,
  etapas,
  leadsDoFunil,
  aoMover,
  aoGanhar,
  aoPerder,
}: {
  aberta: boolean;
  aoMudar: (v: boolean) => void;
  lead: Lead;
  etapas: Stage[];
  leadsDoFunil: Lead[];
  aoMover: (stageId: string) => void;
  /** Sem etapa de ganho/perda no funil: quem chama decide; sem ele, a opção some. */
  aoGanhar?: () => void;
  aoPerder?: () => void;
}) {
  const t = useT();
  const vivas = ordenarEtapasDoFunil(etapas).filter((e) => !e.is_archived);
  const abertas = vivas.filter((e) => !e.is_won && !e.is_lost);
  const ganho = vivas.find((e) => e.is_won && e.id !== lead.stage_id);
  const perda = vivas.find((e) => e.is_lost && e.id !== lead.stage_id);
  const quantos = (id: string) => leadsDoFunil.filter((l) => l.stage_id === id).length;
  const nome = (lead.contact_name ?? lead.title).split(" ")[0] ?? "";
  return (
    <Folha
      aberta={aberta}
      aoMudar={aoMudar}
      titulo={t("Mover {nome} para…").replace("{nome}", () => nome)}
      testid="folha-mover"
    >
      <div role="menu" aria-label={t("Mover para…")}>
        {abertas.map((e) => {
          const atual = e.id === lead.stage_id;
          const n = quantos(e.id);
          const contagem = `${n} ${n === 1 ? t("lead") : t("leads")}`;
          return (
            <OpcaoDaFolha
              key={e.id}
              icone={atual ? <IconeDoCelular nome="check" /> : <IconeDoMenu nome="funil" />}
              rotulo={e.name}
              ariaLabel={e.name}
              detalhe={atual ? `${t("Etapa atual")} · ${contagem}` : contagem}
              atual={atual}
              aoTocar={() => aoMover(e.id)}
            />
          );
        })}
      </div>
      {(ganho || aoGanhar || perda || aoPerder) && <GrupoDaFolha>{t("Encerrar")}</GrupoDaFolha>}
      <div role="menu" aria-label={t("Encerrar")}>
        {(ganho || aoGanhar) && (
        <OpcaoDaFolha
          icone={<IconeDoMenu nome="trophy" />}
          rotulo={t("Ganho")}
          aoTocar={() => (ganho ? aoMover(ganho.id) : aoGanhar?.())}
        />
        )}
        {(perda || aoPerder) && (
        <OpcaoDaFolha
          icone={<IconeDoCelular nome="x" />}
          rotulo={t("Perdido")}
          perigo
          aoTocar={() => (perda ? aoMover(perda.id) : aoPerder?.())}
        />
        )}
      </div>
    </Folha>
  );
}

/**
 * "Mover etapa" da página do lead no celular (protótipo `mobile-novo`): o
 * botão embaixo da barra de etapas abre a MESMA folha "Mover {nome} para…" do
 * cartão. A troca passa pelo `onMudarEtapa` da tela, que já cuida do motivo de
 * perda e dos campos obrigatórios.
 */
export function MoverEtapaNoCelular({
  lead,
  etapas,
  pipelineId,
  onMudarEtapa,
}: {
  lead: Lead;
  /** As etapas da barra do dossiê, já na ordem do funil. */
  etapas: EtapaDaBarra[];
  pipelineId: string;
  onMudarEtapa: (stageId: string) => void;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [aberta, setAberta] = useState(false);
  const quadro = qc.getQueryData<BoardData>(chaveDoQuadro(pipelineId));
  // A folha pede a etapa inteira; com o quadro em cache vêm as do quadro, e sem
  // ele as da barra, na ordem em que chegaram (a barra já não traz arquivadas).
  const etapasDaFolha: Stage[] = etapas.map(
    (e, i) =>
      quadro?.stages.find((s) => s.id === e.id) ??
      ({ ...e, position: i, is_archived: false, is_won: !!e.is_won, is_lost: !!e.is_lost } as Stage),
  );
  return (
    <>
      <button
        type="button"
        onClick={() => setAberta(true)}
        data-testid="mover-etapa-no-celular"
        className="inline-flex h-10 w-fit items-center gap-2 rounded-[10px] border border-border-control bg-surface px-3.5 text-sm font-semibold text-text active:bg-surface-elevated"
      >
        <IconeDoCelular nome="move" tamanho={18} />
        {t("Mover etapa")}
      </button>
      <FolhaMover
        aberta={aberta}
        aoMudar={setAberta}
        lead={lead}
        etapas={etapasDaFolha}
        leadsDoFunil={quadro?.leads ?? []}
        aoMover={(stageId) => {
          setAberta(false);
          onMudarEtapa(stageId);
        }}
        // Sem etapa de ganho/perda no funil, Ganho/Perdido saem desta folha:
        // o desfecho mora nos botões Perdido/Ganho do pé da mesma tela.
      />
    </>
  );
}
