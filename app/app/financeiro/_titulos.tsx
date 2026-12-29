"use client";
/**
 * A RECEBER e A PAGAR (fase 1 do Módulo Financeiro, protótipo `financeiro/`,
 * telas 2 e 3). A mesma tela com a direção fixa: a receber são as entradas
 * (`direction=in`), a pagar as saídas (`direction=out`).
 *
 * O que era a lista de lançamentos do Faturamento mudou de lugar para cá: nada
 * sumiu. Lançar (agora "Novo a receber"/"Novo a pagar"), dar baixa ("Receber"/
 * "Pagar"), editar o vencimento e cancelar o pendente manual continuam, pelas
 * mesmas rotas (`/api/v1/financeiro/lancamentos`).
 *
 * ⚠️ NENHUM TOTAL É SOMADO AQUI. Os números (em aberto, vencido, recebido/pago)
 * e as contagens das situações vêm de `/api/v1/financeiro/lancamentos/totais`,
 * por moeda, e moedas diferentes nunca se somam (a primeira é a da empresa; as
 * outras aparecem embaixo, "+ € …").
 *
 * ⚠️ "VENCIDOS" NÃO TEM PERÍODO: é todo pendente com vencimento antes de hoje,
 * no fuso da organização. Recortar pelo período esconderia justamente a conta
 * que venceu no mês passado e segue em aberto.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { CartaoDeNumero, EsqueletoDoPainel, SeletorSegmentado } from "@/components/painel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Paginacao } from "@/components/ui/paginacao";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { diaDeHojeLocal } from "@/lib/ai/pacing-knobs";
import { apiClient } from "@/lib/api/client";
import { rotuloDoContato, type ContatoNomeavel } from "@/lib/contacts/rotulo-do-contato";
import type { TotaisDaMoeda, TotaisDaSelecao } from "@/lib/financeiro/saldos";
import type { VinculoFinanceiro } from "@/lib/financeiro/resumo-do-vinculo";
import { parametrosDoVinculo } from "@/lib/financeiro/resumo-do-vinculo";
import { diaMesAno } from "@/lib/i18n/datas";
import { formatCents } from "@/lib/money";
import {
  CalendarBlank,
  DotsThree,
  Funnel,
  HandCoins,
  Plus,
  Receipt,
  SlidersHorizontal,
  SortAscending,
  Truck,
} from "@/lib/ui/icons";

import {
  NovoLancamento,
  type Conta,
  type FornecedorDaEscolha,
  type PlanoDaEscolha,
} from "./_lancamentos";
import { useVinculoInicial, VinculoDoLancamento, type ContatoEscolhido } from "./_vinculo-do-lancamento";

export type SituacaoDosTitulos = "aberto" | "vencidos" | "pagos" | "todos";

/** O `?situacao=` da URL (os links da ficha e dos números da Visão geral). */
export function situacaoDaUrl(valor: string | string[] | undefined): SituacaoDosTitulos {
  const v = Array.isArray(valor) ? valor[0] : valor;
  return v === "vencidos" || v === "pagos" || v === "todos" ? v : "aberto";
}

/** O `status` do GET de lançamentos para cada situação da tela. */
export const STATUS_DA_SITUACAO: Record<SituacaoDosTitulos, string | null> = {
  aberto: "pending",
  vencidos: "overdue",
  pagos: "paid",
  todos: null,
};

/** A linha que a lista mostra: o que `COLUNAS_DO_LANCAMENTO` devolve e a tela usa. */
export type Titulo = {
  id: string;
  account_id: string | null;
  account_plan_id: string | null;
  contact_id: string | null;
  crm_lead_id: string | null;
  supplier_id: string | null;
  direction: "in" | "out";
  amount_cents: number;
  currency: string;
  description: string | null;
  entry_date: string;
  status: "pending" | "paid";
  origin: string;
  proof_url: string | null;
  installment_number: number | null;
  installment_count: number | null;
};

type Fornecedor = FornecedorDaEscolha & { is_active?: boolean };
type Plano = PlanoDaEscolha & { direction: "in" | "out" };

/**
 * Um valor por moeda, sem somar moedas: a moeda da empresa (ou a primeira) é o
 * número grande, as outras vão na linha de baixo ("+ € 1.200,00").
 */
