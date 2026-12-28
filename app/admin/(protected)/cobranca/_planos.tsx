"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { CopiarLinkDeCadastroDePlano } from "@/components/cobranca/CopiarLinkDeCadastroDePlano";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { BotaoMaisAcoes } from "@/components/area/FolhaDeOpcoes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { InterfaceEditor } from "@/components/team/InterfaceEditor";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { cadastroExigeEscolhaDePlano } from "@/lib/cobranca/cadastro";
import { TELAS_LIVRES_DO_CATALOGO } from "@/lib/cobranca/rotas-do-plano";
import { MOEDAS, type Intervalo, type Moeda } from "@/lib/cobranca/vocabulario";
import { useIdioma } from "@/lib/i18n/IdiomaProvider";
import { cn } from "@/lib/utils";
import { formatCents, simboloDaMoeda } from "@/lib/money";
import { INTERFACE_COMPLETA, interfaceTemDestino, lerInterface, type InterfaceSettings } from "@/lib/navigation/interface";
import { novoPlanoSchema, PRECO_MINIMO_CENTS, TETOS_DOS_TEXTOS } from "@/lib/schemas/cobranca-plano";

/** Um plano de `cobranca_planos` como a tela o recebe (COLUNAS_DO_PLANO). */
export interface PlanoDaTela {
  id: string;
  nome: string;
  preco_cents: number;
  moeda: Moeda;
  intervalo: Intervalo;
  trial_dias: number;
  max_assentos: number | null;
  max_canais: number | null;
  teto_ia_usd_cents: number | null;
  /** Migration 9825: conversas com IA por ciclo. `null` = sem franquia. */
  franquia_conversas_ia: number | null;
  padrao_no_cadastro: boolean;
  /** false = só o dono atribui (plano negociado): a empresa não o vê nem o escolhe. */
  oferecido_ao_cliente: boolean;
  /** As telas que o plano libera (migration 9802): `preset` + `destinos`. */
  interface_settings: unknown;
  /** Os textos que vendem o plano (migration 9803), escritos aqui pelo dono. */
  descricao_curta: string | null;
  para_quem: string | null;
  destaques: string[] | null;
  limites: string[] | null;
  como_funciona: string | null;
  /** Equipe Completa: os 4 agentes feitos pela equipe da Arvisx. Informativo. */
  inclui_agentes_arvisx: boolean;
  /** Migration 9807: o plano não é vendido por Managed Payments (usa Stripe Tax). */
  fora_do_managed_payments: boolean;
  arquivado_em: string | null;
}

interface Campos {
  nome: string;
  preco: string;
  moeda: Moeda;
  intervalo: Intervalo;
  trial_dias: string;
  max_assentos: string;
  max_canais: string;
  /** Conversas com IA por ciclo; vazio = sem franquia. */
  franquia_conversas_ia: string;
  /** Teto de IA em dólares ("12,50"); vazio = sem teto (a IA do plano fica bloqueada). */
  teto_ia_usd: string;
  /** As telas do plano, no formato do `InterfaceEditor` (só `preset` e `destinos`). */
  telas: InterfaceSettings;
  descricao_curta: string;
  para_quem: string;
  /** Uma frase por linha. */
  destaques: string;
  /** Uma frase por linha. */
  limites: string;
  como_funciona: string;
  inclui_agentes_arvisx: boolean;
  fora_do_managed_payments: boolean;
}

const VAZIO: Campos = { nome: "", preco: "", moeda: "BRL", intervalo: "mes", trial_dias: "15", max_assentos: "", max_canais: "", franquia_conversas_ia: "", teto_ia_usd: "", telas: INTERFACE_COMPLETA,
  descricao_curta: "", para_quem: "", destaques: "", limites: "", como_funciona: "", inclui_agentes_arvisx: false, fora_do_managed_payments: false };

/** A resposta de POST /api/v1/admin/cobranca/planos/sincronizar: o resultado por plano. */
interface Sincronia {
  modo: "teste" | "producao";
  criados: number;
  atualizados: number;
  erros: number;
  resultados: { plano_id: string; nome: string; resultado: "criado" | "atualizado" | "erro"; erro?: string }[];
}

