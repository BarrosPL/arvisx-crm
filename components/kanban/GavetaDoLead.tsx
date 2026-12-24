"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Button } from "@/components/ui/button";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { useTasks } from "@/hooks/tasks/useTasks";
import { telefoneLegivel } from "@/lib/channels/phone-variants";
import { estaAtrasada, estaEncerrada, type Tarefa } from "@/lib/tarefas/tipos";
import type { Lead } from "@/lib/types/leads";
import { CalendarPlus, Warning } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

import { FotoDoContato } from "./FotoDoContato";
import { NextActionSlot } from "./NextActionSlot";
import { ScoreSlot } from "./ScoreSlot";

/**
 * O corpo da GAVETA DO LEAD como o protótipo desenha (`dealBody` + `DEAL_EXTRA`
 * em `frontend-novo/assets/app.js` e `areas-crm.js`), na ordem dele:
 *
 *   avatar + nome + "título · desde" → Valor estimado → Etapa (toque para mover)
 *   → Próximo passo (Feito) → Conversar / Marcar / Proposta → Editar /
 *   Responsável / Outro funil / Dossiê completo / ⋯ → telefone e Chance
 *   → sugestão da IA → Histórico → Perdido / Ganho.
 *
 * Quem monta (LeadDossier) entrega os blocos que já existiam — o valor, as
 * etapas, as ações e a linha do tempo — e este componente só os põe no lugar.
 * O que a gaveta do protótipo não mostra (contato, dados do negócio, vendas,
 * tarefas, propostas, anotações) mora no "Dossiê completo" (registrado no PLANO.md).
 */
