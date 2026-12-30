"use client";
/**
 * FINANCEIRO › VISÃO GERAL (fase 1, protótipo `financeiro/`, tela 1): quanto
 * você tem, quanto vai entrar e sair, e o que venceu.
 *
 * ⚠️ NADA É SOMADO NA TELA, e moedas nunca se somam. Cada número vem pronto do
 * servidor, por moeda:
 *  - Saldo nas contas: `/api/v1/financeiro/saldos` (saldo inicial + entradas
 *    pagas − saídas pagas, conta por conta). O total de cada moeda é a soma das
 *    contas DESSA moeda que o próprio servidor devolveu — nunca entre moedas.
 *  - A receber / a pagar em 30 dias e os vencidos:
 *    `/api/v1/financeiro/lancamentos/totais` (`vence_em_dias=30`; sem janela,
 *    `vencido_*`).
 *  - Entrou e saiu no mês: `/api/v1/reports/financeiro` (o mesmo de Relatórios).
 *  - Vence nos próximos dias: os quatro próximos pendentes de cada lado.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type ComponentType } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { BarrasDeRanking, CartaoDoPainel, EsqueletoDoPainel, corDaSerie } from "@/components/painel";
import { Button } from "@/components/ui/button";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { diaDeHojeLocal } from "@/lib/ai/pacing-knobs";
import { apiClient } from "@/lib/api/client";
import type { SaldoDaConta, TotaisDaSelecao } from "@/lib/financeiro/saldos";
import { formatCents } from "@/lib/money";
import {
  ArrowCircleDown,
  ArrowCircleUp,
  ArrowRight,
  Bank,
  Info,
  Plus,
  WarningCircle,
} from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

import { NovoLancamento, type Conta } from "./_lancamentos";
import { valorPorMoeda, type Titulo } from "./_titulos";

const TIPO_DE_CONTA: Record<string, string> = { cash: "Caixa", bank: "Banco", other: "Outra" };

/** "Total em reais" / "Total em euros": o nome da moeda no plural; código ISO no resto. */
const MOEDA_NO_PLURAL: Record<string, string> = {
  BRL: "Total em reais",
  EUR: "Total em euros",
  USD: "Total em dólares",
  GBP: "Total em libras",
};

type Relatorio = {
  entradas_cents: number;
  saidas_cents: number;
  saldo_cents: number;
  por_moeda?: Record<string, { entradas_cents: number; saidas_cents: number; saldo_cents: number }>;
};

/** O cartão de número do protótipo (`.numero`), que pode ser link e ter o tom de perigo. */
function Numero({
  rotulo,
  valor,
  valor2,
  nota,
  href,
  icone: Icone,
  perigo,
  destaque,
  testId,
}: {
  rotulo: string;
  valor: string;
  valor2?: string | null;
  nota?: string;
  href?: string;
  icone?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  perigo?: boolean;
  destaque?: boolean;
  testId?: string;
}) {
  const classe = cn(
    "grid min-w-0 content-start gap-1 rounded-md border p-3 no-underline lg:px-4 lg:pt-3.5 lg:pb-3",
    destaque ? "border-ouro-linha bg-ouro-fundo" : perigo ? "border-error/40 bg-surface" : "border-border bg-surface",
    href && "hover:border-border-strong",
  );
  const corpo = (
    <>
      <span className="flex items-center gap-1.5 text-xs font-semibold text-text-muted lg:text-[13px]">
        {Icone ? <Icone className="size-4" aria-hidden /> : null}
        {rotulo}
      </span>
      <span
        data-valor
        className={cn(
          "font-display text-2xl leading-[1.05] font-[650] tracking-[-0.02em] text-text tabular-nums lg:text-[1.875rem]",
          perigo && "text-error-fg",
        )}
      >
        {valor}
      </span>
      {valor2 ? <span className="text-sm font-semibold text-text-muted tabular-nums">{valor2}</span> : null}
      {nota ? <span className="text-xs text-text-subtle">{nota}</span> : null}
    </>
  );
  return href ? (
    <Link href={href} className={classe} data-testid={testId}>
      {corpo}
    </Link>
  ) : (
    <div className={classe} data-testid={testId}>
      {corpo}
    </div>
  );
}

