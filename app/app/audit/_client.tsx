"use client";

import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";

import { useT } from "@/hooks/i18n/useT";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DownloadSimple } from "@/lib/ui/icons";
import { PaginacaoPorCursor } from "@/components/ui/paginacao-por-cursor";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useTeamMembers } from "@/hooks/team/useTeamMembers";
import { useAuditQuery, type AuditFilters } from "@/hooks/audit/useAuditQuery";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
function fmtDate(iso: string, idioma: string): string {
  try {
    return new Date(iso).toLocaleString(idioma, { hour12: false });
  } catch {
    return iso;
  }
}

/**
 * Os detalhes da linha em "chave: valor", sem as chaves vazias. O JSON cru
 * (`{"x":null,...}`) aparecia na tela com `null` escrito — ruído para quem lê,
 * e o objeto inteiro segue no CSV exportado.
 */
function truncJson(v: unknown, max = 80): string {
  if (v == null) return "—";
  if (typeof v !== "object" || Array.isArray(v)) {
    const s = JSON.stringify(v);
    if (!s) return "—";
    return s.length > max ? s.slice(0, max) + "…" : s;
  }
  const partes = Object.entries(v as Record<string, unknown>)
    .filter(([, valor]) => valor !== null && valor !== undefined && valor !== "")
    .map(([chave, valor]) => `${chave}: ${typeof valor === "object" ? JSON.stringify(valor) : String(valor)}`);
  if (partes.length === 0) return "—";
  const s = partes.join(" · ");
  return s.length > max ? s.slice(0, max) + "…" : s;
}

/** O "Tipo de recurso" do protótipo: Todos, Lead, Contato, Agente e Conexão. */
// Os rótulos passam por t() literal, um por linha (a cerca do i18n reprova
// t() sobre variável).
function tiposDeRecurso(t: (s: string) => string): Array<[string, string]> {
  return [
    ["", t("Todos")],
    ["crm_lead", t("Lead")],
    ["contact", t("Contato")],
    ["ai_agent", t("Agente")],
    ["channel_session", t("Conexão")],
  ];
}

type Registro = NonNullable<ReturnType<typeof useAuditQuery>["data"]>["pages"][number]["data"][number];

