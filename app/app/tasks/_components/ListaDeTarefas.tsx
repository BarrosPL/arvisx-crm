"use client";

import Link from "next/link";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useUser } from "@/hooks/auth/AuthProvider";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import type { Sector } from "@/hooks/team/useSectors";
import { COR_DA_PRIORIDADE, ESTILO_DA_URGENCIA } from "./estilo-da-prioridade";
import { SeloDeSetor } from "./SeloDeSetor";
import {
  agrupaPorPrazo,
  calcularUrgenciaDoPrazo,
  estaEncerrada,
  type FaixaDePrazo,
  type PrioridadeDaTarefa,
  type Tarefa,
} from "@/lib/tarefas/tipos";
import { Check, DotsThree, Kanban, PencilSimple, Trash, UserCircle } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";
import { Folha, OpcaoDaFolha } from "@/components/crm-celular/Folha";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";

const SEM_SETOR: ReadonlyMap<string, Sector> = new Map();

interface Props {
  tarefas: Tarefa[];
  podeEditar: boolean;
  aoAlternarConcluida: (tarefa: Tarefa) => Promise<unknown>;
  aoEditar: (tarefa: Tarefa) => void;
  aoApagar: (tarefa: Tarefa) => Promise<unknown>;
  /**
   * Mostrar de qual negócio é cada tarefa, com o atalho para ele. A tela de
   * Tarefas mostra; o dossiê não — lá dentro todas são do mesmo negócio, e
   * repetir o nome dele em cada linha só tomaria espaço.
   */
  mostrarNegocio?: boolean;
  /**
   * Os setores por id, para dar NOME ao que o servidor decidiu (#4883): a
   * tarefa chega com `setor: { id, origem }`, e é aqui que o id vira chip.
   * Quem monta é a tela de Tarefas, que já busca setores e equipe — e só com o
   * módulo opcional ligado (doc 213). Ausente = sem chip: a lista do painel do
   * inbox e a do dossiê não pedem setores a ninguém.
   */
  setores?: ReadonlyMap<string, Sector>;
  /**
   * Design "Órbita" da tela de Tarefas: cada faixa vira um cartão com o título e
   * a contagem dentro ("Atrasadas (1)"), como o `K.card` do protótipo. O painel
   * do inbox e o dossiê continuam com a lista compacta de sempre.
   */
  emCartoes?: boolean;
}