/** Só o que é do plano: `preset` e `destinos` (o resto da interface é da empresa). */
function telasDoPlano(raw: unknown): InterfaceSettings {
  const { preset, destinos } = lerInterface(raw).settings;
  return destinos ? { preset, destinos } : { preset };
}
const AVISO_DE_CAMPOS =
  "Confira os campos do plano: preço a partir de {minimo}, teste grátis de 0 a 90 dias, limites a partir de 1 e teto de IA a partir de US$ 1,00.";

const centavos = (v: string) => Math.round(Number(v.replace(",", ".")) * 100);
const inteiroOuNulo = (v: string) => (v.trim() === "" ? null : Number(v));
const centavosOuNulo = (v: string) => (v.trim() === "" ? null : centavos(v.trim()));
const decimal = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
/** Vazio = sem texto (null), nunca string vazia: o banco recusa. */
const textoOuNulo = (v: string) => (v.trim() === "" ? null : v.trim());
/** Uma frase por linha; linhas vazias não contam. Nenhuma = null. */
const frases = (v: string) => {
  const linhas = v.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== "");
  return linhas.length === 0 ? null : linhas;
};

/**
 * O corpo que as rotas de plano recebem. Campo de limite vazio = sem limite (null).
 * O teto de IA é a exceção que a tela avisa: vazio = sem teto, e plano sem teto
 * BLOQUEIA a IA incluída (`decidirTetoDoPlano`, docs/arvisx/IA-POR-PLANO.md). Quem
 * usa a própria chave de IA não é afetado. Teto e franquia vão sempre no corpo:
 * na edição, voltam do que estava gravado (`camposDe`).
 */
function corpoDoPlano(c: Campos) {
  return {
    nome: c.nome.trim(),
    preco_cents: centavos(c.preco),
    moeda: c.moeda,
    intervalo: c.intervalo,
    trial_dias: Number(c.trial_dias),
    max_assentos: inteiroOuNulo(c.max_assentos),
    max_canais: inteiroOuNulo(c.max_canais),
    franquia_conversas_ia: inteiroOuNulo(c.franquia_conversas_ia),
    teto_ia_usd_cents: centavosOuNulo(c.teto_ia_usd),
    interface_settings: telasDoPlano(c.telas),
    descricao_curta: textoOuNulo(c.descricao_curta),
    para_quem: textoOuNulo(c.para_quem),
    destaques: frases(c.destaques),
    limites: frases(c.limites),
    como_funciona: textoOuNulo(c.como_funciona),
    inclui_agentes_arvisx: c.inclui_agentes_arvisx,
    fora_do_managed_payments: c.fora_do_managed_payments,
  };
}

function camposDe(p: PlanoDaTela): Campos {
  return {
    nome: p.nome,
    preco: decimal(p.preco_cents),
    moeda: p.moeda,
    intervalo: p.intervalo,
    trial_dias: String(p.trial_dias),
    max_assentos: p.max_assentos === null ? "" : String(p.max_assentos),
    max_canais: p.max_canais === null ? "" : String(p.max_canais),
    franquia_conversas_ia: p.franquia_conversas_ia === null ? "" : String(p.franquia_conversas_ia),
    teto_ia_usd: p.teto_ia_usd_cents === null ? "" : decimal(p.teto_ia_usd_cents),
    telas: telasDoPlano(p.interface_settings),
    descricao_curta: p.descricao_curta ?? "",
    para_quem: p.para_quem ?? "",
    destaques: (p.destaques ?? []).join("\n"),
    limites: (p.limites ?? []).join("\n"),
    como_funciona: p.como_funciona ?? "",
    inclui_agentes_arvisx: p.inclui_agentes_arvisx,
    fora_do_managed_payments: p.fora_do_managed_payments === true,
  };
}

/** "Completa", "Simplificada" ou "Personalizada (N áreas)" — o que o plano libera, numa linha. */
function resumoDasTelas(raw: unknown, t: (texto: string) => string): string {
  const { preset, destinos } = telasDoPlano(raw);
  if (destinos) return t("Personalizada ({n} áreas)").replace("{n}", String(destinos.length));
  return preset === "simplificada" ? t("Simplificada") : t("Completa");
}

/**
 * Planos da instalação (spec da cobrança §9, aba Planos): criar, editar,
 * arquivar e marcar o plano do cadastro. Quem recusa de verdade é a rota (e o
 * CHECK); o formulário só evita a ida e volta no erro óbvio.
 */
