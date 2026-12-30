"use client";
/**
 * O balcão.
 *
 * Lista em tabela, com os chips de situação, e a comanda aberta numa gaveta
 * sobre ela (protótipo `#/comandas`, 22/12/2026). Não são duas páginas porque
 * quem está no balcão precisa lançar um item e ver o total mudar sem perder de
 * vista a fila do dia.
 *
 * ⚠️ O TOTAL DE UMA COMANDA ABERTA VEM DA API, e não de uma soma local paralela.
 * `sales.total_cents` só é gravado na finalização, e a rota devolve o derivado —
 * recalcular aqui criaria um segundo número para a mesma pergunta, e o da tela
 * seria o que a pessoa acredita.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { Chip } from "@/components/ui/chip";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus } from "@/lib/ui/icons";
import { Paginacao } from "@/components/ui/paginacao";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { formatCents, parseReaisToCents } from "@/lib/money";

import { AtendimentosSemComanda, type Pendente } from "./_pendentes";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
import { AcaoPrincipalNoCelular } from "@/components/area/AcaoPrincipalNoCelular";
type Item = {
  id: string;
  description: string;
  quantity: number;
  unit_price_cents: number;
  discount_cents: number;
  total_cents: number;
  commission_percent: number;
  attendant_user_id: string | null;
  event_type_id: string | null;
};

type Comanda = {
  id: string;
  number: number;
  status: "open" | "finalized" | "cancelled";
  contact_id: string | null;
  /** O nome do cliente, só na lista (GET /comandas). */
  contact_name?: string | null;
  discount_cents: number;
  total_cents: number;
  currency: string;
  notes: string | null;
  finalized_at: string | null;
  reversed_at: string | null;
  sale_items?: Item[];
};

type Forma = { id: string; name: string; account_id: string | null };
type Tipo = { id: string; name: string; default_price_cents: number | null };

const SITUACOES: Comanda["status"][] = ["open", "finalized", "cancelled"];
const ROTULO_DA_SITUACAO: Record<Comanda["status"], string> = {
  open: "Abertas",
  finalized: "Finalizadas",
  cancelled: "Canceladas",
};
const VARIANTE_DO_STATUS: Record<Comanda["status"], "info" | "success" | "neutral"> = {
  open: "info",
  finalized: "success",
  cancelled: "neutral",
};

const ROTULO_DO_STATUS: Record<Comanda["status"], string> = {
  open: "Aberta",
  finalized: "Finalizada",
  cancelled: "Cancelada",
};