export function AuditClient() {
  const tagDoIdioma = useTagDeIdioma();
  const t = useT();
  const [actionInput, setActionInput] = useState("");
  const [resourceType, setResourceType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [detalhe, setDetalhe] = useState<Registro | null>(null);

  const filters = useMemo<AuditFilters>(
    () => ({
      action: actionInput || undefined,
      resource_type: resourceType || undefined,
      from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
      to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined,
    }),
    [actionInput, resourceType, from, to],
  );

  const chave = JSON.stringify(filters);
  const chaveAtual = useRef(chave);
  useEffect(() => {
    chaveAtual.current = chave;
  }, [chave]);
  const [chaveDaPagina, setChaveDaPagina] = useState(chave);
  const [pagina, setPagina] = useState(1);
  if (chaveDaPagina !== chave) {
    setChaveDaPagina(chave);
    setPagina(1);
  }
  const q = useAuditQuery(filters);
  // O protótipo mostra o NOME de quem agiu; o id curto fica só para quem já saiu da equipe.
  const equipe = useTeamMembers();
  const nomeDoAtor = new Map(
    (equipe.data?.data ?? []).map((m) => [m.user_id, m.full_name || m.email || m.user_id.slice(0, 8)] as const),
  );
  const paginasCarregadas = q.data?.pages.length ?? 0;
  const rows = q.data?.pages[pagina - 1]?.data ?? [];
  const temProxima = pagina < paginasCarregadas || Boolean(q.hasNextPage);
  async function proximaPagina() {
    if (pagina < paginasCarregadas) {
      setPagina(pagina + 1);
      return;
    }
    const chaveAntes = chave;
    const resultado = await q.fetchNextPage();
    if (chaveAtual.current === chaveAntes && (resultado.data?.pages.length ?? 0) > pagina) {
      setPagina(pagina + 1);
    }
  }

  function handleExport() {
    const qs = new URLSearchParams();
    if (filters.action) qs.set("action", filters.action);
    if (filters.resource_type) qs.set("resource_type", filters.resource_type);
    if (filters.from) qs.set("from", filters.from);
    if (filters.to) qs.set("to", filters.to);
    window.location.href = `/api/v1/audit/export?${qs.toString()}`;
  }

  // Desenho do protótipo (`#/auditoria`): "Exportar CSV" no cabeçalho, a barra
  // De, Até, Ação contém e Tipo de recurso, a tabela com "Detalhes" por linha
  // (o JSON do registro numa janela) e o "Carregar mais" embaixo.
  return (
    <div className="flex flex-col gap-6">
      <CabecalhoDaPagina
        titulo={t("Auditoria")}
        sub={t("Tudo que mudou, por quem e quando")}
        acoes={
          <Button variant="secondary" onClick={handleExport}>
            <DownloadSimple aria-hidden />
            {t("Exportar CSV")}
          </Button>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-text">
          {t("De")}
          <input id="auditoria-filtro-de" type="date" className="h-10 rounded-sm border border-border-control bg-surface px-3 text-sm font-normal text-text" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-text">
          {t("Até")}
          <input id="auditoria-filtro-ate" type="date" className="h-10 rounded-sm border border-border-control bg-surface px-3 text-sm font-normal text-text" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-text">
          {t("Ação contém")}
          <input
            id="auditoria-filtro-acao"
            className="h-10 rounded-sm border border-border-control bg-surface px-3 text-sm font-normal text-text w-[204px]"
            value={actionInput}
            onChange={(e) => setActionInput(e.target.value)}
            placeholder="lead.moved"
          />
        </label>
        <select
          id="auditoria-filtro-tipo-de-recurso"
          aria-label={t("Tipo de recurso")}
          className="h-9 rounded-sm border border-border-control bg-surface px-3 text-sm font-normal text-text"
          value={resourceType}
          onChange={(e) => setResourceType(e.target.value)}
        >
          {tiposDeRecurso(t).map(([valor, rotulo]) => (
            <option key={valor} value={valor}>
              {rotulo}
            </option>
          ))}
        </select>
      </div>

      <Card className="overflow-hidden">
        <Table className={TABELA_LISTA_NO_CELULAR}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("Quando")}</TableHead>
              <TableHead>{t("Ator")}</TableHead>
              <TableHead>{t("Ação")}</TableHead>
              <TableHead>{t("Recurso")}</TableHead>
              <TableHead>{t("ID da requisição")}</TableHead>
              <TableHead><span className="sr-only">{t("Detalhes")}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {q.isLoading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 6 }).map((__, j) => (
                    <TableCell key={j}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-sm text-muted-foreground">
                  {t("Nenhum log no período.")}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap">
                    {fmtDate(r.created_at, tagDoIdioma)}
                  </TableCell>
                  <TableCell>
                    {r.acting_as_platform_admin
                      ? "platform_admin"
                      : r.actor_user_id
                        ? (nomeDoAtor.get(r.actor_user_id) ?? r.actor_user_id.slice(0, 8))
                        : r.actor_api_token_id
                          ? `token:${r.actor_api_token_id.slice(0, 8)}`
                          : "system"}
                  </TableCell>
                  <TableCell>{r.action}</TableCell>
                  <TableCell>
                    {r.resource_type ?? "—"}
                    {r.resource_id ? ` ${r.resource_id.slice(0, 8)}` : ""}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {r.request_id ? `${r.request_id.slice(0, 8)}…` : "—"}
                  </TableCell>
                  <TableCell>
                    <Button size="sm" variant="secondary" onClick={() => setDetalhe(r)} title={truncJson(r.metadata)}>
                      {t("Detalhes")}
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={detalhe !== null} onOpenChange={(aberto) => !aberto && setDetalhe(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Registro de auditoria")}</DialogTitle>
          </DialogHeader>
          <pre className="max-h-[60vh] overflow-auto rounded-md bg-surface-elevated p-3 font-mono text-xs">
            {detalhe ? JSON.stringify({ action: detalhe.action, ...(detalhe.metadata as object | null ?? {}) }, null, 2) : ""}
          </pre>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDetalhe(null)}>{t("Fechar")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {paginasCarregadas > 0 && (
        <PaginacaoPorCursor
          pagina={pagina}
          temProxima={temProxima}
          carregando={q.isFetchingNextPage}
          onPagina={setPagina}
          onProxima={() => void proximaPagina()}
        />
      )}
    </div>
  );
}
