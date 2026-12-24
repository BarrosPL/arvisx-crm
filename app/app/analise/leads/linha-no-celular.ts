/**
 * Celular (< 1024px) da tabela "Entradas no período" de Leads por origem.
 *
 * Soma-se a `TABELA_LISTA_NO_CELULAR`: a linha vira cartão, o nome do lead (o
 * `th` da linha) ocupa a 1ª linha inteira e origem, campanha e data quebram nas
 * linhas de baixo. Os `<p>` de dentro das células ficam em linha (com "·" entre
 * eles) para o separador não sobrar sozinho. Nada passa da largura de 390px.
 */
export const LINHA_DO_LEAD_NO_CELULAR = [
  "max-lg:[&_tbody_th]:block max-lg:[&_tbody_th]:basis-full max-lg:[&_tbody_th]:p-0 max-lg:[&_tbody_th]:text-[15px]",
  "max-lg:[&_td]:min-w-0 max-lg:[&_td]:max-w-full max-lg:[&_td_p]:inline max-lg:[&_td_p]:mt-0",
  "max-lg:[&_td_p+p]:before:mx-1 max-lg:[&_td_p+p]:before:content-['·']",
].join(" ");
