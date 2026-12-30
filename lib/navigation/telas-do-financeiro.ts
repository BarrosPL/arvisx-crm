/**
 * AS SETE TELAS DO FINANCEIRO (fase 1, decisão do Lucas em 30/12/2026): um item
 * só no menu lateral ("Financeiro") e a troca entre as telas DENTRO dele — abas
 * no topo do conteúdo no computador, a folha do seletor no celular. Ordem, nome
 * e endereço iguais ao protótipo (`docs/arvisx/prototipo/financeiro`).
 *
 * `decidePor` é o destino do catálogo que decide se a aba aparece para quem
 * está vendo (papel, plano, módulo, interface): as telas novas são partes de
 * destinos que já existiam (`PAGINAS_COM_DESTINO` em `lib/cobranca/rotas-do-plano.ts`),
 * então ninguém ganha nem perde acesso com a reorganização.
 *
 * Puro: sem React, para o menu, a casca e os testes lerem a mesma lista.
 */

export type IdDaTelaDoFinanceiro =
  | "visao"
  | "receber"
  | "pagar"
  | "vendas"
  | "honorarios"
  | "relatorios"
  | "ajustes";

export type TelaDoFinanceiro = {
  id: IdDaTelaDoFinanceiro;
  /** Rótulo do protótipo (passa por `t()` na tela). */
  label: string;
  href: string;
  /** Outros começos de endereço que acendem a aba (as sub-telas). */
  tambemEm?: readonly string[];
  /** O destino do catálogo que decide se a aba aparece. */
  decidePor: string;
  /** Mostra a contagem de vencidos desta direção. */
  vencidos?: "in" | "out";
  /** A etiqueta "módulo" (Honorários é módulo opcional). */
  modulo?: boolean;
};

const FATURAMENTO = "/app/faturamento";
const CATALOGO = "/app/settings/tenant/financeiro";

export const TELAS_DO_FINANCEIRO: readonly TelaDoFinanceiro[] = [
  { id: "visao", label: "Visão geral", href: "/app/financeiro", decidePor: FATURAMENTO },
  { id: "receber", label: "A receber", href: "/app/financeiro/a-receber", decidePor: FATURAMENTO, vencidos: "in" },
  { id: "pagar", label: "A pagar", href: "/app/financeiro/a-pagar", decidePor: FATURAMENTO, vencidos: "out" },
  { id: "vendas", label: "Vendas", href: "/app/vendas", decidePor: "/app/vendas" },
  { id: "honorarios", label: "Honorários", href: "/app/honorarios", decidePor: "/app/honorarios", modulo: true },
  { id: "relatorios", label: "Relatórios", href: "/app/financeiro/relatorios", decidePor: FATURAMENTO },
  {
    id: "ajustes",
    label: "Ajustes",
    href: "/app/financeiro/ajustes/contas",
    tambemEm: ["/app/financeiro/ajustes"],
    decidePor: CATALOGO,
  },
];

/** Os destinos do catálogo que fazem o item "Financeiro" do menu aparecer. */
export const DESTINOS_DO_FINANCEIRO: readonly string[] = [
  ...new Set(TELAS_DO_FINANCEIRO.map((t) => t.decidePor)),
];

/** As telas que esta pessoa alcança, na ordem do protótipo. */
export function telasVisiveis(visivel: (href: string) => boolean): TelaDoFinanceiro[] {
  return TELAS_DO_FINANCEIRO.filter((t) => visivel(t.decidePor));
}

/** A aba acesa no endereço atual (a de prefixo mais longo), ou `null`. */
export function telaAtual(pathname: string): TelaDoFinanceiro | null {
  let melhor: TelaDoFinanceiro | null = null;
  let tamanho = 0;
  for (const t of TELAS_DO_FINANCEIRO) {
    for (const h of [t.href, ...(t.tambemEm ?? [])]) {
      const casa = pathname === h || pathname.startsWith(`${h}/`);
      if (casa && h.length > tamanho) {
        melhor = t;
        tamanho = h.length;
      }
    }
  }
  return melhor;
}

/** As sub-telas de Ajustes (cada uma com endereço próprio), na ordem do protótipo. */
export const SUBTELAS_DE_AJUSTES = [
  { id: "contas", label: "Contas", href: "/app/financeiro/ajustes/contas" },
  { id: "formas", label: "Formas de pagamento", href: "/app/financeiro/ajustes/formas-de-pagamento" },
  { id: "plano", label: "Plano de contas", href: "/app/financeiro/ajustes/plano-de-contas" },
  { id: "comissao", label: "Comissão", href: "/app/financeiro/ajustes/comissao" },
  { id: "recorrencias", label: "Recorrências", href: "/app/financeiro/ajustes/recorrencias" },
  { id: "fornecedores", label: "Fornecedores", href: "/app/financeiro/ajustes/fornecedores", novo: true },
] as const;

export type IdDaSubtelaDeAjustes = (typeof SUBTELAS_DE_AJUSTES)[number]["id"];

/**
 * A seção de Ajustes do último pedaço do endereço (`/app/financeiro/ajustes/<x>`),
 * ou `null` quando o pedaço não é de nenhuma seção (a página responde 404).
 */
export function secaoDeAjustesDoEndereco(pedaco: string): IdDaSubtelaDeAjustes | null {
  return SUBTELAS_DE_AJUSTES.find((s) => s.href === `/app/financeiro/ajustes/${pedaco}`)?.id ?? null;
}
