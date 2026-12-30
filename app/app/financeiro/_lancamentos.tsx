"use client";
/**
 * O "Novo lançamento" / "Novo a receber" / "Novo a pagar" — o dinheiro que não
 * veio de comanda. A lista mora em A receber e A pagar (`_titulos.tsx`).
 *
 * Até a rota existir, `financial_entries` só nascia da finalização de comanda, e
 * o cartão "Saiu" do relatório logo acima era zero para sempre: não havia como
 * registrar aluguel, material ou salário. Metade do financeiro existia.
 *
 * ⚠️ O BOTÃO DE APAGAR SÓ APARECE EM LANÇAMENTO PENDENTE E MANUAL, e isso
 * espelha a rota de propósito. Pago é história, e o que veio de comanda pertence
 * à comanda — mostrar o botão e deixar a recusa para o servidor ensinaria a
 * pessoa a tentar o que nunca vai funcionar.
 */
import Link from "next/link";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useT } from "@/hooks/i18n/useT";
import { diaDeHojeLocal } from "@/lib/ai/pacing-knobs";
import type { VinculoFinanceiro } from "@/lib/financeiro/resumo-do-vinculo";
import { parseReaisToCents } from "@/lib/money";
import { Info } from "@/lib/ui/icons";

import { useVinculoInicial, VinculoDoLancamento, type ContatoEscolhido } from "./_vinculo-do-lancamento";

export type Lancamento = {
  id: string;
  /** A conta da linha (a rota devolve); o nome vem da lista de contas da tela. */
  account_id?: string | null;
  direction: "in" | "out";
  amount_cents: number;
  /** A moeda da própria linha: o valor é escrito nela, nunca numa moeda fixa (#1531). */
  currency: string;
  description: string | null;
  entry_date: string;
  status: "pending" | "paid";
  origin: string;
};

/** A conta do catálogo. `currency` é a moeda dela (migration 9854): o lançamento nasce nela. */
export type Conta = { id: string; name: string; currency?: string };

/** O fornecedor do catálogo (migration 9903): a categoria padrão vem escolhida no novo a pagar. */
export type FornecedorDaEscolha = {
  id: string;
  name: string;
  default_account_plan_id: string | null;
};
/** O plano de contas do catálogo: o nome da categoria padrão do fornecedor. */
export type PlanoDaEscolha = { id: string; name: string };

/**
 * O dia de HOJE no calendário de quem usa a tela (#2935) — a data que o campo
 * "data" do lançamento novo recebe. `toISOString()` dava o dia UTC, e depois das
 * 21h em Brasília o lançamento nascia com a data de AMANHÃ.
 */
export const hoje = () => diaDeHojeLocal();

/**
 * O "Novo lançamento" do protótipo (`#/faturamento`): abre pelo "Lançar" do
 * cabeçalho. Tipo (Entrada/Saída), Descrição, Valor, Vencimento e Já pago,
 * como lá; a Conta continua, porque o lançamento não nasce sem ela. Cliente e
 * Negócio são opcionais: com eles o lançamento aparece no bloco "Financeiro"
 * da ficha. Aberto com o Faturamento filtrado, já vem com o cliente/negócio do
 * filtro.
 */
