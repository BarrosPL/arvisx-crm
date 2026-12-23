"use client";
import * as React from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { useT } from "@/hooks/i18n/useT";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BolinhaDaEtiqueta, CartaoDoKit, Contadores } from "@/components/operacao/kit";
import { useClaimConversation } from "@/hooks/inbox/useClaimConversation";
import { useAtRiskLeads, type AtRiskLead } from "@/hooks/leads/useAtRiskLeads";
import type { RiskBucket } from "@/lib/leads/risk-radar";
import type { DemandaSemProximoPasso } from "@/lib/leads/radar-de-risco";
import { CheckCircle, FileText, Sparkle } from "@/lib/ui/icons";

const RISK_META: Record<
  Exclude<RiskBucket, "em_dia">,
  { label: string; variant: "error" | "warning" | "success" }
> = {
  critico: { label: "crítico", variant: "error" },
  em_risco: { label: "em risco", variant: "warning" },
  em_voo: { label: "em voo", variant: "success" },
};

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
  // O nome de quem atende (a linha de baixo de "Com atendente" no protótipo),
  // pela mesma lista de membros que o quadro usa para o dono do negócio.
  const { data: membros } = useAssignableMembers(true);
  const nomesDosAtendentes = React.useMemo(
    () => new Map((membros ?? []).map((m) => [m.user_id, m.full_name])),
    [membros],
  );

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

  // Fidelidade ao protótipo `#/radar`: a tabela de risco mora DENTRO do cartão
  // "N demandas abertas sem próximo passo", junto com as demandas sem próximo
  // passo (as duas listas do app viram linhas da mesma tabela, como no
  // protótipo). O título conta as linhas que a tabela mostra.
  const linhasDaTabela = data.items.length + semPasso.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      {/* Os contadores do protótipo (`.stats`): crítico, em risco, em voo. */}
      <div data-testid="radar-counts">
        <Contadores
          // `K.stats` do protótipo é `.stats--auto`: cartões de 150px no mínimo.
          // No celular (protótipo `mobile-novo`, `#/radar`): três blocos numa
          // linha, o número em cima do rótulo.
          className="grid-cols-[repeat(auto-fill,minmax(min(150px,100%),1fr))] max-lg:grid-cols-3 max-lg:gap-2 max-lg:[&>div]:content-start max-lg:[&>div]:px-3 max-lg:[&>div>b]:order-first lg:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]"
          itens={[
            { rotulo: t("crítico"), valor: data.counts.critico },
            { rotulo: t("em risco"), valor: data.counts.em_risco },
            { rotulo: t("em voo"), valor: data.counts.em_voo, nota: t("andando bem"), tom: "alta" },
          ]}
        />
      </div>

      {/* INVARIANTE 4 em forma acionável: o índice de atrito publica a CONTAGEM
          ("N demandas abertas sem próximo passo"); contagem sem lugar para agir
          viola o invariante 5. Esta é a lista que responde "e daí?". */}
      {linhasDaTabela > 0 ? (
        <CartaoDoKit
          data-testid="radar-sem-proximo-passo"
          titulo={`${linhasDaTabela} ${
            linhasDaTabela === 1
              ? t("demanda aberta sem próximo passo")
              : t("demandas abertas sem próximo passo")
          }`}
          subtitulo={t(
            "Ninguém marcou o que acontece a seguir. Cada uma é alguém esperando sem que nada esteja combinado.",
          )}
        >
          <div className="overflow-hidden rounded-md border border-border">
            <div
              className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,0.75fr)_14rem] gap-4 border-b border-border px-4 py-2.5 text-xs font-semibold text-text-subtle lg:grid"
              aria-hidden
            >
              <span>{t("Contato")}</span>
              <span>{t("Com quem está")}</span>
              <span>{t("Próximo passo")}</span>
              <span>{t("Nível")}</span>
              <span />
            </div>
            <ul className="divide-y divide-border">
              {data.items.map((lead) => (
                <RadarRow key={lead.id} lead={lead} nomes={nomesDosAtendentes} />
              ))}
              {semPasso.slice(0, 8).map((d) => (
                <LinhaDaDemanda key={d.id} demanda={d} nomes={nomesDosAtendentes} />
              ))}
            </ul>
          </div>
        </CartaoDoKit>
      ) : null}

      {/* N3 — proposta VENCIDA sem proposta mais nova: o cliente recebeu, não
          decidiu, e ninguém retomou. Lista paralela, não misturada nos itens. */}
      {vencidas.length > 0 ? (
        <CartaoDoKit
          data-testid="radar-propostas-vencidas"
          titulo={`${vencidas.length} ${
            vencidas.length === 1
              ? t("proposta vencida sem retomada")
              : t("propostas vencidas sem retomada")
          }`}
          subtitulo={t("O cliente recebeu e não decidiu. Retome antes que esfrie de vez.")}
        >
          <ul>
            {vencidas.slice(0, 8).map((p) => (
              <LinhaDeProposta
                key={p.proposal_id}
                href={`/app/proposals/${p.proposal_id}`}
                titulo={`${
                  p.numero != null ? `P-${String(p.numero).padStart(4, "0")}` : t("Proposta sem número")
                } · ${p.titulo ?? t("Proposta sem título")}`}
                detalhe={[
                  p.contact_name ?? t("Contato sem nome"),
                  `${t("venceu em")} ${diaEMes(p.valid_until)}`,
                  ...(diasDesde(p.valid_until) > 0
                    ? [`${t("parado")} ${haQuanto(diasDesde(p.valid_until) * 24, t)}`]
                    : []),
                ].join(" · ")}
              />
            ))}
          </ul>
        </CartaoDoKit>
      ) : null}

      {/* C6 — rascunho com aviso de revisão ABERTO: a IA terminou, ninguém
          conferiu. Lista própria, não misturada nos itens do radar. */}
      {esperandoRevisao.length > 0 ? (
        <CartaoDoKit
          data-testid="radar-propostas-esperando-revisao"
          titulo={`${esperandoRevisao.length} ${
            esperandoRevisao.length === 1
              ? t("proposta esperando revisão")
              : t("propostas esperando revisão")
          }`}
          subtitulo={t("Rascunhos que a IA terminou e ninguém revisou. Confira antes de enviar.")}
        >
          <ul>
            {esperandoRevisao.slice(0, 8).map((p) => (
              <LinhaDeProposta
                key={p.proposal_id}
                href={`/app/proposals/${p.proposal_id}`}
                titulo={p.titulo ?? t("Proposta sem título")}
                detalhe={[
                  p.contact_name ?? t("Contato sem nome"),
                  t("Rascunho da IA"),
                  ...(diasDesde(p.created_at) > 0
                    ? [`${t("parado")} ${haQuanto(diasDesde(p.created_at) * 24, t)}`]
                    : []),
                ].join(" · ")}
                icone="ia"
              />
            ))}
          </ul>
        </CartaoDoKit>
      ) : null}
    </div>
  );
}

