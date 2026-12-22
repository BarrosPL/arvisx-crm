/**
 * Kit local da frente "operação" (2ª passada do visual Órbita).
 *
 * Variantes LOCAIS dos blocos do protótipo `frontend-novo` que as telas desta
 * frente repetem: cabeçalho da página (`.page__head`), contadores (`.stats`) e
 * cartão com cabeçalho (`.card` + `.card__head`).
 *
 * Contadores, CartaoDaTela, ItemDaGrade e GradeDeItens foram promovidos para
 * `components/ui/` (contadores, cartao-da-tela, item-da-grade) pela frente da
 * casca, idênticos; este arquivo só os reexporta para as telas da operação não
 * precisarem mudar o import. Fica aqui só o CabecalhoDaTela, que difere do
 * `CabecalhoDaPagina` de `components/ui` (ações empilhadas no celular, nomes
 * das props) e trocá-lo mudaria o desenho.
 */
import * as React from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { CaretLeft } from "@/lib/ui/icons";

import { cn } from "@/lib/utils";
import { ItemDaGrade as ItemDaGradeDaCasca } from "@/components/ui/item-da-grade";

/** `.page__head`: título e subtítulo à esquerda, ações à direita, alinhadas embaixo. */
export function CabecalhoDaTela({
  titulo,
  subtitulo,
  acoes,
  className,
}: {
  titulo: React.ReactNode;
  subtitulo?: React.ReactNode;
  acoes?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-end gap-4", className)}>
      <div className="min-w-0 flex-1 sm:min-w-[240px]">
        <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">
          {titulo}
        </h1>
        {subtitulo ? (
          <p className="mt-1.5 text-sm text-text-muted lg:text-[16px] lg:leading-[1.5]">{subtitulo}</p>
        ) : null}
      </div>
      {acoes ? (
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          {acoes}
        </div>
      ) : null}
    </header>
  );
}

export { CartaoDaTela } from "@/components/ui/cartao-da-tela";
export { Contadores, type Contador } from "@/components/ui/contadores";
export { GradeDeItens } from "@/components/ui/item-da-grade";

/**
 * `.kitem` com a régua do protótipo (areas.css + kit.js): título `650 var(--t-lg)/1.25`
 * = 16px, subtítulo `small muted` e metadados `small` = 13px. Variante LOCAL por
 * cima do `ItemDaGrade` da casca (que usa 18px e 14px) até a casca acertar o
 * componente; pedido feito em 22/12.
 */
export function ItemDaGrade({
  className,
  ...props
}: React.ComponentProps<typeof ItemDaGradeDaCasca>) {
  return (
    <ItemDaGradeDaCasca
      className={cn(
        "[&_.font-display]:text-base [&_.font-display]:font-[650] [&_.font-display]:leading-[1.25] [&_.font-display+p]:text-[13px] [&>div.border-t]:text-[13px]",
        className,
      )}
      {...props}
    />
  );
}

// K.card, a busca do kit e a bolinha da etiqueta: promovidos pela casca para
// `components/ui/kit-do-prototipo.tsx` (idênticos); reexportados aqui.
export { BolinhaDaEtiqueta, BuscaDoKit, CartaoDoKit } from "@/components/ui/kit-do-prototipo";

/**
 * `.tabs` / `.tabs__tab` do protótipo (ds.css): aba de 44px, `padding: 0 12px`,
 * 14px em peso 600, cinza fora da vez e filete dourado recuado 12px. Variante
 * LOCAL por cima do `TabsList`/`TabsTrigger` de `components/ui/tabs` até a casca
 * levar a régua para o componente (pedido feito à casca em 22/12).
 */
export const LISTA_DE_ABAS_DO_PROTOTIPO = "h-auto max-w-full flex-wrap justify-start gap-1 lg:h-auto";
export const ABA_DO_PROTOTIPO =
  "min-h-11 px-3 text-sm font-semibold text-text-subtle hover:text-foreground lg:min-h-11 data-[state=active]:after:inset-x-3";

/**
 * O "voltar" do `K.page({ back })` do protótipo: botão fantasma pequeno
 * (`btn btn--ghost btn--sm`) com a seta de 20px e o nome da tela de origem.
 */
export function VoltarPara({ href, rotulo }: { href: string; rotulo: React.ReactNode }) {
  return (
    <div>
      <Button asChild variant="ghost" size="sm" className="gap-1.5 [&_svg]:size-5">
        <Link href={href}>
          <CaretLeft aria-hidden />
          {rotulo}
        </Link>
      </Button>
    </div>
  );
}

/**
 * `.table` do protótipo: corpo em 14px e cabeçalho 12px/600. A `Table` da casca
 * usa 13px na célula e peso 500 no cabeçalho (pedido feito à casca em 22/12);
 * enquanto ela não muda, as telas da operação passam esta classe na `<Table>`.
 */
export const TABELA_DO_PROTOTIPO = "[&_td]:text-sm [&_th]:h-auto [&_th]:py-2.5 [&_th]:font-semibold";