export function NovoLancamento({
  aberto,
  onAbertoChange,
  contas,
  moeda,
  onCriar,
  vinculo = null,
  direcaoFixa,
  fornecedores = [],
  planos = [],
  linkDoFornecedor,
}: {
  aberto: boolean;
  onAbertoChange: (aberto: boolean) => void;
  contas: Conta[];
  /**
   * A moeda em que o valor é digitado (#3367): a da organização, que é a régua
   * do valor digitado. A linha que nasce daqui é GRAVADA nessa mesma moeda
   * (#3379) — a rota resolve `organizations.currency` no servidor. As linhas já
   * gravadas seguem a `currency` da própria linha (#1531).
   */
  moeda: string;
  onCriar: (corpo: Record<string, unknown>) => Promise<unknown>;
  /** O filtro da URL do Faturamento: o cliente ou o negócio que já vem escolhido. */
  vinculo?: VinculoFinanceiro | null;
  /**
   * A tela já decidiu o tipo (A receber = entrada, A pagar = saída, protótipo
   * `financeiro/`): o título vira "Novo a receber"/"Novo a pagar" e o seletor
   * de tipo sai. Sem ela (Visão geral › Lançar), o "Novo lançamento" de sempre.
   */
  direcaoFixa?: "in" | "out";
  /** A pagar: os fornecedores do catálogo (Ajustes › Fornecedores). */
  fornecedores?: FornecedorDaEscolha[];
  /** O plano de contas, para nomear a categoria padrão do fornecedor. */
  planos?: PlanoDaEscolha[];
  /** O "Cadastrar fornecedor" do aviso (abre o modal do fornecedor). */
  linkDoFornecedor?: () => void;
}) {
  const t = useT();
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [direcaoEscolhida, setDirecao] = useState<"in" | "out">("in");
  const direcao = direcaoFixa ?? direcaoEscolhida;
  const [fornecedorId, setFornecedorId] = useState("");
  const [contaId, setContaId] = useState("");
  const [data, setData] = useState(hoje);
  // Nas telas de títulos o "Já pago" começa desmarcado (protótipo): o título
  // nasce em aberto. No "Lançar" genérico continua como era.
  const [jaPago, setJaPago] = useState(direcaoFixa === undefined);
  const [criando, setCriando] = useState(false);
  const envioEmCurso = useRef(false);
  // `undefined` = ainda não mexido: vale o que o filtro da URL trouxe.
  const [contatoEscolhido, setContato] = useState<ContatoEscolhido | null | undefined>(undefined);
  const [negocioEscolhido, setNegocio] = useState<string | undefined>(undefined);
  const inicial = useVinculoInicial(vinculo, aberto);
  const contato = contatoEscolhido === undefined ? inicial.contato : contatoEscolhido;
  const negocioId = negocioEscolhido ?? inicial.negocioId;

  // Digitado na moeda da organização, viram centavos aqui (#3367): em dólar
  // `1,300` é mil e trezentos, e em real continua um e trinta. `parseReaisToCents`
  // devolve null no que não é dinheiro, e o botão fica desabilitado — em vez de
  // mandar NaN para uma rota que escreve no extrato.
  //
  // Migration 9854: o lançamento nasce na moeda da CONTA. Escolhida a conta, o
  // valor é lido na moeda dela (um banco em EUR lê `1.300,00` em euro); antes de
  // escolher, na moeda da organização.
  const contaEscolhida = contas.find((c) => c.id === contaId);
  const moedaDoValor = contaEscolhida?.currency ?? moeda;
  const variasMoedas = new Set(contas.map((c) => c.currency ?? moeda)).size > 1;
  const cents = parseReaisToCents(valor, moedaDoValor);
  const pode = !criando && descricao.trim().length > 0 && cents !== null && contaId !== "";
  const campo = "h-10 w-full rounded-sm border border-border-control bg-surface px-3 text-sm text-text";
  const rotulo = "flex flex-col gap-1.5 text-sm font-semibold text-text";
  const fornecedor = direcao === "out" ? fornecedores.find((f) => f.id === fornecedorId) : undefined;
  const categoriaPadrao = fornecedor?.default_account_plan_id
    ? planos.find((p) => p.id === fornecedor.default_account_plan_id)
    : undefined;
  const titulo =
    direcaoFixa === "in" ? t("Novo a receber") : direcaoFixa === "out" ? t("Novo a pagar") : t("Novo lançamento");

  return (
    <Dialog open={aberto} onOpenChange={onAbertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          {direcaoFixa ? (
            <DialogDescription>
              {direcaoFixa === "in" ? t("Entrada — o tipo já vem da tela.") : t("Saída — o tipo já vem da tela.")}
            </DialogDescription>
          ) : null}
        </DialogHeader>
        <form
          id="novo-lancamento"
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!pode || envioEmCurso.current) return;
            // O lançamento digitado fica à vista até o servidor confirmar; a
            // trava no ref segura o segundo envio antes mesmo do render (upstream).
            envioEmCurso.current = true;
            setCriando(true);
            try {
              await onCriar({
                account_id: contaId,
                direction: direcao,
                amount_cents: cents,
                description: descricao.trim(),
                entry_date: data,
                status: jaPago ? "paid" : "pending",
                currency: moedaDoValor,
                ...(contato ? { contact_id: contato.id } : {}),
                ...(negocioId ? { crm_lead_id: negocioId } : {}),
                ...(fornecedor ? { supplier_id: fornecedor.id } : {}),
                ...(fornecedor?.default_account_plan_id
                  ? { account_plan_id: fornecedor.default_account_plan_id }
                  : {}),
              });
              setFornecedorId("");
              setDescricao("");
              setValor("");
              setContato(undefined);
              setNegocio(undefined);
              onAbertoChange(false);
            } catch {
              // A mutação já mostra o erro; o rascunho fica para tentar de novo.
            } finally {
              envioEmCurso.current = false;
              setCriando(false);
            }
          }}
        >
          {direcaoFixa ? null : (
          <fieldset className="sm:col-span-2">
            <legend className="mb-1.5 text-sm font-semibold text-text">{t("Tipo")}</legend>
            <div role="radiogroup" className="inline-flex rounded-sm border border-border-control bg-surface-elevated p-0.5" data-testid="lancamento-direcao">
              {(["in", "out"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={direcao === d}
                  disabled={criando}
                  onClick={() => setDirecao(d)}
                  className="h-9 rounded-[4px] px-4 text-sm font-semibold text-text-muted aria-checked:bg-surface aria-checked:text-text aria-checked:shadow-xs"
                >
                  {d === "in" ? t("Entrada") : t("Saída")}
                </button>
              ))}
            </div>
          </fieldset>
          )}

          <label className={`${rotulo} sm:col-span-2`}>
            {t("Descrição")}
            <input
              value={descricao}
              data-testid="lancamento-descricao"
              disabled={criando}
              onChange={(e) => setDescricao(e.target.value)}
              className={campo}
            />
          </label>

          <label className={rotulo}>
            {variasMoedas ? `${t("Valor")} (${moedaDoValor})` : t("Valor")}
            <input
              value={valor}
              inputMode="decimal"
              placeholder="0,00"
              data-testid="lancamento-valor"
              disabled={criando}
              onChange={(e) => setValor(e.target.value)}
              className={campo}
            />
          </label>

          <label className={rotulo}>
            {t("Vencimento")}
            <input
              type="date"
              value={data}
              data-testid="lancamento-data"
              disabled={criando}
              onChange={(e) => setData(e.target.value)}
              className={campo}
            />
          </label>

          {direcao === "out" && direcaoFixa === "out" ? (
            <div className="grid gap-1.5 sm:col-span-2">
              <label className={rotulo}>
                {t("Fornecedor")}
                <select
                  value={fornecedorId}
                  data-testid="lancamento-fornecedor"
                  onChange={(e) => setFornecedorId(e.target.value)}
                  className={`${campo} font-normal`}
                >
                  <option value="">{t("Sem fornecedor")}</option>
                  {fornecedores.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
              <p className="flex items-start gap-1.5 text-xs text-text-muted">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>
                  {categoriaPadrao
                    ? `${t("A categoria padrão do fornecedor")} (${categoriaPadrao.name}) ${t("vem preenchida.")} `
                    : null}
                  {t("Não está na lista?")}{" "}
                  {linkDoFornecedor ? (
                    <button type="button" className="font-semibold text-text underline" onClick={linkDoFornecedor}>
                      {t("Cadastrar fornecedor")}
                    </button>
                  ) : (
                    <Link className="font-semibold text-text underline" href="/app/financeiro/ajustes/fornecedores">
                      {t("Cadastrar fornecedor")}
                    </Link>
                  )}
                </span>
              </p>
            </div>
          ) : null}

          <VinculoDoLancamento
            contato={contato}
            negocioId={negocioId}
            onContato={setContato}
            onNegocio={setNegocio}
            classeDoCampo={campo}
            classeDoRotulo={rotulo}
          />

          <label className={`${rotulo} sm:col-span-2`}>
            {t("Conta")}
            <select
              value={contaId}
              data-testid="lancamento-conta"
              disabled={criando}
              onChange={(e) => setContaId(e.target.value)}
              className={campo}
            >
              <option value="">{t("Escolha")}</option>
              {contas.map((c) => (
                <option key={c.id} value={c.id}>
                  {variasMoedas ? `${c.name} · ${c.currency ?? moeda}` : c.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-sm text-text max-md:min-h-11">
            <input
              type="checkbox"
              checked={jaPago}
              data-testid="lancamento-ja-pago"
              disabled={criando}
              onChange={(e) => setJaPago(e.target.checked)}
              className="size-4 rounded-sm border-border accent-accent"
            />
            {t("Já pago")}
          </label>
        </form>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onAbertoChange(false)}>
            {t("Cancelar")}
          </Button>
          <Button type="submit" form="novo-lancamento" disabled={!pode} data-testid="incluir-lancamento">
            {criando ? t("Salvando…") : t("Lançar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
