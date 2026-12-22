"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useT } from "@/hooks/i18n/useT";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Contadores } from "@/components/operacao/kit";
import { useClaimConversation } from "@/hooks/inbox/useClaimConversation";
import { useAtRiskLeads, type AtRiskLead } from "@/hooks/leads/useAtRiskLeads";
import type { RiskBucket } from "@/lib/leads/risk-radar";
import {
  ArrowRight,
  CheckCircle,
  ClockCountdown,
  FileText,
  PaperPlaneTilt,
  Warning,
} from "@/lib/ui/icons";

const RISK_META: Record<
  Exclude<RiskBucket, "em_dia">,
  { label: string; variant: "error" | "warning" | "success" }
> = {
  critico: { label: "crítico", variant: "error" },
  em_risco: { label: "em risco", variant: "warning" },
  em_voo: { label: "em voo", variant: "success" },
};

function coldFor(hours: number, t: (texto: string) => string): string {
  if (hours < 48) return `${t("parado há")} ${hours}h`;
  return `${t("parado há")} ${Math.round(hours / 24)}d`;
}

function followupWhen(iso: string, t: (texto: string) => string): string {
  const diffMs = new Date(iso).getTime() - Date.now();
  if (diffMs <= 0) return t("agora");
  const hours = Math.round(diffMs / 3_600_000);
  if (hours < 48) return `${t("em")} ${Math.max(1, hours)}h`;
  return `${t("em")} ${Math.round(hours / 24)}d`;
}

/**
 * #2035 (Parte 1) — o destino do item "demanda aberta sem próximo passo".
 * Com conversa, abre a conversa VIGENTE da demanda no inbox; sem conversa, cai
 * na ficha do contato (onde o painel de demandas lista a demanda). Função pura,
 * testada à parte.
 */
export function destinoDaDemandaSemPasso(demanda: {
  conversation_id: string | null;
  contact_id: string;
}): string {
  if (demanda.conversation_id) return `/app/inbox?id=${demanda.conversation_id}`;
  return `/app/contacts/${demanda.contact_id}`;
}

