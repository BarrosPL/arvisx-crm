"use client";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";

import Link from "next/link";
import { format } from "date-fns";
import { useT } from "@/hooks/i18n/useT";
import { CaretLeft, DownloadSimple } from "@/lib/ui/icons";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { AcaoPrincipalNoCelular } from "@/components/area/AcaoPrincipalNoCelular";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useLgpdRequest } from "@/hooks/useLgpdRequest";
import { prazoEmBr } from "@/lib/lgpd/sla";
import { podeSerRecusado } from "@/lib/lgpd/types";
import { SlaTimeline } from "./SlaTimeline";
import { PreviewPanel } from "./PreviewPanel";
import { ApproveButton } from "./ApproveButton";
import { RefuseButton } from "./RefuseButton";
import { AuditTrail } from "./AuditTrail";
import type { LgpdRequestStatus, LgpdRequestType } from "@/hooks/useLgpdRequests";

interface Props {
  id: string;
  /** Volta para a lista. O hub de `/account-suspended` passa o próprio endereço (ver `RequestsTable`). */
  hrefDaLista?: string;
}

const TYPE_LABELS: Record<LgpdRequestType, string> = {
  redact: "Anonimização",
  data_request: "Exportação",
  store_redact: "Anonimização da empresa",
};

/** O subtítulo do protótipo: "Exportação de dados · Rodrigo Teixeira". */
const SUB_LABELS: Record<LgpdRequestType, string> = {
  redact: "Anonimização de dados",
  data_request: "Exportação de dados",
  store_redact: "Anonimização da empresa",
};

const STATUS_LABELS: Record<LgpdRequestStatus, string> = {
  received: "Recebido",
  processing: "Em análise",
  completed: "Entregue",
  failed: "Falhou",
  pending_review: "Revisão pendente",
  refused: "Recusado",
};

const STATUS_VARIANT: Record<LgpdRequestStatus, "neutral" | "info" | "success" | "error" | "warning"> = {
  received: "neutral",
  processing: "info",
  completed: "success",
  failed: "error",
  pending_review: "warning",
  refused: "neutral",
};