function Linha({
  tarefa,
  podeEditar,
  aoAlternarConcluida,
  aoEditar,
  aoApagar,
  mostrarNegocio,
  nomeDoResponsavel,
  setores,
}: {
  tarefa: Tarefa;
  podeEditar: boolean;
  aoAlternarConcluida: (t: Tarefa) => Promise<unknown>;
  aoEditar: (t: Tarefa) => void;
  aoApagar: (t: Tarefa) => Promise<unknown>;
  mostrarNegocio: boolean;
  /** Já resolvido por quem monta a lista; `null` = sem responsável conhecido. */
  nomeDoResponsavel: string | null;
  setores: ReadonlyMap<string, Sector>;
}) {
  const t = useT();
  const tag = useTagDeIdioma();
  const [ocupada, setOcupada] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const encerrada = estaEncerrada(tarefa);
  const urgencia = calcularUrgenciaDoPrazo(tarefa);
  const estiloUrgencia = ESTILO_DA_URGENCIA[urgencia];

  const rotuloDaPrioridade: Record<PrioridadeDaTarefa, string> = {
    low: t("Baixa"),
    medium: t("Média"),
    high: t("Alta"),
    urgent: t("Urgente"),
  };

  async function comBloqueio(acao: () => Promise<unknown>) {
    setOcupada(true);
    try {
      await acao();
    } finally {
      setOcupada(false);
    }
  }

  return (
    <div
      className={cn(
        "group flex items-start gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/40",
        encerrada && "opacity-60",
      )}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={encerrada}
        aria-label={encerrada ? t("Reabrir a tarefa") : t("Marcar como concluída")}
        disabled={ocupada || !podeEditar}
        onClick={() => comBloqueio(() => aoAlternarConcluida(tarefa))}
        className={cn(
          // O `before` estende a área de toque a 44px sem crescer o desenho de 16px.
          "relative mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition-colors pointer-coarse:before:absolute pointer-coarse:before:-inset-3.5 pointer-coarse:before:content-['']",
          encerrada
            ? "border-primary bg-primary text-primary-foreground"
            : "border-muted-foreground/40 hover:border-primary",
        )}
      >
        {encerrada ? <Check size={12} weight="bold" aria-hidden /> : null}
      </button>

      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "text-sm font-medium",
            encerrada && "text-muted-foreground line-through",
          )}
        >
          {tarefa.title}
        </p>
        {tarefa.description ? (
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{tarefa.description}</p>
        ) : null}

        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 font-medium",
              COR_DA_PRIORIDADE[tarefa.priority],
            )}
          >
            {rotuloDaPrioridade[tarefa.priority]}
          </span>
          {/* A ROTINA (#4595): a série e cada ocorrência que ela gerou levam o
              mesmo selo, e é por ele que se vê que são a mesma rotina sem abrir
              uma por uma. A próxima herda `recurrence_source_id`, e a série é a
              linha que carrega a regra — as duas condições são o mesmo "faz
              parte de uma rotina", e por isso o mesmo selo. */}
          {tarefa.recurrence || tarefa.recurrence_source_id ? (
            <span className="rounded-full border border-border px-2 py-0.5 text-muted-foreground">
              {t("Rotina")}
            </span>
          ) : null}
          <span
            className={cn(
              "flex items-center gap-1",
              estiloUrgencia.textoPrazo,
            )}
          >
            {estiloUrgencia.icone ? (
              <span aria-hidden>{estiloUrgencia.icone}</span>
            ) : null}
            {tarefa.due_date
              ? new Date(tarefa.due_date).toLocaleString(tag, {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : t("Sem prazo")}
          </span>
          {nomeDoResponsavel ? (
            <span className="flex items-center gap-1 text-muted-foreground">
              <UserCircle size={12} aria-hidden />
              {nomeDoResponsavel}
            </span>
          ) : null}
          <SeloDeSetor setor={tarefa.setor} setores={setores} />
          {mostrarNegocio && tarefa.lead ? (
            <Link
              href={`/app/leads/${tarefa.lead.id}`}
              className="flex min-w-0 max-w-[16rem] items-center gap-1 text-muted-foreground hover:text-foreground hover:underline"
              title={tarefa.lead.title}
            >
              <Kanban size={12} aria-hidden className="shrink-0" />
              <span className="truncate">{tarefa.lead.title}</span>
            </Link>
          ) : null}
        </div>
      </div>

      {podeEditar ? (
        // Escondidas até o hover SÓ onde existe hover: no toque elas ficavam
        // invisíveis. Mesma regra de `components/kanban/KanbanCardActions.tsx`.
        <div className="flex shrink-0 items-center gap-1 transition-opacity focus-within:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100">
          <Button
            variant="ghost"
            size="icon"
            className="lg:h-7 lg:w-7"
            aria-label={t("Editar a tarefa")}
            onClick={() => aoEditar(tarefa)}
          >
            <PencilSimple size={14} aria-hidden />
          </Button>
          {/*
            Confirmação em DOIS TOQUES no lugar de `confirm()`, que era o do
            original: `window.confirm` é bloqueado em iframe, ignora o tema e
            não passa por `t()` — o texto sai no idioma do navegador, não no da
            organização.
          */}
          {confirmando ? (
            <Button
              variant="destructive"
              size="sm"
              className="px-2 text-[11px] lg:h-7"
              disabled={ocupada}
              onClick={() => comBloqueio(() => aoApagar(tarefa))}
            >
              {t("Confirmar")}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              className="lg:h-7 lg:w-7"
              aria-label={t("Apagar a tarefa")}
              onClick={() => setConfirmando(true)}
              onBlur={() => setConfirmando(false)}
            >
              <Trash size={14} aria-hidden />
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}

/**
 * A LINHA DA TAREFA COMO O PROTÓTIPO (fidelidade 22/12), só na tela de
 * Tarefas (`emCartoes`): caixa de marcar, título (com "Rotina" ao lado),
 * "responsável · prazo · negócio" numa linha cinza, à direita o setor e a
 * prioridade em etiquetas, e o menu "⋯" com Marcar como concluída, Editar e
 * Apagar. O painel do inbox e o dossiê seguem com `Linha`.
 */
const ETIQUETA = "inline-flex h-6 shrink-0 items-center rounded-[5px] px-2 text-xs leading-none whitespace-nowrap";
const ETIQUETA_DA_PRIORIDADE: Record<PrioridadeDaTarefa, string> = {
  low: "bg-surface-elevated font-semibold text-text-muted",
  medium: "bg-info-bg font-[650] text-info-fg",
  high: "bg-warning-bg font-[650] text-warning-fg",
  urgent: "bg-error-bg font-[650] text-error-fg",
};

function prazoCurto(iso: string, faixa: FaixaDePrazo, tag: string, t: (s: string) => string): string {
  const d = new Date(iso);
  const hoje = new Date();
  const inicio = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((inicio(d) - inicio(hoje)) / 86_400_000);
  const hora = d.toLocaleTimeString(tag, { hour: "2-digit", minute: "2-digit" });
  if (dias === 0) return hora;
  if (dias === -1) return t("ontem");
  if (faixa === "esta_semana" && dias > 0 && dias < 7) {
    return `${d.toLocaleDateString(tag, { weekday: "short" }).replace(".", "")} ${hora}`;
  }
  return d.toLocaleDateString(tag, { day: "2-digit", month: "2-digit" });
}

function LinhaDoPrototipo({
  tarefa,
  faixa,
  podeEditar,
  aoAlternarConcluida,
  aoEditar,
  aoApagar,
  mostrarNegocio,
  nomeDoResponsavel,
  setores,
}: {
  tarefa: Tarefa;
  faixa: FaixaDePrazo;
  podeEditar: boolean;
  aoAlternarConcluida: (t: Tarefa) => Promise<unknown>;
  aoEditar: (t: Tarefa) => void;
  aoApagar: (t: Tarefa) => Promise<unknown>;
  mostrarNegocio: boolean;
  nomeDoResponsavel: string | null;
  setores: ReadonlyMap<string, Sector>;
}) {
  const t = useT();
  const tag = useTagDeIdioma();
  const [ocupada, setOcupada] = useState(false);
  const [apagando, setApagando] = useState(false);
  const celular = useTelaDeCelular();
  const [folhaDeAcoes, setFolhaDeAcoes] = useState(false);
  const encerrada = estaEncerrada(tarefa);

  const rotuloDaPrioridade: Record<PrioridadeDaTarefa, string> = {
    low: t("Baixa"),
    medium: t("Média"),
    high: t("Alta"),
    urgent: t("Urgente"),
  };

  async function comBloqueio(acao: () => Promise<unknown>) {
    setOcupada(true);
    try {
      await acao();
    } finally {
      setOcupada(false);
    }
  }

  const setor = tarefa.setor ? setores.get(tarefa.setor.id) : undefined;
  const prazo = tarefa.due_date ? prazoCurto(tarefa.due_date, faixa, tag, t) : t("Sem prazo");

  return (
    <li
      className={cn(
        "flex min-h-14 items-center gap-3 border-b border-border px-4 py-3 last:border-b-0 hover:bg-surface-elevated",
        encerrada && "opacity-60",
      )}
    >
      {/* O desenho é a caixa de 18px do protótipo; o ALVO de toque é o rótulo em
          volta, com 44px (o dedo erra por ~20px), e a margem negativa devolve o
          espaço para a linha não mudar de tamanho. */}
      <label className="-m-[13px] flex shrink-0 cursor-pointer items-center justify-center p-[13px]">
        <input
          type="checkbox"
          checked={encerrada}
          aria-label={encerrada ? t("Reabrir a tarefa") : t("Marcar como concluída")}
          disabled={ocupada || !podeEditar}
          onChange={() => comBloqueio(() => aoAlternarConcluida(tarefa))}
          className="size-[18px] shrink-0 cursor-pointer accent-[var(--color-accent)] disabled:cursor-default"
        />
      </label>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <p
            className={cn(
              "truncate text-sm font-semibold text-text",
              encerrada && "text-text-muted line-through",
            )}
            title={tarefa.description ?? undefined}
          >
            {tarefa.title}
          </p>
          {/* A ROTINA (#4595): a série e cada ocorrência levam o mesmo selo. */}
          {tarefa.recurrence || tarefa.recurrence_source_id ? (
            <span className={cn(ETIQUETA, "bg-success-bg font-[650] text-success-fg")}>{t("Rotina")}</span>
          ) : null}
        </div>
        <p className="truncate text-sm text-text-subtle">
          {nomeDoResponsavel ? <>{nomeDoResponsavel} · </> : null}
          {prazo}
          {mostrarNegocio && tarefa.lead ? (
            <>
              {" · "}
              <Link
                href={`/app/leads/${tarefa.lead.id}`}
                className="hover:text-text hover:underline"
                title={tarefa.lead.title}
              >
                {tarefa.lead.title}
              </Link>
            </>
          ) : null}
        </p>
      </div>
      <div className="hidden shrink-0 items-center gap-1 sm:flex">
        {setor ? (
          <span
            className={cn(ETIQUETA, "bg-surface-elevated font-semibold text-text-muted")}
            data-origem-do-setor={tarefa.setor?.origem}
            title={
              tarefa.setor?.origem === "responsavel"
                ? t("Setor do responsável — a tarefa não tem conversa nem negócio com setor")
                : undefined
            }
          >
            {setor.name}
          </span>
        ) : null}
        <span className={cn(ETIQUETA, ETIQUETA_DA_PRIORIDADE[tarefa.priority])}>
          {rotuloDaPrioridade[tarefa.priority]}
        </span>
      </div>
      {podeEditar ? (
        <>
          {celular ? (
            <>
              {/* Celular (protótipo `mobile-novo`): o "…" abre a folha de ações. */}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t("Ações da tarefa")}
                onClick={() => setFolhaDeAcoes(true)}
              >
                <DotsThree size={16} weight="bold" aria-hidden />
              </Button>
              <Folha aberta={folhaDeAcoes} aoMudar={setFolhaDeAcoes} titulo={tarefa.title} testid="folha-acoes-da-tarefa">
                <OpcaoDaFolha
                  icone={<IconeDoMenu nome="check" />}
                  rotulo={encerrada ? t("Reabrir a tarefa") : t("Marcar como concluída")}
                  desabilitada={ocupada}
                  aoTocar={() => {
                    setFolhaDeAcoes(false);
                    comBloqueio(() => aoAlternarConcluida(tarefa));
                  }}
                />
                <OpcaoDaFolha
                  icone={<IconeDoMenu nome="edit" />}
                  rotulo={t("Editar a tarefa")}
                  aoTocar={() => {
                    setFolhaDeAcoes(false);
                    aoEditar(tarefa);
                  }}
                />
                <OpcaoDaFolha
                  icone={<IconeDoMenu nome="trash" />}
                  rotulo={t("Apagar a tarefa")}
                  perigo
                  aoTocar={() => {
                    setFolhaDeAcoes(false);
                    setApagando(true);
                  }}
                />
              </Folha>
            </>
          ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon" className="lg:size-8" aria-label={t("Ações da tarefa")}>
                <DotsThree size={16} weight="bold" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem disabled={ocupada} onSelect={() => comBloqueio(() => aoAlternarConcluida(tarefa))}>
                <Check size={16} aria-hidden />
                {encerrada ? t("Reabrir a tarefa") : t("Marcar como concluída")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => aoEditar(tarefa)}>
                <PencilSimple size={16} aria-hidden />
                {t("Editar a tarefa")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-error" onSelect={() => setApagando(true)}>
                <Trash size={16} aria-hidden />
                {t("Apagar a tarefa")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          )}
          <AlertDialog open={apagando} onOpenChange={setApagando}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("Apagar tarefa?")}</AlertDialogTitle>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
                <AlertDialogAction
                  className="border border-error bg-error text-on-status hover:brightness-108"
                  disabled={ocupada}
                  onClick={() => comBloqueio(() => aoApagar(tarefa))}
                >
                  {t("Apagar")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      ) : null}
    </li>
  );
}

export function ListaDeTarefas({
  tarefas,
  podeEditar,
  aoAlternarConcluida,
  aoEditar,
  aoApagar,
  mostrarNegocio = true,
  setores = SEM_SETOR,
  emCartoes = false,
}: Props) {
  const t = useT();
  const usuario = useUser();
  const grupos = agrupaPorPrazo(tarefas);
  // Os nomes vêm da lista de responsáveis, que é `agent`+ na rota: para quem só
  // lê, a consulta nem sai e a linha fica sem o nome — nunca com um id cru.
  const membros = useAssignableMembers(podeEditar);
  const nomes = new Map((membros.data ?? []).map((m) => [m.user_id, m.full_name]));


  function nomeDoResponsavel(tarefa: Tarefa): string | null {
    if (!tarefa.assigned_to) return null;
    if (tarefa.assigned_to === usuario.id) return t("Eu");
    return nomes.get(tarefa.assigned_to) ?? null;
  }

  const rotuloDaFaixa: Record<FaixaDePrazo, string> = {
    atrasada: t("Atrasadas"),
    hoje: t("Hoje"),
    esta_semana: t("Esta semana"),
    mais_tarde: t("Mais tarde"),
    sem_prazo: t("Sem prazo"),
    encerrada: t("Encerradas"),
  };

  if (grupos.length === 0) {
    return (
      <div
        className={cn(
          "p-10 text-center",
          emCartoes ? "rounded-lg border border-border bg-surface" : "rounded-xl border border-dashed",
        )}
      >
        <p className={cn(emCartoes ? "font-display text-lg font-semibold" : "text-sm font-medium")}>
          {t("Nenhuma tarefa por aqui")}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("Enquanto isto estiver vazio, o que foi combinado vive só na memória de alguém.")}
        </p>
      </div>
    );
  }

  return (
    <div className={emCartoes ? "space-y-4" : "space-y-6"}>
      {grupos.map((grupo) => (
        <section
          key={grupo.faixa}
          className={cn(emCartoes && "rounded-lg border border-border bg-surface")}
        >
          <h2
            className={cn(
              // Protótipo: o título do cartão ("Atrasadas (1)") é sempre na cor
              // do texto, inclusive o das atrasadas.
              emCartoes
                ? "px-4 pt-4 pb-1 font-display text-[15px] leading-[1.3] font-[650] text-text"
                : "mb-1 px-3 text-xs font-semibold",
              !emCartoes && (grupo.faixa === "atrasada" ? "text-destructive" : "text-muted-foreground"),
            )}
          >
            {rotuloDaFaixa[grupo.faixa]}
            {emCartoes ? (
              <>
                {" "}
                <span className="font-sans text-xs font-normal text-text-subtle">({grupo.tarefas.length})</span>
              </>
            ) : null}
          </h2>
          {emCartoes ? (
            <ul className="mt-2">
              {grupo.tarefas.map((tarefa) => (
                <LinhaDoPrototipo
                  key={tarefa.id}
                  tarefa={tarefa}
                  faixa={grupo.faixa}
                  podeEditar={podeEditar}
                  aoAlternarConcluida={aoAlternarConcluida}
                  aoEditar={aoEditar}
                  aoApagar={aoApagar}
                  mostrarNegocio={mostrarNegocio}
                  nomeDoResponsavel={nomeDoResponsavel(tarefa)}
                  setores={setores}
                />
              ))}
            </ul>
          ) : (
          <div className="rounded-xl border bg-card py-1">
            {grupo.tarefas.map((tarefa) => (
              <Linha
                key={tarefa.id}
                tarefa={tarefa}
                podeEditar={podeEditar}
                aoAlternarConcluida={aoAlternarConcluida}
                aoEditar={aoEditar}
                aoApagar={aoApagar}
                mostrarNegocio={mostrarNegocio}
                nomeDoResponsavel={nomeDoResponsavel(tarefa)}
                setores={setores}
              />
            ))}
          </div>
          )}
        </section>
      ))}
    </div>
  );
}
