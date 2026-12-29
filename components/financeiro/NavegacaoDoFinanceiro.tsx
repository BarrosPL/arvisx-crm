"use client";
/**
 * A NAVEGAÇÃO INTERNA DO FINANCEIRO (fase 1, decisão do Lucas em 30/12/2026):
 * um item só no menu lateral e as sete telas trocadas aqui dentro.
 *
 *  - Computador: a faixa de abas no topo da área de conteúdo (`.fin-nav` do
 *    protótipo `docs/arvisx/prototipo/financeiro`), rótulo "Financeiro" à
 *    esquerda, a aba da tela atual com `aria-current="page"`, a contagem de
 *    vencidos em A receber e A pagar e a etiqueta "módulo" em Honorários.
 *  - Celular: o cabeçalho troca o título por "Financeiro / <tela> ▾"
 *    (portal no `TopBar`), que abre a folha "Financeiro" com as mesmas telas e
 *    os vencidos de cada uma. A busca e o Vix continuam no cabeçalho.
 *
 * As abas são as que esta pessoa alcança (`useDestinosVisiveis`), na ordem do
 * protótipo. A contagem de vencidos vem do servidor (`/lancamentos/totais`),
 * nunca da página que a tela tem à vista.
 */
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";

import { useDestinosVisiveis } from "@/components/shell/areas-visiveis";
import { ALVO_DO_TITULO_TROCAVEL } from "@/components/shell/titulo-trocavel";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import {
  telaAtual,
  telasVisiveis,
  type IdDaTelaDoFinanceiro,
  type TelaDoFinanceiro,
} from "@/lib/financeiro/telas-do-financeiro";
import type { TotaisDaSelecao } from "@/lib/financeiro/saldos";
import {
  ArrowCircleDown,
  ArrowCircleUp,
  CaretDown,
  ChartBar,
  ListChecks,
  Money,
  SquaresFour,
  Wallet,
} from "@/lib/ui/icons";
import { useTelaLarga } from "@/lib/ui/tela-larga";
import { cn } from "@/lib/utils";

const ICONE: Record<IdDaTelaDoFinanceiro, ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  visao: SquaresFour,
  receber: ArrowCircleDown,
  pagar: ArrowCircleUp,
  vendas: Money,
  honorarios: Wallet,
  relatorios: ChartBar,
  ajustes: ListChecks,
};

/** Quantos títulos venceram, por direção (a soma de QUANTIDADES entre moedas; dinheiro nunca). */
export function useVencidosDoFinanceiro(ligado: boolean): { in: number; out: number } {
  const ler = (direcao: "in" | "out") => async () =>
    (await apiClient.get<{ data: TotaisDaSelecao }>(`/api/v1/financeiro/lancamentos/totais?direction=${direcao}`))
      .data.por_moeda.reduce((n, m) => n + m.vencido_qtd, 0);
  const aReceber = useQuery({ queryKey: ["lancamentos", "totais", "vencidos", "in"], queryFn: ler("in"), enabled: ligado });
  const aPagar = useQuery({ queryKey: ["lancamentos", "totais", "vencidos", "out"], queryFn: ler("out"), enabled: ligado });
  return { in: aReceber.data ?? 0, out: aPagar.data ?? 0 };
}

