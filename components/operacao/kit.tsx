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

import { BarraDaSubtela } from "@/components/shell/BarraDaSubtela";
import { Button } from "@/components/ui/button";
import { CaretLeft } from "@/lib/ui/icons";

import { cn } from "@/lib/utils";

/** `.page__head`: título e subtítulo à esquerda, ações à direita, alinhadas embaixo. */
export function CabecalhoDaTela({
  titulo,
  subtitulo,
  acoes,
  voltar,
  className,
}: {
  titulo: React.ReactNode;
  subtitulo?: React.ReactNode;
  acoes?: React.ReactNode;
  /**
   * Sub-tela no celular: com `voltar`, abaixo de `lg` o cabeçalho da casca vira
   * a barra da sub-tela (voltar à esquerda, o título no meio) e o título grande
   * fica só para leitor de tela. No computador nada muda.
   */
  voltar?: { href: string; rotulo?: string };
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-end gap-4", className)}>
      {voltar ? <BarraDaSubtela voltar={voltar} titulo={titulo} /> : null}
      <div className="min-w-0 flex-1 sm:min-w-[240px]">
        <h1 className={cn("text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]", voltar && "max-lg:sr-only")}>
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
export { GradeDeItens, ItemDaGrade } from "@/components/ui/item-da-grade";

// K.card, a busca do kit e a bolinha da etiqueta: promovidos pela casca para
// `components/ui/kit-do-prototipo.tsx` (idênticos); reexportados aqui.
export { BolinhaDaEtiqueta, BuscaDoKit, CartaoDoKit } from "@/components/ui/kit-do-prototipo";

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

