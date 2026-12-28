"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { FileText, MagnifyingGlass, Plus } from "@phosphor-icons/react";

import { CONFIGURAR_PROPOSTAS, ConfigurarDaArea } from "@/components/area/ConfigurarDaArea";
import { ConfigurarNoTopo } from "@/components/crm-celular/ConfigurarNoTopo";
import { BotaoFlutuante } from "@/components/shell/BotaoFlutuante";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { Chip } from "@/components/ui/chip";
import { Contadores, type Contador } from "@/components/ui/contadores";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { Paginacao } from "@/components/ui/paginacao";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import type { ApiSuccess } from "@/lib/api/wrappers";
import { formatCentsSemCentavos } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { ProposalStatus } from "@/lib/propostas/tipos";

interface PropostaResumo {
  id: string;
  titulo: string;
  status: ProposalStatus;
  total_cents: number;
  moeda: string;
  numero: number | null;
  ano: number | null;
  versao: number;
  valid_until?: string | null;
  created_at: string;
  updated_at?: string | null;
  decided_at?: string | null;
  drafted_by_agent_id: string | null;
  /** Nome do cliente (contato da proposta), sob o título como no protótipo. */
  cliente?: { name: string | null } | null;
  /** Situação da mensagem que levou a proposta: `read` = o cliente abriu. */
  mensagem?: { status: string | null } | null;
}

/**
 * O status vira etiqueta com a cor do protótipo (`PS` em `completo-crm.js`).
 * "Vista pelo cliente" (ouro) e "Vence amanhã" (erro) são estados da proposta
 * ENVIADA que o protótipo mostra no lugar de "Enviada": o primeiro quando a
 * mensagem da proposta foi lida no WhatsApp, o segundo quando a validade é
 * amanhã.
 */
const VARIANTE_DO_STATUS: Record<ProposalStatus, NonNullable<BadgeProps["variant"]>> = {
  rascunho: "neutral",
  enviando: "info",
  enviada: "info",
  aceita: "success",
  recusada: "error",
  vencida: "warning",
  cancelada: "neutral",
  substituida: "neutral",
};

type Filtro = "todas" | "rascunhos" | "enviadas" | "aceitas" | "vencidas";

function aguardaRevisao(p: PropostaResumo): boolean {
  return p.status === "rascunho" && p.drafted_by_agent_id !== null;
}

function foiLida(p: PropostaResumo): boolean {
  return p.mensagem?.status === "read";
}

/** Rascunho da IA primeiro — é o que espera uma decisão; o resto na ordem da rota (mais novo primeiro). */
function ordenarParaRevisao(lista: PropostaResumo[]): PropostaResumo[] {
  return [...lista.filter(aguardaRevisao), ...lista.filter((p) => !aguardaRevisao(p))];
}

/** Hoje no relógio do navegador, como `YYYY-MM-DD` — a régua de `valid_until`. */
function diaISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function somaNaMesmaMoeda(lista: PropostaResumo[], moedaPadrao: string) {
  const moedas = new Set(lista.map((p) => p.moeda));
  if (moedas.size > 1) return null;
  return { cents: lista.reduce((soma, p) => soma + p.total_cents, 0), moeda: lista[0]?.moeda ?? moedaPadrao };
}

/**
 * Os quatro números do topo do protótipo, todos do banco:
 *
 * - "Em aberto": soma do que foi ENVIADO e espera resposta (Enviada e
 *   Enviando). Com moedas diferentes a soma não tem sentido e mostra "—".
 * - "Abertas pelo cliente": das enviadas, quantas tiveram a mensagem da
 *   proposta lida no WhatsApp ("3 de 4").
 * - "Aceitas em <mês>": soma das aceitas cuja decisão caiu no mês corrente,
 *   com a variação sobre o mês anterior.
 * - "Vencem esta semana": enviadas com validade entre hoje e daqui a 7 dias.
 */