export function valorPorMoeda(
  porMoeda: readonly TotaisDaMoeda[],
  campo: "aberto_cents" | "vencido_cents" | "pago_cents",
  moedaDaOrg: string,
): { principal: string; outras: string | null } {
  const comValor = porMoeda.filter((m) => m[campo] !== 0);
  const ordem = [...comValor].sort((a, b) =>
    a.currency === moedaDaOrg ? -1 : b.currency === moedaDaOrg ? 1 : a.currency.localeCompare(b.currency),
  );
  if (ordem.length === 0) return { principal: formatCents(0, moedaDaOrg), outras: null };
  const [primeira, ...resto] = ordem;
  return {
    principal: formatCents(primeira![campo], primeira!.currency),
    outras: resto.length ? resto.map((m) => `+ ${formatCents(m[campo], m.currency)}`).join(" ") : null,
  };
}

const somaQtd = (porMoeda: readonly TotaisDaMoeda[] | undefined, campo: "aberto_qtd" | "vencido_qtd" | "pago_qtd") =>
  (porMoeda ?? []).reduce((n, m) => n + m[campo], 0);

export function TitulosDoFinanceiro({
  direcao,
  podeLancar,
  moedaDaOrg,
  situacaoInicial,
  vinculoInicial,
}: {
  direcao: "in" | "out";
  podeLancar: boolean;
  moedaDaOrg: string;
  situacaoInicial: SituacaoDosTitulos;
  vinculoInicial: VinculoFinanceiro | null;
}) {
  const t = useT();
  const tag = useTagDeIdioma();
  const qc = useQueryClient();
  const rec = direcao === "in";
  const caminho = rec ? "/app/financeiro/a-receber" : "/app/financeiro/a-pagar";

  const [situacao, setSituacao] = useState<SituacaoDosTitulos>(situacaoInicial);
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [contaId, setContaId] = useState("");
  const [moeda, setMoeda] = useState("");
  const [fornecedorId, setFornecedorId] = useState("");
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(20);
  const [lancando, setLancando] = useState(false);
  const [editando, setEditando] = useState<Titulo | null>(null);

  // O cliente/negócio do filtro: o da URL até a pessoa mexer.
  const [contatoMexido, setContato] = useState<ContatoEscolhido | null | undefined>(undefined);
  const [negocioMexido, setNegocio] = useState<string | undefined>(undefined);
  const inicial = useVinculoInicial(vinculoInicial, true);
  const contato = contatoMexido === undefined ? inicial.contato : contatoMexido;
  const negocioId = negocioMexido ?? inicial.negocioId;
  const contatoId =
    contatoMexido === undefined
      ? vinculoInicial && "contact_id" in vinculoInicial
        ? vinculoInicial.contact_id
        : (contato?.id ?? null)
      : (contatoMexido?.id ?? null);

  // A URL acompanha a situação e o vínculo (o link continua valendo ao recarregar),
  // sem navegação: `replaceState` não refaz a página nem as consultas.
  const escreverNaUrl = (proxima: SituacaoDosTitulos, vinculo: VinculoFinanceiro | null) => {
    const partes = [
      vinculo ? parametrosDoVinculo(vinculo) : null,
      proxima !== "aberto" ? `situacao=${proxima}` : null,
    ].filter(Boolean);
    window.history.replaceState(null, "", `${caminho}${partes.length ? `?${partes.join("&")}` : ""}`);
  };
  const vinculoAtual = (): VinculoFinanceiro | null =>
    negocioId ? { crm_lead_id: negocioId } : contatoId ? { contact_id: contatoId } : null;
  const mudarSituacao = (proxima: SituacaoDosTitulos) => {
    setSituacao(proxima);
    setPagina(1);
    escreverNaUrl(proxima, vinculoAtual());
  };

  const filtroBase = new URLSearchParams({ direction: direcao });
  if (negocioId) filtroBase.set("crm_lead_id", negocioId);
  else if (contatoId) filtroBase.set("contact_id", contatoId);
  if (contaId) filtroBase.set("account_id", contaId);
  if (moeda) filtroBase.set("currency", moeda);
  if (fornecedorId) filtroBase.set("supplier_id", fornecedorId);
  const doPeriodo = new URLSearchParams(filtroBase);
  if (de) doPeriodo.set("de", de);
  if (ate) doPeriodo.set("ate", ate);

  // Totais do período (em aberto e recebido/pago) e, SEM período, os vencidos.
  const totais = useQuery({
    queryKey: ["lancamentos", "totais", doPeriodo.toString()],
    queryFn: async () =>
      (await apiClient.get<{ data: TotaisDaSelecao }>(`/api/v1/financeiro/lancamentos/totais?${doPeriodo}`)).data,
  });
  const vencidos = useQuery({
    queryKey: ["lancamentos", "totais", "sem-periodo", filtroBase.toString()],
    queryFn: async () =>
      (await apiClient.get<{ data: TotaisDaSelecao }>(`/api/v1/financeiro/lancamentos/totais?${filtroBase}`)).data,
  });

  const status = STATUS_DA_SITUACAO[situacao];
  const daLista = new URLSearchParams(situacao === "vencidos" ? filtroBase : doPeriodo);
  if (status) daLista.set("status", status);
  daLista.set("page", String(pagina));
  daLista.set("limit", String(tamanho));
  daLista.set("order_dir", "asc");
  const lista = useQuery({
    queryKey: ["lancamentos", "titulos", daLista.toString()],
    queryFn: () =>
      apiClient.get<{ data: Titulo[]; meta?: { total: number } }>(`/api/v1/financeiro/lancamentos?${daLista}`),
    placeholderData: (anterior) => anterior,
  });
  const linhas = lista.data?.data ?? [];
  const total = lista.data?.meta?.total ?? linhas.length;
  const paginas = Math.max(1, Math.ceil(total / tamanho));
  if (lista.data && pagina > paginas) setPagina(paginas);

  const contas = useQuery({
    queryKey: ["financeiro", "catalogo", "contas"],
    queryFn: async () => (await apiClient.get<{ data: Conta[] }>("/api/v1/financeiro/catalogo/contas")).data,
  });
  const planos = useQuery({
    queryKey: ["financeiro", "catalogo", "planos_de_conta"],
    queryFn: async () => (await apiClient.get<{ data: Plano[] }>("/api/v1/financeiro/catalogo/planos_de_conta")).data,
  });
  const fornecedores = useQuery({
    queryKey: ["financeiro", "catalogo", "fornecedores"],
    enabled: !rec,
    queryFn: async () =>
      (await apiClient.get<{ data: Fornecedor[] }>("/api/v1/financeiro/catalogo/fornecedores")).data,
  });

  // Os nomes de cliente e negócio das linhas à vista (no máximo uma página).
  const idsDosContatos = [...new Set(linhas.map((l) => l.contact_id).filter((x): x is string => Boolean(x)))].sort();
  const contatos = useQuery({
    queryKey: ["contacts", "para-titulos", idsDosContatos],
    enabled: idsDosContatos.length > 0,
    queryFn: async () => {
      const params = new URLSearchParams({ limit: String(idsDosContatos.length) });
      for (const id of idsDosContatos) params.append("id", id);
      const { data } = await apiClient.get<{ data: Array<ContatoNomeavel & { id: string }> }>(`/api/v1/contacts?${params}`);
      return Object.fromEntries(data.map((c) => [c.id, c]));
    },
  });
  const idsDosNegocios = [...new Set(linhas.map((l) => l.crm_lead_id).filter((x): x is string => Boolean(x)))].sort();
  const negocios = useQuery({
    queryKey: ["leads", "para-titulos", idsDosNegocios],
    enabled: idsDosNegocios.length > 0,
    queryFn: async () => {
      const lidos = await Promise.all(
        idsDosNegocios.map(async (id) => {
          try {
            return (await apiClient.get<{ data: { id: string; title: string | null } }>(`/api/v1/leads/${id}`)).data;
          } catch {
            return null;
          }
        }),
      );
      return Object.fromEntries(lidos.filter(Boolean).map((n) => [n!.id, n!.title]));
    },
  });

  const recarregar = () => {
    void qc.invalidateQueries({ queryKey: ["lancamentos"] });
    void qc.invalidateQueries({ queryKey: ["relatorio", "financeiro"] });
    void qc.invalidateQueries({ queryKey: ["financeiro", "saldos"] });
  };
  const criar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) => apiClient.post("/api/v1/financeiro/lancamentos", corpo),
    onSuccess: recarregar,
    onError: showApiError,
  });
  const baixar = useMutation({
    mutationFn: (id: string) => apiClient.patch(`/api/v1/financeiro/lancamentos/${id}`, { pay: true }),
    onSuccess: recarregar,
    onError: showApiError,
  });
  const editar = useMutation({
    mutationFn: ({ id, entry_date }: { id: string; entry_date: string }) =>
      apiClient.patch(`/api/v1/financeiro/lancamentos/${id}`, { entry_date }),
    onSuccess: () => {
      recarregar();
      setEditando(null);
    },
    onError: showApiError,
  });
  const cancelar = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/api/v1/financeiro/lancamentos/${id}`),
    onSuccess: recarregar,
    onError: showApiError,
  });

  const hoje = totais.data?.hoje ?? diaDeHojeLocal();
  const nomeDaConta = (id: string | null) => (id ? contas.data?.find((c) => c.id === id)?.name : null) ?? "—";
  const nomeDoPlano = (id: string | null) => (id ? planos.data?.find((p) => p.id === id)?.name : null) ?? "—";
  const nomeDaPessoa = (l: Titulo) =>
    rec || !l.supplier_id
      ? l.contact_id
        ? rotuloDoContato(contatos.data?.[l.contact_id], t)
        : "—"
      : (fornecedores.data?.find((f) => f.id === l.supplier_id)?.name ?? "—");
  const nomeDoNegocio = (l: Titulo) => (l.crm_lead_id ? negocios.data?.[l.crm_lead_id] || "—" : "—");

  const moedasConhecidas = [
    ...new Set([
      ...(contas.data ?? []).map((c) => c.currency).filter((m): m is string => Boolean(m)),
      ...(totais.data?.por_moeda ?? []).map((m) => m.currency),
    ]),
  ].sort((a, b) => (a === moedaDaOrg ? -1 : b === moedaDaOrg ? 1 : a.localeCompare(b)));

  const contagem: Record<SituacaoDosTitulos, number | null> = {
    aberto: totais.data ? somaQtd(totais.data.por_moeda, "aberto_qtd") : null,
    vencidos: vencidos.data ? somaQtd(vencidos.data.por_moeda, "vencido_qtd") : null,
    pagos: totais.data ? somaQtd(totais.data.por_moeda, "pago_qtd") : null,
    todos: totais.data
      ? somaQtd(totais.data.por_moeda, "aberto_qtd") + somaQtd(totais.data.por_moeda, "pago_qtd")
      : null,
  };
  const rotuloDaSituacao: Record<SituacaoDosTitulos, string> = {
    aberto: t("Em aberto"),
    vencidos: t("Vencidos"),
    pagos: rec ? t("Recebidos") : t("Pagos"),
    todos: t("Todos"),
  };
  const seletor = (
    <SeletorSegmentado<SituacaoDosTitulos>
      rotulo={t("Situação")}
      testId="filtro-situacao"
      valor={situacao}
      aoMudar={mudarSituacao}
      className="w-full lg:w-auto"
      opcoes={(["aberto", "vencidos", "pagos", "todos"] as const).map((v) => ({
        valor: v,
        testId: `filtro-${v}`,
        rotulo: (
          <>
            {rotuloDaSituacao[v]}
            {contagem[v] !== null ? (
              <span className="text-[11px] font-medium text-text-subtle tabular-nums">{contagem[v]}</span>
            ) : null}
          </>
        ),
      }))}
    />
  );

  const campo =
    "h-11 w-full min-w-0 rounded-sm border border-border-control bg-surface px-3 text-sm font-normal text-text lg:h-[38px]";
  const rotulo = "grid min-w-0 gap-1 text-xs font-semibold text-text-muted";
  const campoDoPeriodo = (texto: string, valor: string, mudar: (v: string) => void, testId: string) => (
    <label className={rotulo}>
      {texto}
      <input
        type="date"
        value={valor}
        data-testid={testId}
        onChange={(e) => {
          mudar(e.target.value);
          setPagina(1);
        }}
        className={`${campo} lg:w-auto`}
      />
    </label>
  );
  const filtroDeFornecedor = rec ? null : (
    <label className={rotulo}>
      {t("Fornecedor")}
      <span className="relative">
        <Truck className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-text-subtle" aria-hidden />
        <select
          value={fornecedorId}
          data-testid="filtro-fornecedor"
          onChange={(e) => {
            setFornecedorId(e.target.value);
            setPagina(1);
          }}
          className={`${campo} pl-8 lg:w-56`}
        >
          <option value="">{t("Todos os fornecedores")}</option>
          {(fornecedores.data ?? []).map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </span>
    </label>
  );
  const vinculo = (
    <VinculoDoLancamento
      contato={contato}
      negocioId={negocioId}
      onContato={(c) => {
        setContato(c);
        setPagina(1);
        escreverNaUrl(situacao, c ? { contact_id: c.id } : null);
      }}
      onNegocio={(n) => {
        setNegocio(n);
        setPagina(1);
        escreverNaUrl(situacao, n ? { crm_lead_id: n } : contatoId ? { contact_id: contatoId } : null);
      }}
      classeDoCampo={`${campo} lg:w-56`}
      classeDoRotulo={rotulo}
      prefixo="filtro"
    />
  );
  const contaEMoeda = (
    <>
      <label className={rotulo}>
        {t("Conta")}
        <select
          value={contaId}
          data-testid="filtro-conta"
          onChange={(e) => {
            setContaId(e.target.value);
            setPagina(1);
          }}
          className={campo}
        >
          <option value="">{t("Todas")}</option>
          {(contas.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className={rotulo}>
        {t("Moeda")}
        <select
          value={moeda}
          data-testid="filtro-moeda"
          onChange={(e) => {
            setMoeda(e.target.value);
            setPagina(1);
          }}
          className={campo}
        >
          <option value="">{t("Todas")}</option>
          {moedasConhecidas.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </label>
    </>
  );
  const filtrosLigados = [de || ate, contatoId || negocioId, contaId, moeda, fornecedorId].filter(Boolean).length;
  const rotuloDoPeriodo =
    de || ate
      ? [de ? diaMesAno(de, tag) : "…", ate ? diaMesAno(ate, tag) : "…"].join(" – ")
      : t("Qualquer data");

  const novo = rec ? t("Novo a receber") : t("Novo a pagar");
  const botaoNovo = (testId = "abrir-lancamento") =>
    podeLancar ? (
      <Button onClick={() => setLancando(true)} data-testid={testId}>
        <Plus aria-hidden />
        {novo}
      </Button>
    ) : null;

  const carregando = lista.isLoading || totais.isLoading;
  const vazio = !carregando && !lista.isError && linhas.length === 0;

  const aberto = totais.data ? valorPorMoeda(totais.data.por_moeda, "aberto_cents", moedaDaOrg) : null;
  const vencido = vencidos.data ? valorPorMoeda(vencidos.data.por_moeda, "vencido_cents", moedaDaOrg) : null;
  const pago = totais.data ? valorPorMoeda(totais.data.por_moeda, "pago_cents", moedaDaOrg) : null;
  const titulos = (n: number) => (n === 1 ? t("título") : t("títulos"));

  const situacaoDaLinha = (l: Titulo): ReactNode =>
    l.status === "paid" ? (
      <Badge variant="success">{rec ? t("Recebido") : t("Pago")}</Badge>
    ) : l.entry_date < hoje ? (
      <Badge variant="error">{t("Vencido")}</Badge>
    ) : (
      <Badge variant="warning">{rec ? t("A receber") : t("A pagar")}</Badge>
    );
  const descricao = (l: Titulo) => (
    <>
      {l.description ?? "—"}
      {l.installment_number && l.installment_count ? (
        <Badge variant="neutral" className="ml-1.5 align-middle">
          {l.installment_number}/{l.installment_count}
        </Badge>
      ) : null}
      {l.origin !== "manual" ? (
        <Badge variant="info" className="ml-1.5 align-middle">
          {t("de comanda")}
        </Badge>
      ) : null}
    </>
  );
  /** As ações da linha; no cartão do celular os `data-testid` ganham "-celular". */
  const acoes = (l: Titulo, sufixo = "") => {
    const mais = (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="sm"
            variant="ghost"
            aria-label={l.status === "pending" ? t("Mais ações: editar vencimento, cancelar") : t("Mais ações")}
            title={l.status === "pending" ? t("Mais ações: editar vencimento, cancelar") : t("Mais ações")}
            data-testid={`mais${sufixo}-${l.id}`}
          >
            <DotsThree aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {l.status === "pending" && podeLancar && l.origin === "manual" ? (
            <>
              <DropdownMenuItem onSelect={() => setEditando(l)}>{t("Editar vencimento")}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => cancelar.mutate(l.id)} data-testid={`cancelar${sufixo}-${l.id}`}>
                {t("Cancelar lançamento")}
              </DropdownMenuItem>
            </>
          ) : null}
          {l.status === "paid" && l.proof_url ? (
            <DropdownMenuItem asChild>
              <a href={l.proof_url} target="_blank" rel="noreferrer noopener">
                {t("Abrir comprovante")}
              </a>
            </DropdownMenuItem>
          ) : null}
          {l.status === "pending" && (!podeLancar || l.origin !== "manual") ? (
            <DropdownMenuItem disabled>
              {l.origin !== "manual" ? t("Lançamento de comanda: mude pela comanda.") : t("Sem ações para você.")}
            </DropdownMenuItem>
          ) : null}
          {l.status === "paid" && !l.proof_url ? (
            <DropdownMenuItem disabled>{t("Pago é histórico: não se edita.")}</DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    );
    return (
      <span className="inline-flex items-center gap-1">
        {l.status === "pending" && podeLancar ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={baixar.isPending && baixar.variables === l.id}
            onClick={() => baixar.mutate(l.id)}
            data-testid={`pagar${sufixo}-${l.id}`}
          >
            {baixar.isPending && baixar.variables === l.id ? <Girando /> : null}
            {rec ? t("Receber") : t("Pagar")}
          </Button>
        ) : null}
        {mais}
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-4 lg:gap-5" data-testid={rec ? "tela-a-receber" : "tela-a-pagar"}>
      <CabecalhoDaPagina
        titulo={rec ? t("A receber") : t("A pagar")}
        sub={rec ? t("O que seus clientes devem e o que já entrou.") : t("As contas da empresa: o que vence e o que já foi pago.")}
        acoes={botaoNovo()}
      />

      <div className="rounded-md border border-border bg-surface px-4 py-3.5">
        <div className="hidden flex-wrap items-end gap-3 lg:flex">
          <div className={rotulo}>
            <span aria-hidden>{t("Situação")}</span>
            {seletor}
          </div>
          {campoDoPeriodo(t("Vencimento de"), de, setDe, "periodo-de")}
          {campoDoPeriodo(t("até"), ate, setAte, "periodo-ate")}
          {filtroDeFornecedor}
          {vinculo}
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="secondary" title={t("Mais filtros: conta e moeda")} data-testid="filtro-conta-moeda">
                <SlidersHorizontal aria-hidden />
                {t("Conta, moeda")}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="grid w-64 gap-3">
              {contaEMoeda}
            </PopoverContent>
          </Popover>
        </div>
        <div className="flex flex-col gap-2.5 lg:hidden">
          {seletor}
          <Sheet>
            <div className="flex gap-2">
              <SheetTrigger asChild>
                <Button variant="secondary" className="flex-1" data-testid="abrir-filtros">
                  <Funnel aria-hidden />
                  {filtrosLigados ? `${t("Filtros")} (${filtrosLigados})` : t("Filtros")}
                </Button>
              </SheetTrigger>
              <SheetTrigger asChild>
                <Button variant="secondary" className="min-w-0 flex-1">
                  <CalendarBlank aria-hidden />
                  <span className="truncate">{rotuloDoPeriodo}</span>
                </Button>
              </SheetTrigger>
            </div>
            <SheetContent side="bottom" className="max-h-[85dvh] gap-3 overflow-y-auto px-4 pt-7 pb-[max(16px,env(safe-area-inset-bottom,0px))]">
              <SheetTitle className="text-[19px]">{t("Filtros")}</SheetTitle>
              <div className="grid grid-cols-2 gap-2">
                {campoDoPeriodo(t("Vencimento de"), de, setDe, "periodo-de-celular")}
                {campoDoPeriodo(t("até"), ate, setAte, "periodo-ate-celular")}
              </div>
              {filtroDeFornecedor}
              <div className="grid gap-3">{vinculo}</div>
              {contaEMoeda}
            </SheetContent>
          </Sheet>
        </div>
      </div>

      {carregando ? (
        <>
          <EsqueletoDoPainel forma="numeros" quantidade={3} />
          <EsqueletoDoPainel forma="ranking" quantidade={6} />
        </>
      ) : lista.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          <p>{t("Erro ao carregar lançamentos.")}</p>
          <Button variant="outline" size="sm" onClick={() => void lista.refetch()}>
            {t("Tentar novamente")}
          </Button>
        </div>
      ) : vazio && situacao === "aberto" && filtrosLigados === 0 && contagem.todos === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-md border border-border bg-surface px-6 py-10 text-center" data-testid="titulos-vazio">
          {rec ? <HandCoins className="size-8 text-text-subtle" aria-hidden /> : <Receipt className="size-8 text-text-subtle" aria-hidden />}
          <b className="font-display text-base">{rec ? t("Nada a receber") : t("Nada a pagar")}</b>
          <span className="max-w-md text-sm text-text-muted">
            {rec
              ? t("Nenhum lançamento a receber com estes filtros. Lance o primeiro ou mude o período.")
              : t("Nenhuma conta a pagar com estes filtros. Lance a primeira ou mude o período.")}
          </span>
          {botaoNovo("abrir-lancamento-do-vazio")}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3 lg:gap-3" data-testid="numeros-dos-titulos">
            <CartaoDeNumero
              testId="numero-em-aberto"
              rotulo={t("Em aberto")}
              valor={aberto?.principal}
              nota={
                <>
                  {aberto?.outras ? <span className="block font-semibold text-text-muted">{aberto.outras}</span> : null}
                  {contagem.aberto ?? 0} {titulos(contagem.aberto ?? 0)}, {t("vencidos inclusos")}
                </>
              }
            />
            <CartaoDeNumero
              testId="numero-vencido"
              className="border-error/40 [&_[data-valor]]:text-error-fg"
              rotulo={t("Vencido")}
              valor={vencido?.principal}
              nota={
                <>
                  {vencido?.outras ? <span className="block font-semibold">{vencido.outras}</span> : null}
                  {contagem.vencidos ?? 0} {titulos(contagem.vencidos ?? 0)}
                </>
              }
            />
            <CartaoDeNumero
              testId="numero-pago"
              className="max-lg:col-span-2"
              rotulo={rec ? t("Recebido") : t("Pago")}
              valor={pago?.principal}
              nota={
                <>
                  {pago?.outras ? <span className="block font-semibold">{pago.outras}</span> : null}
                  {contagem.pagos ?? 0} {titulos(contagem.pagos ?? 0)} {t("com vencimento no período")}
                </>
              }
            />
          </div>

          <section className="overflow-hidden rounded-md border border-border bg-surface" data-testid="lista-de-titulos">
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <h2 className="font-display text-base font-[650]">{rotuloDaSituacao[situacao]}</h2>
              <span className="flex items-center gap-1 text-xs text-text-subtle">
                <SortAscending className="size-4" aria-hidden />
                {t("Vencimento")} ↑
              </span>
            </div>
            {vazio ? (
              <p className="border-t border-border px-4 py-6 text-center text-sm text-text-muted">
                {situacao === "vencidos" ? t("Nenhum lançamento vencido.") : t("Nenhum lançamento.")}
              </p>
            ) : (
              <>
                <table className="w-full border-t border-border text-sm max-lg:hidden">
                  <thead className="bg-surface-elevated">
                    <tr className="text-left text-xs font-semibold text-text-subtle">
                      <th className="px-4 py-3">{t("Vencimento")}</th>
                      <th className="px-4 py-3">{t("Descrição")}</th>
                      <th className="px-4 py-3">{rec ? t("Cliente · negócio") : t("Fornecedor · negócio")}</th>
                      <th className="px-4 py-3">{t("Conta · categoria")}</th>
                      <th className="px-4 py-3">{t("Situação")}</th>
                      <th className="px-4 py-3 text-right">{t("Valor")}</th>
                      <th className="px-4 py-3 text-right">{t("Ações")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linhas.map((l) => (
                      <tr
                        key={l.id}
                        data-testid={`titulo-${l.id}`}
                        className={`border-t border-border ${l.status === "pending" && l.entry_date < hoje ? "bg-error-bg/40" : ""}`}
                      >
                        <td className="px-4 py-3 whitespace-nowrap tabular-nums">{diaMesAno(l.entry_date, tag) ?? l.entry_date}</td>
                        <td className="px-4 py-3">{descricao(l)}</td>
                        <td className="px-4 py-3">
                          {nomeDaPessoa(l)}
                          <div className="text-xs text-text-subtle">{nomeDoNegocio(l)}</div>
                        </td>
                        <td className="px-4 py-3">
                          {nomeDaConta(l.account_id)}
                          <div className="text-xs text-text-subtle">{nomeDoPlano(l.account_plan_id)}</div>
                        </td>
                        <td className="px-4 py-3">{situacaoDaLinha(l)}</td>
                        <td className="px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums">
                          {formatCents(l.amount_cents, l.currency)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">{acoes(l)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <ul className="flex flex-col gap-2 border-t border-border p-3 lg:hidden">
                  {linhas.map((l) => (
                    <li
                      key={l.id}
                      data-testid={`cartao-${l.id}`}
                      className={`grid gap-1 rounded-md border p-3 ${l.status === "pending" && l.entry_date < hoje ? "border-error/40" : "border-border"}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <b className="min-w-0 text-sm font-semibold">{descricao(l)}</b>
                        <span className="font-semibold whitespace-nowrap tabular-nums">{formatCents(l.amount_cents, l.currency)}</span>
                      </div>
                      <div className="flex justify-between gap-2 text-xs text-text-muted">
                        <span className="min-w-0 truncate">
                          {nomeDaPessoa(l)}
                          {nomeDoNegocio(l) !== "—" ? ` · ${nomeDoNegocio(l)}` : ""}
                        </span>
                        <span className="shrink-0">{nomeDaConta(l.account_id)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs text-text-subtle">
                          {situacaoDaLinha(l)} {diaMesAno(l.entry_date, tag) ?? l.entry_date}
                        </span>
                        {acoes(l, "-celular")}
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <Paginacao
              className="border-t border-border px-4 py-2"
              pagina={pagina}
              tamanho={tamanho}
              total={total}
              totalDePaginas={paginas}
              onPagina={setPagina}
              onTamanho={(n) => {
                setTamanho(n);
                setPagina(1);
              }}
            />
          </section>
        </>
      )}

      {podeLancar ? (
        <NovoLancamento
          aberto={lancando}
          onAbertoChange={setLancando}
          contas={contas.data ?? []}
          moeda={moedaDaOrg}
          vinculo={vinculoAtual()}
          direcaoFixa={direcao}
          fornecedores={(fornecedores.data ?? []).filter((f) => f.is_active !== false)}
          planos={planos.data ?? []}
          onCriar={(corpo) => criar.mutateAsync(corpo)}
        />
      ) : null}

      <EditarVencimento
        titulo={editando}
        salvando={editar.isPending}
        onFechar={() => setEditando(null)}
        onSalvar={(entry_date) => editando && editar.mutate({ id: editando.id, entry_date })}
      />
    </div>
  );
}

