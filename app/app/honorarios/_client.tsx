"use client";
/**
 * Contratos de honorários — o modelo de cobrança do caso.
 *
 * Módulo opcional (ADR-0002): antes de instalado, toda leitura devolve 409
 * `module_not_installed`. A tela não trata isso como erro genérico — mostra o
 * mesmo texto que a rota manda (quem resolve é o administrador da instalação,
 * em Configurações da instalação › Módulos, não quem está nesta tela).
 *
 * Desenho do protótipo `#/honorarios`: "Criar contrato" no topo abre um modal;
 * os contratos em tabela (Contrato · Modelo · Fixo · Êxito · Parcelas); embaixo,
 * o cartão "Parcelas — <contrato>" do contrato escolhido e "Só gerentes editam.".
 */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";

import { CabecalhoDaTela } from "@/components/operacao/kit";
import { Paginacao } from "@/components/ui/paginacao";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { useMoedaDaOrgAtiva } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import { MOEDA_PADRAO, parseReaisToCents } from "@/lib/money";
import { Plus, PuzzlePiece } from "@/lib/ui/icons";

import { CLASSE_DO_CONTROLE as CLASSE, valorSemCentavosZerados } from "./_controle";
import { Parcelas } from "./_parcelas";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
import { AcaoPrincipalNoCelular } from "@/components/area/AcaoPrincipalNoCelular";
type Modelo = "fixo" | "exito" | "misto";

export type Contrato = {
  id: string;
  lead_id: string | null;
  modelo: Modelo;
  valor_fixo_cents: number | null;
  percentual_exito: number | null;
  repasse_advogado_pct: number | null;
  created_at: string;
  /** Título do negócio ligado; `null` quando o contrato não tem negócio. */
  nome: string | null;
  parcelas_total: number | null;
  parcelas_pagas: number | null;
};

function rotuloDoModelo(modelo: Modelo, t: (s: string) => string): string {
  if (modelo === "fixo") return t("Fixo");
  if (modelo === "exito") return t("Êxito");
  return t("Fixo + êxito");
}

export function nomeDoContrato(c: Contrato, t: (s: string) => string): string {
  return c.nome ?? t("Contrato sem negócio");
}

