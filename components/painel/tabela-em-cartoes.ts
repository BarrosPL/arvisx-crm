/**
 * A tabela dos painéis que, abaixo de 1024px, vira um CARTÃO POR LINHA, em uma
 * coluna: o nome em cima e cada número numa linha "Rótulo ········ valor"
 * (`.tcel` do protótipo `docs/arvisx/prototipo/ads-desempenho`). Nada rola para
 * o lado e nada sai da tela.
 *
 * O rótulo viaja na própria célula, no `data-rotulo`, e o CSS o desenha antes
 * do número — sem ele o cartão mostraria "3 1 7" sem dizer o que é cada um.
 * Toda classe de cartão mora atrás de `max-lg:`: no computador é a tabela de
 * sempre, dentro da caixa com borda (`.tw`).
 *
 * Primo de `CARTAO_NO_CELULAR` da tabela de campanhas do Meta Ads (mesmo
 * desenho, com `data-l`), e diferente de `TABELA_LISTA_NO_CELULAR`
 * (`components/area/lista-no-celular.ts`), que junta os números numa linha só.
 */

/** A caixa com borda em volta da tabela no computador. */
export const CAIXA_DA_TABELA = "overflow-hidden rounded-md border border-border bg-surface";

/** No `<Table>`: vira bloco no celular e aperta o recuo das células no computador. */
export const TABELA_EM_CARTOES =
  "max-lg:block lg:[&_td]:px-2.5 lg:[&_td]:py-2 lg:[&_th]:px-2.5";

/** No `<TableHeader>`: o cabeçalho some no celular (o rótulo está na célula). */
export const CABECALHO_EM_CARTOES = "max-lg:hidden";

/** No `<TableBody>`. */
export const CORPO_EM_CARTOES = "max-lg:block";

/** No `<TableRow>`: um cartão por linha. */
export const LINHA_EM_CARTAO = "max-lg:block max-lg:px-3 max-lg:py-2.5";

/** A 1ª célula (o nome da linha): em cima, sozinha. */
export const CELULA_DO_NOME = "font-medium max-lg:block max-lg:p-0 max-lg:pb-1.5";

/** Célula de número: à direita no computador; "Rótulo ··· valor" no celular. */
export const CELULA_DE_NUMERO = [
  "text-right tabular-nums",
  "max-lg:flex max-lg:items-baseline max-lg:justify-between max-lg:gap-3 max-lg:p-0 max-lg:py-[3px] max-lg:whitespace-normal",
  "max-lg:before:max-w-[48%] max-lg:before:shrink-0 max-lg:before:text-left max-lg:before:text-xs max-lg:before:font-semibold max-lg:before:text-text-subtle max-lg:before:content-[attr(data-rotulo)]",
].join(" ");
