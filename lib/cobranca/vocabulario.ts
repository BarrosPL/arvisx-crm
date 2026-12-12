/**
 * O VOCABULÁRIO DA COBRANÇA DO REVENDEDOR: o lado TypeScript dos CHECKs de
 * `cobranca_planos` e `cobranca_assinaturas` (migration 0583; spec §2.2, §2.3,
 * §2.7). Cada tupla é par de uma coluna, vigiado por
 * tests/invariants/vocabulario-banco-x-typescript.test.ts: valor novo entra no
 * CHECK (migration + apêndice do baseline) e aqui, no MESMO commit.
 * `RECURSOS_DO_PLANO` não é coluna: é o que `public.fn_limite_do_plano` aceita,
 * vigiado por tests/invariants/cobranca-limite-do-plano.test.ts.
 */

export const ESTADOS_DA_ASSINATURA = ["trial", "ativa", "em_atraso", "cancelada"] as const;
export type EstadoDaAssinatura = (typeof ESTADOS_DA_ASSINATURA)[number];

export const PROVEDORES_DE_COBRANCA = ["stripe", "asaas", "efi"] as const;
export type ProvedorDeCobranca = (typeof PROVEDORES_DE_COBRANCA)[number];

export const MODOS = ["teste", "producao"] as const;
export type Modo = (typeof MODOS)[number];

export const INTERVALOS = ["mes", "ano"] as const;
export type Intervalo = (typeof INTERVALOS)[number];

/**
 * A moeda do plano (CHECK de `cobranca_planos.moeda`: migrations 0583, 9801,
 * 9332 e 9625). Alargar = alargar o CHECK no mesmo commit. QUEM cobra em qual
 * moeda é `MOEDAS_DO_PROVEDOR`.
 *
 * `AOA` (kwanza, Angola) entrou pela #5429: o revendedor anuncia o plano na
 * moeda local, e a tela e o preço já sabem escrevê-la (`lib/money.ts` serve
 * AOA desde a moeda da organização — «249,90 Kz»). O MEIO de pagamento
 * angolano ainda não tem adaptador: nenhum dos provedores de
 * `PROVEDORES_DE_COBRANCA` cobra AOA, então o plano em kwanza nasce com preço
 * cadastrado e exibido, e o checkout depende do adaptador da #5429 (saída 3).
 * Não é moeda de Asaas nem de Efi — a recusa deles continua valendo.
 */
export const MOEDAS = ["BRL", "USD", "EUR", "AOA"] as const;
export type Moeda = (typeof MOEDAS)[number];

/**
 * O que cada provedor sabe cobrar. O Asaas não tem moeda (cobra em real); a
 * Stripe cobra na moeda do plano — boleto só em BRL, e em EUR ela oferece o que
 * a conta tem ligado para euro (cartão). Plano numa moeda que o provedor não
 * cobra é recusado ANTES de criar qualquer coisa nele (`checkout.ts`, `troca.ts`)
 * e, por segunda linha, no próprio adaptador do Asaas.
 */
export const MOEDAS_DO_PROVEDOR: Readonly<Record<ProvedorDeCobranca, readonly Moeda[]>> = {
  stripe: ["BRL", "USD", "EUR"],
  asaas: ["BRL"],
  efi: ["BRL"],
};
/** As moedas que o Asaas cobra: plano fora delas é recusado na rota e no adaptador. */
export const MOEDAS_DO_ASAAS: readonly Moeda[] = MOEDAS_DO_PROVEDOR.asaas;
/** As moedas que o Efi cobra: ele não tem moeda (só BRL), mesma régua do Asaas. */
export const MOEDAS_DO_EFI: readonly Moeda[] = MOEDAS_DO_PROVEDOR.efi;

export function provedorCobraEm(provedor: ProvedorDeCobranca, moeda: string): boolean {
  return (MOEDAS_DO_PROVEDOR[provedor] as readonly string[]).includes(moeda);
}

/**
 * O modo fiscal da instalação (`COBRANCA_MODO_FISCAL` em `platform_config`,
 * migration 9807; Cobrança › Régua). Não é coluna com CHECK: é valor de
 * configuração, validado na rota e na leitura. Só vale para a Stripe.
 *   - `desligado`: nenhum imposto no pagamento (o padrão);
 *   - `stripe_tax`: nós vendemos; a Stripe Tax calcula e soma o IVA;
 *   - `managed_payments`: a Stripe é a vendedora oficial e recolhe o IVA.
 */
export const MODOS_FISCAIS = ["desligado", "stripe_tax", "managed_payments"] as const;
export type ModoFiscal = (typeof MODOS_FISCAIS)[number];

export const AVISOS_DA_REGUA = ["trial_acabando", "venceu", "suspende_em_breve", "suspensa"] as const;
export type AvisoDaRegua = (typeof AVISOS_DA_REGUA)[number];

export const ERROS_DE_LEITURA = [
  "credencial_invalida",
  "provedor_fora",
  "pagamento_de_assinatura_cancelada",
  "leitura_invalida",
] as const;
export type ErroDeLeitura = (typeof ERROS_DE_LEITURA)[number];

/**
 * O RECURSO DO PLANO é uma DECLARAÇÃO, não um nome solto: ela diz onde o teto é
 * guardado (`cobranca_planos.<coluna>`), qual é o piso do CHECK (`minimo`) e
 * como o admin chama o recurso. É a fonte única do eixo: o schema zod, o
 * `SELECT` do painel e a derivação do limite saem daqui — nenhum outro módulo
 * repete `max_assentos`/`max_canais`/`teto_ia_usd_cents`.
 *
 * Recurso novo = uma entrada aqui + o literal no `fn_limite_do_plano` (migration
 * e apêndice do baseline) + a coluna na tabela, no MESMO commit. Faltar um dos
 * lados não compila (o tipo exige a coluna) ou reprova em
 * `lib/cobranca/vocabulario.test.ts` (o SQL não aceita o recurso).
 */
export interface DeclaracaoDeRecurso {
  /** Coluna de `cobranca_planos` que guarda o teto; `null` na linha = sem limite. */
  readonly coluna: string;
  /** Piso do CHECK do banco — o schema zod usa o MESMO número, não uma cópia. */
  readonly minimo: number;
  /** Como a tela de planos chama o recurso. */
  readonly rotulo: string;
}

export const RECURSOS = {
  assentos: { coluna: "max_assentos", minimo: 1, rotulo: "Pessoas" },
  canais: { coluna: "max_canais", minimo: 1, rotulo: "Números conectados" },
  ia_usd_cents: { coluna: "teto_ia_usd_cents", minimo: 100, rotulo: "IA" },
} as const satisfies Record<string, DeclaracaoDeRecurso>;

/**
 * O que `public.fn_limite_do_plano` aceita. Derivado de `RECURSOS` para não
 * existir uma segunda lista: a tupla e o tipo saem da MESMA declaração, e o
 * invariante `tests/invariants/cobranca-limite-do-plano.test.ts` confere no
 * Postgres que o SQL aceita exatamente isto.
 */
export type RecursoDoPlano = keyof typeof RECURSOS;

export const RECURSOS_DO_PLANO = Object.keys(RECURSOS) as readonly RecursoDoPlano[];