export function Honorarios({
  podeGerenciar,
  titulo,
  subtitulo,
}: {
  podeGerenciar: boolean;
  titulo: string;
  subtitulo: string;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);

  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(20);
  // A chave começa por ["honorarios", "contratos"]: a invalidação do criar a alcança.
  const contratos = useQuery({
    queryKey: ["honorarios", "contratos", pagina, tamanho],
    queryFn: async () =>
      await apiClient.get<{ data: Contrato[]; meta?: { total: number; total_pages: number } }>(
        `/api/v1/honorarios/contratos?page=${pagina}&per_page=${tamanho}`,
      ),
    retry: false,
    placeholderData: (anterior) => anterior,
  });
  const lista = contratos.data?.data ?? [];
  const meta = contratos.data?.meta;
  if (meta && pagina > meta.total_pages) setPagina(meta.total_pages);

  // O protótipo abre já com as parcelas de um contrato: o primeiro da lista.
  useEffect(() => {
    if (!selecionado && lista[0]) setSelecionado(lista[0].id);
  }, [lista, selecionado]);

  const criar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) =>
      apiClient.post<{ data: Contrato }>("/api/v1/honorarios/contratos", corpo),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ["honorarios", "contratos"] });
      setSelecionado(res.data.id);
      setCriando(false);
    },
    onError: showApiError,
  });

  const naoInstalado =
    contratos.error instanceof ApiError && contratos.error.code === "module_not_installed";

  const cabecalho = (
    <CabecalhoDaTela
      titulo={titulo}
      subtitulo={subtitulo}
      acoes={
        podeGerenciar && !naoInstalado ? (
          <AcaoPrincipalNoCelular testId="rodape-dos-honorarios">
            <Button onClick={() => setCriando(true)} data-testid="abrir-criar-contrato">
              <Plus aria-hidden />
              {t("Criar contrato")}
            </Button>
          </AcaoPrincipalNoCelular>
        ) : null
      }
    />
  );

  if (naoInstalado) {
    return (
      <div className="flex flex-col gap-6">
        {cabecalho}
        <p className="rounded-md border border-border p-3 text-sm text-text-muted" role="status">
          {(contratos.error as ApiError).message}
        </p>
      </div>
    );
  }

  const escolhido = lista.find((c) => c.id === selecionado) ?? null;

  return (
    <div className="flex flex-col gap-6">
      {cabecalho}
      {/* O aviso do protótipo `financeiro/` (Honorários é uma das telas do Financeiro). */}
      <p className="flex items-center gap-2 text-[13px] text-text-muted" data-testid="aviso-modulo-honorarios">
        <PuzzlePiece className="size-4 shrink-0" aria-hidden />
        {t("Módulo opcional: esta tela só aparece quando o módulo Honorários está instalado e ligado para a empresa.")}
      </p>

      {contratos.isError ? (
        <p className="text-sm text-destructive">{t("Não foi possível carregar os contratos.")}</p>
      ) : lista.length === 0 && !contratos.isLoading ? (
        <p className="text-sm text-text-muted">{t("Nenhum contrato ainda.")}</p>
      ) : (
        <Card className="overflow-hidden">
          <Table className={TABELA_LISTA_NO_CELULAR}>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Contrato")}</TableHead>
                <TableHead>{t("Modelo")}</TableHead>
                <TableHead className="text-right">{t("Fixo")}</TableHead>
                <TableHead>{t("Êxito")}</TableHead>
                <TableHead>{t("Parcelas")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lista.map((c) => (
                <TableRow
                  key={c.id}
                  className="cursor-pointer"
                  onClick={() => setSelecionado(c.id)}
                  aria-selected={selecionado === c.id}
                  data-testid={`contrato-${c.id}`}
                >
                  <TableCell>{nomeDoContrato(c, t)}</TableCell>
                  <TableCell>{rotuloDoModelo(c.modelo, t)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {c.valor_fixo_cents != null ? valorSemCentavosZerados(c.valor_fixo_cents, "BRL") : "—"}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {c.percentual_exito != null ? `${c.percentual_exito}%` : "—"}
                  </TableCell>
                  <TableCell>
                    {c.parcelas_total == null
                      ? "—"
                      : `${c.parcelas_pagas ?? 0} ${t("de")} ${c.parcelas_total} ${t("pagas")}`}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      {meta && meta.total > 0 ? (
        <Paginacao
          pagina={pagina}
          totalDePaginas={meta.total_pages}
          total={meta.total}
          tamanho={tamanho}
          onPagina={setPagina}
          onTamanho={(n) => {
            setTamanho(n);
            setPagina(1);
          }}
          carregando={contratos.isFetching}
        />
      ) : null}

      {escolhido ? (
        <Parcelas
          key={escolhido.id}
          contratoId={escolhido.id}
          nomeDoContrato={nomeDoContrato(escolhido, t)}
          podeGerenciar={podeGerenciar}
        />
      ) : null}

      <p className="text-[13px] text-text-subtle">{t("Só gerentes editam.")}</p>

      {criando ? (
        <ModalDeContrato
          criando={criar.isPending}
          onFechar={() => setCriando(false)}
          onCriar={(corpo) => criar.mutate(corpo)}
        />
      ) : null}
    </div>
  );
}

function ModalDeContrato({
  criando,
  onFechar,
  onCriar,
}: {
  criando: boolean;
  onFechar: () => void;
  onCriar: (corpo: Record<string, unknown>) => void;
}) {
  const t = useT();
  const [leadId, setLeadId] = useState("");
  const [modelo, setModelo] = useState<Modelo>("fixo");
  const [valorFixo, setValorFixo] = useState("");
  const [percentual, setPercentual] = useState("");
  const [repasse, setRepasse] = useState("");

  const precisaFixo = modelo === "fixo" || modelo === "misto";
  const precisaExito = modelo === "exito" || modelo === "misto";
  const moeda = useMoedaDaOrgAtiva() ?? MOEDA_PADRAO;
  const valorFixoCents = parseReaisToCents(valorFixo, moeda);
  const percentualExito = percentual ? Number(percentual.replace(",", ".")) : null;

  const pode =
    !criando &&
    (!precisaFixo || (valorFixoCents !== null && valorFixoCents > 0)) &&
    (!precisaExito || (percentualExito !== null && percentualExito > 0));

  return (
    <Dialog open onOpenChange={(aberto) => (aberto ? undefined : onFechar())}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{t("Criar contrato")}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pode) return;
            onCriar({
              lead_id: leadId.trim() || null,
              modelo,
              valor_fixo_cents: precisaFixo ? valorFixoCents : null,
              percentual_exito: precisaExito ? percentualExito : null,
              repasse_advogado_pct: repasse ? Number(repasse.replace(",", ".")) : null,
            });
          }}
        >
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            {t("Modelo")}
            <select
              value={modelo}
              data-testid="contrato-modelo"
              disabled={criando}
              onChange={(e) => setModelo(e.target.value as Modelo)}
              className={CLASSE}
            >
              <option value="fixo">{t("Fixo")}</option>
              <option value="exito">{t("Êxito")}</option>
              <option value="misto">{t("Fixo + êxito")}</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            {t("Valor fixo")}
            <span className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-normal text-text-subtle">
                R$
              </span>
              <Input
                value={valorFixo}
                inputMode="decimal"
                disabled={criando || !precisaFixo}
                data-testid="contrato-valor-fixo"
                onChange={(e) => setValorFixo(e.target.value)}
                className="pl-10 font-normal"
              />
            </span>
          </label>

          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            {t("% de êxito")}
            <span className="relative">
              <Input
                value={percentual}
                inputMode="decimal"
                disabled={criando || !precisaExito}
                data-testid="contrato-percentual-exito"
                onChange={(e) => setPercentual(e.target.value)}
                className="pr-8 font-normal"
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-normal text-text-subtle">
                %
              </span>
            </span>
          </label>

          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            {t("Repasse ao advogado (%)")}
            <span className="relative">
              <Input
                value={repasse}
                inputMode="decimal"
                data-testid="contrato-repasse"
                disabled={criando}
                onChange={(e) => setRepasse(e.target.value)}
                className="pr-8 font-normal"
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-normal text-text-subtle">
                %
              </span>
            </span>
          </label>

          <label className="flex flex-col gap-1.5 text-[13px] font-semibold sm:col-span-2">
            {t("ID do lead (opcional)")}
            <Input
              value={leadId}
              placeholder={t("cole o ID do lead")}
              data-testid="contrato-lead-id"
              disabled={criando}
              onChange={(e) => setLeadId(e.target.value)}
              className="font-mono font-normal"
            />
          </label>

          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onFechar}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" disabled={!pode} data-testid="criar-contrato">
              {t("Criar")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
