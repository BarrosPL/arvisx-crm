/**
 * A MOEDA ESCOLHIDA NUM LANÇAMENTO OU NUMA CONTA (migration 9853).
 *
 * Até a 9853 a moeda de toda escrita financeira vinha de `organizations.currency`
 * e o corpo nem declarava o campo (#3379). Decisão do dono do produto em
 * 25/12/2026: a mesma empresa recebe em reais e em euros, então a CONTA passa a
 * nascer na moeda que quem a cadastra escolhe (padrão: a da organização) e o
 * LANÇAMENTO nasce na moeda da conta. O que vem do pedido é validado aqui.
 *
 * ─── Por que "código que o formatador conhece, com centavos" ────────────────
 *
 * Todo valor do financeiro é `_cents`, e a tela lê o que se digita multiplicando
 * por 100 (`parseReaisToCents`). Uma moeda sem subunidade de 2 casas (JPY, CLP,
 * KWD) gravaria 100 vezes o valor. O CHECK do banco garante só a FORMA
 * (`^[A-Z]{3}$`); o conjunto aceito é o que o `Intl` reconhece como moeda E
 * escreve com 2 casas — o mesmo formatador que mostra o valor na tela.
 */
import { z } from "zod";

const FORMA = /^[A-Z]{3}$/;

function conhecidas(): ReadonlySet<string> | null {
  const intl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] };
  try {
    return intl.supportedValuesOf ? new Set(intl.supportedValuesOf("currency")) : null;
  } catch {
    return null;
  }
}

/** O código serve ao financeiro: ISO-4217 conhecido e com centavos de 2 casas. */
export function moedaAceitaNoFinanceiro(codigo: string): boolean {
  if (!FORMA.test(codigo)) return false;
  const lista = conhecidas();
  if (lista && !lista.has(codigo)) return false;
  try {
    const casas = new Intl.NumberFormat("en", { style: "currency", currency: codigo }).resolvedOptions()
      .maximumFractionDigits;
    return casas === 2;
  } catch {
    return false;
  }
}

/** A moeda vinda de um pedido: maiúsculas, ISO-4217, com centavos. */
export const moedaDoPedidoSchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine(moedaAceitaNoFinanceiro, "Moeda inválida: use o código ISO-4217 de 3 letras (ex.: BRL, EUR, USD).");