/** "2026-12-03" → "03/12" (o protótipo mostra o dia e o mês). */
function diaEMes(iso: string | null): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}` : iso;
}

/** Dias inteiros desde a data (0 quando é hoje, futura ou ausente). */
function diasDesde(iso: string | null): number {
  if (!iso) return 0;
  const dias = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return dias > 0 ? dias : 0;
}

/** Horas desde o instante (0 quando ausente). */
function horasDesde(iso: string | null): number {
  if (!iso) return 0;
  return Math.max(0, (Date.now() - new Date(iso).getTime()) / 3_600_000);
}

/** "há 2 dias" / "há 1 dia" / "há 5 h" a partir das horas. */
function haQuanto(horas: number, t: (texto: string) => string): string {
  // "há {tempo}" é uma chave com lacuna: em inglês o "ago" vem DEPOIS do tempo.
  if (horas < 24) return t("há {tempo}").replace("{tempo}", `${Math.max(1, Math.round(horas))} h`);
  const dias = Math.round(horas / 24);
  return t("há {tempo}").replace("{tempo}", `${dias} ${dias === 1 ? t("dia") : t("dias")}`);
}

/** `.list__item` com ícone, título, linha de baixo e "Abrir" à direita. */
function LinhaDeProposta({
  href,
  titulo,
  detalhe,
  icone = "proposta",
}: {
  href: string;
  titulo: string;
  detalhe: string;
  icone?: "proposta" | "ia";
}) {
  const t = useT();
  return (
    <li className="flex min-h-14 items-center gap-3 border-b border-border px-4 py-3 last:border-b-0">
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted" aria-hidden>
        {icone === "ia" ? <Sparkle size={18} /> : <FileText size={18} />}
      </span>
      <div className="min-w-0 flex-1">
        <Link href={href} className="block truncate font-semibold hover:underline">
          {titulo}
        </Link>
        <p className="truncate text-[13px] tabular-nums text-text-subtle">{detalhe}</p>
      </div>
      <Button asChild size="sm" variant="outline" className="shrink-0">
        <Link href={href} aria-hidden tabIndex={-1}>
          {t("Abrir")}
        </Link>
      </Button>
    </li>
  );
}

// No celular (protótipo `mobile-novo`): nome em cima, "com quem está" e o
// nível na mesma linha, o próximo passo embaixo e os botões do mesmo tamanho.
const GRADE_DA_LINHA =
  "flex flex-wrap items-center gap-x-4 max-lg:gap-x-1.5 transition-colors hover:bg-surface-elevated lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,0.75fr)_14rem] lg:px-4";

function EtiquetaDoNivel({ risco }: { risco: Exclude<RiskBucket, "em_dia"> }) {
  const t = useT();
  const meta = RISK_META[risco] ?? RISK_META.em_risco;
  return (
    <Badge variant={meta.variant} className="shrink-0">
      <BolinhaDaEtiqueta />
      {t(meta.label)}
    </Badge>
  );
}

/** A coluna "Com quem está" do protótipo: etiqueta e, embaixo, o nome. */
function ComQuemEsta({ rotulo, detalhe }: { rotulo: "user" | "ai" | null; detalhe: string | null }) {
  const t = useT();
  const texto =
    rotulo === "user" ? t("Com atendente") : rotulo === "ai" ? t("Assistente na conversa") : t("Sem dono");
  return (
    <div className="px-4 pt-2 max-lg:flex max-lg:items-center max-lg:gap-1.5 max-lg:pr-0 lg:p-0">
      <Badge variant={rotulo === null ? "error" : "info"} data-testid="radar-assignee">
        {texto}
      </Badge>
      {detalhe ? <p className="mt-0.5 text-[13px] text-text-subtle max-lg:mt-0">{detalhe}</p> : null}
    </div>
  );
}

/** Demanda aberta sem próximo passo, como linha da tabela do protótipo. */
function LinhaDaDemanda({
  demanda,
  nomes,
}: {
  demanda: DemandaSemProximoPasso;
  nomes: Map<string, string | null>;
}) {
  const t = useT();
  const claim = useClaimConversation();
  const qc = useQueryClient();
  function handleClaim() {
    if (!demanda.conversation_id) return;
    claim.mutate(
      { conversation_id: demanda.conversation_id },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: ["leads-at-risk"] });
          toast.success(t("Você assumiu a demanda"));
        },
      },
    );
  }
  const detalhe =
    demanda.assignee_kind === "user" && demanda.assigned_user_id
      ? (nomes.get(demanda.assigned_user_id) ?? null)
      : null;
  return (
    <li data-testid="radar-demanda" className={GRADE_DA_LINHA}>
      <div className="min-w-0 flex-1 px-4 pt-3 max-lg:basis-full lg:p-0 lg:py-3">
        {/* No celular o nome é o alvo do toque: 44px de altura sem mexer no
            desenho (o padding de 12px some no fluxo pela margem negativa). */}
        <Link
          href={destinoDaDemandaSemPasso(demanda)}
          className="block truncate font-semibold hover:underline max-lg:-my-3 max-lg:py-3"
          data-testid="radar-sem-passo-link"
        >
          {demanda.contact_name ?? t("Contato sem nome")}
        </Link>
        <p className="truncate text-[13px] tabular-nums text-text-subtle">
          {t("aberta")} {haQuanto(demanda.horas_aberta, t)}
        </p>
      </div>
      <ComQuemEsta rotulo={demanda.assignee_kind ?? null} detalhe={detalhe} />
      <div className="w-full px-4 pt-1 text-[13px] max-lg:order-1 lg:w-auto lg:p-0">{t("Sem próximo passo agendado")}</div>
      <div className="px-4 pt-2 max-lg:px-0 lg:p-0">
        <EtiquetaDoNivel risco="critico" />
      </div>
      <div
        className={`flex shrink-0 flex-wrap items-center justify-end gap-2 ${
          demanda.conversation_id ? "max-lg:order-2 max-lg:w-full max-lg:flex-nowrap max-lg:px-4 max-lg:pb-3 max-lg:pt-2 max-lg:[&>*]:flex-1" : "max-lg:hidden"
        }`}
      >
        {demanda.conversation_id ? (
          <Button size="sm" disabled={claim.isPending} onClick={handleClaim} data-testid="radar-claim">
            {t("Assumir")}
          </Button>
        ) : null}
      </div>
    </li>
  );
}

function RadarRow({ lead, nomes }: { lead: AtRiskLead; nomes: Map<string, string | null> }) {
  const t = useT();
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
  const comAtendente = Boolean(lead.owner_user_id) || lead.assignee_kind === "user";
  const dono: "user" | "ai" | null =
    lead.owner_kind === "ai" ? "ai" : comAtendente ? "user" : lead.assignee_kind === "ai" ? "ai" : null;
  // A linha de baixo do protótipo: o nome de quem está com a demanda.
  const nomeDoAtendente = lead.owner_user_id ? (nomes.get(lead.owner_user_id) ?? null) : null;
  const detalheDoDono =
    lead.owner_kind === "ai"
      ? `${t("Agente:")} ${lead.owner_agent_name ?? t("sem nome")}`
      : nomeDoAtendente;

  // "Assumir" é tirar da IA e trazer para si: continua valendo enquanto não há
  // dono HUMANO — dono agente não bloqueia o handoff, é justamente o caso dele.
  // O protótipo mostra "Assumir" em toda linha: assumir também tira de outro atendente.
  const canClaim = Boolean(lead.conversation_id);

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

  const proximoPasso = lead.agenda?.appointment_id
    ? t(
        lead.agenda.motivo === "presenca_vencida"
          ? "Presença não confirmada · revise o compromisso"
          : lead.agenda.motivo === "presenca_pendente"
            ? "Confirme a presença · cobrança aguardando"
            : "Compromisso agendado · cobrança aguardando",
      )
    : lead.in_flight && lead.next_followup_at
      ? `${t("Assistente retorna")} ${followupWhen(lead.next_followup_at, t)}`
      : t("Sem próximo passo agendado");

  // A linha da tabela do protótipo `#/radar` (Contato · Com quem está ·
  // Próximo passo · Nível · ações) na tela larga, e um cartão empilhado no
  // celular. O link da linha continua sendo o contato.
  return (
    <li data-testid="radar-item" data-risk={lead.risk} className={GRADE_DA_LINHA}>
      <Link href={href} className="min-w-0 flex-1 px-4 pt-3 max-lg:basis-full lg:p-0 lg:py-3">
        <p className="truncate text-sm font-semibold">{lead.contact_name ?? lead.title}</p>
        <p className="mt-0.5 truncate text-[13px] tabular-nums text-text-subtle">
          {t("aberta")} {haQuanto(horasDesde(lead.created_at ?? lead.last_activity_at), t)}
        </p>
      </Link>
      <ComQuemEsta rotulo={dono} detalhe={detalheDoDono} />
      <div className="w-full px-4 pt-1 text-[13px] max-lg:order-1 lg:w-auto lg:p-0">{proximoPasso}</div>
      <div className="px-4 pt-2 max-lg:px-0 lg:p-0">
        <EtiquetaDoNivel risco={lead.risk as Exclude<RiskBucket, "em_dia">} />
      </div>
      {/* No celular, sem compromisso nem "Assumir" a faixa de ações ficaria
          vazia e ainda somaria o `pb-3`: ela some junto. */}
      <div
        className={`flex shrink-0 flex-wrap items-center justify-end gap-2 ${
          lead.agenda?.appointment_id || canClaim
            ? "max-lg:order-2 max-lg:w-full max-lg:flex-nowrap max-lg:px-4 max-lg:pb-3 max-lg:pt-2 max-lg:[&>*]:flex-1"
            : "max-lg:hidden"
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
      </div>
    </li>
  );
}