function numerosDoTopo(lista: PropostaResumo[], hoje: Date) {
  const moedaPadrao = lista[0]?.moeda ?? "BRL";
  const abertas = lista.filter((p) => p.status === "enviada" || p.status === "enviando");
  const emAberto = somaNaMesmaMoeda(abertas, moedaPadrao);
  const lidas = abertas.filter(foiLida).length;

  const mesDe = (iso: string) => {
    const d = new Date(iso);
    return d.getFullYear() * 12 + d.getMonth();
  };
  const esteMes = hoje.getFullYear() * 12 + hoje.getMonth();
  const aceitas = lista.filter((p) => p.status === "aceita" && typeof p.decided_at === "string");
  const doMes = aceitas.filter((p) => mesDe(p.decided_at as string) === esteMes);
  const doAnterior = aceitas.filter((p) => mesDe(p.decided_at as string) === esteMes - 1);
  const aceitasNoMes = somaNaMesmaMoeda(doMes, moedaPadrao);
  const anterior = somaNaMesmaMoeda(doAnterior, moedaPadrao);
  const variacao =
    aceitasNoMes && anterior && anterior.cents > 0 && anterior.moeda === aceitasNoMes.moeda
      ? Math.round(((aceitasNoMes.cents - anterior.cents) / anterior.cents) * 100)
      : null;

  const inicio = diaISO(hoje);
  const fim = diaISO(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 7));
  const vencemNaSemana = lista.filter(
    (p) => p.status === "enviada" && typeof p.valid_until === "string" && p.valid_until >= inicio && p.valid_until <= fim,
  ).length;
  return { emAberto, lidas, enviadas: abertas.length, aceitasNoMes, variacao, vencemNaSemana };
}

/** "2026-148" do protótipo; versão só aparece a partir da segunda. */
function numeroDaProposta(p: PropostaResumo): string | null {
  if (p.numero === null || p.ano === null) return null;
  return `${p.ano}-${String(p.numero).padStart(3, "0")}${p.versao > 1 ? ` v${p.versao}` : ""}`;
}