export function Comandas({
  podeLancar,
  podeEstornar,
  moedaDaOrg,
}: {
  podeLancar: boolean;
  podeEstornar: boolean;
  /** A moeda da organização (#1531) — repassada aos pendentes, que não têm outra. */
  moedaDaOrg: string;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [abertaId, setAbertaId] = useState<string | null>(null);
  const [situacao, setSituacao] = useState<Comanda["status"]>("open");

  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(20);
  // A chave começa por "comandas": o `recarregar` das mutações já a alcança.
  const lista = useQuery({
    queryKey: ["comandas", "lista", pagina, tamanho],
    queryFn: async () =>
      await apiClient.get<{ data: Comanda[]; meta?: { total: number; total_pages: number } }>(
        `/api/v1/financeiro/comandas?page=${pagina}&per_page=${tamanho}`,
      ),
    placeholderData: (anterior) => anterior,
  });
  const comandasDaPagina = lista.data?.data;
  const metaDaLista = lista.data?.meta;
  // Apagou/finalizou a última da página final: a página some, volta à última que existe.
  if (metaDaLista && pagina > metaDaLista.total_pages) setPagina(metaDaLista.total_pages);

  const detalhe = useQuery({
    queryKey: ["comandas", abertaId],
    enabled: Boolean(abertaId),
    queryFn: async () =>
      (await apiClient.get<{ data: Comanda }>(`/api/v1/financeiro/comandas/${abertaId}`)).data,
  });

  const formas = useQuery({
    queryKey: ["financeiro", "catalogo", "formas_de_pagamento"],
    queryFn: async () =>
      (await apiClient.get<{ data: Forma[] }>("/api/v1/financeiro/catalogo/formas_de_pagamento"))
        .data,
  });

  const tipos = useQuery({
    queryKey: ["agenda", "tipos"],
    queryFn: async () => (await apiClient.get<{ data: Tipo[] }>("/api/v1/agenda/tipos")).data,
  });

  const recarregar = () => {
    // The prefix includes the pending list. Invalidating it again restarts its request.
    void qc.invalidateQueries({ queryKey: ["comandas"] });
    // A finalização dá o ponto de fidelidade. Sem invalidar, o saldo ao lado do
    // número da comanda continuaria mostrando o de antes da venda.
    void qc.invalidateQueries({ queryKey: ["fidelidade"] });
  };

  const abrir = useMutation({
    mutationFn: () => apiClient.post<{ data: Comanda }>("/api/v1/financeiro/comandas", {}),
    onSuccess: (r) => {
      setAbertaId(r.data.id);
      recarregar();
    },
    onError: showApiError,
  });

  const incluirItem = useMutation({
    mutationFn: (corpo: Record<string, unknown>) =>
      apiClient.post(`/api/v1/financeiro/comandas/${abertaId}/itens`, corpo),
    onSuccess: recarregar,
    onError: showApiError,
  });

  const removerItem = useMutation({
    mutationFn: (itemId: string) =>
      apiClient.delete(`/api/v1/financeiro/comandas/${abertaId}/itens/${itemId}`),
    onSuccess: recarregar,
    onError: showApiError,
  });

  const alterar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) =>
      apiClient.patch(`/api/v1/financeiro/comandas/${abertaId}`, corpo),
    onSuccess: recarregar,
    onError: showApiError,
  });

  const finalizar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) =>
      apiClient.post(`/api/v1/financeiro/comandas/${abertaId}/finalizar`, corpo),
    onSuccess: recarregar,
    onError: showApiError,
  });

  const estornar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) =>
      apiClient.post(`/api/v1/financeiro/comandas/${abertaId}/estornar`, corpo),
    onSuccess: recarregar,
    onError: showApiError,
  });

  const pendentes = useQuery({
    queryKey: ["comandas", "pendentes"],
    enabled: podeLancar,
    queryFn: async () =>
      (await apiClient.get<{ data: Pendente[] }>("/api/v1/financeiro/comandas/pendentes")).data,
  });

  const faturarLote = useMutation({
    mutationFn: (corpo: { appointment_ids: string[]; payment_method_id: string }) =>
      apiClient.post("/api/v1/financeiro/comandas/faturar-lote", corpo),
    onSuccess: recarregar,
    onError: showApiError,
  });

  const comanda = detalhe.data ?? null;
  const moeda = comanda?.currency ?? "BRL";

  // O saldo de pontos do cliente, ao lado da comanda dele. Sem isto, quem está
  // no balcão teria de abrir a ficha em outra tela para saber se o prêmio já
  // pode ser dado — e, na prática, não perguntaria.
  const fidelidade = useQuery({
    queryKey: ["fidelidade", comanda?.contact_id],
    enabled: Boolean(comanda?.contact_id),
    queryFn: async () =>
      (
        await apiClient.get<{ data: { saldo: number } }>(
          `/api/v1/financeiro/fidelidade?contact_id=${comanda?.contact_id}`,
        )
      ).data,
  });

  // A lista vem paginada do servidor: os chips contam o que está
  // na página carregada.
  const todas = comandasDaPagina ?? [];
  const visiveis = todas.filter((c) => c.status === situacao);

  // `#/comandas` do protótipo: cabeçalho com "Nova comanda", os chips de
  // situação com a contagem, a tabela e o cartão "Atendimentos sem comanda".
  // A comanda abre na gaveta (`kind: 'drawer'`) sobre a lista.
  return (
    <div className="flex flex-col gap-6">
      <CabecalhoDaPagina
        titulo={t("Comandas")}
        sub={t("O que foi feito, por quem, e quanto o cliente paga.")}
        acoes={
          podeLancar ? (
            <AcaoPrincipalNoCelular testId="rodape-das-comandas">
              <Button onClick={() => abrir.mutate()} disabled={abrir.isPending}>
                <Plus size={16} aria-hidden />
                {t("Nova comanda")}
              </Button>
            </AcaoPrincipalNoCelular>
          ) : null
        }
      />

      <div role="group" aria-label={t("Situação")} className="flex flex-wrap gap-2">
        {SITUACOES.map((s) => (
          <Chip
            key={s}
            ligado={situacao === s}
            contagem={todas.filter((c) => c.status === s).length}
            onClick={() => setSituacao(s)}
          >
            {t(ROTULO_DA_SITUACAO[s])}
          </Chip>
        ))}
      </div>

      {visiveis.length === 0 ? (
        <p className="rounded-md border border-border bg-surface p-5 text-sm text-text-muted" data-testid="lista-de-comandas">
          {t("Nenhuma comanda ainda.")}
        </p>
      ) : (
        <div className="overflow-hidden rounded-md border border-border bg-surface">
          <Table className={TABELA_LISTA_NO_CELULAR} data-testid="lista-de-comandas">
            <TableHeader>
              <TableRow>
                <TableHead>{t("Comanda")}</TableHead>
                <TableHead>{t("Cliente")}</TableHead>
                <TableHead className="text-right">{t("Total")}</TableHead>
                <TableHead>{t("Situação")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {visiveis.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="tabular-nums">#{String(c.number).padStart(4, "0")}</TableCell>
                  <TableCell>{c.contact_name ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCents(c.total_cents, c.currency)}</TableCell>
                  <TableCell>
                    <Badge variant={VARIANTE_DO_STATUS[c.status]}>{t(ROTULO_DO_STATUS[c.status])}</Badge>
                    {c.reversed_at ? <span className="ml-1.5 text-[13px] text-text-muted">· {t("estornada")}</span> : null}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setAbertaId(c.id)}
                      data-testid={`comanda-${c.number}`}
                    >
                      {t("Abrir")}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {metaDaLista && metaDaLista.total > 0 ? (
        <Paginacao
          pagina={pagina}
          totalDePaginas={metaDaLista.total_pages}
          total={metaDaLista.total}
          tamanho={tamanho}
          onPagina={setPagina}
          onTamanho={(n) => {
            setTamanho(n);
            setPagina(1);
          }}
          carregando={lista.isFetching}
        />
      ) : null}

      {podeLancar && pendentes.isError ? (
        <section className="space-y-2 rounded-md border border-border p-3">
          <h2 className="text-sm font-semibold">{t("Atendimentos sem comanda")}</h2>
          <p role="alert" className="text-sm">{t("Não consegui carregar os dados agora.")}</p>
          <Button variant="outline" onClick={() => void pendentes.refetch()} disabled={pendentes.isFetching}>
            {t("Tentar novamente")}
          </Button>
        </section>
      ) : (
        <AtendimentosSemComanda
          pendentes={pendentes.data ?? []}
          formas={formas.data ?? []}
          moeda={moedaDaOrg}
          podeLancar={podeLancar}
          pendenteDeEnvio={faturarLote.isPending || pendentes.isFetching}
          onFaturar={(corpo) => faturarLote.mutate(corpo)}
        />
      )}

      <Sheet open={Boolean(abertaId)} onOpenChange={(aberto) => (aberto ? null : setAbertaId(null))}>
        <SheetContent className="overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>
              {t("Comanda")} {comanda ? `#${String(comanda.number).padStart(4, "0")}` : ""}
            </SheetTitle>
            <SheetDescription className="sr-only">{t("Itens, total e fechamento da comanda.")}</SheetDescription>
          </SheetHeader>
        {detalhe.isError ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm">{t("Não consegui carregar os dados agora.")}</p>
            <Button variant="outline" onClick={() => void detalhe.refetch()} disabled={detalhe.isFetching}>
              {t("Tentar novamente")}
            </Button>
          </div>
        ) : !comanda ? (
          <p className="text-sm text-text-muted">{t("Carregando...")}</p>
        ) : (
          <div key={comanda.id} className="flex flex-col gap-4">
            <p className="text-sm text-text-muted">
                {comanda.contact_id && fidelidade.data ? (
                  <span className="mr-2" data-testid="saldo-de-fidelidade">
                    {fidelidade.data.saldo} {t("ponto(s)")}
                  </span>
                ) : null}
                {t(ROTULO_DO_STATUS[comanda.status])}
                {comanda.reversed_at ? ` · ${t("estornada")}` : ""}
            </p>

            <table className={`w-full text-sm ${TABELA_LISTA_NO_CELULAR}`}>
              <tbody>
                {(comanda.sale_items ?? []).map((i) => (
                  <tr key={i.id} className="border-b border-border/60">
                    <td className="py-1">
                      {i.description}
                      {i.quantity > 1 ? ` ×${i.quantity}` : ""}
                      {i.commission_percent > 0 ? (
                        <span className="ml-2 text-xs text-text-muted">
                          {t("comissão")} {i.commission_percent}%
                        </span>
                      ) : null}
                    </td>
                    <td className="py-1 text-right tabular-nums">
                      {formatCents(i.total_cents, moeda)}
                    </td>
                    <td className="w-8 text-right">
                      {comanda.status === "open" && podeLancar ? (
                        <button
                          type="button"
                          aria-label={t("Remover item")}
                          onClick={() => removerItem.mutate(i.id)}
                          className="text-text-muted hover:text-text"
                        >
                          ×
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="pt-2 font-medium">{t("Total")}</td>
                  <td className="pt-2 text-right font-medium tabular-nums" data-testid="total-da-comanda">
                    {formatCents(comanda.total_cents, moeda)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>

            {comanda.status === "open" && podeLancar ? (
              <FormularioDeItem
                tipos={tipos.data ?? []}
                // A régua do preço digitado é a da COMANDA aberta, que é a mesma
                // com que a tela escreve o total ao lado (#3367). Comanda nova
                // nasce na moeda da organização (#2160), então as duas coincidem;
                // uma comanda de antes da troca de moeda continua lida na dela.
                moeda={moeda}
                onIncluir={(corpo, onSuccess) => incluirItem.mutate(corpo, { onSuccess })}
                pendente={incluirItem.isPending}
              />
            ) : null}

            {comanda.status === "open" && podeLancar ? (
              <Fechamento
                formas={formas.data ?? []}
                onFinalizar={(corpo) => finalizar.mutate(corpo)}
                onCancelar={() => alterar.mutate({ cancel: true })}
                pendente={finalizar.isPending}
                temContato={Boolean(comanda.contact_id)}
              />
            ) : null}

            {comanda.status === "finalized" && !comanda.reversed_at && podeEstornar ? (
              <Estorno
                onEstornar={(reason, onSuccess) => estornar.mutate({ reason }, { onSuccess })}
                pendente={estornar.isPending}
              />
            ) : null}
          </div>
        )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

const ITEM_VAZIO = { descricao: "", preco: "", precoManual: false, tipoId: "" };

function FormularioDeItem({
  tipos,
  moeda,
  onIncluir,
  pendente,
}: {
  tipos: Tipo[];
  /** A moeda em que o preço é digitado (#3367) — a da comanda aberta. */
  moeda: string;
  onIncluir: (corpo: Record<string, unknown>, onSuccess: () => void) => void;
  pendente: boolean;
}) {
  const t = useT();
  const [rascunho, setRascunho] = useState(ITEM_VAZIO);
  const { descricao, preco, tipoId } = rascunho;

  // O preço é digitado na moeda da comanda e convertido AQUI. `parseReaisToCents`
  // lê o separador pela régua dessa moeda (#3367) e devolve null no que não é
  // dinheiro, e o botão fica desabilitado — em vez de mandar `NaN` para uma rota
  // que lança venda.
  const cents = parseReaisToCents(preco, moeda);
  const podeIncluir = descricao.trim().length > 0 && cents !== null && !pendente;

  return (
    <form
      className="flex flex-wrap items-end gap-2 border-t border-border pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!podeIncluir) return;
        onIncluir({
          description: descricao.trim(),
          unit_price_cents: cents,
          event_type_id: tipoId || null,
          quantity: 1,
        }, () => {
          // Clear the submitted draft only after confirmation. Keep edits made in flight.
          setRascunho((atual) => atual === rascunho ? ITEM_VAZIO : atual);
        });
      }}
    >
      <label className="flex flex-col gap-1 text-xs text-text-muted">
        {t("Serviço")}
        <select
          value={tipoId}
          data-testid="item-servico"
          onChange={(e) => {
            const escolhidoId = e.target.value;
            const escolhido = tipos.find((x) => x.id === escolhidoId);
            const padrao = escolhido?.default_price_cents;
            const sugerido = padrao == null ? "" : (padrao / 100).toFixed(2);
            // The service supplies an editable description and price suggestion.
            // A manually entered price survives service changes.
            setRascunho((atual) => ({
              ...atual,
              tipoId: escolhidoId,
              descricao: escolhido?.name || atual.descricao,
              preco: atual.precoManual ? atual.preco : sugerido,
            }));
          }}
          className="rounded-md border border-border bg-surface-elevated p-2 text-sm text-text"
        >
          <option value="">{t("Avulso")}</option>
          {tipos.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs text-text-muted">
        {t("Descrição")}
        <input
          value={descricao}
          data-testid="item-descricao"
          onChange={(e) => {
            const texto = e.target.value;
            setRascunho((atual) => ({ ...atual, descricao: texto }));
          }}
          className="rounded-md border border-border bg-surface-elevated p-2 text-sm text-text"
        />
      </label>

      <label className="flex flex-col gap-1 text-xs text-text-muted">
        {t("Valor")}
        <input
          value={preco}
          inputMode="decimal"
          placeholder="0,00"
          data-testid="item-valor"
          onChange={(e) => {
            const valor = e.target.value;
            setRascunho((atual) => ({ ...atual, preco: valor, precoManual: valor.trim() !== "" }));
          }}
          className="w-28 rounded-md border border-border bg-surface-elevated p-2 text-sm text-text"
        />
      </label>

      <Button type="submit" disabled={!podeIncluir} data-testid="incluir-item">
        {t("Incluir")}
      </Button>
    </form>
  );
}

function Fechamento({
  formas,
  onFinalizar,
  onCancelar,
  pendente,
  temContato,
}: {
  formas: Forma[];
  onFinalizar: (corpo: Record<string, unknown>) => void;
  onCancelar: () => void;
  pendente: boolean;
  temContato: boolean;
}) {
  const t = useT();
  const [formaId, setFormaId] = useState("");
  const [pontos, setPontos] = useState("");
  const escolhida = formas.find((f) => f.id === formaId);

  // O ponto de fidelidade só existe se a comanda tem cliente: `loyalty_ledger`
  // exige `contact_id`, e oferecer o campo numa comanda avulsa seria um controle
  // que aceita número e não guarda nada.
  const pontosNumero = Number(pontos);
  const pontosValidos = pontos === "" || (Number.isInteger(pontosNumero) && pontosNumero >= 0);

  return (
    <div className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
      <label className="flex flex-col gap-1 text-xs text-text-muted">
        {t("Forma de pagamento")}
        <select
          value={formaId}
          data-testid="forma-de-pagamento"
          onChange={(e) => setFormaId(e.target.value)}
          className="rounded-md border border-border bg-surface-elevated p-2 text-sm text-text"
        >
          <option value="">{t("Escolha")}</option>
          {formas.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </label>

      {temContato ? (
        <label className="flex flex-col gap-1 text-xs text-text-muted">
          {t("Pontos de fidelidade")}
          <input
            value={pontos}
            inputMode="numeric"
            placeholder="0"
            data-testid="pontos-de-fidelidade"
            onChange={(e) => setPontos(e.target.value)}
            className="w-24 rounded-md border border-border bg-surface-elevated p-2 text-sm text-text"
          />
        </label>
      ) : null}

      <Button
        onClick={() =>
          onFinalizar({
            payment_method_id: formaId,
            loyalty_points: temContato && pontos !== "" ? pontosNumero : 0,
          })
        }
        disabled={!formaId || pendente || !pontosValidos}
        data-testid="finalizar-comanda"
      >
        {t("Finalizar")}
      </Button>

      <Button variant="ghost" onClick={onCancelar} data-testid="cancelar-comanda">
        {t("Cancelar comanda")}
      </Button>

      {/*
        O aviso ANTES do erro. Uma forma sem conta faz a finalização recusar com
        `forma_sem_conta`, e a pessoa no balcão descobriria isso com a cliente na
        frente. Aqui ela vê antes de tentar, e o texto diz onde resolver.
      */}
      {escolhida && !escolhida.account_id ? (
        <p className="w-full text-xs text-destructive" data-testid="aviso-forma-sem-conta">
          {t(
            "Esta forma de pagamento ainda não tem conta de destino. Defina em Configurações › Financeiro.",
          )}
        </p>
      ) : null}
    </div>
  );
}

function Estorno({
  onEstornar,
  pendente,
}: {
  onEstornar: (motivo: string, onSuccess: () => void) => void;
  pendente: boolean;
}) {
  const t = useT();
  const [motivo, setMotivo] = useState("");

  return (
    <form
      className="flex flex-wrap items-end gap-2 border-t border-border pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (pendente || motivo.trim().length < 3) return;
        onEstornar(motivo.trim(), () => {
          setMotivo((atual) => atual === motivo ? "" : atual);
        });
      }}
    >
      <label className="flex flex-1 flex-col gap-1 text-xs text-text-muted">
        {/*
          O motivo é obrigatório na rota, e o rótulo diz por quê: um estorno sem
          motivo é um buraco no caixa que ninguém explica três meses depois.
        */}
        {t("Motivo do estorno")}
        <input
          value={motivo}
          data-testid="motivo-do-estorno"
          onChange={(e) => setMotivo(e.target.value)}
          className="rounded-md border border-border bg-surface-elevated p-2 text-sm text-text"
        />
      </label>
      <Button
        type="submit"
        variant="destructive"
        disabled={motivo.trim().length < 3 || pendente}
        data-testid="estornar-comanda"
      >
        {t("Estornar")}
      </Button>
    </form>
  );
}
