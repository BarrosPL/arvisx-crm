"use client";
/**
 * A campanha por dentro (PRD §25): resumo, mensagem, público, destinatários e as
 * ações que cabem NO ESTADO ATUAL.
 *
 * ═══ Por que os botões somem em vez de desabilitar ═══
 *
 * "Iniciar" numa campanha concluída não é uma ação bloqueada, é uma ação que não
 * existe. Botão cinza convida a clicar e depois explica; a máquina de estados já
 * sabe o que cabe, e a tela mostra só isso (PRD §34: evitar ações impossíveis).
 *
 * ═══ Por que o número de "quem ficou de fora" tem destaque ═══
 *
 * É a pergunta que o operador faz primeiro quando 500 viram 80. Sem o motivo ao
 * lado do número, ele conclui que o sistema comeu a lista.
 */
import Link from "next/link";
import { useState } from "react";

import { LinkPorPapel } from "@/components/auth/LinkPorPapel";
import { EstadoDaCampanha } from "@/components/campanhas/EstadoDaCampanha";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CabecalhoDaTela, CartaoDoKit as CartaoDaTela, VoltarPara } from "@/components/operacao/kit";
import { BarraDaSubtela, ItemDoMenuDaSubtela } from "@/components/shell/BarraDaSubtela";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  useAcaoDeCampanha,
  useCampanha,
  useDestinatarios,
  useEditarCampanha,
  useMetricasDaCampanha,
  useModelosDaCampanha,
  type AcaoDeCampanha,
  type CampanhaDetalhada,
  type Metricas,
} from "@/hooks/campanhas/useCampanhas";
import { useAgentesPublicados, useFunis } from "@/hooks/campanhas/useDestinoDaCampanha";
import { channelLabel, useChannelSessions } from "@/hooks/channels/useChannelSessions";
import { useContactList } from "@/hooks/contacts/useContactList";
import { useT } from "@/hooks/i18n/useT";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { ArrowSquareOut, DotsThree, FileText, ImageIcon, PaperPlaneTilt, PencilSimple, VideoCamera } from "@/lib/ui/icons";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import { lerMidiaDaCampanha } from "@/lib/campanhas/midia";
import { TEXTO_DA_EXCLUSAO } from "@/lib/campanhas/tipos";
import { oQueSegura } from "@/lib/campanhas/o-que-segura";
import { tamanhoLegivel } from "@/lib/materiais/materiais";
import { classificarMidiaDaAbordagem } from "@/lib/prospecting/midia-da-abordagem";

import { AgendarCampanha } from "../_components/AgendarCampanha";
import { AvisoDeModoDeTeste } from "../_components/AvisoDeModoDeTeste";
import { ModeloDaCampanhaNoDetalhe } from "../_components/ModeloDaCampanhaNoDetalhe";
import { JanelaDeEnvio, janelaIncompleta, type HorasDeEnvio } from "../_components/JanelaDeEnvio";
import { QuandoComecaOEnvio } from "../_components/QuandoComecaOEnvio";
import {
  VelocidadeDaCampanha,
  minutosParaEnviar,
  variaveisParaOBroadcast,
  variaveisQueImpedemOBroadcast,
  type Velocidade,
} from "../_components/VelocidadeDaCampanha";

