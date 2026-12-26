/**
 * O TÍTULO DO CABEÇALHO DO CELULAR CABE INTEIRO (`components/shell/TopBar.tsx`).
 *
 * O defeito medido: a 375–390px, com os botões da tela no topo (Conversas tem
 * quatro, o Funil três, mais o orbe do Vix), sobravam ~130–180px para um título
 * de 30px. "Conversas" virava "Conver…", "Funil de vendas" virava "Funil de…".
 * O nome da tela é a única coisa que diz onde a pessoa está; cortá-lo é tirar
 * informação do celular.
 *
 * A regra, em três degraus, sem tirar nenhum botão do lugar:
 *   1. cabe no tamanho do desenho (30px parado, 20px rolando)? fica;
 *   2. senão, o maior tamanho entre o do desenho e o PISO (20px, o mesmo da
 *      tela rolada) em que cabe numa linha;
 *   3. senão, no piso e em DUAS linhas (o cabeçalho tem 56px: duas linhas de
 *      20px × 1,05 = 42px cabem). Só nome comprido demais até para duas linhas
 *      ganha reticências — e aí o `<h1>` da tela continua inteiro para o leitor
 *      de tela.
 *
 * O desktop não passa por aqui: o cabeçalho é `lg:hidden` e o hook só liga
 * abaixo de `lg`.
 */

/** O piso do título: o tamanho do título com a tela rolada (`.top--scrolled`). */
export const PISO_DO_TITULO = 20;

export type AjusteDoTitulo = { px: number; duasLinhas: boolean };

/**
 * O maior tamanho, de `maior` descendo até `piso` de 1 em 1px, em que `cabe`
 * diz que o texto cabe numa linha. Nenhum cabe: o piso, em duas linhas.
 * Pura — quem mede é quem chama (no navegador, a largura do texto contra a
 * largura da caixa).
 */
export function ajusteQueCabe(
  cabe: (px: number) => boolean,
  maior: number,
  piso: number = PISO_DO_TITULO,
): AjusteDoTitulo {
  const topo = Math.max(maior, piso);
  for (let px = topo; px >= piso; px -= 1) {
    if (cabe(px)) return { px, duasLinhas: false };
  }
  return { px: piso, duasLinhas: true };
}

/**
 * Mede no DOM: um `<span>` invisível com a MESMA fonte do título (família,
 * peso, espaçamento) e sem quebra, contra a largura útil da caixa. Medir uma
 * cópia, e não o próprio título, evita ler o tamanho no meio da transição de
 * `font-size` (220ms) — a leitura sairia com o tamanho interpolado.
 */
export function medirAjuste(caixa: HTMLElement, texto: string, maior: number): AjusteDoTitulo {
  const largura = caixa.clientWidth;
  if (!texto || largura <= 0) return { px: maior, duasLinhas: false };
  const estilo = getComputedStyle(caixa);
  const regua = document.createElement("span");
  regua.textContent = texto;
  regua.setAttribute("aria-hidden", "true");
  Object.assign(regua.style, {
    position: "absolute",
    visibility: "hidden",
    whiteSpace: "nowrap",
    left: "-99999px",
    top: "0",
    fontFamily: estilo.fontFamily,
    fontWeight: estilo.fontWeight,
    letterSpacing: "-0.025em",
  });
  document.body.appendChild(regua);
  try {
    return ajusteQueCabe((px) => {
      regua.style.fontSize = `${px}px`;
      return regua.getBoundingClientRect().width <= largura + 0.5;
    }, maior);
  } finally {
    regua.remove();
  }
}