export function VisaoGeral({ moedaDaOrg, podeLancar }: { moedaDaOrg: string; podeLancar: boolean }) {
  const t = useT();
  const tag = useTagDeIdioma();
  const qc = useQueryClient();
  const [lancando, setLancando] = useState(false);
  const hoje = diaDeHojeLocal();
  const inicioDoMes = `${hoje.slice(0, 7)}-01`;

  const saldos = useQuery({
    queryKey: ["financeiro", "saldos"],
    queryFn: async () => (await apiClient.get<{ data: SaldoDaConta[] }>("/api/v1/financeiro/saldos")).data,
  });
  const totais = (direcao: "in" | "out", janela: boolean) => ({
    queryKey: ["lancamentos", "totais", "visao", direcao, janela],
    queryFn: async () =>
      (
        await apiClient.get<{ data: TotaisDaSelecao }>(
          `/api/v1/financeiro/lancamentos/totais?direction=${direcao}${janela ? "&vence_em_dias=30" : ""}`,
        )
      ).data,
  });
  const receber30 = useQuery(totais("in", true));
  const pagar30 = useQuery(totais("out", true));
  const receberTudo = useQuery(totais("in", false));
  const pagarTudo = useQuery(totais("out", false));
  const relatorio = useQuery({
    queryKey: ["relatorio", "financeiro", inicioDoMes, hoje],
    queryFn: async () =>
      (await apiClient.get<{ data: Relatorio }>(`/api/v1/reports/financeiro?de=${inicioDoMes}&ate=${hoje}`)).data,
  });
  const proximos = (direcao: "in" | "out") => ({
    queryKey: ["lancamentos", "proximos", direcao, hoje],
    queryFn: async () =>
      (
        await apiClient.get<{ data: Titulo[] }>(
          `/api/v1/financeiro/lancamentos?direction=${direcao}&status=pending&de=${hoje}&page=1&limit=4&order_dir=asc`,
        )
      ).data,
  });
  const proximosReceber = useQuery(proximos("in"));
  const proximosPagar = useQuery(proximos("out"));
  const contas = useQuery({
    queryKey: ["financeiro", "catalogo", "contas"],
    queryFn: async () => (await apiClient.get<{ data: Conta[] }>("/api/v1/financeiro/catalogo/contas")).data,
  });
  const criar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) => apiClient.post("/api/v1/financeiro/lancamentos", corpo),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["lancamentos"] });
      void qc.invalidateQueries({ queryKey: ["relatorio", "financeiro"] });
      void qc.invalidateQueries({ queryKey: ["financeiro", "saldos"] });
    },
    onError: showApiError,
  });

  const acoes = podeLancar ? (
    <Button onClick={() => setLancando(true)} data-testid="abrir-lancamento">
      <Plus aria-hidden />
      {t("Lançar")}
    </Button>
  ) : null;
  const cabecalho = (
    <CabecalhoDaPagina
      titulo={t("Visão geral")}
      sub={t("Quanto você tem, quanto vai entrar e sair, e o que venceu.")}
      acoes={acoes}
    />
  );
  const modal = podeLancar ? (
    <NovoLancamento
      aberto={lancando}
      onAbertoChange={setLancando}
      contas={contas.data ?? []}
      moeda={moedaDaOrg}
      onCriar={(corpo) => criar.mutateAsync(corpo)}
    />
  ) : null;

  const carregando =
    saldos.isLoading || receber30.isLoading || pagar30.isLoading || receberTudo.isLoading || pagarTudo.isLoading;
  if (carregando) {
    return (
      <div className="flex flex-col gap-4 lg:gap-5" aria-busy>
        {cabecalho}
        <EsqueletoDoPainel forma="grafico" />
        <EsqueletoDoPainel forma="numeros" quantidade={4} />
        <div className="grid gap-4 lg:grid-cols-2">
          <EsqueletoDoPainel forma="ranking" />
          <EsqueletoDoPainel forma="ranking" />
        </div>
        {modal}
      </div>
    );
  }

  const ativas = (saldos.data ?? []).filter((c) => c.is_active);
  if (ativas.length === 0) {
    return (
      <div className="flex flex-col gap-4 lg:gap-5">
        {cabecalho}
        <div className="flex flex-col items-center gap-2 rounded-md border border-border bg-surface px-6 py-10 text-center" data-testid="visao-vazia">
          <Bank className="size-8 text-text-subtle" aria-hidden />
          <b className="font-display text-base">{t("Nenhuma conta cadastrada ainda")}</b>
          <span className="max-w-md text-sm text-text-muted">
            {t("Cadastre onde o dinheiro fica (banco, caixa, maquininha) para ver o saldo e lançar entradas e saídas.")}
          </span>
          <Button asChild>
            <Link href="/app/financeiro/ajustes/contas">
              <Plus aria-hidden />
              {t("Cadastrar conta")}
            </Link>
          </Button>
        </div>
        {modal}
      </div>
    );
  }

  // As moedas das contas, a da empresa primeiro.
  const moedas = [...new Set(ativas.map((c) => c.currency))].sort((a, b) =>
    a === moedaDaOrg ? -1 : b === moedaDaOrg ? 1 : a.localeCompare(b),
  );
  const somaDaMoeda = (m: string) => ativas.filter((c) => c.currency === m).reduce((s, c) => s + c.saldo_cents, 0);
  const qtd = (d: TotaisDaSelecao | undefined, campo: "aberto_qtd" | "vencido_qtd") =>
    (d?.por_moeda ?? []).reduce((n, m) => n + m[campo], 0);
  const r30 = valorPorMoeda(receber30.data?.por_moeda ?? [], "aberto_cents", moedaDaOrg);
  const p30 = valorPorMoeda(pagar30.data?.por_moeda ?? [], "aberto_cents", moedaDaOrg);
  const rV = valorPorMoeda(receberTudo.data?.por_moeda ?? [], "vencido_cents", moedaDaOrg);
  const pV = valorPorMoeda(pagarTudo.data?.por_moeda ?? [], "vencido_cents", moedaDaOrg);
  const titulos = (n: number) => `${n} ${n === 1 ? t("título") : t("títulos")}`;

  const porMoedaDoMes = relatorio.data?.por_moeda ?? {};
  const daCasa = porMoedaDoMes[moedaDaOrg] ?? (Object.keys(porMoedaDoMes).length === 0 ? relatorio.data : undefined);
  const outrasDoMes = Object.entries(porMoedaDoMes).filter(([m]) => m !== moedaDaOrg);
  const nomeDoMes = new Intl.DateTimeFormat(tag, { month: "long", timeZone: "UTC" }).format(
    new Date(`${inicioDoMes}T12:00:00Z`),
  );

  const proximaLista = (linhas: Titulo[] | undefined, href: string, testId: string) => (
    <div className="grid gap-1" data-testid={testId}>
      {(linhas ?? []).length === 0 ? (
        <p className="py-2 text-sm text-text-subtle">{t("Nada em aberto.")}</p>
      ) : (
        (linhas ?? []).map((l) => (
          <Link
            key={l.id}
            href={href}
            className="flex items-start justify-between gap-3 border-b border-border py-2 text-sm text-text no-underline last:border-0 hover:bg-surface-elevated"
          >
            <span className="min-w-0">
              {l.entry_date.slice(8, 10)}/{l.entry_date.slice(5, 7)} · {l.description ?? "—"}
            </span>
            <b className="shrink-0 tabular-nums">{formatCents(l.amount_cents, l.currency)}</b>
          </Link>
        ))
      )}
      <Link href={href} className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-text">
        {t("Ver todos")} <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );

  return (
    <div className="flex flex-col gap-4 lg:gap-5" data-testid="visao-geral">
      {cabecalho}

      <CartaoDoPainel
        data-testid="saldo-nas-contas"
        titulo={
          <span className="flex items-center gap-2">
            <Bank className="size-5" aria-hidden />
            {t("Saldo nas contas")}
          </span>
        }
        subtitulo={t("Saldo inicial + o que já entrou − o que já saiu, conta por conta.")}
        ferramentas={
          <Link href="/app/financeiro/ajustes/contas" className="inline-flex items-center gap-1 text-sm font-semibold text-text">
            {t("Contas")} <ArrowRight className="size-4" aria-hidden />
          </Link>
        }
        rodape={
          moedas.length > 1 ? (
            <span className="flex items-center gap-1.5">
              <Info className="size-4" aria-hidden />
              {t("Moedas diferentes não se somam: cada uma tem o seu total.")}
            </span>
          ) : undefined
        }
      >
        <div className={cn("grid gap-4", moedas.length > 1 && "lg:grid-cols-2")}>
          {moedas.map((m) => {
            const daMoeda = ativas.filter((c) => c.currency === m);
            return (
              <div key={m} data-testid={`saldo-${m}`}>
                <Numero
                  destaque
                  rotulo={MOEDA_NO_PLURAL[m] ? t(MOEDA_NO_PLURAL[m]) : `${t("Total em")} ${m}`}
                  valor={formatCents(somaDaMoeda(m), m)}
                  nota={`${daMoeda.length} ${daMoeda.length === 1 ? t("conta") : t("contas")}`}
                />
                <div className="mt-2 grid">
                  {daMoeda.map((c) => (
                    <div key={c.account_id} className="flex justify-between gap-3 border-b border-border py-2 text-sm last:border-0">
                      <span className="min-w-0">
                        {c.name} <span className="text-text-subtle">· {t(TIPO_DE_CONTA[c.kind] ?? c.kind)}</span>
                      </span>
                      <b className="shrink-0 tabular-nums">{formatCents(c.saldo_cents, c.currency)}</b>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </CartaoDoPainel>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        <Numero
          testId="numero-receber-30"
          icone={ArrowCircleDown}
          rotulo={t("A receber em 30 dias")}
          valor={r30.principal}
          valor2={r30.outras}
          nota={`${titulos(qtd(receber30.data, "aberto_qtd"))} · ${t("sem os vencidos")}`}
          href="/app/financeiro/a-receber"
        />
        <Numero
          testId="numero-pagar-30"
          icone={ArrowCircleUp}
          rotulo={t("A pagar em 30 dias")}
          valor={p30.principal}
          valor2={p30.outras}
          nota={`${titulos(qtd(pagar30.data, "aberto_qtd"))} · ${t("sem os vencidos")}`}
          href="/app/financeiro/a-pagar"
        />
        <Numero
          testId="numero-vencidos-a-receber"
          icone={WarningCircle}
          perigo
          rotulo={t("Vencidos a receber")}
          valor={rV.principal}
          valor2={rV.outras}
          nota={`${titulos(qtd(receberTudo.data, "vencido_qtd"))} · ${t("ver quem deve")}`}
          href="/app/financeiro/a-receber?situacao=vencidos"
        />
        <Numero
          testId="numero-vencidos-a-pagar"
          icone={WarningCircle}
          perigo
          rotulo={t("Vencidos a pagar")}
          valor={pV.principal}
          valor2={pV.outras}
          nota={titulos(qtd(pagarTudo.data, "vencido_qtd"))}
          href="/app/financeiro/a-pagar?situacao=vencidos"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[5fr_7fr]">
        <CartaoDoPainel
          data-testid="entrou-e-saiu-no-mes"
          titulo={`${t("Entrou e saiu em")} ${nomeDoMes}`}
          subtitulo={`${t("Só o que já foi pago, em")} ${moedaDaOrg}.`}
          ferramentas={
            <Link href="/app/financeiro/relatorios" className="inline-flex items-center gap-1 text-sm font-semibold text-text">
              {t("Relatório")} <ArrowRight className="size-4" aria-hidden />
            </Link>
          }
          rodape={
            outrasDoMes.length
              ? outrasDoMes
                  .map(
                    ([m, v]) =>
                      `${t("Em")} ${m}: ${t("entrou")} ${formatCents(v.entradas_cents, m)} · ${t("saiu")} ${formatCents(v.saidas_cents, m)}.`,
                  )
                  .join(" ")
              : undefined
          }
        >
          {relatorio.isLoading ? (
            <EsqueletoDoPainel forma="ranking" quantidade={3} />
          ) : (
            <BarrasDeRanking
              rotulo={t("Entrou, saiu e saldo")}
              linhas={[
                { chave: "entrou", rotulo: t("Entrou"), valor: daCasa?.entradas_cents ?? 0, exibicao: formatCents(daCasa?.entradas_cents ?? 0, moedaDaOrg), cor: corDaSerie(0) },
                { chave: "saiu", rotulo: t("Saiu"), valor: daCasa?.saidas_cents ?? 0, exibicao: formatCents(daCasa?.saidas_cents ?? 0, moedaDaOrg), cor: corDaSerie(2) },
                { chave: "saldo", rotulo: t("Saldo"), valor: daCasa?.saldo_cents ?? 0, exibicao: formatCents(daCasa?.saldo_cents ?? 0, moedaDaOrg), cor: "var(--color-primary)" },
              ]}
            />
          )}
        </CartaoDoPainel>
        <CartaoDoPainel
          data-testid="vence-nos-proximos-dias"
          titulo={t("Vence nos próximos dias")}
          subtitulo={t("Os próximos títulos em aberto.")}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1 font-mono text-[11px] font-medium tracking-[.08em] text-text-subtle uppercase">{t("A receber")}</p>
              {proximaLista(proximosReceber.data, "/app/financeiro/a-receber", "proximos-a-receber")}
            </div>
            <div>
              <p className="mb-1 font-mono text-[11px] font-medium tracking-[.08em] text-text-subtle uppercase">{t("A pagar")}</p>
              {proximaLista(proximosPagar.data, "/app/financeiro/a-pagar", "proximos-a-pagar")}
            </div>
          </div>
        </CartaoDoPainel>
      </div>
      {modal}
    </div>
  );
}