export function NavegacaoDoFinanceiro() {
  const t = useT();
  const pathname = usePathname() ?? "";
  const { visiveis } = useDestinosVisiveis();
  const telas = telasVisiveis((href) => visiveis.has(href));
  const atual = telaAtual(pathname);
  const vencidos = useVencidosDoFinanceiro(telas.some((x) => x.vencidos));
  const contagem = (tela: TelaDoFinanceiro) => (tela.vencidos ? vencidos[tela.vencidos] : 0);

  return (
    <>
      <nav
        aria-label={t("Telas do Financeiro")}
        data-testid="abas-do-financeiro"
        className="-mx-[var(--respiro-da-pagina-lado)] -mt-[var(--respiro-da-pagina-topo)] mb-1 hidden items-stretch gap-0.5 overflow-x-auto border-b border-border bg-surface px-[var(--respiro-da-pagina-lado)] lg:flex"
      >
        <span className="mr-1.5 flex items-center border-r border-border pr-3.5 font-mono text-[11px] font-medium tracking-[.08em] text-text-subtle uppercase">
          {t("Financeiro")}
        </span>
        {telas.map((tela) => {
          const Icone = ICONE[tela.id];
          const ativa = atual?.id === tela.id;
          const n = contagem(tela);
          return (
            <Link
              key={tela.id}
              href={tela.href}
              aria-current={ativa ? "page" : undefined}
              data-testid={`aba-${tela.id}`}
              className={cn(
                "-mb-px flex h-12 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm font-medium whitespace-nowrap text-text-muted no-underline hover:bg-surface-elevated hover:text-text",
                ativa && "border-ouro font-semibold text-text [&>svg]:text-ouro-texto",
              )}
            >
              <Icone className="size-[17px]" aria-hidden />
              {t(tela.label)}
              {n > 0 ? (
                <span
                  className="rounded-full bg-error px-1.5 text-[11px] leading-[18px] font-semibold text-white"
                  title={t("vencidos")}
                >
                  {n}
                </span>
              ) : null}
              {tela.modulo ? (
                <span className="rounded-[4px] border border-border px-1 text-[10px] text-text-subtle">
                  {t("módulo")}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
      <SeletorNoCelular telas={telas} atual={atual} contagem={contagem} />
    </>
  );
}

/** O "Financeiro / <tela> ▾" do cabeçalho do celular e a folha com as telas. */
function SeletorNoCelular({
  telas,
  atual,
  contagem,
}: {
  telas: TelaDoFinanceiro[];
  atual: TelaDoFinanceiro | null;
  contagem: (tela: TelaDoFinanceiro) => number;
}) {
  const t = useT();
  const telaLarga = useTelaLarga();
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (telaLarga !== false) return setAlvo(null);
    setAlvo(document.getElementById(ALVO_DO_TITULO_TROCAVEL));
  }, [telaLarga]);
  if (!alvo) return null;
  return createPortal(
    <Sheet>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label={t("Trocar de tela do Financeiro")}
          data-testid="seletor-do-financeiro"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-1 text-left"
        >
          <span className="min-w-0">
            <small className="block text-[11px] font-medium text-text-subtle">{t("Financeiro")}</small>
            <span className="block truncate font-display text-lg leading-tight font-[650] text-text">
              {atual ? t(atual.label) : t("Financeiro")}
            </span>
          </span>
          <CaretDown className="size-5 shrink-0 text-text-muted" aria-hidden />
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" className="gap-1 px-4 pt-7 pb-[max(16px,env(safe-area-inset-bottom,0px))]">
        <SheetTitle className="pb-2 text-[19px]">{t("Financeiro")}</SheetTitle>
        <nav aria-label={t("Telas do Financeiro")} className="flex flex-col" data-testid="folha-do-financeiro">
          {telas.map((tela) => {
            const Icone = ICONE[tela.id];
            const ativa = atual?.id === tela.id;
            const n = contagem(tela);
            return (
              <SheetClose asChild key={tela.id}>
                <Link
                  href={tela.href}
                  aria-current={ativa ? "page" : undefined}
                  className={cn(
                    "flex min-h-12 items-center gap-3 border-b border-border px-1 text-[15px] text-text no-underline",
                    ativa && "font-semibold [&>svg]:text-ouro-texto",
                  )}
                >
                  <Icone className="size-5 text-text-subtle" aria-hidden />
                  {t(tela.label)}
                  {n > 0 ? (
                    <Badge variant="error" className="ml-auto">
                      {n} {n === 1 ? t("vencido") : t("vencidos")}
                    </Badge>
                  ) : null}
                </Link>
              </SheetClose>
            );
          })}
        </nav>
      </SheetContent>
    </Sheet>,
    alvo,
  );
}