export function DetalheDaCampanha({ id }: { id: string }) {
  // O desenho do celular só monta em tela estreita (servidor e jsdom: computador).
  const celular = useTelaDeCelular();
  const tagDeIdioma = useTagDeIdioma();
  const t = useT();
  const campanha = useCampanha(id);
  const metricas = useMetricasDaCampanha(id, campanha.data?.status);
  const [filtroDeStatus, setFiltroDeStatus] = useState("");
  const destinatarios = useDestinatarios(id, { status: filtroDeStatus || undefined });
  const acao = useAcaoDeCampanha(id);
  const [confirmando, setConfirmando] = useState<AcaoDeCampanha | null>(null);
  const [testando, setTestando] = useState(false);
  const [agendando, setAgendando] = useState(false);
  const [edicao, setEdicao] = useState<{ id: string; janela: HorasDeEnvio } | null>(null);
  // O número que a campanha usa, pelo nome que a pessoa reconhece na Central de
  // Conexões: a frase do modo de teste precisa apontar para AQUELE número, não
  // para "um número qualquer" (issue #5386). Hook ANTES dos retornos de
  // carregamento: chamado depois deles, a ordem dos hooks muda entre a primeira
  // pintura e a campanha carregada, e o React derruba a tela.
  const canais = useChannelSessions();

  if (campanha.isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }
  if (campanha.isError || !campanha.data) {
    return (
      <div>
        <Card className="p-6 text-center">
          <p className="text-sm text-error-fg">{t("Não foi possível carregar a campanha.")}</p>
          <Button size="sm" variant="outline" className="mt-2" onClick={() => campanha.refetch()}>
            {t("Tentar novamente")}
          </Button>
        </Card>
      </div>
    );
  }

  const c = campanha.data;
  const janela = edicao?.id === id
    ? edicao.janela
    : { inicio: texto(c.janela_inicio_hora), fim: texto(c.janela_fim_hora) };
  // Start and resume use the saved hours, even while a correction is being saved.
  const envioBloqueado =
    janelaIncompleta(janela) ||
    numero(janela.inicio) !== (c.janela_inicio_hora ?? null) ||
    numero(janela.fim) !== (c.janela_fim_hora ?? null);
  const m = metricas.data;
  const linhas = destinatarios.data?.pages.flatMap((p) => p.data) ?? [];
  // Campanha de e-mail não tem número (`channel_session_id` nulo, baseline
  // `campaigns_numero_ou_email_check`): o nome só existe quando há número, e o
  // `.slice` no nulo derrubava o detalhe de toda campanha de e-mail.
  const canalDaCampanha = (canais.data ?? []).find((x) => x.id === c.channel_session_id);
  const nomeDoNumero = canalDaCampanha
    ? channelLabel(canalDaCampanha, t)
    : (c.channel_session_id?.slice(0, 8) ?? "");

  // As ações que cabem NO ESTADO — a mesma tabela da máquina de estados do
  // servidor, que é quem recusa de verdade. Aqui é só para não oferecer o
  // impossível.
  const disponiveis: AcaoDeCampanha[] = [];
  // Cancelar também de rascunho e de preparada: desistir é decisão legítima
  // antes do fim, e é mais segura quanto mais cedo. Ver a tabela em
  // `lib/campanhas/maquina-de-estados.ts`, que diverge da Spec 12 §7.3 aqui.
  if (c.status === "draft") disponiveis.push("preparar", "cancelar");
  if (c.status === "ready") disponiveis.push("testar", "iniciar", "agendar", "cancelar");
  if (c.status === "running") disponiveis.push("pausar", "cancelar");
  if (c.status === "scheduled") disponiveis.push("pausar", "cancelar");
  if (c.status === "paused") disponiveis.push("retomar", "agendar", "cancelar");
  // Cancelada com gente ainda na fila: o fechamento dos destinatários falhou
  // depois de a campanha ser gravada. Repetir o cancelamento termina o serviço.
  if (c.status === "cancelled" && (m?.contagem.pendentes ?? 0) + (m?.contagem.naFila ?? 0) > 0) {
    disponiveis.push("cancelar");
  }
  disponiveis.push("duplicar");

  // O protótipo `#/campanhas/c1`: Enviar teste e Editar à vista, o resto das
  // ações no menu "⋯" (Cancelar por último, separado). As ações continuam as
  // que cabem NO ESTADO — o menu só mostra as disponíveis.
  const doMenu = disponiveis.filter((a) => a !== "testar" && a !== "cancelar");
  const podeCancelar = disponiveis.includes("cancelar");
  const progresso = m ? Math.round(m.progresso * 100) : null;

  return (
    <div className="space-y-6 max-lg:space-y-4">
      {/* Celular (protótipo `mobile-novo`, `#/campanhas/c1`): a barra da
          sub-tela da casca, com as ações do "⋯" numa folha de baixo. */}
      {celular && (
        <BarraDaSubtela
          voltar={{ href: "/app/campaigns", rotulo: t("Campanhas") }}
          titulo={c.name}
          tituloDoMenu={t("Ações da campanha")}
          menu={
            doMenu.length > 0 || podeCancelar ? (
              <>
                {doMenu.map((a) => (
                  <ItemDoMenuDaSubtela
                    key={a}
                    disabled={acao.isPending || (envioBloqueado && (a === "iniciar" || a === "retomar" || a === "agendar"))}
                    onClick={() => {
                      if (a === "iniciar") {
                        setTestando(false);
                        setAgendando(false);
                        setConfirmando(a);
                      } else if (a === "agendar") {
                        setConfirmando(null);
                        setTestando(false);
                        setAgendando(true);
                      } else {
                        setConfirmando(null);
                        setTestando(false);
                        setAgendando(false);
                        acao.mutate({ acao: a });
                      }
                    }}
                  >
                    {t(ROTULO_DA_ACAO[a])}
                  </ItemDoMenuDaSubtela>
                ))}
                {podeCancelar && (
                  <ItemDoMenuDaSubtela perigo icone="x" disabled={acao.isPending} onClick={() => setConfirmando("cancelar")}>
                    {t(ROTULO_DA_ACAO.cancelar)}
                  </ItemDoMenuDaSubtela>
                )}
              </>
            ) : undefined
          }
        />
      )}
      {!celular && <VoltarPara href="/app/campaigns" rotulo={t("Campanhas")} />}

      <CabecalhoDaTela
        className={celular ? "gap-3 [&_h1]:sr-only [&>div:last-child]:grid [&>div:last-child]:grid-cols-2" : undefined}
        titulo={c.name}
        subtitulo={
          // Protótipo `#/campanhas/c3`: a etiqueta do estado e, ao lado, a data
          // que importa para ele ("criada 10/12").
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <EstadoDaCampanha status={c.status} />
            <span>· {dataDoEstado(c, t, tagDeIdioma)}</span>
          </span>
        }
        acoes={
          <>
            {disponiveis.includes("testar") && (
              <Button
                variant="outline"
                disabled={acao.isPending}
                // O teste precisa saber PARA QUEM: mandar para o primeiro da
                // lista transformaria um teste num envio real a um prospect.
                onClick={() => {
                  setConfirmando(null);
                  setAgendando(false);
                  setTestando(true);
                }}
              >
                <PaperPlaneTilt aria-hidden />
                {t(ROTULO_DA_ACAO.testar)}
              </Button>
            )}
            {c.status === "draft" && (
              <Button variant="outline" asChild>
                <Link href={`/app/campaigns/${c.id}/edit`}>
                  <PencilSimple aria-hidden />
                  {t("Editar")}
                </Link>
              </Button>
            )}
            {!celular && (doMenu.length > 0 || podeCancelar) ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label={t("Ações da campanha")} disabled={acao.isPending}>
                    <DotsThree weight="bold" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {doMenu.map((a) => (
                    <DropdownMenuItem
                      key={a}
                      disabled={envioBloqueado && (a === "iniciar" || a === "retomar" || a === "agendar")}
                      onSelect={() => {
                        // Iniciar mexe com gente de verdade: confirmação
                        // explícita (PRD §34). As outras não pedem cerimônia.
                        if (a === "iniciar") {
                          setTestando(false);
                          setAgendando(false);
                          setConfirmando(a);
                        } else if (a === "agendar") {
                          // Upstream 1.180: Agendar abre a escolha de data e hora.
                          setConfirmando(null);
                          setTestando(false);
                          setAgendando(true);
                        } else {
                          setConfirmando(null);
                          setTestando(false);
                          setAgendando(false);
                          acao.mutate({ acao: a });
                        }
                      }}
                    >
                      {t(ROTULO_DA_ACAO[a])}
                    </DropdownMenuItem>
                  ))}
                  {podeCancelar && (
                    <>
                      {doMenu.length > 0 && <DropdownMenuSeparator />}
                      <DropdownMenuItem className="text-error-fg" onSelect={() => setConfirmando("cancelar")}>
                        {t(ROTULO_DA_ACAO.cancelar)}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </>
        }
      />

      {c.status === "scheduled" && c.scheduled_at && (
        <p className="text-sm text-text-muted" data-testid="data-agendada">
          {`${t("Agendada para")} ${new Date(c.scheduled_at).toLocaleString(tagDeIdioma, { dateStyle: "short", timeStyle: "short" })}. ${t("Para mudar a data, use Pausar e depois Agendar (Retomar inicia o envio na hora).")}`}
        </p>
      )}

      {c.failure_code && (
        <div
          role="note"
          className="rounded-md border border-border bg-error-bg px-4 py-3 text-sm text-error-fg"
          data-testid="motivo-da-pausa"
        >
          <b className="font-semibold">{t("Último problema")}</b>:{" "}
          {c.failure_detail ? t(c.failure_detail) : c.failure_code}
          {c.status === "paused" && c.failure_detail ? ` ${t("Corrija a causa e use Retomar.")}` : ""}
        </div>
      )}

      {envioBloqueado && (c.status === "ready" || c.status === "paused") && (
        <p role="alert" className="text-sm text-warning-fg">
          {t("Antes de enviar, confira e salve os horários em “Ritmo desta campanha”.")}
        </p>
      )}

      {/* O aviso do modo de teste fica ao lado dos botões, não depois do clique:
          quem vai apertar "Iniciar envio" precisa saber ANTES que a fila inteira
          vai falhar por causa do número (#5386, saída 2). */}
      {c.modo_de_teste && <AvisoDeModoDeTeste numero={nomeDoNumero} vaoFalhar={c.modo_de_teste.vao_falhar} />}

      {/* Iniciar e cancelar pedem confirmação em modal pequeno sobre a tela. */}
      <AlertDialog open={confirmando !== null} onOpenChange={(aberto) => !aberto && setConfirmando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmando === "iniciar"
                ? `${t("Começar a enviar para")} ${c.snapshot_eligible} ${c.snapshot_eligible === 1 ? t("pessoa?") : t("pessoas?")}`
                : t(ROTULO_DA_ACAO.cancelar)}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmando === "iniciar"
                ? c.velocidade === "transmissao"
                  ? t("Broadcast: a lista inteira vai para o provedor de uma vez e sai em poucos minutos.")
                  : c.velocidade === "rapida"
                    ? t("Envio rápido: sai tudo em cerca de {n} min.").replace(
                        "{n}",
                        String(minutosParaEnviar(c.snapshot_eligible ?? 0, "rapida")),
                      )
                    : t("O envio segue o ritmo do número e pode levar horas.")
                : t(
                    "Cancelar é definitivo: quem ainda não recebeu não recebe mais, e a campanha não volta a rodar.",
                  )}
            </AlertDialogDescription>
            {/* Com horário editado e não salvo, o aviso acima já manda salvar antes:
                a previsão falaria das horas antigas. */}
            {confirmando === "iniciar" && c.channel_session_id && !envioBloqueado && (
              <QuandoComecaOEnvio campanha={c} />
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Voltar")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={acao.isPending || (envioBloqueado && confirmando === "iniciar")}
              className={confirmando === "cancelar" ? "bg-error-fg text-bg hover:bg-error-fg/90" : undefined}
              onClick={() => {
                if (confirmando) acao.mutate({ acao: confirmando });
                setConfirmando(null);
              }}
            >
              {t("Confirmar")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={testando} onOpenChange={setTestando}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("Enviar teste")}</DialogTitle>
          </DialogHeader>
          {testando && (
            <TesteDaCampanha
              numero={nomeDoNumero}
              vaoFalhar={c.modo_de_teste?.vao_falhar ?? 0}
              onCancelar={() => setTestando(false)}
              onEnviar={(contactId) => {
                acao.mutate({ acao: "testar", corpo: { contact_id: contactId } });
                setTestando(false);
              }}
              enviando={acao.isPending}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* `.stats.stats--auto` do protótipo: cartões de no mínimo 150px, e a
          fatia de quem respondeu (sobre as enviadas) embaixo do número. */}
      {agendando && (
        <AgendarCampanha
          temNumero={c.channel_session_id !== null}
          enviando={acao.isPending}
          bloqueado={envioBloqueado}
          onCancelar={() => setAgendando(false)}
          onConfirmar={(scheduledAt) => {
            acao.mutate(
              { acao: "agendar", corpo: { scheduled_at: scheduledAt } },
              { onSuccess: () => setAgendando(false) },
            );
          }}
        />
      )}

      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(150px,100%),1fr))] gap-2.5 lg:gap-4">
        <Numero titulo={t("Na lista")} valor={c.snapshot_eligible} />
        <Numero titulo={t("Enviadas")} valor={m?.contagem.enviados ?? null} />
        {/* O filtro "Entregues" não tem chip no protótipo: mora no próprio contador. */}
        <Numero
          titulo={t("Entregues")}
          valor={m?.contagem.entregues ?? null}
          aoClicar={() => setFiltroDeStatus(filtroDeStatus === "delivered" ? "" : "delivered")}
          ativo={filtroDeStatus === "delivered"}
          rotuloDoClique={t("Mostrar só as entregues na lista")}
        />
        <Numero
          titulo={t("Responderam")}
          valor={m?.contagem.responderam ?? null}
          nota={
            m && m.contagem.enviados > 0
              ? `${Math.round((m.contagem.responderam / m.contagem.enviados) * 100)}%`
              : undefined
          }
        />
      </div>

      {metricas.isError && (
        <div role="status" className="flex flex-wrap items-center gap-2 text-sm text-error-fg">
          <p>{t("Não foi possível atualizar as métricas da campanha.")}</p>
          <Button variant="outline" size="sm" disabled={metricas.isFetching} onClick={() => metricas.refetch()}>
            {t("Tentar novamente")}
          </Button>
        </div>
      )}

      {m && progresso !== null && (
        // `.meter` do protótipo: rótulo e porcentagem em cima, a barra embaixo
        // e a linha pequena de quem ainda falta.
        <section className="grid gap-2" aria-label={t("Progresso")}>
          <div className="flex items-baseline justify-between text-[13px]">
            <h2 className="font-sans text-[13px] font-normal">{t("Progresso do envio")}</h2>
            <b className="font-semibold tabular-nums">{progresso}%</b>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
            <div
              className="h-full rounded-full bg-ouro"
              style={{ width: `${progresso}%` }}
              role="progressbar"
              aria-valuenow={progresso}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={t("Progresso do envio")}
            />
          </div>
          <p className="text-[13px] text-text-subtle">
            {m.contagem.pendentes} {t("ainda não enviadas")} · {m.contagem.falharam} {t("falharam")}{" "}
            · {m.contagem.optOut} {t("pediram para parar")}
          </p>
          <OQueSeguraOEnvio campanha={c} metricas={m} />
        </section>
      )}

      {/* `K.kv` do protótipo: Mensagem · Assunto · Base legal · Modelo aprovado. */}
      <CartaoDaTela titulo={t("Mensagem")}>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-text-subtle">{t("Mensagem")}</dt>
            <dd className="mt-1 whitespace-pre-wrap break-words">
              {c.message_mode === "template" ? "—" : c.message_body || "—"}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-text-subtle">{t("Assunto")}</dt>
            <dd className="mt-1 break-words">{c.email_subject || "—"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-text-subtle">{t("Base legal")}</dt>
            <dd className="mt-1 break-words">
              {c.base_legal === "consent" ? t("consentimento") : t("interesse legítimo")}
              {c.lia_ref ? ` · ${c.lia_ref}` : ""}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-text-subtle">{t("Modelo aprovado")}</dt>
            <dd className="mt-1 break-words">
              {c.message_mode === "template" ? <ModeloDaCampanhaNoDetalhe campanha={c} /> : "—"}
            </dd>
          </div>
        </dl>
        {/* A mídia anexada à campanha (WhatsApp), com prévia e link para abrir o arquivo. */}
        {c.message_mode !== "template" && c.message_mode !== "email" && <MidiaDaCampanhaNoDetalhe campanha={c} />}
      </CartaoDaTela>

      <CartaoDaTela titulo={t("Quem está na lista")}>
        <div className="space-y-3">
          {/* Chips do protótipo no lugar do seletor: o mesmo filtro, um toque. */}
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("Filtrar destinatários")}>
            {([
            ["", t("Todos")],
            ["pending", t("Ainda não enviadas")],
            ["sent", t("Enviadas")],
            ["read", t("Lidas")],
            ["replied", t("Responderam")],
            ["skipped", t("Fora da lista")],
            ["failed", t("Falharam")],
          ] as ReadonlyArray<readonly [string, string]>).map(([valor, rotulo]) => {
              // A contagem do chip (protótipo `K.chips(..., true)`) sai das
              // métricas da campanha, que já contam cada situação.
              const contagem = m ? contagemDoChip(valor, m.contagem) : null;
              return (
              <button
                key={valor || "todos"}
                type="button"
                aria-pressed={filtroDeStatus === valor}
                onClick={() => setFiltroDeStatus(valor)}
                className={
                  filtroDeStatus === valor
                    ? "inline-flex min-h-8 items-center gap-1.5 rounded-full border border-text bg-text px-3 text-[13px] font-medium text-bg"
                    : "inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border-control bg-surface px-3 text-[13px] font-medium text-text-muted hover:border-text-subtle hover:text-text"
                }
              >
                {rotulo}
                {contagem !== null ? (
                  <span
                    className={`rounded-full px-1.5 font-mono text-[11px] tabular-nums ${
                      filtroDeStatus === valor ? "bg-bg/20" : "bg-surface-elevated"
                    }`}
                  >
                    {contagem}
                  </span>
                ) : null}
              </button>
              );
            })}
          </div>

          {c.snapshot_total === 0 ? (
            <p className="text-sm text-text-subtle">
              {t("A lista ainda não foi montada. Use Preparar para ver quem entra.")}
            </p>
          ) : (
            <div className="overflow-hidden rounded-md border border-border">
              <div className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.8fr)] gap-3 border-b border-border px-4 py-2.5 text-xs font-semibold text-text-subtle sm:grid">
                <span>{t("Contato")}</span>
                <span>{t("Situação")}</span>
                <span>{t("Quando")}</span>
              </div>
              <div className="divide-y divide-border">
                {linhas.map((d) => (
                  // Em tela estreita a linha empilha: lado a lado, o status (com o motivo
                  // de até 320 px) passava da largura do cartão em 375 px e cortava a
                  // instrução e o link de Conexões (prova do #5440).
                  <div
                    key={d.id}
                    className="flex flex-col gap-1 px-4 py-3 text-sm sm:grid sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.8fr)] sm:items-center sm:gap-3"
                  >
                    <span className="min-w-0 truncate">{rotuloDoContato(d.contacts, t)}</span>
                    <span className="min-w-0 text-text-muted">
                      <Badge variant={tomDoDestinatario(d.eligibility_status === "excluded" ? "skipped" : d.status)}>
                        {d.eligibility_status === "excluded"
                          ? t(d.legenda_da_exclusao ?? rotuloDoMotivo(d.exclusion_reason))
                          : t(ROTULO_DO_DESTINATARIO[d.status] ?? d.status)}
                      </Badge>
                      {d.codigo_da_falha === "pre_go_live" || d.codigo_da_falha === "pre_go_live_indisponivel" ? (
                        // A falha do MODO DE TESTE DO CANAL não se explica sozinha: o
                        // texto cru dizia "bloqueado pelo modo de teste" e deixava a
                        // pessoa sem saber de quem é o modo nem onde liberar (#5386).
                        // A frase diz o número, a regra e o caminho; o link leva à
                        // conexão da campanha.
                        <span
                          className="block text-xs whitespace-normal text-warning-fg sm:max-w-xs"
                          data-testid="motivo-da-falha"
                        >
                          {t(
                            d.codigo_da_falha === "pre_go_live"
                              ? "O número {numero} desta campanha está em modo de teste: só os números da lista de teste recebem. Libere em Conexões › esse número › “Configurar acesso da IA”."
                              : "Não foi possível verificar o acesso do número {numero}: nenhuma mensagem foi enviada. Confira em Conexões › esse número › “Configurar acesso da IA”.",
                          ).replace("{numero}", nomeDoNumero)}{" "}
                          <LinkPorPapel
                            href="/app/connections"
                            className="underline"
                            semAcesso={t("Peça a quem administra para revisar a situação do número nas conexões.")}
                          >
                            {t("Abrir Conexões")}
                          </LinkPorPapel>
                        </span>
                      ) : (
                        d.motivo_da_falha && (
                          <span
                            className="block text-xs whitespace-normal text-warning-fg sm:max-w-xs"
                            data-testid="motivo-da-falha"
                          >
                            {t(d.motivo_da_falha)}
                          </span>
                        )
                      )}
                    </span>
                    <span className="min-w-0 tabular-nums text-text-muted">{quandoDoDestinatario(d, tagDeIdioma, t)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {c.snapshot_total !== 0 && destinatarios.hasNextPage && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => destinatarios.fetchNextPage()}
              disabled={destinatarios.isFetchingNextPage}
            >
              {t("Carregar mais")}
            </Button>
          )}
        </div>
      </CartaoDaTela>

      <div className="grid gap-6 lg:grid-cols-2 [&>*:only-child]:lg:col-span-2">
        <DestinoDaCampanha campanha={c} />
        <NumerosDaCampanha campanha={c} />
      </div>

      <RitmoDaCampanha
        campanha={c}
        janela={janela}
        onJanelaChange={(horas) => setEdicao({ id, janela: horas })}
      />
    </div>
  );
}

/**
 * Para quem vai o teste.
 *
 * Um campo de busca sobre os contatos que a organização já tem, e não um campo
 * de telefone livre: o envio de teste passa pela MESMA cadeia do envio real
 * (mesma conexão, mesmo renderizador, mesmos vetos), e essa cadeia fala com
 * contato do CRM. Número digitado à mão criaria cadastro fantasma a cada teste.
 */
function TesteDaCampanha({
  numero,
  vaoFalhar,
  onCancelar,
  onEnviar,
  enviando,
}: {
  /** O nome do número da campanha, para o aviso do modo de teste (#5386). */
  numero: string;
  /** Quantos destinatários da fila vão falhar; `0` = sem aviso. */
  vaoFalhar: number;
  onCancelar: () => void;
  onEnviar: (contactId: string) => void;
  enviando: boolean;
}) {
  const t = useT();
  const [busca, setBusca] = useState("");
  const contatos = useContactList({ search: busca || undefined, limit: 10 });
  const encontrados = contatos.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <div className="space-y-3">
      <p className="text-sm text-text-muted">
        {t(
          "Sai pelo mesmo número e com o mesmo texto do envio real — inclusive o horário da saudação. Não entra nos números da campanha.",
        )}
      </p>
      {/* "Enviar teste" também passa pela trava: com o número em modo de teste, o
          teste falha do mesmo jeito — e o aviso diz quantos da fila vão falhar
          quando a campanha começar (#5386, saída 2). */}
      <AvisoDeModoDeTeste numero={numero} vaoFalhar={vaoFalhar} />
      <Input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder={t("Busque o contato pelo nome ou telefone")}
        aria-label={t("Contato do teste")}
      />
      <div className="divide-y divide-border">
        {encontrados.slice(0, 8).map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-2 py-2 text-sm">
            <span className="min-w-0 truncate">{rotuloDoContato(c, t)}</span>
            <Button size="sm" variant="outline" disabled={enviando} onClick={() => onEnviar(c.id)}>
              {t("Enviar para este")}
            </Button>
          </div>
        ))}
        {encontrados.length === 0 && (
          <p className="py-2 text-sm text-muted-foreground">{t("Nenhum contato encontrado.")}</p>
        )}
      </div>
      <Button variant="outline" size="sm" onClick={onCancelar}>
        {t("Fechar")}
      </Button>
    </div>
  );
}

/**
 * O que acontece com quem responde: em qual funil o card nasce e quem atende.
 *
 * Só aparece quando a campanha DECLAROU algo. Em branco, o comportamento é o de
 * sempre (funil e agente do número) e um card dizendo "padrão" seria ruído numa
 * tela que já tem muita informação.
 */
function DestinoDaCampanha({ campanha }: { campanha: CampanhaDetalhada }) {
  const t = useT();
  const funis = useFunis();
  const agentes = useAgentesPublicados();
  if (!campanha.pipeline_id && !campanha.agent_id) return null;

  const funil = (funis.data ?? []).find((f) => f.id === campanha.pipeline_id);
  const agente = (agentes.data ?? []).find((a) => a.id === campanha.agent_id);

  return (
    <CartaoDaTela titulo={t("Quem responder")}>
      {campanha.pipeline_id && (
        <p className="text-sm">
          {t("Vira card no funil")}: <strong>{funil?.name ?? t("funil removido")}</strong>
        </p>
      )}
      {campanha.agent_id && (
        <p className="text-sm">
          {t("Quem atende a resposta")}: <strong>{agente?.name ?? t("agente indisponível")}</strong>
        </p>
      )}
    </CartaoDaTela>
  );
}

/**
 * Por quais números a campanha fala.
 *
 * Existe porque "quem falou com esta pessoa?" é a primeira pergunta quando o
 * cliente responde citando um número — e porque o operador precisa ver que o
 * rodízio está ligado antes de estranhar que as mensagens saiam de remetentes
 * diferentes.
 */
function NumerosDaCampanha({ campanha }: { campanha: CampanhaDetalhada }) {
  const t = useT();
  const canais = useChannelSessions();
  const extras = campanha.channel_session_ids ?? [];
  const principal = campanha.channel_session_id;
  if (extras.length === 0 || principal === null) return null;

  const nome = (id: string) => {
    const c = (canais.data ?? []).find((x) => x.id === id);
    return c ? channelLabel(c, t) : id.slice(0, 8);
  };

  return (
    <CartaoDaTela
      titulo={t("Números desta campanha")}
      acao={
        <Button variant="ghost" size="sm" asChild>
          <Link href="/app/connections">{t("Abrir Conexões")}</Link>
        </Button>
      }
     
    >
      <p className="text-sm text-muted-foreground">
        {t(
          "A cada envio, a campanha usa o número com mais folga no teto do dia — e o número que a pessoa já conhece, quando ela já conversou com algum deles.",
        )}
      </p>
      <ul className="text-sm">
        {[principal, ...extras].map((id) => (
          <li key={id}>• {nome(id)}</li>
        ))}
      </ul>
    </CartaoDaTela>
  );
}

/**
 * O QUE SEGURA O ENVIO, no card de Progresso.
 *
 * A pessoa da #5421 viu "Na fila" e 0% por ~5 minutos e pausou sem saber o que
 * travava. O motivo FINO da rodada (`canal:sem_numero_livre`, `ritmo:*`, teto)
 * mora só na memória do worker — não há coluna e esta onda não abre migration.
 * O que a tela tem é o estado das conexões: com nenhum número `WORKING` a frase
 * é um fato, não um palpite; com todos no ar ela aponta onde conferir o resto.
 */
function OQueSeguraOEnvio({
  campanha,
  metricas,
}: {
  campanha: CampanhaDetalhada;
  metricas: Metricas;
}) {
  const t = useT();
  const canais = useChannelSessions();
  // O pool são só os ids que existem: campanha de e-mail tem
  // `channel_session_id` NULO (#5440, `campaigns_numero_ou_email_check`) e não
  // tem número nenhum. "Número sem id" não é número — entrando na lista, ele
  // virava um item sem rótulo (o `.slice` abaixo estourava no nulo) e diria
  // "nenhum número conectado" para uma campanha que não usa número.
  const ids = [campanha.channel_session_id, ...(campanha.channel_session_ids ?? [])].filter(
    (id): id is string => id !== null,
  );
  const numeros = ids.map((id) => {
    const canal = (canais.data ?? []).find((x) => x.id === id);
    return {
      id,
      rotulo: canal ? channelLabel(canal, t) : id.slice(0, 8),
      status: canal?.status ?? null,
    };
  });
  const espera = oQueSegura({
    status: campanha.status,
    pendentes: metricas.contagem.pendentes,
    enviados: metricas.contagem.enviados,
    numeros,
  });
  if (!espera) return null;

  return (
    <p className="text-sm text-warning-fg" data-testid="o-que-segura">
      {espera.tipo === "sem_numero_conectado" ? (
        <>
          <strong>{t("Nenhum número desta campanha está conectado agora")}</strong>{" "}
          ({espera.numeros.join(", ")}).{" "}
          {t("Reconecte em Conexões: enquanto nenhum número estiver no ar, a fila não anda.")}
        </>
      ) : (
        <>
          {t(
            "Os números estão conectados, então o que segura é o ritmo: janela do número (padrão 7h–22h no fuso da conexão), aquecimento ou teto diário. Confira em Conexões › Proteção de envio.",
          )}
        </>
      )}
    </p>
  );
}

/**
 * O ritmo, editável com a campanha EM PÉ.
 *
 * A API aceita mexer no ritmo em qualquer estado vivo (só conteúdo e público
 * ficam presos ao rascunho), e a tela precisa oferecer isso: quem vê a campanha
 * andando rápido demais tem de poder desacelerá-la agora, não duplicá-la. Em
 * branco herda o número — que é onde mora a proteção de envio da conexão.
 */
function RitmoDaCampanha({
  campanha,
  janela,
  onJanelaChange,
}: {
  campanha: CampanhaDetalhada;
  janela: HorasDeEnvio;
  onJanelaChange: (horas: HorasDeEnvio) => void;
}) {
  const t = useT();
  const editar = useEditarCampanha(campanha.id);
  const [intervalo, setIntervalo] = useState(texto(campanha.intervalo_segundos));
  const [intervaloMax, setIntervaloMax] = useState(texto(campanha.intervalo_max_segundos ?? null));
  const [tetoDia, setTetoDia] = useState(texto(campanha.teto_diario));
  const [tetoHora, setTetoHora] = useState(texto(campanha.teto_horario));
  const [velocidade, setVelocidade] = useState<Velocidade>(campanha.velocidade ?? "gradual");
  const [emBaloes, setEmBaloes] = useState(campanha.split_messages === true);
  const ehOficial = campanha.message_mode === "template";
  // O broadcast só existe quando o provedor do número o faz (migration 0712), e
  // as variáveis que decidem se ele serve são as do modelo desta campanha.
  const doCanal = useModelosDaCampanha(ehOficial ? (campanha.channel_session_id ?? "") : "");
  const transmissaoNoNumero = ehOficial && doCanal.data?.transmissao === true;
  const modeloDaCampanha =
    doCanal.data?.modelos.find(
      (m) => m.name === campanha.provider_template_name && m.language === campanha.provider_template_language,
    ) ?? null;
  const variaveisDoBroadcast = variaveisParaOBroadcast(modeloDaCampanha, campanha.provider_template_variables);
  const velocidadeEfetiva: Velocidade = !ehOficial
    ? "gradual"
    : velocidade === "transmissao" && !transmissaoNoNumero && !doCanal.isLoading
      ? "rapida"
      : velocidade;
  const emBroadcast = velocidadeEfetiva === "transmissao";
  const broadcastTravado = emBroadcast && variaveisQueImpedemOBroadcast(variaveisDoBroadcast).length > 0;
  // A lista já está com o provedor: a velocidade não muda mais (a rota recusa).
  const listaEntregue = !!campanha.provider_broadcast_id;

  const encerrada = campanha.status === "completed" || campanha.status === "cancelled";
  if (encerrada) return null;

  return (
    <CartaoDaTela titulo={t("Ritmo desta campanha")}>
      <div>
        <p className="text-sm text-muted-foreground">
          {t(
            "Em branco, vale o ritmo do número (Conexões › Proteção de envio). O que você puser aqui só pode deixar mais devagar.",
          )}
        </p>
      </div>
      <VelocidadeDaCampanha
        valor={velocidadeEfetiva}
        onChange={setVelocidade}
        ehOficial={ehOficial}
        nome="r-velocidade"
        desabilitado={listaEntregue}
        transmissao={transmissaoNoNumero ? { variaveis: variaveisDoBroadcast } : null}
      />
      {listaEntregue && (
        <p className="text-sm text-muted-foreground" data-testid="broadcast-entregue">
          {t("A lista já foi entregue ao provedor por broadcast. Para parar o envio, cancele a campanha.")}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {velocidadeEfetiva === "gradual" && (
          <CampoDeRitmo
            id="r-intervalo"
            rotulo={t("Intervalo mínimo entre mensagens (segundos)")}
            valor={intervalo}
            onChange={setIntervalo}
          />
        )}
        {velocidadeEfetiva === "gradual" && (
          <CampoDeRitmo
            id="r-intervalo-max"
            rotulo={t("Intervalo máximo (segundos, opcional)")}
            valor={intervaloMax}
            onChange={setIntervaloMax}
          />
        )}
        {!emBroadcast && (
          <CampoDeRitmo
            id="r-dia"
            rotulo={t("Máximo por dia")}
            valor={tetoDia}
            onChange={setTetoDia}
          />
        )}
        {!emBroadcast && (
          <CampoDeRitmo
            id="r-hora"
            rotulo={t("Máximo por hora")}
            valor={tetoHora}
            onChange={setTetoHora}
          />
        )}
        {/* Na rápida, sem o intervalo, os tetos já ocupam a linha inteira. */}
        {velocidadeEfetiva === "gradual" && <div />}
        <JanelaDeEnvio prefixo="r" valor={janela} onChange={onJanelaChange} />
      </div>
      {/* Modelo aprovado sai como a plataforma aprovou: nunca se divide. */}
      {!ehOficial && (
        <div className="flex items-start gap-3">
          <Switch id="r-baloes" checked={emBaloes} onCheckedChange={setEmBaloes} />
          <div className="space-y-1">
            <Label htmlFor="r-baloes">{t("Dividir a mensagem em balões, um por parágrafo")}</Label>
            <p className="text-sm text-muted-foreground">
              {t(
                "Até 3 balões por pessoa; o que passar disso vai junto no último. Cada balão conta no limite diário do número.",
              )}
            </p>
          </div>
        </div>
      )}
      <div className="flex items-center gap-3">
        <Button
          size="sm"
          disabled={editar.isPending || broadcastTravado || janelaIncompleta(janela)}
          onClick={() =>
            editar.mutate({
              // Na rápida o intervalo não vale: a rajada tem o próprio espaçamento.
              // No broadcast a tela não oferece os máximos da campanha: a lista sai inteira,
              // e quem freia é o teto diário do número (`tetoDaTransmissao`).
              intervalo_segundos: velocidadeEfetiva === "gradual" ? numero(intervalo) : null,
              intervalo_max_segundos:
                velocidadeEfetiva === "gradual" && numero(intervalo) !== null ? numero(intervaloMax) : null,
              ...(ehOficial && !listaEntregue ? { velocidade: velocidadeEfetiva } : {}),
              teto_diario: emBroadcast ? null : numero(tetoDia),
              teto_horario: emBroadcast ? null : numero(tetoHora),
              janela_inicio_hora: numero(janela.inicio),
              janela_fim_hora: numero(janela.fim),
              ...(ehOficial ? {} : { split_messages: emBaloes }),
            })
          }
        >
          {editar.isPending ? t("Salvando…") : t("Salvar ritmo")}
        </Button>
        {editar.isSuccess && !editar.isPending && (
          <span className="text-sm text-success-fg">{t("Ritmo salvo.")}</span>
        )}
      </div>
    </CartaoDaTela>
  );
}

function CampoDeRitmo({
  id,
  rotulo,
  valor,
  onChange,
}: {
  id: string;
  rotulo: string;
  valor: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{rotulo}</Label>
      <Input
        id={id}
        type="number"
        min={0}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/** `null` vira campo vazio — e campo vazio volta a ser `null`, que é "herda o número". */
function texto(valor: number | null): string {
  return valor === null || valor === undefined ? "" : String(valor);
}

function numero(valor: string): number | null {
  const limpo = valor.trim();
  if (limpo === "") return null;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

function Numero({
  titulo,
  valor,
  nota,
  aoClicar,
  ativo,
  rotuloDoClique,
}: {
  titulo: string;
  valor: number | null;
  nota?: string;
  aoClicar?: () => void;
  ativo?: boolean;
  rotuloDoClique?: string;
}) {
  const conteudo = (
    <>
      <p className="text-xs font-medium text-text-subtle">{titulo}</p>
      <p className="font-display text-2xl font-[650] leading-[1.05] tracking-tight tabular-nums lg:text-3xl">
        {valor ?? "—"}
      </p>
      {nota ? <em className="text-xs font-semibold not-italic text-success-fg">{nota}</em> : null}
    </>
  );
  const classe = "grid gap-1 rounded-md border bg-surface px-4 py-3.5 text-left";
  if (aoClicar) {
    return (
      <button
        type="button"
        onClick={aoClicar}
        aria-pressed={ativo}
        title={rotuloDoClique}
        className={`${classe} ${ativo ? "border-text" : "border-border hover:border-border-strong"}`}
      >
        {conteudo}
      </button>
    );
  }
  return <div className={`${classe} border-border`}>{conteudo}</div>;
}

/** A data que importa para o estado (a mesma régua da lista de campanhas). */
function dataDoEstado(
  c: { status: string; scheduled_at?: string | null; started_at?: string | null; completed_at?: string | null; created_at: string },
  t: (s: string) => string,
  idioma: string,
): string {
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(idioma, { day: "2-digit", month: "2-digit" });
  if (c.status === "scheduled" && c.scheduled_at) return `${t("começa")} ${fmt(c.scheduled_at)}`;
  if (c.completed_at) return `${t("terminou")} ${fmt(c.completed_at)}`;
  if (c.started_at) return `${t("começou")} ${fmt(c.started_at)}`;
  return `${t("criada")} ${fmt(c.created_at)}`;
}

const ROTULO_DA_ACAO: Record<AcaoDeCampanha, string> = {
  preparar: "Preparar lista",
  iniciar: "Iniciar envio",
  agendar: "Agendar",
  pausar: "Pausar",
  retomar: "Retomar",
  cancelar: "Cancelar campanha",
  duplicar: "Duplicar",
  testar: "Enviar teste",
};

const ROTULO_DO_DESTINATARIO: Record<string, string> = {
  pending: "Na fila",
  queued: "Na fila",
  sending: "Enviando",
  sent: "Enviada",
  delivered: "Entregue",
  read: "Lida",
  replied: "Respondeu",
  failed: "Falhou",
  skipped: "Fora da lista",
  cancelled: "Cancelada",
  opted_out: "Pediu para parar",
};

function rotuloDoMotivo(motivo: string | null): string {
  if (!motivo) return "Fora da lista";
  return (TEXTO_DA_EXCLUSAO as Record<string, string>)[motivo] ?? motivo;
}

/** O tom da etiqueta da situação, como no protótipo (respondeu verde, lida azul, falhou vermelho). */
function tomDoDestinatario(status: string): "success" | "info" | "error" | "warning" | "neutral" {
  if (status === "replied") return "success";
  if (status === "read" || status === "delivered" || status === "sent") return "info";
  if (status === "failed") return "error";
  if (status === "opted_out") return "warning";
  return "neutral";
}

/** Quantos o chip do filtro conta, pelas métricas da campanha. */
function contagemDoChip(
  valor: string,
  c: { total: number; excluidos: number; pendentes: number; naFila: number; enviados: number; entregues: number; lidos: number; responderam: number; falharam: number },
): number {
  switch (valor) {
    case "":
      return c.total;
    case "pending":
      return c.pendentes + c.naFila;
    case "sent":
      return c.enviados;
    case "delivered":
      return c.entregues;
    case "read":
      return c.lidos;
    case "replied":
      return c.responderam;
    case "skipped":
      return c.excluidos;
    case "failed":
      return c.falharam;
    default:
      return 0;
  }
}

/** "Quando" do protótipo: o último marco do destinatário ("hoje 10:12" ou "03/12 10:12"). */
function quandoDoDestinatario(
  d: { sent_at?: string | null; delivered_at?: string | null; read_at?: string | null; replied_at?: string | null },
  idioma: string,
  t: (texto: string) => string,
): string {
  const iso = d.replied_at ?? d.read_at ?? d.delivered_at ?? d.sent_at;
  if (!iso) return "—";
  const quando = new Date(iso);
  const hora = quando.toLocaleTimeString(idioma, { hour: "2-digit", minute: "2-digit" });
  const hoje = new Date();
  if (quando.toDateString() === hoje.toDateString()) return `${t("hoje")} ${hora}`;
  return `${quando.toLocaleDateString(idioma, { day: "2-digit", month: "2-digit" })} ${hora}`;
}

function MidiaDaCampanhaNoDetalhe({ campanha }: { campanha: CampanhaDetalhada }) {
  const t = useT();
  // Em envio o detalhe recarrega a cada 10 s, e cada GET assina uma URL nova:
  // trocar o `src` a cada recarga baixava a imagem de novo. A MINIATURA fica
  // com a primeira URL enquanto o arquivo (o caminho) for o mesmo. O LINK usa
  // sempre a mais recente: a URL vale 24 h, e a tela aberta num envio longo
  // abriria um link vencido. Se a miniatura falhar (URL vencida), ela troca
  // para a mais recente; se a mais recente também falhar, aparece o aviso.
  const caminho = campanha.midia_storage_path ?? null;
  const recebida = campanha.midia_url ?? null;
  const [fixada, setFixada] = useState<{ caminho: string; url: string } | null>(null);
  const [quebrada, setQuebrada] = useState<string | null>(null);
  if (caminho && recebida && fixada?.caminho !== caminho) {
    setFixada({ caminho, url: recebida });
  }
  const midia = lerMidiaDaCampanha(campanha);
  if (!midia) return null;
  const info = classificarMidiaDaAbordagem(midia);
  const tipo = info.ok ? info.tipo : null;
  const rotuloTipo =
    tipo === "image"
      ? t("Imagem")
      : tipo === "video"
        ? t("Vídeo")
        : tipo === "document"
          ? t("PDF")
          : t("Arquivo configurado");
  const miniatura = fixada && fixada.caminho === caminho ? fixada.url : recebida;
  const link = recebida ?? miniatura;
  const semPrevia = !miniatura || quebrada === miniatura;
  function aoFalharMiniatura() {
    if (caminho && recebida && recebida !== miniatura) setFixada({ caminho, url: recebida });
    else setQuebrada(miniatura);
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface/50 p-3">
      {tipo === "image" && miniatura && !semPrevia ? (
        <img
          src={miniatura}
          alt={t("Mídia anexada")}
          onError={aoFalharMiniatura}
          className="size-20 shrink-0 rounded-md border border-border object-cover"
        />
      ) : (
        <div className="flex size-12 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          {tipo === "video" ? (
            <VideoCamera className="size-6" aria-hidden />
          ) : tipo === "document" ? (
            <FileText className="size-6" aria-hidden />
          ) : (
            <ImageIcon className="size-6" aria-hidden />
          )}
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-medium">{t("Mídia anexada")}</p>
        <p className="text-xs text-muted-foreground">
          {rotuloTipo} · {tamanhoLegivel(midia.media_size_bytes)}
        </p>
        {semPrevia && (
          <p className="text-xs text-muted-foreground">
            {t("Não foi possível carregar a prévia do arquivo.")}
          </p>
        )}
      </div>
      {link && (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
        >
          <ArrowSquareOut className="size-3.5" aria-hidden />
          {t("Abrir arquivo")}
        </a>
      )}
    </div>
  );
}
