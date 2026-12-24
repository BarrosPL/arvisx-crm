/**
 * O NÚMERO DO CARTÃO CABE NO CARTÃO (fotos de 24/12, 1440 px).
 *
 * Na fileira de cinco, o cartão de destaque do Faturado tem uns 215 px, e o
 * número grande do kit (2,6rem) passava da borda direita com "R$ 1.778,00".
 * O kit (`components/painel`) é compartilhado, então o ajuste mora aqui: o
 * cartão vira `@container` e o número ganha um teto proporcional à largura do
 * próprio cartão (`cqi`), escolhido pelo comprimento do texto. `min()` mantém o
 * tamanho do desenho quando ele já cabe; só encolhe quando não cabe.
 *
 * A regra: um dígito tabular ocupa cerca de 0,55em, então um texto de N
 * caracteres cabe com `100 / (N × 0,55)` cqi. As faixas abaixo arredondam para
 * baixo. `overflow-wrap:anywhere` é a rede: se nem assim couber, quebra, nunca
 * corta nem vaza.
 *
 * As classes são literais completos de propósito: o Tailwind só gera o que
 * encontra escrito no código.
 */
const FAIXAS: ReadonlyArray<{ ate: number; destaque: string; comum: string }> = [
  {
    ate: 9,
    destaque:
      "[&_[data-valor]]:text-[length:min(1.75rem,20cqi)] lg:[&_[data-valor]]:text-[length:min(2.6rem,20cqi)]",
    comum:
      "[&_[data-valor]]:text-[length:min(1.5rem,20cqi)] lg:[&_[data-valor]]:text-[length:min(1.875rem,20cqi)]",
  },
  {
    ate: 11,
    destaque:
      "[&_[data-valor]]:text-[length:min(1.75rem,16cqi)] lg:[&_[data-valor]]:text-[length:min(2.6rem,16cqi)]",
    comum:
      "[&_[data-valor]]:text-[length:min(1.5rem,16cqi)] lg:[&_[data-valor]]:text-[length:min(1.875rem,16cqi)]",
  },
  {
    ate: 13,
    destaque:
      "[&_[data-valor]]:text-[length:min(1.75rem,13.5cqi)] lg:[&_[data-valor]]:text-[length:min(2.6rem,13.5cqi)]",
    comum:
      "[&_[data-valor]]:text-[length:min(1.5rem,13.5cqi)] lg:[&_[data-valor]]:text-[length:min(1.875rem,13.5cqi)]",
  },
  {
    ate: 15,
    destaque:
      "[&_[data-valor]]:text-[length:min(1.75rem,12cqi)] lg:[&_[data-valor]]:text-[length:min(2.6rem,12cqi)]",
    comum:
      "[&_[data-valor]]:text-[length:min(1.5rem,12cqi)] lg:[&_[data-valor]]:text-[length:min(1.875rem,12cqi)]",
  },
  {
    ate: Infinity,
    destaque:
      "[&_[data-valor]]:text-[length:min(1.75rem,10cqi)] lg:[&_[data-valor]]:text-[length:min(2.6rem,10cqi)]",
    comum:
      "[&_[data-valor]]:text-[length:min(1.5rem,10cqi)] lg:[&_[data-valor]]:text-[length:min(1.875rem,10cqi)]",
  },
];

/** Classes do `CartaoDeNumero` para o número `texto` caber na largura do cartão. */
export function classeDoNumeroQueCabe(texto: string, destaque = false): string {
  const faixa = FAIXAS.find((f) => texto.length <= f.ate) ?? FAIXAS[FAIXAS.length - 1]!;
  return `@container [&_[data-valor]]:[overflow-wrap:anywhere] ${destaque ? faixa.destaque : faixa.comum}`;
}