function passaNoFiltro(p: PropostaResumo, filtro: Filtro): boolean {
  if (filtro === "rascunhos") return p.status === "rascunho";
  if (filtro === "enviadas") return p.status === "enviada" || p.status === "enviando";
  if (filtro === "aceitas") return p.status === "aceita";
  if (filtro === "vencidas") return p.status === "vencida";
  return true;
}

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function ProposalsClient({ podeCriar }: { podeCriar: boolean }) {
  const t = useT();
  const tagDeIdioma = useTagDeIdioma();
  const statusLabels: Record<ProposalStatus, string> = {
    rascunho: t("Rascunho"),
    enviando: t("Enviando"),
    enviada: t("Enviada"),
    aceita: t("Aceita"),
    recusada: t("Recusada"),
    vencida: t("Vencida"),
    cancelada: t("Cancelada"),
    substituida: t("Substituída"),
  };
  const [propostas, setPropostas] = useState<PropostaResumo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(20);
  const [total, setTotal] = useState(0);
  const [ordem, setOrdem] = useState<"prioridade" | "titulo" | "status" | "total_cents">(
    "prioridade",
  );
  const [direcao, setDirecao] = useState<"asc" | "desc">("asc");

  function ordenar(coluna: "titulo" | "status" | "total_cents") {
    setDirecao(ordem === coluna && direcao === "asc" ? "desc" : "asc");
    setOrdem(coluna);
    setPagina(1);
    setCarregando(true);
    setErro(false);
  }

  useEffect(() => {
    const controller = new AbortController();

    apiClient
      .get<ApiSuccess<PropostaResumo[]>>(
        `/api/v1/proposals?${new URLSearchParams({ page: String(pagina), limit: String(tamanho), order_by: ordem, order_dir: direcao })}`,
        {
          signal: controller.signal,
        },
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        const n = res.meta?.total ?? res.data.length;
        const ultima = Math.max(1, Math.ceil(n / tamanho));
        if (pagina > ultima) {
          setPagina(ultima);
          return;
        }
        setTotal(n);
        setPropostas(ordem === "prioridade" ? ordenarParaRevisao(res.data) : res.data);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setErro(true);
        showApiError(error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCarregando(false);
      });

    return () => controller.abort();
  }, [tentativa, pagina, tamanho, ordem, direcao]);

  const hoje = new Date();
  // Celular (protótipo `mobile-novo`, `#/propostas`): engrenagem no cabeçalho,
  // "Nova proposta" no botão flutuante, busca e chips antes dos números e uma
  // lista de cartões no lugar da tabela. No computador nada muda.
  const celular = useTelaDeCelular();
  const numeros = numerosDoTopo(propostas, hoje);
  const amanha = diaISO(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1));
  const nomeDoMes = new Intl.DateTimeFormat(tagDeIdioma, { month: "long" }).format(hoje);

  const visiveis = useMemo(() => {
    const termo = semAcento(busca.trim());
    return propostas.filter((p) => {
      if (!passaNoFiltro(p, filtro)) return false;
      if (!termo) return true;
      const alvo = semAcento(`${p.titulo} ${p.cliente?.name ?? ""} ${numeroDaProposta(p) ?? ""}`);
      return alvo.includes(termo);
    });
  }, [propostas, busca, filtro]);

  function atualizada(p: PropostaResumo): string {
    const iso = p.updated_at ?? p.created_at;
    const d = new Date(iso);
    const dias = Math.floor(
      (new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime() -
        new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
        86_400_000,
    );
    if (dias <= 0) return t("hoje");
    if (dias === 1) return t("ontem");
    if (dias < 7) return t("esta semana");
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
  }

  function etiqueta(p: PropostaResumo) {
    if (aguardaRevisao(p)) {
      return (
        <Badge variant="neutral" className="border-transparent bg-ouro-fundo text-ouro-texto">
          {t("Aguardando revisão")}
        </Badge>
      );
    }
    if (p.status === "enviada" && p.valid_until === amanha) {
      return <Badge variant="error">{t("Vence amanhã")}</Badge>;
    }
    if (p.status === "enviada" && foiLida(p)) {
      return (
        <Badge variant="neutral" className="border-transparent bg-ouro-fundo text-ouro-texto">
          {t("Vista pelo cliente")}
        </Badge>
      );
    }
    return <Badge variant={VARIANTE_DO_STATUS[p.status]}>{statusLabels[p.status]}</Badge>;
  }

  const contadores: Contador[] = [
    {
      rotulo: t("Em aberto"),
      valor: numeros.emAberto ? formatCentsSemCentavos(numeros.emAberto.cents, numeros.emAberto.moeda) : "—",
    },
    {
      rotulo: t("Abertas pelo cliente"),
      valor: `${numeros.lidas} ${t("de")} ${numeros.enviadas}`,
      testId: "propostas-abertas-pelo-cliente",
    },
    {
      rotulo: `${t("Aceitas em")} ${nomeDoMes}`,
      valor: numeros.aceitasNoMes ? formatCentsSemCentavos(numeros.aceitasNoMes.cents, numeros.aceitasNoMes.moeda) : "—",
      nota: numeros.variacao !== null ? `${numeros.variacao > 0 ? "+" : ""}${numeros.variacao}%` : undefined,
      tom: numeros.variacao !== null ? (numeros.variacao >= 0 ? "alta" : "baixa") : undefined,
    },
    { rotulo: t("Vencem esta semana"), valor: numeros.vencemNaSemana },
  ];

  const chips: Array<[Filtro, string]> = [
    ["todas", t("Todas")],
    ["rascunhos", t("Rascunhos")],
    ["enviadas", t("Enviadas")],
    ["aceitas", t("Aceitas")],
    ["vencidas", t("Vencidas")],
  ];

  return (
    <div className="w-full space-y-4 max-lg:flex max-lg:flex-col max-lg:gap-4 max-lg:space-y-0 lg:space-y-6">
      {celular && (
        <>
          <ConfigurarNoTopo area="propostas" />
          {podeCriar ? (
            <BotaoFlutuante href="/app/proposals/novo" rotulo={t("Nova proposta")} data-testid="nova-proposta-no-celular" />
          ) : null}
        </>
      )}
      <CabecalhoDaPagina
        titulo={t("Propostas")}
        sub={
          celular
            ? t("Quem abriu, quem aceitou e o que está vencendo")
            : t("Acompanhe quem abriu, quem aceitou e o que está vencendo.")
        }
        acoes={
          celular ? undefined : <>
            <ConfigurarDaArea itens={CONFIGURAR_PROPOSTAS} area="Propostas" testId="configurar-propostas" />
            {podeCriar ? (
              <Button asChild>
                <Link href="/app/proposals/novo">
                  <Plus size={16} weight="bold" aria-hidden />
                  <span>{t("Nova proposta")}</span>
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {carregando ? (
        // Skeleton no lugar dos números e da tabela, como a tela pronta.
        <div role="status" aria-label={t("Carregando…")} className="space-y-6">
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[86px] rounded-md" />
            ))}
          </div>
          <div className="space-y-px overflow-hidden rounded-md border border-border bg-surface">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 rounded-none" />
            ))}
          </div>
          <span className="sr-only">{t("Carregando…")}</span>
        </div>
      ) : erro ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md border border-error/30 bg-error-bg px-3.5 py-3 text-sm"
        >
          <p className="flex-1">{t("Falha ao listar propostas.")}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setErro(false);
              setCarregando(true);
              setTentativa((atual) => atual + 1);
            }}
          >
            {t("Tentar novamente")}
          </Button>
        </div>
      ) : propostas.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-md border border-border bg-surface px-6 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-surface-elevated text-text-muted">
            <FileText size={24} weight="duotone" aria-hidden />
          </span>
          <p className="font-display text-lg font-semibold">{t("Nenhuma proposta cadastrada ainda.")}</p>
          {podeCriar ? (
            <Button asChild>
              <Link href="/app/proposals/novo">{t("Nova proposta")}</Link>
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <div data-testid="numeros-das-propostas" className="max-lg:order-2">
{/* No protótipo os quatro cartões têm a altura do que tem a linha "+12%"
                (~102px) mesmo sem ela; sem nenhuma variação no app eles ficariam com
                80px. O `min-h` reproduz a linha da grade do protótipo. */}
            <Contadores
              itens={contadores}
              rotulo={t("Números das propostas")}
              className="lg:grid-cols-[repeat(4,minmax(0,172px))] lg:[&>div]:min-h-[102px]"
            />
          </div>

          {/* `.toolbar` do protótipo: busca à esquerda e os chips de situação. */}
          <div className="flex flex-wrap items-center gap-2 max-lg:order-1">
            <div className="relative w-full sm:w-[360px]">
              <MagnifyingGlass
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
                aria-hidden
              />
              <Input
                type="search"
                placeholder={t("Buscar proposta…")}
                aria-label={t("Buscar proposta…")}
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="h-10 w-full border-transparent bg-surface-elevated pl-9 hover:border-border-strong"
              />
            </div>
            <div
              role="group"
              aria-label={t("Situação")}
              className="flex flex-wrap items-center gap-2 max-lg:grid max-lg:w-full max-lg:grid-cols-6"
            >
              {chips.map(([valor, rotulo], i) => (
                <Chip
                  key={valor}
                  className={cn("max-lg:min-h-9 max-lg:justify-center", i < 3 ? "max-lg:col-span-2" : "max-lg:col-span-3")}
                  ligado={filtro === valor}
                  contagem={valor === "todas" ? propostas.length : null}
                  onClick={() => setFiltro(valor)}
                >
                  {rotulo}
                </Chip>
              ))}
            </div>
          </div>

          {celular ? (
            <ul data-testid="propostas-no-celular" className="order-3 flex flex-col gap-2.5">
              {visiveis.length === 0 ? (
                <li className="rounded-[16px] border border-border bg-surface px-4 py-6 text-center text-sm text-text-muted">
                  {t("Nenhuma proposta com este filtro.")}
                </li>
              ) : (
                visiveis.map((p) => {
                  const numero = numeroDaProposta(p);
                  const linha = [p.cliente?.name, numero ? `${t("nº")} ${numero}` : null].filter(Boolean).join(" · ");
                  return (
                    <li key={p.id}>
                      <Link
                        href={`/app/proposals/${p.id}`}
                        className="flex gap-3 rounded-[16px] border border-border bg-surface p-3 text-text no-underline active:bg-surface-elevated"
                      >
                        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-surface-elevated text-text-muted">
                          <FileText size={20} aria-hidden />
                        </span>
                        <span className="grid min-w-0 flex-1 gap-1">
                          <span className="flex items-start gap-2">
                            <b className="min-w-0 flex-1 text-[15px] leading-snug font-semibold">{p.titulo}</b>
                            <span className="shrink-0 text-[15px] tabular-nums">
                              {formatCentsSemCentavos(p.total_cents, p.moeda)}
                            </span>
                          </span>
                          {linha && <small className="truncate text-[13px] text-text-muted">{linha}</small>}
                          <span className="flex flex-wrap items-center gap-2 text-[13px] text-text-muted">
                            {etiqueta(p)}
                            <span>{atualizada(p)}</span>
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })
              )}
            </ul>
          ) : (
          <div className="overflow-x-auto rounded-md border border-border bg-surface">
            <table className="w-full text-sm max-lg:block">
              <thead className="max-lg:hidden">
                <tr className="border-b border-border text-left text-xs text-text-muted">
                  <th scope="col" className="px-4 py-2.5 font-semibold">{t("Número")}</th>
                  <th
                    scope="col"
                    className="px-4 py-2.5 font-semibold"
                    aria-sort={
                      ordem === "titulo" ? (direcao === "asc" ? "ascending" : "descending") : "none"
                    }
                  >
                    <button type="button" onClick={() => ordenar("titulo")}>
                      {t("Título")} {ordem === "titulo" ? (direcao === "asc" ? "↑" : "↓") : "↕"}
                    </button>
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2.5 font-semibold"
                    aria-sort={
                      ordem === "status" ? (direcao === "asc" ? "ascending" : "descending") : "none"
                    }
                  >
                    <button type="button" onClick={() => ordenar("status")}>
                      {t("Status")} {ordem === "status" ? (direcao === "asc" ? "↑" : "↓") : "↕"}
                    </button>
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold">{t("Valor")}</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">{t("Atualizada")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border max-lg:block">
                {visiveis.length === 0 ? (
                  <tr className="max-lg:block">
                    <td colSpan={5} className="px-4 py-6 text-center text-text-muted max-lg:block">
                      {t("Nenhuma proposta com este filtro.")}
                    </td>
                  </tr>
                ) : (
                  visiveis.map((p) => {
                    const numero = numeroDaProposta(p);
                    return (
                      <tr
                        key={p.id}
                        className="max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-3 max-lg:px-3 max-lg:py-2"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-[13px] max-lg:p-0 max-lg:text-xs">
                          {numero ?? <span className="text-text-subtle">—</span>}
                        </td>
                        <td className="px-4 py-3 max-lg:order-first max-lg:basis-full max-lg:p-0">
                          <Link
                            href={`/app/proposals/${p.id}`}
                            className="font-semibold underline-offset-4 hover:underline max-lg:flex max-lg:min-h-11 max-lg:items-center"
                          >
                            {p.titulo}
                          </Link>
                          {p.cliente?.name ? (
                            <div className="text-[13px] text-text-muted">{p.cliente.name}</div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 max-lg:p-0 max-lg:text-xs">{etiqueta(p)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums max-lg:p-0 max-lg:text-xs">
                          {formatCentsSemCentavos(p.total_cents, p.moeda)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[13px] text-text-muted max-lg:p-0 max-lg:text-xs">
                          {atualizada(p)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          )}
          <Paginacao
            className="order-4"
            pagina={pagina}
            totalDePaginas={Math.max(1, Math.ceil(total / tamanho))}
            total={total}
            tamanho={tamanho}
            onPagina={(n) => {
              setCarregando(true);
              setPagina(n);
            }}
            onTamanho={(n) => {
              setCarregando(true);
              setPagina(1);
              setTamanho(n);
            }}
          />
        </>
      )}
    </div>
  );
}
