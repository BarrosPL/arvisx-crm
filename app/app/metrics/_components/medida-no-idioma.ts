import { formatarMedida, type Medida } from "@/lib/metrics/atrito";

/**
 * `formatarMedida` (lib, sem idioma) escreve o decimal com ponto. Na tela, a
 * razão e a média seguem o idioma da sessão (pt-BR "50,0%"); o resto (contagem,
 * duração, "—") continua com a lib.
 */
export function medidaNoIdioma(m: Medida, tag: string): string {
  if (m.valor === null || !Number.isFinite(m.valor)) return formatarMedida(m);
  // Uma casa fixa, como a lib sempre escreveu ("50,0%"); o `porcentagem` do kit
  // corta o zero final ("50%").
  if (m.unidade === "razao") {
    return new Intl.NumberFormat(tag, {
      style: "percent",
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(m.valor);
  }
  if (m.unidade === "media") {
    return new Intl.NumberFormat(tag, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
      m.valor,
    );
  }
  return formatarMedida(m);
}