/** O spinner pequeno do botão que está salvando (protótipo: `.spin`). */
export function Girando() {
  return (
    <span
      aria-hidden
      className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
    />
  );
}

/** "Editar vencimento" do "…": modal pequeno, só a data (PATCH `entry_date`). */
function EditarVencimento({
  titulo,
  salvando,
  onFechar,
  onSalvar,
}: {
  titulo: Titulo | null;
  salvando: boolean;
  onFechar: () => void;
  onSalvar: (entryDate: string) => void;
}) {
  const t = useT();
  const [data, setData] = useState("");
  const valor = data || titulo?.entry_date || "";
  return (
    <Dialog
      open={titulo !== null}
      onOpenChange={(aberto) => {
        if (!aberto) {
          setData("");
          onFechar();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Editar vencimento")}</DialogTitle>
          <DialogDescription>{titulo?.description ?? ""}</DialogDescription>
        </DialogHeader>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-text">
          {t("Vencimento")}
          <input
            type="date"
            value={valor}
            data-testid="editar-vencimento-data"
            onChange={(e) => setData(e.target.value)}
            className="h-10 w-full rounded-sm border border-border-control bg-surface px-3 text-sm text-text"
          />
        </label>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onFechar}>
            {t("Cancelar")}
          </Button>
          <Button
            type="button"
            disabled={!valor || salvando}
            onClick={() => {
              onSalvar(valor);
              setData("");
            }}
          >
            {salvando ? <Girando /> : null}
            {t("Salvar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
