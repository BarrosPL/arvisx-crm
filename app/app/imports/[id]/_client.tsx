"use client";
/**
 * Detalhe de um lote de importação — protótipo `#/importacoes/i1`.
 *
 * Voltar, "Importação de <data>" com o arquivo embaixo; três contadores
 * (Certas · Conflitos · Falhas); "Só conflitos"; a tabela Linha · Empresa ·
 * Status · Erro · De quem é; "Baixar linhas com erro (.csv)".
 */
import { CabecalhoDaTela, VoltarPara } from "@/components/operacao/kit";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useT } from "@/hooks/i18n/useT";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { neutralizarFormula } from "@/lib/csv/neutralizar-formula";
import { DownloadSimple } from "@/lib/ui/icons";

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
  const [batch, setBatch] = useState<Record<string, unknown> | null>(null);
  const [rows, setRows] = useState<Linha[]>([]);
  const [onlyConflicts, setOnlyConflicts] = useState(false);

  const load = useCallback(async () => {
    const qs = onlyConflicts ? "?status=conflict" : "";
    const res = await fetch(`/api/v1/imports/${id}${qs}`);
    const json = await res.json();
    if (res.ok) {
      setBatch(json.data.batch);
      setRows(json.data.rows ?? []);
    }
  }, [id, onlyConflicts]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!batch) return <div className="text-muted-foreground">{t("Carregando…")}</div>;

  const criadoEm = new Date(String(batch.created_at)).toLocaleDateString(tagDoIdioma, {
    day: "2-digit",
    month: "2-digit",
  });
  const comErro = Number(batch.conflict_rows ?? 0) + Number(batch.failed_rows ?? 0);
  const totalDaVista = onlyConflicts ? Number(batch.conflict_rows ?? 0) : Number(batch.total_rows ?? 0);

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
      </div>

      <label className="flex items-center gap-2.5 text-sm">
        <input
          type="checkbox"
          className="size-4"
          checked={onlyConflicts}
          onChange={(e) => setOnlyConflicts(e.target.checked)}
        />
        {t("Só conflitos")}
      </label>

      <Card className="overflow-hidden">
        <Table className={TABELA_LISTA_NO_CELULAR}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("Linha")}</TableHead>
              <TableHead>{t("Empresa")}</TableHead>
              <TableHead>{t("Status")}</TableHead>
              <TableHead>{t("Erro")}</TableHead>
              <TableHead>{t("De quem é")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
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
      {rows.length < totalDaVista ? (
        <p className="text-[13px] text-text-muted">
          {t("Mostrando")} {rows.length} {t("de")} {totalDaVista}.
        </p>
      ) : null}
    </div>
  );
}