export function PlanosDaInstalacao({ planos, stripeConectada = false }: { planos: readonly PlanoDaTela[]; stripeConectada?: boolean }) {
  const t = useT();
  const idioma = useIdioma();
  const router = useRouter();
  const [campos, setCampos] = useState<Campos>(VAZIO);
  const [editando, setEditando] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [sincronia, setSincronia] = useState<Sincronia | null>(null);
  const usd = new Intl.NumberFormat(idioma, { style: "currency", currency: "USD" });
  const campo = (k: Exclude<keyof Campos, "intervalo" | "moeda" | "telas" | "inclui_agentes_arvisx" | "fora_do_managed_payments">) => ({
    value: campos[k],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setCampos({ ...campos, [k]: e.target.value }),
  });
  const limite = (n: number | null) => (n === null ? t("sem limite") : String(n));

  async function salvar(e: FormEvent) {
    e.preventDefault();
    const corpo = corpoDoPlano(campos);
    if (!interfaceTemDestino(corpo.interface_settings, "admin")) {
      toast.error(t("Selecione ao menos uma área de trabalho permitida ao papel."));
      return;
    }
    if (!novoPlanoSchema.safeParse(corpo).success) {
      toast.error(t(AVISO_DE_CAMPOS).replace("{minimo}", formatCents(PRECO_MINIMO_CENTS, campos.moeda)));
      return;
    }
    setSalvando(true);
    try {
      if (editando) await apiClient.patch(`/api/v1/admin/cobranca/planos/${editando}`, corpo);
      else await apiClient.post("/api/v1/admin/cobranca/planos", corpo);
      toast.success(t("Plano salvo."));
      setCampos(VAZIO);
      setEditando(null);
      router.refresh();
    } catch (err) {
      showApiError(err);
    } finally {
      setSalvando(false);
    }
  }

  /** Cria ou atualiza na Stripe o produto de cada plano ativo. Repetir é seguro: só atualiza. */
  async function sincronizarProdutos() {
    setSincronizando(true);
    try {
      const res = await apiClient.post<{ data: Sincronia }>("/api/v1/admin/cobranca/planos/sincronizar", {});
      setSincronia(res.data);
      if (res.data.erros > 0) toast.error(t("Alguns produtos não foram sincronizados. Veja o resultado por plano."));
      else toast.success(t("Produtos sincronizados na Stripe."));
    } catch (err) {
      showApiError(err);
    } finally {
      setSincronizando(false);
    }
  }

  async function mudar(id: string, corpo: Record<string, unknown>) {
    try {
      await apiClient.patch(`/api/v1/admin/cobranca/planos/${id}`, corpo);
      router.refresh();
    } catch (err) {
      showApiError(err);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <form onSubmit={salvar} className="space-y-3 rounded-lg border p-4" aria-label={editando ? t("Editar plano") : t("Novo plano")}>
        <h3 className="text-sm font-semibold">{editando ? t("Editar plano") : t("Novo plano")}</h3>
        <div className="space-y-1">
          <Label htmlFor="plano-nome">{t("Nome do plano")}</Label>
          <Input id="plano-nome" maxLength={60} {...campo("nome")} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="plano-preco">
              {t("Preço")} ({simboloDaMoeda(campos.moeda)})
            </Label>
            <Input id="plano-preco" inputMode="decimal" {...campo("preco")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="plano-moeda">{t("Moeda")}</Label>
            {/* Código ISO + símbolo: não se traduz (ver `simboloDaMoeda`). Com assinantes, a rota trava a moeda como o preço. */}
            <select
              id="plano-moeda"
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              value={campos.moeda}
              onChange={(e) => setCampos({ ...campos, moeda: e.target.value as Moeda })}
            >
              {MOEDAS.map((m) => (
                <option key={m} value={m}>
                  {m} ({simboloDaMoeda(m)})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="plano-intervalo">{t("Intervalo de cobrança")}</Label>
          <select
            id="plano-intervalo"
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={campos.intervalo}
            onChange={(e) => setCampos({ ...campos, intervalo: e.target.value as Intervalo })}
          >
            <option value="mes">{t("Mensal")}</option>
            <option value="ano">{t("Anual")}</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="plano-trial">{t("Dias de teste grátis")}</Label>
          <Input id="plano-trial" inputMode="numeric" aria-describedby="plano-trial-dica" {...campo("trial_dias")} />
          <p id="plano-trial-dica" className="text-xs text-muted-foreground">
            {t("0 = entrada paga: a empresa que entra neste plano fica suspensa até o primeiro pagamento.")}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="plano-assentos">{t("Máximo de pessoas")}</Label>
            <Input id="plano-assentos" inputMode="numeric" {...campo("max_assentos")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="plano-canais">{t("Máximo de números conectados")}</Label>
            <Input id="plano-canais" inputMode="numeric" {...campo("max_canais")} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{t("Deixe um limite vazio para não limitar.")}</p>
        <fieldset className="space-y-3 rounded-md border p-4">
          <legend className="px-1 text-sm font-medium">{t("IA incluída no plano")}</legend>
          <div className="space-y-1">
            <Label htmlFor="plano-franquia-ia">{t("Conversas com IA por mês (franquia)")}</Label>
            <Input id="plano-franquia-ia" inputMode="numeric" aria-describedby="plano-franquia-ia-dica" {...campo("franquia_conversas_ia")} />
            <p id="plano-franquia-ia-dica" className="text-xs text-muted-foreground">
              {t("É o que o cliente vê: quantos contatos a IA atende no ciclo. Vazio = sem limite de conversas.")}
            </p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="plano-teto-ia">{t("Teto de gasto de IA por ciclo (US$)")}</Label>
            <Input id="plano-teto-ia" inputMode="decimal" aria-describedby="plano-teto-ia-dica" {...campo("teto_ia_usd")} />
            <p id="plano-teto-ia-dica" className="text-xs text-muted-foreground">
              {t("A trava de custo da chave da plataforma, a partir de US$ 1,00. Sem teto, a IA incluída fica bloqueada. No plano anual o ciclo é o mês.")}
            </p>
          </div>
          {campos.teto_ia_usd.trim() === "" && (
            <p role="status" className="rounded-md border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs dark:border-amber-500/30 dark:bg-amber-950/20">
              {t("Sem teto de gasto, a IA incluída neste plano fica bloqueada. Só funciona a IA de quem conectar a própria chave.")}
            </p>
          )}
        </fieldset>
        <div className="space-y-1">
          <p className="text-sm font-medium">{t("Telas liberadas no plano")}</p>
          <p className="text-xs text-muted-foreground">
            {t("O que a empresa deste plano pode usar. Perfil, segurança, equipe, plano e cobrança, Guia de uso, Ajuda e a página do Vix valem em todo plano. Tela fora do plano some do menu e é recusada no servidor; nada é apagado.")}
          </p>
          <InterfaceEditor
            value={campos.telas}
            onChange={(telas) => setCampos({ ...campos, telas })}
            role="admin"
            ocultar={TELAS_LIVRES_DO_CATALOGO}
          />
        </div>
        <fieldset className="space-y-3 rounded-md border p-4">
          <legend className="px-1 text-sm font-medium">{t("Textos do plano")}</legend>
          <p className="text-xs text-muted-foreground">
            {t("É o que a empresa lê ao comparar os planos na assinatura. Escreva o benefício, não o nome da tela. Campo vazio não aparece.")}
          </p>
          <div className="space-y-1">
            <Label htmlFor="plano-descricao">{t("Descrição curta")}</Label>
            <Input id="plano-descricao" maxLength={TETOS_DOS_TEXTOS.descricao_curta} {...campo("descricao_curta")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="plano-para-quem">{t("Para quem é")}</Label>
            <Textarea id="plano-para-quem" rows={2} maxLength={TETOS_DOS_TEXTOS.para_quem} {...campo("para_quem")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="plano-destaques">{t("O que tem")}</Label>
            <Textarea id="plano-destaques" rows={5} aria-describedby="plano-destaques-dica" {...campo("destaques")} />
            <p id="plano-destaques-dica" className="text-xs text-muted-foreground">
              {t("Uma frase por linha: até {itens} frases de até {caracteres} caracteres.")
                .replace("{itens}", String(TETOS_DOS_TEXTOS.destaques.itens))
                .replace("{caracteres}", String(TETOS_DOS_TEXTOS.destaques.caracteres))}
            </p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="plano-limites">{t("O que não tem")}</Label>
            <Textarea id="plano-limites" rows={4} aria-describedby="plano-limites-dica" {...campo("limites")} />
            <p id="plano-limites-dica" className="text-xs text-muted-foreground">
              {t("Uma frase por linha: até {itens} frases de até {caracteres} caracteres.")
                .replace("{itens}", String(TETOS_DOS_TEXTOS.limites.itens))
                .replace("{caracteres}", String(TETOS_DOS_TEXTOS.limites.caracteres))}
            </p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="plano-como-funciona">{t("Como funciona (em destaque no card)")}</Label>
            <Textarea id="plano-como-funciona" rows={4} maxLength={TETOS_DOS_TEXTOS.como_funciona} {...campo("como_funciona")} />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={campos.inclui_agentes_arvisx}
              onChange={(e) => setCampos({ ...campos, inclui_agentes_arvisx: e.target.checked })}
            />
            <span>
              {t("Inclui os 4 agentes de IA feitos sob medida pela sua equipe")}
              <span className="block text-xs text-muted-foreground">
                {t("Mostra o selo no plano e avisa a equipe quando uma empresa assina ou sai dele. Não liga nem desliga agente nenhum.")}
              </span>
            </span>
          </label>
        </fieldset>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={campos.fora_do_managed_payments}
            onChange={(e) => setCampos({ ...campos, fora_do_managed_payments: e.target.checked })}
          />
          <span>
            {t("Fora do Managed Payments")}
            <span className="block text-xs text-muted-foreground">
              {t("Marque quando o plano inclui serviço feito por pessoas (desenvolvimento sob medida), que a Stripe não vende como vendedora oficial. Com o imposto em Managed Payments, este plano é cobrado por Stripe Tax.")}
            </span>
          </span>
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={salvando}>
            {editando ? t("Salvar alterações") : t("Salvar plano")}
          </Button>
          {editando && (
            <Button type="button" variant="ghost" onClick={() => { setEditando(null); setCampos(VAZIO); }}>
              {t("Cancelar edição")}
            </Button>
          )}
        </div>
      </form>

      <div className="space-y-2">
        {/* O critério do gatilho da 0679 (doc 146): com plano oferecido e sem padrão, quem se cadastra é obrigado a escolher. */}
        {cadastroExigeEscolhaDePlano({
          padraoId: planos.find((p) => p.padrao_no_cadastro && !p.arquivado_em)?.id ?? null,
          oferecidos: planos.filter((p) => p.oferecido_ao_cliente && !p.arquivado_em),
        }) && (
          <p role="status" className="rounded-md border border-warning-fg/30 bg-warning-bg px-3 py-2 text-sm">
            {t("Nenhum plano está marcado para o cadastro. Quem se cadastra precisa escolher um plano, o “Entrar com Google” some da tela de cadastro e empresas criadas sem plano pela integração são recusadas. Use “Usar no cadastro” em um plano.")}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          {t("O preço, a moeda e o intervalo de um plano travam quando alguém o assina: para mudar, arquive e crie outro.")}
        </p>
        {stripeConectada && (
          <div className="space-y-2 rounded-lg border p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 text-xs text-muted-foreground">
                {t("Cria ou atualiza na Stripe o produto de cada plano ativo, com o código fiscal de software. É o que a Stripe pede para ativar o Managed Payments antes da primeira venda. Pode repetir: nada é duplicado.")}
              </p>
              <Button type="button" size="sm" variant="outline" disabled={sincronizando} onClick={() => void sincronizarProdutos()}>
                {t("Sincronizar produtos na Stripe")}
              </Button>
            </div>
            {sincronia && (
              <div role="status" className="space-y-1">
                <p className="text-xs text-muted-foreground">
                  {sincronia.modo === "teste" ? t("Conta Stripe de teste.") : t("Conta Stripe real.")}
                  {sincronia.resultados.length === 0 && ` ${t("Nenhum plano ativo para sincronizar.")}`}
                </p>
                <ul className="space-y-0.5">
                  {sincronia.resultados.map((r) => (
                    <li key={r.plano_id} className={r.resultado === "erro" ? "text-error-fg" : undefined}>
                      {r.nome}: {r.resultado === "criado" ? t("criado") : r.resultado === "atualizado" ? t("atualizado") : `${t("erro")} (${r.erro ?? "?"})`}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        {planos.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("Nenhum plano ainda. Crie o primeiro no formulário acima: nome, preço, dias de teste grátis e, se quiser, os limites. Depois atribua-o a cada empresa no painel dela, em Tenants.")}
          </p>
        ) : (
          <ul className="space-y-2">
            {planos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-medium">
                    {p.nome}
                    {p.padrao_no_cadastro && <span className="ml-2 rounded-md bg-muted px-1.5 py-0.5 text-xs">{t("Plano do cadastro")}</span>}
                    {p.arquivado_em && <span className="ml-2 rounded-md bg-muted px-1.5 py-0.5 text-xs">{t("Arquivado")}</span>}
                    {!p.oferecido_ao_cliente && <span className="ml-2 rounded-md bg-muted px-1.5 py-0.5 text-xs">{t("Só você atribui")}</span>}
                    {p.inclui_agentes_arvisx && <span className="ml-2 rounded-md bg-cta-leve px-1.5 py-0.5 text-xs">{t("Agentes sob medida")}</span>}
                    {p.fora_do_managed_payments && <span className="ml-2 rounded-md bg-muted px-1.5 py-0.5 text-xs">{t("Fora do Managed Payments")}</span>}
                  </p>
                  {p.descricao_curta && <p>{p.descricao_curta}</p>}
                  <p className="text-muted-foreground">
                    {formatCents(p.preco_cents, p.moeda)} {p.intervalo === "mes" ? t("por mês") : t("por ano")} · {p.trial_dias} {t("dias de teste")}
                  </p>
                  <p className="text-muted-foreground">
                    {t("Pessoas")}: {limite(p.max_assentos)} · {t("Números conectados")}: {limite(p.max_canais)}
                  </p>
                  <p className="text-muted-foreground">
                    {t("IA")}:{" "}
                    {p.teto_ia_usd_cents === null
                      ? t("sem teto (IA do plano bloqueada)")
                      : `${usd.format(p.teto_ia_usd_cents / 100)} · ${
                          p.franquia_conversas_ia === null
                            ? t("conversas sem limite")
                            : t("{n} conversas").replace("{n}", String(p.franquia_conversas_ia))
                        }`}
                  </p>
                  <p className="text-muted-foreground">
                    {t("Telas")}: {resumoDasTelas(p.interface_settings, t)}
                  </p>
                </div>
                {/* Celular (regra 637, protótipo `#/admin/cobranca/planos`): com 4
                    botões, Editar e o do cadastro ficam lado a lado e os outros dois
                    vão para "Mais ações (2)". Plano arquivado tem só 2: nada muda. */}
                <div className={cn("flex flex-wrap gap-2", !p.arquivado_em && "max-lg:grid max-lg:w-full max-lg:grid-cols-2 max-lg:[&>button]:w-full")}>
                  {/* O cadastro só aceita plano oferecido e não arquivado
                      (`lerPlanosDoCadastro`); o link de outro plano cai no
                      aviso "O plano deste link não está disponível". */}
                  {p.oferecido_ao_cliente && !p.arquivado_em && <CopiarLinkDeCadastroDePlano planoId={p.id} />}
                  <Button size="sm" variant="outline" onClick={() => { setEditando(p.id); setCampos(camposDe(p)); }}>
                    {t("Editar")}
                  </Button>
                  {!p.arquivado_em && (
                    <Button size="sm" variant="outline" onClick={() => mudar(p.id, { padrao_no_cadastro: !p.padrao_no_cadastro })}>
                      {p.padrao_no_cadastro ? t("Tirar do cadastro") : t("Usar no cadastro")}
                    </Button>
                  )}
                  {!p.arquivado_em && (
                    <Button size="sm" variant="outline" className="max-lg:hidden" onClick={() => mudar(p.id, { oferecido_ao_cliente: !p.oferecido_ao_cliente })}>
                      {p.oferecido_ao_cliente ? t("Esconder das empresas") : t("Mostrar às empresas")}
                    </Button>
                  )}
                  <Button size="sm" variant="outline" className={cn(!p.arquivado_em && "max-lg:hidden")} onClick={() => mudar(p.id, { arquivado: !p.arquivado_em })}>
                    {p.arquivado_em ? t("Desarquivar") : t("Arquivar")}
                  </Button>
                </div>
                {!p.arquivado_em && (
                  <BotaoMaisAcoes
                    testId={`plano-mais-acoes-${p.id}`}
                    opcoes={[
                      {
                        chave: "oferecido",
                        rotulo: p.oferecido_ao_cliente ? t("Esconder das empresas") : t("Mostrar às empresas"),
                        aoEscolher: () => void mudar(p.id, { oferecido_ao_cliente: !p.oferecido_ao_cliente }),
                      },
                      {
                        chave: "arquivar",
                        rotulo: t("Arquivar"),
                        aoEscolher: () => void mudar(p.id, { arquivado: true }),
                      },
                    ]}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