export function CabecalhoDaGaveta({ lead, centralizado = false }: { lead: Lead; centralizado?: boolean }) {
  const t = useT();
  const tag = useTagDeIdioma();
  const nome = lead.contact_label?.trim() || lead.title;
  const desde = lead.created_at
    ? new Date(lead.created_at).toLocaleDateString(tag, { day: "2-digit", month: "2-digit", year: "numeric" })
    : null;
  const sub = [nome !== lead.title ? lead.title : null, desde ? `${t("desde")} ${desde}` : null]
    .filter(Boolean)
    .join(" · ");
  // No celular (protótipo `mobile-novo`, página do lead) a foto vem centrada,
  // com o nome grande embaixo e o "título · desde" numa linha só.
  if (centralizado) {
    return (
      <div className="flex flex-col items-center gap-1 text-center" data-testid="gaveta-contato">
        <FotoDoContato
          contactId={lead.contact_id ?? null}
          temFoto={lead.contact_has_avatar === true}
          nome={nome}
          tamanho="pagina"
          ia={lead.owner_kind === "ai"}
        />
        <div className="max-w-full font-display text-2xl leading-tight font-semibold tracking-tight text-text">
          {nome}
        </div>
        {sub && <div className="max-w-full text-sm text-text-muted">{sub}</div>}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3" data-testid="gaveta-contato">
      <FotoDoContato
        contactId={lead.contact_id ?? null}
        temFoto={lead.contact_has_avatar === true}
        nome={nome}
        tamanho="grande"
        ia={lead.owner_kind === "ai"}
      />
      <div className="min-w-0 flex-1">
        <div className="truncate font-display text-lg leading-[1.2] font-semibold text-text">{nome}</div>
        {sub && <div className="truncate text-[13px] text-text-muted">{sub}</div>}
      </div>
    </div>
  );
}

/** "Próximo passo: …" com o botão Feito — a tarefa aberta de prazo mais próximo. */
export function ProximoPassoDaGaveta({
  leadId,
  aberto,
  podeEditar,
  nomes,
}: {
  leadId: string;
  aberto: boolean;
  podeEditar: boolean;
  nomes?: Map<string, string | null>;
}) {
  const t = useT();
  const tag = useTagDeIdioma();
  const { tarefas, alternarConcluida } = useTasks({ lead_id: leadId }, { enabled: aberto });
  const proxima = proximaAberta(tarefas);
  if (!proxima) return null;
  const atrasada = estaAtrasada(proxima, new Date());
  const quando = proxima.due_date
    ? new Date(proxima.due_date).toLocaleString(tag, {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
  const quem = proxima.assigned_to ? (nomes?.get(proxima.assigned_to) ?? null) : null;
  return (
    <div
      data-testid="gaveta-proximo-passo"
      className={cn(
        "flex items-start gap-3 rounded-md border px-3.5 py-3 text-sm",
        atrasada ? "border-error/30 bg-error-bg" : "border-ouro-linha bg-ouro-fundo",
      )}
    >
      {atrasada ? (
        <Warning size={20} aria-hidden className="mt-px shrink-0 text-error-fg" />
      ) : (
        <IconeDoMenu nome="flag" className="mt-px text-ouro-texto" />
      )}
      <div className="min-w-0 flex-1">
        <div className="font-semibold">
          {t("Próximo passo:")} {proxima.title}
        </div>
        <div className="text-[13px] text-text-muted">
          {[quando, atrasada ? t("atrasado") : null, quem].filter(Boolean).join(" · ")}
        </div>
      </div>
      {podeEditar && (
        <Button variant="outline" size="sm" onClick={() => void alternarConcluida(proxima)}>
          {t("Feito")}
        </Button>
      )}
    </div>
  );
}

function proximaAberta(tarefas: readonly Tarefa[]): Tarefa | null {
  const abertas = tarefas.filter((x) => !estaEncerrada(x));
  if (abertas.length === 0) return null;
  return [...abertas].sort((a, b) => {
    if (a.due_date === b.due_date) return 0;
    if (!a.due_date) return 1;
    if (!b.due_date) return -1;
    return a.due_date < b.due_date ? -1 : 1;
  })[0]!;
}

/** Conversar / Marcar / Proposta (`.quick-actions` do protótipo). */
export function AcoesRapidasDaGaveta({ lead, abrirConversa }: { lead: Lead; abrirConversa?: ReactNode }) {
  const t = useT();
  const base =
    "inline-flex h-10 items-center gap-2 rounded-md border px-3.5 text-sm font-semibold transition-colors";
  const comum = cn(base, "border-border bg-surface text-text hover:border-border-strong hover:bg-surface-elevated");
  return (
    <div className="flex flex-wrap gap-2" data-testid="gaveta-acoes-rapidas">
      {lead.conversa ? (
        <Link
          href={`/app/inbox?id=${lead.conversa.id}`}
          className={cn(base, "border-cta bg-cta text-cta-foreground hover:bg-cta-hover")}
        >
          <IconeDoMenu nome="inbox" />
          {t("Conversar")}
        </Link>
      ) : (
        abrirConversa
      )}
      {lead.contact_id && (
        <Link href={`/app/agenda?contato=${lead.contact_id}`} className={comum}>
          <CalendarPlus size={20} aria-hidden />
          {t("Marcar")}
        </Link>
      )}
      <Link href={`/app/proposals/novo?lead_id=${lead.id}`} className={comum}>
        <IconeDoMenu nome="propostas" />
        {t("Proposta")}
      </Link>
    </div>
  );
}

/** Telefone e "Chance: N% · Ver o porquê". */
export function LinhaDoTelefoneEChance({ lead }: { lead: Lead }) {
  const score = lead.score ?? null;
  if (!lead.contact_phone && !score) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]" data-testid="gaveta-telefone-chance">
      {lead.contact_phone && (
        <a href={`tel:${lead.contact_phone}`} className="inline-flex items-center gap-1 hover:underline">
          <IconeDoMenu nome="phone" pequeno />
          {telefoneLegivel(lead.contact_phone)}
        </a>
      )}
      {score && (
        <ScoreSlot
          forma="texto"
          probability={score.probability}
          band={score.band}
          reason={score.reason}
          factors={score.factors.slice(0, 3)}
        />
      )}
    </div>
  );
}

/** A sugestão da IA (`.deal__ai`): a próxima ação proposta, com Aprovar e Ignorar. */
export function SugestaoDaIaNaGaveta({ lead, pipelineId }: { lead: Lead; pipelineId: string }) {
  const na = lead.next_action;
  if (!na) return null;
  return (
    <div
      data-testid="gaveta-sugestao-ia"
      className="flex flex-wrap items-center gap-1.5 rounded-sm bg-ouro-fundo px-2 py-1.5 text-xs text-ouro-texto"
    >
      <IconeDoMenu nome="sparkle" pequeno />
      <NextActionSlot label={na.label} leadId={lead.id} approvedSeq={na.seq} pipelineId={pipelineId} />
    </div>
  );
}

/** O rótulo pequeno em caixa alta (`.eyebrow`). */
export function Sobretitulo({ children }: { children: ReactNode }) {
  return (
    <p className="font-mono text-[11px] leading-none font-semibold tracking-[0.08em] text-text-muted uppercase">
      {children}
    </p>
  );
}
