"use client";
/**
 * Detalhe de um lote de importação — protótipo `#/importacoes/i1`.
 *
 * Voltar, "Importação de <data>" com o arquivo embaixo; três contadores
 * (Certas · Conflitos · Falhas); "Só conflitos"; a tabela Linha · Empresa ·
 * Status · Erro · De quem é; "Baixar linhas com erro (.csv)".
 */
import { CabecalhoDaTela, VoltarPara } from "@/components/operacao/kit";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Paginacao } from "@/components/ui/paginacao";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DesfazerImportacao } from "@/components/crm-b2b/DesfazerImportacao";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { neutralizarFormula } from "@/lib/csv/neutralizar-formula";
import { DownloadSimple } from "@/lib/ui/icons";
import { ROLE_RANK } from "@/lib/auth/types";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
type Linha = {
  id: string;
  row_number: number;
  status: string;
  error: string | null;
  normalized_data: { company_name?: string | null; person_name?: string | null } | null;
  dono_nome?: string | null;
};

const ETIQUETA: Record<string, { rotulo: string; tom: "success" | "warning" | "error" | "neutral" }> = {
  success: { rotulo: "Certa", tom: "success" },
  conflict: { rotulo: "Conflito", tom: "warning" },
  failed: { rotulo: "Falha", tom: "error" },
  pending: { rotulo: "Na fila", tom: "neutral" },
  processing: { rotulo: "Processando", tom: "neutral" },
};

function nomeDaLinha(r: Linha): string {
  return r.normalized_data?.company_name || r.normalized_data?.person_name || "—";
}

/** CSV (com BOM) das linhas em conflito ou com falha; célula neutralizada como todo export. */
export function csvDasLinhasComErro(linhas: Linha[], t: (s: string) => string): string {
  const aspas = (v: string) => `"${neutralizarFormula(v).replace(/"/g, '""')}"`;
  const cabecalho = [t("Linha"), t("Empresa"), t("Status"), t("Erro"), t("De quem é")];
  const corpo = linhas
    .filter((r) => r.status === "conflict" || r.status === "failed")
    .map((r) =>
      [String(r.row_number), nomeDaLinha(r), t(ETIQUETA[r.status]?.rotulo ?? r.status), r.error ?? "", r.dono_nome ?? ""]
        .map(aspas)
        .join(","),
    );
  return "﻿" + [cabecalho.map(aspas).join(","), ...corpo].join("\r\n");
}

function Contador({ titulo, valor }: { titulo: string; valor: number }) {
  return (
    <div className="w-[172px] rounded-lg border border-border bg-surface px-4 py-4">
      <div className="text-[13px] text-text-muted">{titulo}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{valor}</div>
    </div>
  );
}

