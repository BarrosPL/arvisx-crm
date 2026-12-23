/**
 * O rodapé fixo de ações das telas no CELULAR (protótipo mobile-novo, `.endbar`,
 * regra 616 do PARIDADE: "Ação principal no rodapé fixo").
 *
 * Abaixo de `lg` os filhos viram uma barra presa ao fim da área que rola (o
 * `<main>`), com fundo, fio em cima e os botões lado a lado em partes iguais;
 * a barra de abas da casca fica embaixo dela, porque o `<main>` já desconta a
 * faixa da barra. É `sticky`, não `fixed`: mora dentro do conteúdo, então não
 * cobre nada que a casca desenhe e não precisa declarar ocupação de rodapé.
 *
 * No desktop (`lg` para cima) o invólucro some (`display: contents`): os
 * botões ficam exatamente onde a tela os põe, com o desenho de sempre.
 */
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function RodapeDoCelular({
  children,
  className,
  testId,
}: {
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      data-rodape-do-celular=""
      className={cn(
        "lg:contents",
        "max-lg:sticky max-lg:bottom-0 max-lg:z-20 max-lg:-mx-4 max-lg:mt-auto max-lg:flex max-lg:gap-2 max-lg:border-t max-lg:border-border max-lg:bg-surface max-lg:px-4 max-lg:py-3",
        "max-lg:[&>*]:min-w-0 max-lg:[&>*]:flex-1",
        className,
      )}
    >
      {children}
    </div>
  );
}
