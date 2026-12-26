"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CaretLeft } from "@phosphor-icons/react";
import { Loader2 } from "lucide-react";

import { CONFIGURAR_PROPOSTAS, ConfigurarDaArea } from "@/components/area/ConfigurarDaArea";
import { ConfigurarNaFolha } from "@/components/crm-celular/ConfigurarNaFolha";
import { BarraDaSubtela } from "@/components/shell/BarraDaSubtela";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import type { ApiSuccess } from "@/lib/api/wrappers";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import type { NegocioParaProposta } from "@/lib/propostas/buscar-negocios";

interface NewProposalClientProps {
  initialLeads: NegocioParaProposta[];
  /** O negócio da ficha de onde a pessoa veio, mesmo fora da lista inicial. */
  preselectedLead: NegocioParaProposta | null;
  /** `YYYY-MM-DD`, já na validade e no fuso da organização. */
  validadePadrao: string;
  /** Descartar rascunho é de gestor, como na rota. */
  podeDescartar: boolean;
  podeConfigurarTelefones?: boolean;
}

export function NewProposalClient({
  initialLeads,
  preselectedLead,
  validadePadrao,
  podeDescartar,
  podeConfigurarTelefones = false,
}: NewProposalClientProps) {
  const t = useT();
  const router = useRouter();

  const [selecionado, setSelecionado] = useState<NegocioParaProposta | null>(preselectedLead);
  const [situacaoResponsavel, setSituacaoResponsavel] = useState<string | null>(null);
  const [buscaLead, setBuscaLead] = useState("");
  const [resultado, setResultado] = useState<NegocioParaProposta[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [buscaFalhou, setBuscaFalhou] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [validUntil, setValidUntil] = useState(validadePadrao);
  const [condicoes, setCondicoes] = useState("");
  const [criando, setCriando] = useState(false);
  const [rascunhoAbertoId, setRascunhoAbertoId] = useState<string | null>(null);

  const leadId = selecionado?.id ?? "";
  const termo = buscaLead.trim();
  const semNegocios = initialLeads.length === 0 && !preselectedLead;

  useEffect(() => {
    if (!leadId) return;
    const controller = new AbortController();
    apiClient.get<ApiSuccess<{ situacao: string }>>(`/api/v1/proposals/negocios/${leadId}/responsavel`, { signal: controller.signal })
      .then((res) => { if (!controller.signal.aborted) setSituacaoResponsavel(res.data.situacao); })
      .catch(() => { if (!controller.signal.aborted) setSituacaoResponsavel(null); });
    return () => { controller.abort(); };
  }, [leadId]);

  function aoDigitarBusca(valor: string) {
    const mudou = valor.trim() !== termo;
    setBuscaLead(valor);
    if (!mudou) return;
    setResultado(null);
    setBuscaFalhou(false);
    setBuscando(valor.trim() !== "");
  }

  // A busca vai ao servidor: a lista inicial é só uma amostra dos mais recentes.
  useEffect(() => {
    if (termo === "") return;
    const controller = new AbortController();
    const espera = setTimeout(() => {
      apiClient
        .get<ApiSuccess<NegocioParaProposta[]>>(
          `/api/v1/proposals/negocios?q=${encodeURIComponent(termo)}`,
          { signal: controller.signal },
        )
        .then((res) => {
          if (controller.signal.aborted) return;
          setResultado(res.data);
          setBuscando(false);
        })
        .catch((erro: unknown) => {
          if (controller.signal.aborted) return;
          setBuscando(false);
          setBuscaFalhou(true);
          showApiError(erro);
        });
    }, 300);
    return () => {
      clearTimeout(espera);
      controller.abort();
    };
  }, [termo]);

  const encontrados = termo === "" ? initialLeads : (resultado ?? []);
  // O escolhido continua na lista mesmo fora da busca, senão o Select o apaga.
  const opcoes =
    selecionado && !encontrados.some((l) => l.id === selecionado.id)
      ? [selecionado, ...encontrados]
      : encontrados;

  function getLeadLabel(lead: NegocioParaProposta): string {
    const nomeContato = rotuloDoContato(lead.contact);
    const tituloNegocio = lead.title ? `${lead.title} — ` : "";
    return `${tituloNegocio}${nomeContato}`;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await criar();
  }

  async function criar() {
    if (!leadId) {
      alert(t("Por favor, selecione o negócio associado à proposta."));
      return;
    }

    const trimmedTitulo = titulo.trim();
    if (!trimmedTitulo) {
      alert(t("Por favor, informe o título da proposta."));
      return;
    }

    setCriando(true);
    try {
      const res = await apiClient.post<ApiSuccess<{ id: string }>>("/api/v1/proposals", {
        lead_id: leadId,
        titulo: trimmedTitulo,
        valid_until: validUntil || undefined,
        condicoes: condicoes.trim() || undefined,
        itens: [],
      });

      // Redireciona para o editor da proposta recém-criada
      router.push(`/app/proposals/${res.data.id}`);
    } catch (err) {
      setCriando(false);
      const aberto = err instanceof ApiError && err.status === 409 ? err.details?.rascunho_aberto_id : undefined;
      if (typeof aberto === "string") {
        setRascunhoAbertoId(aberto);
        return;
      }
      showApiError(err);
    }
  }

  async function descartarECriar() {
    if (!rascunhoAbertoId) return;
    setCriando(true);
    try {
      await apiClient.delete(`/api/v1/proposals/${rascunhoAbertoId}`);
    } catch (err) {
      setCriando(false);
      showApiError(err);
      return;
    }
    setRascunhoAbertoId(null);
    await criar();
  }

  const celular = useTelaDeCelular();
  return (
    <div className="w-full max-w-[680px] space-y-6 max-lg:pb-24">
      {/* Cabeçalho do protótipo: volta à lista e o título grande da página. */}
      <div className="space-y-3">
        <Button variant="ghost" size="sm" asChild className={celular ? "hidden" : undefined}>
          <Link href="/app/proposals" className="flex items-center gap-1.5 font-semibold text-text">
            <CaretLeft size={14} weight="bold" aria-hidden />
            <span>{t("Voltar às propostas")}</span>
          </Link>
        </Button>
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <h1 className={celular ? "sr-only" : "min-w-[240px] flex-1 font-display text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]"}>
            {t("Nova Proposta Comercial")}
          </h1>
          <div className="max-lg:hidden">
            <ConfigurarDaArea itens={CONFIGURAR_PROPOSTAS} area="Propostas" />
          </div>
          {/* Celular: a barra da sub-tela da casca (voltar, título no meio) e
              Configurar no "…", a mesma porta do computador. */}
          {celular && (
            <BarraDaSubtela
              voltar={{ href: "/app/proposals", rotulo: t("Voltar às propostas") }}
              titulo={t("Nova proposta comercial")}
              menu={<ConfigurarNaFolha area="propostas" />}
            />
          )}
        </header>
      </div>

      <Card>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4 p-5 pt-6">
            {/* Fidelidade 22/12: o quadro "Como funciona" saiu (o protótipo não
                tem); a mesma ideia está na dica de "Lead encontrado". */}
            {semNegocios ? (
              <div
                role="alert"
                className="rounded-lg border border-warning/40 bg-warning-bg p-4 text-sm text-text"
              >
                <p className="font-medium">
                  {t("Nenhum negócio elegível encontrado")}
                </p>
                <p className="mt-1">
                  {t(
                    "A proposta nasce de um negócio do funil com um cliente (contato) ligado. Crie o negócio no funil primeiro e depois volte aqui.",
                  )}
                </p>
                <Link href="/app/kanban" className="mt-2 inline-block font-medium underline underline-offset-4">
                  {t("Abrir os funis")}
                </Link>
              </div>
            ) : null}

            {/* Seleção do Negócio (Lead) */}
            <div className="space-y-2">
              <Label htmlFor="lead-busca" className="text-[13px] font-semibold">{t("Lead")}</Label>

              {!semNegocios ? (
                <div>
                  <Input
                    id="lead-busca"
                    type="search"
                    placeholder={t("Filtrar lead por título, cliente ou telefone…")}
                    value={buscaLead}
                    onChange={(e) => aoDigitarBusca(e.target.value)}
                    className="text-sm"
                    disabled={criando}
                  />
                </div>
              ) : null}

            </div>

            <div className="space-y-2">
              <Label htmlFor="lead-select" className="text-[13px] font-semibold">{t("Lead encontrado")}</Label>
              <Select
                value={leadId}
                onValueChange={(id) => { setSituacaoResponsavel(null); setSelecionado(opcoes.find((l) => l.id === id) ?? null); }}
                disabled={criando || semNegocios}
              >
                <SelectTrigger id="lead-select" className="w-full">
                  <SelectValue placeholder={t("Selecione o lead...")} />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {opcoes.map((lead) => (
                    <SelectItem key={lead.id} value={lead.id}>
                      {getLeadLabel(lead)}
                    </SelectItem>
                  ))}
                  {opcoes.length === 0 ? (
                    <div className="p-3 text-center text-sm text-muted-foreground">
                      {buscando ? t("Buscando…") : t("Nenhum negócio encontrado com este filtro.")}
                    </div>
                  ) : null}
                </SelectContent>
              </Select>
              {situacaoResponsavel === "sem_whatsapp" ? (
                <p role="status" className="text-sm text-amber-700">
                  {t("O responsável pelo negócio está sem WhatsApp cadastrado. Se o modelo usar esse número, será necessário preenchê-lo antes do envio.")}{" "}
                  {podeConfigurarTelefones ? <Link className="underline" href="/app/ai/cases/avisos">{t("Cadastrar telefone da equipe")}</Link> : t("Peça a uma pessoa administradora para cadastrá-lo.")}
                </p>
              ) : null}
              {termo !== "" && !buscaFalhou ? (
                <p role="status" className="text-xs text-muted-foreground">
                  {buscando
                    ? t("Buscando…")
                    : encontrados.length === 0
                      ? t("Nenhum negócio encontrado com este filtro.")
                      : t("Negócios encontrados: {n}.").replace("{n}", String(encontrados.length))}
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {t("A proposta será vinculada ao lead e ao contato correspondente.")}
              </p>
            </div>

            {/* Título da Proposta */}
            <div className="space-y-2">
              <Label htmlFor="titulo-input" className="text-[13px] font-semibold">
                {t("Título da proposta")}
              </Label>
              <Input
                id="titulo-input"
                type="text"
                placeholder={t("Ex.: Proposta de Prestação de Serviços, Orçamento Especial")}
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                maxLength={200}
                required
                disabled={criando}
                autoFocus
              />
              <p className="text-xs text-muted-foreground">
                {t("Identificação que aparecerá para o cliente e na lista de propostas.")}
              </p>
            </div>

            {/* Data de Validade */}
            <div className="space-y-2">
              <Label htmlFor="valid-until-input" className="text-[13px] font-semibold">{t("Validade da proposta")}</Label>
              <Input
                id="valid-until-input"
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                disabled={criando}
              />
              <p className="text-xs text-muted-foreground">
                {t("Data limite até a qual os valores e condições são garantidos.")}
              </p>
            </div>

            {/* Condições e Observações */}
            <div className="space-y-2">
              <Label htmlFor="condicoes-input" className="text-[13px] font-semibold">{t("Condições de pagamento / Observações")}</Label>
              <Textarea
                id="condicoes-input"
                rows={3}
                placeholder={t(
                  "Ex.: Pagamento em até 3x sem juros no cartão ou 5% de desconto à vista via Pix.",
                )}
                value={condicoes}
                onChange={(e) => setCondicoes(e.target.value)}
                maxLength={4000}
                disabled={criando}
              />
            </div>
          </CardContent>

          {/* Celular (protótipo `mobile-novo`, `#/propostas/nova`): a barra de
              baixo fixa, os dois botões do mesmo tamanho na zona do polegar. */}
          <CardFooter className="flex items-center justify-end gap-2 border-t px-5 py-3 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-[max(var(--rodape-ocupado,0px),env(safe-area-inset-bottom,0px))] max-lg:z-30 max-lg:bg-bg max-lg:px-4 max-lg:[&>*]:flex-1">
            <Button variant="outline" type="button" asChild disabled={criando}>
              <Link href="/app/proposals">{t("Descartar")}</Link>
            </Button>

            <Button
              type="submit"
              disabled={criando || !leadId || !titulo.trim() || semNegocios}
            >
              {criando ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {t("Criando proposta…")}
                </>
              ) : (
                t("Criar e abrir editor")
              )}
            </Button>
          </CardFooter>
        </form>
      </Card>

      <AlertDialog
        open={rascunhoAbertoId !== null}
        onOpenChange={(aberto) => {
          if (!aberto && !criando) setRascunhoAbertoId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Este negócio já tem um rascunho")}</AlertDialogTitle>
            <AlertDialogDescription>
              {podeDescartar
                ? t("Você pode continuar o rascunho que já existe ou descartá-lo e criar um novo.")
                : t("Continue o rascunho que já existe. Descartar é com um gestor.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={criando}>{t("Cancelar")}</AlertDialogCancel>
            {podeDescartar ? (
              <Button variant="outline" disabled={criando} onClick={() => void descartarECriar()}>
                {t("Descartar e criar novo")}
              </Button>
            ) : null}
            <AlertDialogAction
              disabled={criando}
              onClick={() => router.push(`/app/proposals/${rascunhoAbertoId}`)}
            >
              {t("Abrir rascunho existente")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
