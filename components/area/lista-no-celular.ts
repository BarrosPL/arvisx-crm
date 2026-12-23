/**
 * TABELA QUE VIRA LISTA NO CELULAR (protótipo mobile-novo, regra 620 do
 * PARIDADE: "Tabelas → Lista: título, uma linha de meta, situação à direita";
 * desenho de `#/auditoria`).
 *
 * Classes para pôr no `<table>` (ou no `<Table>` de `components/ui`). Abaixo de
 * `lg`: o cabeçalho some, o corpo vira UM cartão (raio 16px, fio) com as linhas
 * separadas por fio, a PRIMEIRA célula é o título da linha (linha inteira, 600)
 * e as outras formam a linha de meta em 13px, separadas por "·", quebrando a
 * linha quando não cabem. Célula vazia não ocupa lugar. Nada rola para o lado.
 *
 * De `lg` para cima nenhuma destas classes se aplica: a tabela do desktop fica
 * exatamente como é.
 */
export const TABELA_LISTA_NO_CELULAR = [
  "max-lg:block",
  "max-lg:[&_thead]:hidden",
  "max-lg:[&_tbody]:block max-lg:[&_tbody]:rounded-2xl max-lg:[&_tbody]:border max-lg:[&_tbody]:border-border max-lg:[&_tbody]:bg-surface max-lg:[&_tbody]:px-4 max-lg:[&_tbody]:py-1",
  "max-lg:[&_tfoot]:block",
  "max-lg:[&_tr]:flex max-lg:[&_tr]:flex-wrap max-lg:[&_tr]:items-center max-lg:[&_tr]:gap-x-2 max-lg:[&_tr]:gap-y-1",
  "max-lg:[&_tbody_tr]:border-0 max-lg:[&_tbody_tr]:border-b max-lg:[&_tbody_tr]:border-border max-lg:[&_tbody_tr]:bg-transparent max-lg:[&_tbody_tr]:py-3 max-lg:[&_tbody_tr:last-child]:border-b-0",
  "max-lg:[&_td]:h-auto max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 max-lg:[&_td]:whitespace-normal max-lg:[&_td]:[overflow-wrap:anywhere]",
  "max-lg:[&_td:empty]:hidden",
  "max-lg:[&_td:first-child]:basis-full max-lg:[&_td:first-child]:text-[15px] max-lg:[&_td:first-child]:font-semibold max-lg:[&_td:first-child]:text-text",
  "max-lg:[&_td:not(:first-child)]:text-[13px] max-lg:[&_td:not(:first-child)]:text-text-muted",
  "max-lg:[&_td:nth-child(n+3)]:before:mr-2 max-lg:[&_td:nth-child(n+3)]:before:content-['·']",
].join(" ");
