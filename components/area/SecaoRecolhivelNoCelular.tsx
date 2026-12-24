"use client";
/**
 * SEÇÃO RECOLHÍVEL NO CELULAR (protótipo mobile-novo, regra 624: "Seções e
 * cartões com título → cartões recolhíveis", `details.card.fold` com a seta
 * `chev` no título, aberto de início).
 *
 * Ilha client pequena para telas server (o `NavHub` da Análise): só o título
 * vira botão, e só abaixo de `lg` (largura lida no navegador). No desktop, e no
 * servidor antes de saber a largura, o título é o mesmo `<h2>` de texto de
 * sempre e o conteúdo nunca some.
 */
import { useState, type ReactNode } from "react";

import { useTelaLarga } from "@/lib/ui/tela-larga";
import { CaretDown } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

export function SecaoRecolhivelNoCelular({
  tituloId,
  titulo,
  className,
  classeDoTitulo,
  children,
}: {
  tituloId: string;
  titulo: ReactNode;
  className?: string;
  classeDoTitulo?: string;
  children: ReactNode;
}) {
  const telaLarga = useTelaLarga();
  const [aberta, setAberta] = useState(true);
  const noCelular = telaLarga === false;
  const conteudoId = `${tituloId}-conteudo`;
  return (
    <section aria-labelledby={tituloId} className={className}>
      <h2 id={tituloId} className={classeDoTitulo}>
        {noCelular ? (
          <button
            type="button"
            aria-expanded={aberta}
            aria-controls={conteudoId}
            onClick={() => setAberta((v) => !v)}
            className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 border-0 bg-transparent p-0 text-left font-[inherit] text-[inherit] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
          >
            <span className="min-w-0">{titulo}</span>
            <CaretDown
              size={16}
              aria-hidden
              className={cn("shrink-0 text-text-subtle transition-transform", aberta && "rotate-180")}
            />
          </button>
        ) : (
          titulo
        )}
      </h2>
      <div id={conteudoId} hidden={noCelular && !aberta}>
        {children}
      </div>
    </section>
  );
}
