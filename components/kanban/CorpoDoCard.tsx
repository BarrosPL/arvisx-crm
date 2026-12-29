"use client";

import Link from "next/link";
import { useT } from "@/hooks/i18n/useT";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChatCircle, Checks, Clock, Paperclip, Sparkle } from "@/lib/ui/icons";
import { etapasParaMover } from "@/lib/kanban/ordem-das-etapas";
import type { Lead } from "@/lib/types/leads";
import type { Stage } from "@/lib/kanban/types";
import { cn } from "@/lib/utils";
import { useChatFlutuante } from "./chat-flutuante/contexto";

/**
 * O corpo do cartão do funil como o protótipo desenha (`.deal__meta` e
 * `.deal__foot`): contagens de tarefas, arquivos e conversa sem ler; embaixo, o
 * próximo passo e o botão Mover.
 */
export function MetaDoCard({ lead }: { lead: Lead }) {
  const t = useT();
  // Na tela do funil, "sem ler" abre o chat flutuante (mesmo gesto do item
  // "Abrir conversa" do ⋯); fora dela (sem o provider) vai ao Inbox.
  const chat = useChatFlutuante();
  const abertas = lead.tarefas?.abertas ?? 0;
  const arquivos = (lead.anexos ?? []).reduce((a, b) => a + b.total, 0);
  const semLer = lead.conversa?.unread ?? 0;
  const primeiroArquivo = (lead.anexos ?? []).flatMap((c) => c.arquivos)[0] ?? null;
  if (abertas === 0 && arquivos === 0 && semLer === 0) return null;
  return (
    <div
      data-testid="meta-do-card"
      className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-text-muted"
    >
      {abertas > 0 && (
        <span className="inline-flex items-center gap-1">
          <Checks size={14} aria-hidden />
          {abertas} {abertas === 1 ? t("tarefa aberta") : t("tarefas abertas")}
        </span>
      )}
      {arquivos > 0 &&
        (primeiroArquivo ? (
          // "Abrir arquivo" do protótipo: abre o anexo mais recente; os outros
          // ficam nos campos do negócio, no dossiê.
          <a
            href={primeiroArquivo.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title={`${t("Abrir arquivo")}: ${primeiroArquivo.nome}`}
            data-testid="card-arquivos"
            className="inline-flex items-center gap-1 hover:text-accent"
          >
            <Paperclip size={14} aria-hidden />
            {arquivos} {arquivos === 1 ? t("arquivo") : t("arquivos")}
          </a>
        ) : (
          <span className="inline-flex items-center gap-1" data-testid="card-arquivos">
            <Paperclip size={14} aria-hidden />
            {arquivos} {arquivos === 1 ? t("arquivo") : t("arquivos")}
          </span>
        ))}
      {semLer > 0 && lead.conversa && (
        <Link
          href={`/app/inbox?id=${lead.conversa.id}`}
          onClick={(e) => {
            e.stopPropagation();
            // Clique "puro" no funil abre a janela; com modificador (ou fora do
            // funil) o navegador segue o href, que é o Inbox de sempre.
            if (!chat || !lead.conversa) return;
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            chat.abrir(lead.conversa.id);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          title={
            chat
              ? t("Abrir esta conversa aqui, sem sair do funil")
              : t("Abrir esta conversa no Inbox")
          }
          data-abre={chat ? "chat-flutuante" : "inbox"}
          className="inline-flex items-center gap-1 hover:text-accent"
        >
          <ChatCircle size={14} aria-hidden />
          {t("sem ler")}
        </Link>
      )}
    </div>
  );
}

/** "Próximo passo · quando": a tarefa aberta mais próxima ou a sugestão da IA. */
export function ProximoPasso({ lead }: { lead: Lead }) {
  const t = useT();
  const tag = useTagDeIdioma();
  const proxima = lead.tarefas?.proxima ?? null;
  const ia = !proxima && lead.next_action ? lead.next_action.label : null;
  if (!proxima && !ia) return <span className="min-w-0 flex-1" />;
  const quando = proxima?.due_date
    ? new Date(proxima.due_date).toLocaleString(tag, {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
  const atrasado = proxima?.atrasada === true;
  const texto = proxima
    ? [proxima.titulo, quando, atrasado ? t("atrasado") : null].filter(Boolean).join(" · ")
    : (ia as string);
  return (
    <span
      data-testid="proximo-passo-do-card"
      title={texto}
      className={cn(
        "flex min-w-0 flex-1 items-start gap-1.5 text-xs leading-4",
        atrasado ? "font-medium text-error-fg" : "text-text-muted",
      )}
    >
      {proxima ? (
        <Clock size={14} aria-hidden className="mt-px shrink-0" />
      ) : (
        <Sparkle size={14} aria-hidden className="mt-px shrink-0" />
      )}
      <span className="line-clamp-2 min-w-0">{texto}</span>
    </span>
  );
}

/**
 * O ícone `move` do protótipo (`icons.js`: duas setas opostas). O conjunto da
 * casca (`IconeDoMenu`) ainda não o tem; variante local até ele entrar lá.
 */
function IconeMover() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={16}
      height={16}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M4 8h12M12 4l4 4-4 4" />
      <path d="M20 16H8M12 12l-4 4 4 4" />
    </svg>
  );
}

/** O botão Mover do cartão: abre a lista das etapas (a mesma do menu ⋯). */
export function BotaoMover({
  lead,
  etapas,
  onMoverPara,
}: {
  lead: Lead;
  etapas: Stage[];
  onMoverPara: (lead: Lead, stageId: string) => void;
}) {
  const t = useT();
  const destinos = etapasParaMover(etapas, lead.stage_id);
  if (destinos.length === 0) return null;
  return (
    <span className="contents" onClick={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-testid="card-mover"
            aria-label={`${t("Mover")} ${lead.title} ${t("para outra etapa")}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-sm text-text-muted hover:bg-surface-elevated hover:text-text"
          >
            <IconeMover />
            <span className="lg:hidden">{t("Mover")}</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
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
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
