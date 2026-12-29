"use client";
import { useState } from "react";
import Link from "next/link";

import { useT } from "@/hooks/i18n/useT";
import { useQuery } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";
import { rotuloDoContato, type ContatoNomeavel } from "@/lib/contacts/rotulo-do-contato";
import { diasDeAtraso, horasAteOFimDoPrazo } from "@/lib/lgpd/sla";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Aviso } from "@/components/ui/aviso";
import { Card } from "@/components/ui/card";
import { Paginacao } from "@/components/ui/paginacao";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Warning } from "@/lib/ui/icons";
import {
  useLgpdRequests,
  type LgpdRequestStatus,
  type LgpdRequestType,
  type SlaBucket,
} from "@/hooks/useLgpdRequests";
import { STATUS_ENCERRADOS } from "@/lib/lgpd/types";
import { SlaBanner } from "./SlaBanner";

// ── Label helpers ─────────────────────────────────────────────────────────────

// Rótulos do protótipo (`#/lgpd`): Exportação e Anonimização.
const TYPE_LABELS: Record<LgpdRequestType, string> = {
  redact: "Anonimização",
  data_request: "Exportação",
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

const SLA_VARIANT: Record<SlaBucket, "error" | "warning" | "success"> = {
  overdue: "error",
  critical: "error",
  warning: "warning",
  ok: "success",
};

const SLA_LABELS: Record<SlaBucket, string> = {
  overdue: "Vencido",
  critical: "Crítico",
  warning: "Alerta",
  ok: "No prazo",
};

/**
 * O selo da coluna SLA do protótipo: "5 d restantes", "2 d em atraso" ou
 * "vence hoje". A virada do atraso é a mesma de `distanciaDoPrazo`.
 */
function seloDoPrazo(dueAt: string | null, t: (texto: string) => string): string {
  if (!dueAt) return "—";
  const horas = horasAteOFimDoPrazo(dueAt, new Date());
  if (horas === null) return "—";
  const atraso = diasDeAtraso(dueAt, new Date());
  if (atraso > 0) return t("{n} d em atraso").replace("{n}", String(atraso));
  if (horas < 24) return t("vence hoje");
  return t("{n} d restantes").replace("{n}", String(Math.floor(horas / 24)));
}

/** A coluna Vence do protótipo: "16/12", ou "hoje". */
function diaDoPrazo(dueAt: string | null, t: (texto: string) => string): string {
  if (!dueAt) return "—";
  const horas = horasAteOFimDoPrazo(dueAt, new Date());
  if (horas !== null && horas >= 0 && horas < 24) return t("hoje");
  const [, mes, dia] = dueAt.slice(0, 10).split("-");
  return dia && mes ? `${dia}/${mes}` : dueAt;
}

// ── Date helpers ──────────────────────────────────────────────────────────────

function fmtRelative(iso: string, t: (texto: string) => string): string {
  try {
    const now = Date.now();
    const then = new Date(iso).getTime();
    const diffMs = now - then;
    const diffMin = Math.floor(diffMs / 60_000);
    if (diffMin < 1) return t("agora");
    if (diffMin < 60) return `${diffMin}${t("min atrás")}`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `${diffH}${t("h atrás")}`;
    const diffD = Math.floor(diffH / 24);
    return `${diffD}${t("d atrás")}`;
  } catch {
    return iso;
  }
}

// O rótulo da coluna "Vence em" e o sinal de urgência que pinta a linha vêm de
// `distanciaDoPrazo`, em `lib/lgpd/contagem-do-prazo.ts`.
//
// Aqui ficava `fmtDistance`, e ela media a distância até o INÍCIO do dia do
// prazo: medido, 23 horas dizendo "atrasado hoje" com o prazo ainda por vencer.
// A conta mora em `lib/` para que o teste meça a conta que a TELA faz — um teste
// que reescreve a fórmula no próprio arquivo de teste mede a si mesmo, e foi
// assim que uma regressão de um dia passou verde no #2170.

// ── Select options ────────────────────────────────────────────────────────────

const ALL = "__ALL__";

// ── Component ─────────────────────────────────────────────────────────────────

export function RequestsTable({
  baseDoPedido = "/app/lgpd/requests/",
}: {
  /**
   * Prefixo do "Ver". O hub de `/account-suspended` passa o próprio endereço:
   * o detalhe em `/app/lgpd/requests/[id]` mora sob o layout de `/app`, que
   * devolve a empresa suspensa ao hub. String e não função, porque o hub é
   * Server Component e função não atravessa para o cliente.
   */
  baseDoPedido?: string;
} = {}) {
  const t = useT();
  const [status, setStatus] = useState<LgpdRequestStatus | undefined>();
  const [type, setType] = useState<LgpdRequestType | undefined>();
  const [slaBucket, setSlaBucket] = useState<SlaBucket | undefined>();
  const [page, setPage] = useState(1);
  const [tamanho, setTamanho] = useState(20);

  // Filtro mudou → volta à primeira página (a página 4 de um filtro não
  // existe no outro).
  const chave = `${status ?? ""}|${type ?? ""}|${slaBucket ?? ""}|${tamanho}`;
  const [chaveDaPagina, setChaveDaPagina] = useState(chave);
  if (chaveDaPagina !== chave) {
    setChaveDaPagina(chave);
    setPage(1);
  }

  const q = useLgpdRequests({ status, type, sla_bucket: slaBucket, page, limit: tamanho });
  const rows = q.data?.data ?? [];
  const meta = q.data?.meta;

  // O Sujeito do protótipo é o NOME do titular: o contato da linha, buscado em
  // lote. Sem contato (pedido de loja externa), fica o identificador de antes.
  const idsDosContatos = [...new Set(rows.map((r) => r.contact_id).filter((id): id is string => !!id))].sort();
  const contatos = useQuery({
    queryKey: ["contacts", "para-lgpd", idsDosContatos],
    enabled: idsDosContatos.length > 0,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ limit: String(idsDosContatos.length) });
      for (const id of idsDosContatos) params.append("id", id);
      const { data } = await apiClient.get<{ data: Array<ContatoNomeavel & { id: string }> }>(
        `/api/v1/contacts?${params}`,
        { signal },
      );
      return Object.fromEntries(data.map((c) => [c.id, c])) as Record<string, ContatoNomeavel>;
    },
  });
  const rotuloDoContador = meta?.total === 1 ? t("solicitação") : t("solicitações");

  return (
    <div className="flex flex-col gap-4">
      {/* SLA Banner — shown based on full current page data */}
      {!q.isLoading && rows.length > 0 && <SlaBanner requests={rows} />}

      {/* Toolbar: os três filtros e o "Limpar filtros" à direita (protótipo). */}
      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={status ?? ALL}
          onValueChange={(v) => {
            setStatus(v === ALL ? undefined : (v as LgpdRequestStatus));
            setPage(1);
          }}
        >
          <SelectTrigger className="h-10 w-auto min-w-[140px]">
            <SelectValue placeholder={t("Status: todos")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("Status: todos")}</SelectItem>
            <SelectItem value="received">{t(STATUS_LABELS.received)}</SelectItem>
            <SelectItem value="processing">{t(STATUS_LABELS.processing)}</SelectItem>
            <SelectItem value="completed">{t(STATUS_LABELS.completed)}</SelectItem>
            <SelectItem value="failed">{t(STATUS_LABELS.failed)}</SelectItem>
            <SelectItem value="pending_review">{t(STATUS_LABELS.pending_review)}</SelectItem>
            <SelectItem value="refused">{t(STATUS_LABELS.refused)}</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={type ?? ALL}
          onValueChange={(v) => {
            setType(v === ALL ? undefined : (v as LgpdRequestType));
            setPage(1);
          }}
        >
          <SelectTrigger className="h-10 w-auto min-w-[140px]">
            <SelectValue placeholder={t("Tipo: todos")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("Tipo: todos")}</SelectItem>
            <SelectItem value="redact">{t(TYPE_LABELS.redact)}</SelectItem>
            <SelectItem value="data_request">{t(TYPE_LABELS.data_request)}</SelectItem>
            <SelectItem value="store_redact">{t(TYPE_LABELS.store_redact)}</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={slaBucket ?? ALL}
          onValueChange={(v) => {
            setSlaBucket(v === ALL ? undefined : (v as SlaBucket));
            setPage(1);
          }}
        >
          <SelectTrigger className="h-10 w-auto min-w-[120px]">
            <SelectValue placeholder={t("SLA: todos")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("SLA: todos")}</SelectItem>
            <SelectItem value="overdue">{t(SLA_LABELS.overdue)}</SelectItem>
            <SelectItem value="critical">{t(SLA_LABELS.critical)}</SelectItem>
            <SelectItem value="warning">{t(SLA_LABELS.warning)}</SelectItem>
            <SelectItem value="ok">{t(SLA_LABELS.ok)}</SelectItem>
          </SelectContent>
        </Select>

        <Button
            variant="ghost"
            size="sm"
            className="ml-auto text-text"
            onClick={() => {
              setStatus(undefined);
              setType(undefined);
              setSlaBucket(undefined);
              setPage(1);
            }}
          >
            {t("Limpar filtros")}
          </Button>

        {meta && (
          <span className="text-xs text-muted-foreground" data-testid="contador-de-solicitacoes">
            {meta.total} {rotuloDoContador}
          </span>
        )}
      </div>

      {/* Table */}
      <Card className="overflow-hidden">
        <Table className="max-md:block">
          <TableHeader className="max-md:hidden">
            <TableRow>
              <TableHead>{t("Sujeito")}</TableHead>
              <TableHead>{t("Tipo")}</TableHead>
              <TableHead>{t("Status")}</TableHead>
              <TableHead>{t("Recebido")}</TableHead>
              <TableHead>{t("Vence")}</TableHead>
              <TableHead>SLA</TableHead>
              <TableHead className="w-[60px]" />
            </TableRow>
          </TableHeader>
          <TableBody className="max-md:block">
            {q.isLoading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 7 }).map((__, j) => (
                    <TableCell key={j}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : q.isError ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center">
                  <div className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
                    <Warning size={24} weight="fill" className="text-error-fg" aria-hidden />
                    <p>{t("Erro ao carregar solicitações.")}</p>
                    <Button size="sm" variant="outline" onClick={() => q.refetch()}>
                      {t("Tentar novamente")}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center">
                  <div className="flex flex-col items-center gap-2 py-12 text-sm text-muted-foreground">
                    <Warning size={32} weight="thin" aria-hidden />
                    <p className="font-medium">{t("Nenhuma solicitação LGPD")}</p>
                    <p className="text-xs">
                      {t("Solicitações de dados e anonimizações aparecerão aqui.")}
                    </p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => {
                const encerrado = STATUS_ENCERRADOS.includes(r.status);
                const subject = r.contact_id
                  ? contatos.data?.[r.contact_id]
                    ? rotuloDoContato(contatos.data[r.contact_id], t)
                    : `ctt:${r.contact_id.slice(0, 8)}`
                  : r.external_customer_id
                    ? r.external_customer_id.slice(0, 16)
                    : t("Sem nome no cadastro");

                return (
                  <TableRow
                    key={r.id}
                    title={r.id}
                    className="max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-1 max-md:px-4 max-md:py-2"
                  >
                    <TableCell className="max-w-[220px] truncate max-md:order-first max-md:max-w-none max-md:basis-full max-md:p-0">
                      {subject}
                    </TableCell>
                    <TableCell className="whitespace-nowrap max-md:p-0">
                      {t(TYPE_LABELS[r.request_type] ?? r.request_type)}
                    </TableCell>
                    <TableCell className="max-md:p-0">
                      <Badge variant={STATUS_VARIANT[r.status]} className="whitespace-nowrap">
                        {t(STATUS_LABELS[r.status] ?? r.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap max-md:hidden">
                      {fmtRelative(r.received_at, t)}
                    </TableCell>
                    <TableCell
                      data-rotulo={t("Vence")}
                      className="whitespace-nowrap max-md:p-0 max-md:before:mr-1.5 max-md:before:text-muted-foreground max-md:before:content-[attr(data-rotulo)]"
                    >
                      {encerrado ? "—" : diaDoPrazo(r.due_at, t)}
                    </TableCell>
                    <TableCell className="max-md:p-0">
                      {/* Pedido encerrado (#6753) não corre prazo: sem selo de atraso. */}
                      {encerrado ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : (
                        <Badge variant={SLA_VARIANT[r.sla_bucket]} className="whitespace-nowrap" title={t(SLA_LABELS[r.sla_bucket])}>
                          {seloDoPrazo(r.due_at, t)}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right max-md:ml-auto max-md:p-0">
                      <Button asChild size="sm" variant="secondary" className="max-md:min-w-11 md:h-7">
                        <Link href={`${baseDoPedido}${r.id}`}>{t("Ver")}</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Paginação */}
      {meta && meta.total > 0 && (
        <Paginacao
          pagina={page}
          totalDePaginas={Math.max(1, Math.ceil(meta.total / tamanho))}
          total={meta.total}
          tamanho={tamanho}
          onPagina={setPage}
          onTamanho={setTamanho}
          carregando={q.isFetching}
        />
      )}
    </div>
  );
}