export function RiskRadarList() {
  const t = useT();
  const { data, isLoading } = useAtRiskLeads();

  if (isLoading) {
    // O esqueleto do próprio layout (protótipo `#/radar`): contadores e cartão.
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  // O vazio só é vazio se as TRÊS listas estiverem vazias. Sem esta condição,
  // uma organização com proposta vencida sem retomada e nenhum lead frio
  // veria "Nenhuma demanda em risco" — escondendo exatamente o vazamento que
  // a lista nova existe para denunciar (mesma armadilha do invariante 4).
  const semPasso = data?.sem_proximo_passo ?? [];
  const vencidas = data?.propostas_vencidas_sem_retomada ?? [];
  const esperandoRevisao = data?.propostas_esperando_revisao ?? [];
  if (!data || (data.total === 0 && semPasso.length === 0 && vencidas.length === 0 && esperandoRevisao.length === 0)) {
    return (
      <div
        className="flex items-start gap-3 rounded-md border border-success-fg/30 bg-success-bg px-4 py-3"
        data-testid="radar-empty"
        role="status"
      >
        <CheckCircle size={20} className="mt-0.5 shrink-0 text-success-fg" aria-hidden />
        <div>
          <p className="text-sm font-semibold">{t("Nenhuma demanda em risco")}</p>
          <p className="text-sm text-text-muted">
            {t("Toda demanda aberta teve atividade recente ou já tem um retorno agendado.")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {/* Os contadores do protótipo (`.stats`): crítico, em risco, em voo. */}
      <div data-testid="radar-counts">
        <Contadores
          itens={[
            { rotulo: t("crítico"), valor: data.counts.critico },
            { rotulo: t("em risco"), valor: data.counts.em_risco },
            { rotulo: t("em voo"), valor: data.counts.em_voo, nota: t("andando bem"), tom: "alta" },
          ]}
        />
      </div>

      {/* A tabela das demandas do radar: Contato, Com quem está, Próximo
          passo, Nível e as ações. Sem demanda fria, ela não aparece. */}
      {data.items.length > 0 ? (
        <section className="overflow-hidden rounded-md border border-border bg-surface">
          <div
            className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_minmax(0,1.4fr)_7rem_auto] gap-4 border-b border-border px-4 py-2.5 text-xs font-medium text-text-subtle md:grid"
            aria-hidden
          >
            <span>{t("Contato")}</span>
            <span>{t("Com quem está")}</span>
            <span>{t("Próximo passo")}</span>
            <span>{t("Nível")}</span>
            <span className="w-8" />
          </div>
          <ul className="divide-y divide-border">
            {data.items.map((lead) => (
              <RadarRow key={lead.id} lead={lead} />
            ))}
          </ul>
        </section>
      ) : null}

      {/* INVARIANTE 4 em forma acionável: o índice de atrito publica a CONTAGEM
          ("N demandas abertas sem próximo passo"); contagem sem lugar para agir
          viola o invariante 5. Esta é a lista que responde "e daí?". */}
      {semPasso.length > 0 ? (
        <SecaoDoRadar
          testId="radar-sem-proximo-passo"
          titulo={`${semPasso.length} ${
            semPasso.length === 1
              ? t("demanda aberta sem próximo passo")
              : t("demandas abertas sem próximo passo")
          }`}
          subtitulo={t(
            "Ninguém marcou o que acontece a seguir. Cada uma é alguém esperando sem que nada esteja combinado.",
          )}
        >
          {semPasso.slice(0, 8).map((d) => (
            <li key={d.id} className="flex min-h-14 items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <Link
                  href={destinoDaDemandaSemPasso(d)}
                  className="block truncate font-semibold hover:underline max-md:py-3"
                  data-testid="radar-sem-passo-link"
                >
                  {d.contact_name ?? t("Contato sem nome")}
                </Link>
                <p className="text-sm tabular-nums text-text-subtle">
                  {t("aberta há")} {d.horas_aberta}h
                </p>
              </div>
            </li>
          ))}
        </SecaoDoRadar>
      ) : null}

      {/* N3 — proposta VENCIDA sem proposta mais nova: o cliente recebeu, não
          decidiu, e ninguém retomou. Lista paralela, não misturada nos itens. */}
      {vencidas.length > 0 ? (
        <SecaoDoRadar
          testId="radar-propostas-vencidas"
          titulo={`${vencidas.length} ${
            vencidas.length === 1
              ? t("proposta vencida sem retomada")
              : t("propostas vencidas sem retomada")
          }`}
          subtitulo={t("O cliente recebeu e não decidiu. Retome antes que esfrie de vez.")}
        >
          {vencidas.slice(0, 8).map((p) => (
            <LinhaDeProposta
              key={p.proposal_id}
              href={`/app/proposals/${p.proposal_id}`}
              titulo={
                p.numero != null && p.ano != null
                  ? `${String(p.numero).padStart(4, "0")}/${p.ano}`
                  : t("Proposta sem número")
              }
              detalhe={`${t("venceu em")} ${p.valid_until ?? "—"}`}
            />
          ))}
        </SecaoDoRadar>
      ) : null}

      {/* C6 — rascunho com aviso de revisão ABERTO: a IA terminou, ninguém
          conferiu. Lista própria, não misturada nos itens do radar. */}
      {esperandoRevisao.length > 0 ? (
        <SecaoDoRadar
          testId="radar-propostas-esperando-revisao"
          titulo={`${esperandoRevisao.length} ${
            esperandoRevisao.length === 1
              ? t("proposta esperando revisão")
              : t("propostas esperando revisão")
          }`}
          subtitulo={t("Rascunhos que a IA terminou e ninguém revisou. Confira antes de enviar.")}
        >
          {esperandoRevisao.slice(0, 8).map((p) => (
            <LinhaDeProposta
              key={p.proposal_id}
              href={`/app/proposals/${p.proposal_id}`}
              titulo={p.titulo ?? t("Proposta sem título")}
              detalhe={p.contact_name ?? "—"}
            />
          ))}
        </SecaoDoRadar>
      ) : null}
    </div>
  );
}

/** Cartão do protótipo com título, subtítulo e lista (`K.card(..., { sub })`). */
function SecaoDoRadar({
  testId,
  titulo,
  subtitulo,
  children,
}: {
  testId: string;
  titulo: string;
  subtitulo: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-md border border-border bg-surface" data-testid={testId}>
      <div className="border-b border-border px-5 py-4">
        <h2 className="font-display text-lg font-semibold leading-tight">{titulo}</h2>
        <p className="mt-1 text-sm text-text-subtle">{subtitulo}</p>
      </div>
      <ul className="divide-y divide-border">{children}</ul>
    </section>
  );
}

/** `.list__item` com ícone, título, linha de baixo e "Abrir" à direita. */
function LinhaDeProposta({ href, titulo, detalhe }: { href: string; titulo: string; detalhe: string }) {
  const t = useT();
  return (
    <li className="flex min-h-14 items-center gap-3 px-5 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted" aria-hidden>
        <FileText size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <Link href={href} className="block truncate font-semibold hover:underline">
          {titulo}
        </Link>
        <p className="truncate text-sm tabular-nums text-text-subtle">{detalhe}</p>
      </div>
      <Button asChild size="sm" variant="outline" className="shrink-0">
        <Link href={href} aria-hidden tabIndex={-1}>
          {t("Abrir")}
        </Link>
      </Button>
    </li>
  );
}

function RadarRow({ lead }: { lead: AtRiskLead }) {
  const t = useT();
  const meta = RISK_META[lead.risk as Exclude<RiskBucket, "em_dia">] ?? RISK_META.em_risco;
  // Sem conversa não há inbox para abrir: o destino é o QUADRO do funil onde o
  // negócio está — e com o `?lead=` junto, porque sem ele o board abre no funil
  // certo mas no card errado (a pessoa tinha de procurá-lo no quadro).
  const href = lead.conversation_id
    ? `/app/inbox?id=${lead.conversation_id}`
    : `/app/pipelines/${lead.pipeline_id}?lead=${lead.id}`;

  const claim = useClaimConversation();
  const qc = useQueryClient();

  // Dono do NEGÓCIO — humano OU agente (0070). Antes desta linha o radar lia só
  // `owner_user_id`, então um lead que a IA trabalha há dezenas de turnos aparecia
  // como "Sem dono" e mandava um humano resgatar o que já estava sendo tocado.
  // A distinção é a MESMA do card (OwnerBadge): geométrica, nunca ícone de robô —
  // uma fonte de verdade para "quem é o dono", em todas as telas.
  const dono =
    lead.owner_kind === "ai"
      ? `${t("Agente:")} ${lead.owner_agent_name ?? t("sem nome")}`
      : lead.owner_user_id || lead.assignee_kind === "user"
        ? t("Com atendente")
        : lead.assignee_kind === "ai"
          ? t("Assistente na conversa")
          : t("Sem dono");

  // "Assumir" é tirar da IA e trazer para si: continua valendo enquanto não há
  // dono HUMANO — dono agente não bloqueia o handoff, é justamente o caso dele.
  const ownedByHuman = Boolean(lead.owner_user_id) || lead.assignee_kind === "user";
  const canClaim = Boolean(lead.conversation_id) && !ownedByHuman;

  function handleClaim() {
    if (!lead.conversation_id) return;
    claim.mutate(
      { conversation_id: lead.conversation_id },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: ["leads-at-risk"] });
          toast.success(t("Você assumiu a demanda"));
        },
      },
    );
  }

  const proximoPasso = lead.agenda?.appointment_id ? (
    <span className="text-info-fg">
      {t(
        lead.agenda.motivo === "presenca_vencida"
          ? "Presença não confirmada · revise o compromisso"
          : lead.agenda.motivo === "presenca_pendente"
            ? "Confirme a presença · cobrança aguardando"
            : "Compromisso agendado · cobrança aguardando",
      )}
    </span>
  ) : lead.in_flight && lead.next_followup_at ? (
    <span className="inline-flex items-center gap-1 text-info-fg">
      <PaperPlaneTilt size={13} aria-hidden />
      {t("Assistente retorna")} {followupWhen(lead.next_followup_at, t)}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-warning-fg">
      <Warning size={13} aria-hidden />
      {t("Sem próximo passo agendado")}
    </span>
  );

  // 2ª passada do visual: a linha é uma linha da tabela do protótipo `#/radar`
  // (Contato · Com quem está · Próximo passo · Nível · ações) na tela larga, e
  // um cartão empilhado no celular. O link da linha continua sendo o contato.
  return (
    <li
      data-testid="radar-item"
      data-risk={lead.risk}
      className="flex flex-wrap items-center gap-x-4 transition-colors hover:bg-surface-elevated md:grid md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.1fr)_minmax(0,1.4fr)_7rem_auto] md:px-4"
    >
      <Link href={href} className="min-w-0 flex-1 px-4 pt-3 md:p-0 md:py-3">
        <p className="truncate font-semibold">{lead.title}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-text-subtle">
          {lead.contact_name ? <span className="truncate">{lead.contact_name}</span> : null}
          <span className="inline-flex items-center gap-1 tabular-nums">
            <ClockCountdown size={13} aria-hidden />
            {coldFor(lead.hours_since_activity, t)}
          </span>
        </p>
      </Link>
      <div className="px-4 pt-2 md:p-0">
        <Badge variant={dono === t("Sem dono") ? "error" : "info"} data-testid="radar-assignee">
          {dono}
        </Badge>
      </div>
      <div className="w-full px-4 pt-1 text-sm md:w-auto md:p-0">{proximoPasso}</div>
      <div className="px-4 pt-2 md:p-0">
        <Badge variant={meta.variant} className="shrink-0">
          {t(meta.label)}
        </Badge>
      </div>
      {/* No celular, sem compromisso nem "Assumir" a faixa de ações ficaria
          vazia e ainda somaria o `pb-3`: ela some junto. */}
      <div
        className={`flex shrink-0 items-center justify-end gap-2 ${
          lead.agenda?.appointment_id || canClaim
            ? "max-md:w-full max-md:px-4 max-md:pb-3 max-md:pt-2"
            : "max-md:hidden"
        }`}
      >
        {canClaim ? (
          <Button
            size="sm"
            disabled={claim.isPending}
            onClick={handleClaim}
            data-testid="radar-claim"
          >
            {t("Assumir")}
          </Button>
        ) : null}
        {lead.agenda?.appointment_id ? (
          <Button asChild size="sm" variant="outline">
            <Link href={`/app/agenda?compromisso=${lead.agenda.appointment_id}`}>
              {t("Ver compromisso")}
            </Link>
          </Button>
        ) : null}
        <ArrowRight size={16} className="text-text-subtle max-md:hidden" aria-hidden />
      </div>
    </li>
  );
}