export function ImportDetailClient({ id }: { id: string }) {
  const t = useT();
  const tagDoIdioma = useTagDeIdioma();
  const { user, activeOrg } = useAuth();
  const souAdmin =
    Boolean(user.is_platform_admin && !user.support) ||
    Boolean(activeOrg && ROLE_RANK[activeOrg.role] >= ROLE_RANK.admin);
  const [batch, setBatch] = useState<Record<string, unknown> | null>(null);
  const [rows, setRows] = useState<Linha[]>([]);
  const [onlyConflicts, setOnlyConflicts] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(20);
  const [total, setTotal] = useState(0);
  const [ordem, setOrdem] = useState<"row_number" | "status">("row_number");
  const [direcao, setDirecao] = useState<"asc" | "desc">("asc");
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [chaveConcluida, setChaveConcluida] = useState("");
  const chaveAtual = JSON.stringify([id, onlyConflicts, pagina, tamanho, ordem, direcao]);
  const atualizando = chaveConcluida !== chaveAtual;

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams({
      page: String(pagina),
      limit: String(tamanho),
      order_by: ordem,
      order_dir: direcao,
    });
    if (onlyConflicts) qs.set("status", "conflict");
    fetch(`/api/v1/imports/${id}?${qs.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("fetch failed");
        return res.json();
      })
      .then((json) => {
        if (controller.signal.aborted) return;
        const novoTotal = json.meta?.total ?? 0;
        const ultimaPagina = Math.max(1, Math.ceil(novoTotal / tamanho));
        setBatch(json.data.batch);
        setTotal(novoTotal);
        if (pagina > ultimaPagina) {
          setPagina(ultimaPagina);
          return;
        }
        setRows(json.data.rows ?? []);
        setChaveConcluida(chaveAtual);
        setErro(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setErro(true);
      });
    return () => controller.abort();
  }, [id, onlyConflicts, pagina, tamanho, ordem, direcao, chaveAtual, tentativa]);

  const ordenar = (campo: "row_number" | "status") => {
    setDirecao(ordem === campo && direcao === "asc" ? "desc" : "asc");
    setOrdem(campo);
    setPagina(1);
  };

  if (erro && !batch)
    return (
      <div role="alert" className="text-destructive">
        {t("Erro ao carregar importação.")}
        <Button variant="outline" onClick={() => setTentativa((n) => n + 1)}>
          {t("Tentar novamente")}
        </Button>
      </div>
    );
  if (!batch) return <div className="text-muted-foreground">{t("Carregando…")}</div>;

  const criadoEm = new Date(String(batch.created_at)).toLocaleDateString(tagDoIdioma, {
    day: "2-digit",
    month: "2-digit",
  });
  const comErro = Number(batch.conflict_rows ?? 0) + Number(batch.failed_rows ?? 0);

  function baixar() {
    const blob = new Blob([csvDasLinhasComErro(rows, t)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${String(batch?.filename ?? "importacao").replace(/\.[^.]+$/, "")}-linhas-com-erro.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-6">
      <VoltarPara href="/app/imports" rotulo={t("Importações")} />
      <CabecalhoDaTela titulo={`${t("Importação de")} ${criadoEm}`} subtitulo={batch.filename as string} />

      <div className="flex flex-wrap gap-4">
        <Contador titulo={t("Certas")} valor={Number(batch.successful_rows ?? 0)} />
        <Contador titulo={t("Conflitos")} valor={Number(batch.conflict_rows ?? 0)} />
        <Contador titulo={t("Falhas")} valor={Number(batch.failed_rows ?? 0)} />
        {batch.undone_at ? (
          <p className="self-center text-sm font-medium text-destructive">{t("Importação desfeita")}</p>
        ) : (
          souAdmin &&
          batch.status === "completed" && (
            <div className="self-center">
              <DesfazerImportacao batchId={id} onDesfeita={() => setTentativa((n) => n + 1)} />
            </div>
          )
        )}
      </div>

      <label className="flex items-center gap-2.5 text-sm">
        <input
          type="checkbox"
          className="size-4"
          checked={onlyConflicts}
          onChange={(e) => {
            setOnlyConflicts(e.target.checked);
            setPagina(1);
          }}
        />
        {t("Só conflitos")}
      </label>

      {erro && (
        <div role="alert" className="text-sm text-destructive">
          {t("Erro ao carregar importação.")}
          {pagina > 1 && (
            <Button variant="outline" onClick={() => setPagina((p) => p - 1)}>
              {t("Página anterior")}
            </Button>
          )}
          <Button variant="outline" onClick={() => setTentativa((n) => n + 1)}>
            {t("Tentar novamente")}
          </Button>
        </div>
      )}
      <Card className="overflow-hidden">
        <Table className={TABELA_LISTA_NO_CELULAR}>
          <TableHeader>
            <TableRow>
              <TableHead
                aria-sort={
                  ordem === "row_number" ? (direcao === "asc" ? "ascending" : "descending") : "none"
                }
              >
                <button type="button" onClick={() => ordenar("row_number")}>
                  {t("Linha")} {ordem === "row_number" ? (direcao === "asc" ? "↑" : "↓") : "↕"}
                </button>
              </TableHead>
              <TableHead>{t("Empresa")}</TableHead>
              <TableHead
                aria-sort={
                  ordem === "status" ? (direcao === "asc" ? "ascending" : "descending") : "none"
                }
              >
                <button type="button" onClick={() => ordenar("status")}>
                  {t("Status")} {ordem === "status" ? (direcao === "asc" ? "↑" : "↓") : "↕"}
                </button>
              </TableHead>
              <TableHead>{t("Erro")}</TableHead>
              <TableHead>{t("De quem é")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!atualizando &&
              rows.map((r) => {
              const etiqueta = ETIQUETA[r.status];
              return (
                <TableRow key={r.id}>
                  <TableCell className="tabular-nums">{r.row_number}</TableCell>
                  <TableCell>{nomeDaLinha(r)}</TableCell>
                  <TableCell>
                    {etiqueta ? (
                      <Badge variant={etiqueta.tom}>
                        {t(etiqueta.rotulo)}
                      </Badge>
                    ) : (
                      r.status
                    )}
                  </TableCell>
                  <TableCell>{r.error || "—"}</TableCell>
                  <TableCell>{r.dono_nome || "—"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      {comErro > 0 ? (
        <div>
          <Button variant="outline" size="sm" onClick={baixar} data-testid="baixar-linhas-com-erro">
            <DownloadSimple aria-hidden />
            {t("Baixar linhas com erro (.csv)")}
          </Button>
        </div>
      ) : null}
      <Paginacao
        pagina={pagina}
        totalDePaginas={Math.max(1, Math.ceil(total / tamanho))}
        total={total}
        tamanho={tamanho}
        carregando={atualizando}
        onPagina={setPagina}
        onTamanho={(n) => {
          setTamanho(n);
          setPagina(1);
        }}
      />
    </div>
  );
}