export function LgpdRequestDetail({ id, hrefDaLista = "/app/lgpd/requests" }: Props) {
  const localeDaData = useLocaleDeData();
  const t = useT();
  const { data, isLoading, error } = useLgpdRequest(id);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Skeleton className="h-48 rounded-lg" />
          <Skeleton className="h-48 rounded-lg" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
        {t("Falha ao carregar solicitação.")}
      </div>
    );
  }

  const { request, audit_trail, signed_pdf_url, signed_json_url, titular } = data.data;

  const shortId = request.id.slice(0, 8);
  const typeLabel = t(TYPE_LABELS[request.request_type] ?? request.request_type);
  const statusLabel = t(STATUS_LABELS[request.status] ?? request.status);
  // As mesmas réguas que `ApproveButton` e `RefuseButton` usam para aparecer:
  // sem nenhum dos dois, o rodapé do celular não abre vazio.
  const podeAprovar =
    request.status === "received" ||
    (request.status === "pending_review" && request.request_type !== "data_request");
  const podeRecusar = podeSerRecusado({
    status: request.status,
    attempts: request.attempts,
    request_type: request.request_type,
    error_message: request.error_message,
    execucao_iniciada_em: request.execucao_iniciada_em,
    request_payload: request.request_payload,
  });
  const quando = (iso: string | null) =>
    iso ? format(new Date(iso), "dd/MM HH:mm", { locale: localeDaData }) : "—";

  // Desenho do protótipo (`#/lgpd/418`): voltar, título com o número, o tipo e
  // o titular embaixo, a aprovação no cabeçalho; Detalhes e Prazo lado a lado;
  // depois a prévia, os arquivos e a trilha de auditoria.
  return (
    <div className="flex flex-col gap-6">
      <CabecalhoDaPagina
        antes={
          <Button variant="ghost" size="sm" asChild className="-ml-2 self-start gap-1 text-text">
            <Link href={hrefDaLista}>
              <CaretLeft size={14} aria-hidden />
              {t("Solicitações")}
            </Link>
          </Button>
        }
        voltar={{ href: hrefDaLista, rotulo: t("Solicitações") }}
        titulo={`${t("Solicitação LGPD")} #${shortId}`}
        sub={`${t(SUB_LABELS[request.request_type] ?? typeLabel)} · ${titular?.nome ?? t("Sem nome no cadastro")}`}
        acoes={
          // Celular (protótipo `#/lgpd/418`): a aprovação vai para o rodapé fixo.
          // Os MESMOS botões; só aparecem quando a solicitação ainda pode ser
          // aprovada (ou reprocessada) ou recusada (#6680). A recusa, secundária,
          // vem antes da aprovação, como o par do rodapé pede.
          podeAprovar || podeRecusar ? (
            <AcaoPrincipalNoCelular testId="rodape-da-solicitacao-lgpd" par={podeAprovar && podeRecusar}>
              <RefuseButton
                requestId={request.id}
                requestType={request.request_type}
                status={request.status}
                attempts={request.attempts}
                errorMessage={request.error_message}
                execucaoIniciadaEm={request.execucao_iniciada_em}
                requestPayload={request.request_payload}
              />
              <ApproveButton
                requestId={request.id}
                requestType={request.request_type}
                status={request.status}
                titular={titular}
                motivo={request.error_message}
              />
            </AcaoPrincipalNoCelular>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 text-base font-semibold">{t("Detalhes")}</h2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <Campo rotulo={t("Tipo")}>{typeLabel}</Campo>
            <Campo rotulo={t("Status")}>
              <Badge variant={STATUS_VARIANT[request.status] ?? "neutral"}>{statusLabel}</Badge>
              {request.emergency ? <Badge variant="error" className="ml-1">{t("Urgente")}</Badge> : null}
            </Campo>
            <Campo rotulo={t("Escopo")}>{request.scope}</Campo>
            <Campo rotulo={t("Origem")}>{request.source ?? "—"}</Campo>
            <Campo rotulo={t("ID completo")} mono>{request.id}</Campo>
            {request.contact_id ? <Campo rotulo={t("ID do contato")} mono>{request.contact_id}</Campo> : null}
            {request.external_customer_id ? (
              <Campo rotulo={t("ID do cliente na loja")} mono>{request.external_customer_id}</Campo>
            ) : null}
            <Campo rotulo={t("Tentativas")}>{String(request.attempts)}</Campo>
            <Campo rotulo={t("Recebido em")}>{quando(request.received_at)}</Campo>
            <Campo rotulo={t("Concluído em")}>{quando(request.completed_at)}</Campo>
            {request.due_at ? <Campo rotulo={t("Vence em")}>{prazoEmBr(request.due_at)}</Campo> : null}
          </dl>
          {request.error_message && (
            <div className="mt-3 rounded-md border border-error/30 bg-error-bg px-2 py-1">
              <p className="text-xs text-text-muted">{t("Erro")}</p>
              <p className="text-xs text-error-fg">
                {/* Motivo de revisão com frase própria; o resto aparece como o código. */}
                {request.error_message === "store_redact_reinstalacao_recente"
                  ? t(
                      "A loja foi conectada ou mudou de empresa perto da chegada deste aviso. Ele pode ser da instalação anterior, e nada foi apagado.",
                    )
                  : request.error_message}
              </p>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 text-base font-semibold">{t("Prazo (SLA)")}</h2>
          {request.due_at ? (
            <SlaTimeline
              received_at={request.received_at}
              due_at={request.due_at}
              request_type={request.request_type}
            />
          ) : (
            <p className="text-sm text-muted-foreground">{t("SLA não definido.")}</p>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="mb-4 text-base font-semibold">{t("Prévia de dados do titular")}</h2>
        <PreviewPanel requestId={request.id} />
      </Card>

      {/* Os DOIS arquivos: o PDF e a cópia que ele resume (issue #2341). */}
      {(signed_pdf_url || signed_json_url) && (
        <Card className="p-5">
          <h2 className="mb-3 text-base font-semibold">{t("Arquivos")}</h2>
          <p className="text-sm">{t("Relatório de exportação disponível (expira em 72h).")}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {signed_pdf_url && (
              <Button size="sm" variant="secondary" asChild>
                <a href={signed_pdf_url} download>
                  <DownloadSimple aria-hidden />
                  {t("Baixar PDF")}
                </a>
              </Button>
            )}
            {signed_json_url && (
              <Button size="sm" variant="secondary" asChild>
                <a href={signed_json_url} download>
                  <DownloadSimple aria-hidden />
                  {t("Baixar arquivo de dados (data.json)")}
                </a>
              </Button>
            )}
          </div>
          <p className="mt-3 text-sm text-text-muted">
            {t("Disponíveis por 72 horas. O PDF nomeia o controlador e o DPO.")}
          </p>
        </Card>
      )}

      <Card className="p-5">
        <h2 className="mb-4 text-base font-semibold">{t("Trilha de auditoria")}</h2>
        <AuditTrail entries={audit_trail} />
      </Card>
    </div>
  );
}

/** Um par rótulo/valor do `.kv` do protótipo: rótulo pequeno em cima, valor embaixo. */
function Campo({ rotulo, mono = false, children }: { rotulo: string; mono?: boolean; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-text-subtle">{rotulo}</dt>
      <dd className={`mt-0.5 break-words ${mono ? "font-mono text-[13px]" : ""}`}>{children}</dd>
    </div>
  );
}
