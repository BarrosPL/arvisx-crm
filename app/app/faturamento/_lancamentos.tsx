"use client";
/**
 * Os lançamentos do período — o dinheiro que não veio de comanda.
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
import { useRef, useState, type ReactNode } from "react";

import { CartaoDoPainel, EstadoVazio } from "@/components/painel";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { Paginacao } from "@/components/ui/paginacao";
import { useT } from "@/hooks/i18n/useT";
import { diaDeHojeLocal } from "@/lib/ai/pacing-knobs";
import { diaMesAno } from "@/lib/i18n/datas";
import type { VinculoFinanceiro } from "@/lib/financeiro/resumo-do-vinculo";
import { formatCents, parseReaisToCents } from "@/lib/money";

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
}) {
  const t = useT();
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [direcao, setDirecao] = useState<"in" | "out">("in");
  const [contaId, setContaId] = useState("");
  const [data, setData] = useState(hoje);
  const [jaPago, setJaPago] = useState(true);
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

  return (
    <Dialog open={aberto} onOpenChange={onAbertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Novo lançamento")}</DialogTitle>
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
              });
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

/**
 * "Lançamentos do período" no `.table` do painel (`dashboards/faturamento.html`):
 * Descrição (com a etiqueta "de comanda"), Tipo, Conta, Vencimento, Situação,
 * Valor e Ações. A Conta é o nome da linha de `contas` que a tela já carrega
 * para o "Novo lançamento"; sem ela (ou sem acesso ao catálogo), "—".
 */
export function ListaDeLancamentos({
  lancamentos,
  contas = [],
  podeLancar,
  ferramentas,
  onPagar,
  onRemover,
  titulo,
  textoVazio,
  vencidos = false,
  pagina,
  tamanho,
  total,
  carregando,
  erro,
  tentarNovamente,
  ordem,
  onPagina,
  onTamanho,
  onOrdenar,
}: {
  lancamentos: Lancamento[];
  pagina?: number;
  tamanho?: number;
  total?: number;
  carregando?: boolean;
  erro?: boolean;
  tentarNovamente?: () => void;
  ordem?: "asc" | "desc";
  onPagina?: (pagina: number) => void;
  onTamanho?: (tamanho: number) => void;
  onOrdenar?: () => void;
  contas?: Conta[];
  podeLancar: boolean;
  /** O "Lançar" pequeno no cabeçalho do cartão. */
  ferramentas?: ReactNode;
  /** O título do cartão quando a lista não é a do período (filtro da URL ou "Vencidos"). */
  titulo?: string;
  textoVazio?: string;
  /** Filtro "Vencidos": todo pendente da lista já venceu, e a etiqueta diz isso. */
  vencidos?: boolean;
  onPagar: (id: string) => void;
  onRemover: (id: string) => void;
}) {
  const t = useT();
  const tag = useTagDeIdioma();
  const nomeDaConta = (id: string | null | undefined) =>
    (id ? contas.find((c) => c.id === id)?.name : null) ?? "—";
  const th = "px-4 py-3 text-left text-xs font-semibold text-text-subtle";
  return (
    <CartaoDoPainel
      titulo={titulo ?? t("Lançamentos do período")}
      ferramentas={ferramentas}
      className="overflow-hidden"
      data-testid="lancamentos-do-periodo"
    >
      {erro ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          <p>{t("Erro ao carregar lançamentos.")}</p>
          <Button variant="outline" size="sm" onClick={tentarNovamente}>
            {t("Tentar novamente")}
          </Button>
          {pagina !== undefined && pagina > 1 && onPagina && (
            <Button variant="outline" size="sm" onClick={() => onPagina(pagina - 1)}>
              {t("Página anterior")}
            </Button>
          )}
        </div>
      ) : carregando ? (
        <p className="text-sm text-text-muted">{t("Carregando…")}</p>
      ) : lancamentos.length === 0 ? (
        <EstadoVazio compacto texto={textoVazio ?? t("Nenhum lançamento no período.")} />
      ) : (
        <div className="-mx-3.5 overflow-x-auto border-t border-border lg:-mx-[18px]">
          {/* Abaixo de `lg` (o corte da casca) a linha vira cartão: descrição em
              cima, tipo/conta/vencimento numa linha pequena, valor/situação e as
              ações (44px cada) embaixo, sem rolar de lado. */}
          <table className="w-full text-sm max-lg:block">
            <thead className="bg-surface-elevated max-lg:hidden">
              <tr>
                <th className={th}>{t("Descrição")}</th>
                <th className={th}>{t("Tipo")}</th>
                <th className={th}>{t("Conta")}</th>
                <th
                  className={th}
                  aria-sort={onOrdenar ? (ordem === "asc" ? "ascending" : "descending") : undefined}
                >
                  {onOrdenar ? (
                    <button type="button" onClick={onOrdenar}>
                      {t("Vencimento")} {ordem === "asc" ? "↑" : "↓"}
                    </button>
                  ) : (
                    t("Vencimento")
                  )}
                </th>
                <th className={th}>{t("Situação")}</th>
                <th className={`${th} text-right`}>{t("Valor")}</th>
                <th className={`${th} text-right`}>{t("Ações")}</th>
              </tr>
            </thead>
            <tbody className="max-lg:block">
              {lancamentos.map((l) => (
                <tr
                  key={l.id}
                  className="border-t border-border max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-3 max-lg:px-3.5 max-lg:py-2"
                >
                  <td className="px-4 py-3 max-lg:basis-full max-lg:px-0 max-lg:pb-1">
                    {l.description ?? "—"}
                    {l.origin !== "manual" ? (
                      <Badge variant="info" className="ml-2 align-middle">{t("de comanda")}</Badge>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 max-lg:px-0 max-lg:py-1">
                    {l.direction === "in" ? (
                      <Badge variant="success">{t("Entrada")}</Badge>
                    ) : (
                      <Badge variant="error">{t("Saída")}</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-text-muted max-lg:px-0 max-lg:py-1 max-lg:text-xs">
                    {nomeDaConta(l.account_id)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-text-muted tabular-nums max-lg:px-0 max-lg:py-1 max-lg:text-xs">
                    {diaMesAno(l.entry_date, tag) ?? l.entry_date}
                  </td>
                  <td className="px-4 py-3 max-lg:px-0">
                    {l.status === "paid" ? (
                      <Badge variant="success">{t("Pago")}</Badge>
                    ) : vencidos ? (
                      <Badge variant="error">{t("Vencido")}</Badge>
                    ) : (
                      <Badge variant="warning">{t("A pagar")}</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums max-lg:px-0">
                    {l.direction === "out" ? "− " : ""}
                    {formatCents(l.amount_cents, l.currency)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap max-lg:ml-auto max-lg:px-0">
                    {podeLancar && l.status === "pending" ? (
                      <div className="inline-flex items-center gap-2">
                        <Button size="sm" variant="secondary" onClick={() => onPagar(l.id)} data-testid={`pagar-${l.id}`}>
                          {t("Pagar")}
                        </Button>
                        {l.origin === "manual" ? (
                          <Button size="sm" variant="ghost" onClick={() => onRemover(l.id)}>
                            {t("Remover lançamento")}
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!erro &&
        !carregando &&
        pagina !== undefined &&
        tamanho !== undefined &&
        total !== undefined &&
        onPagina && (
          <Paginacao
            pagina={pagina}
            tamanho={tamanho}
            total={total}
            totalDePaginas={Math.max(1, Math.ceil(total / tamanho))}
            onPagina={onPagina}
            onTamanho={onTamanho}
          />
        )}
    </CartaoDoPainel>
  );
}
