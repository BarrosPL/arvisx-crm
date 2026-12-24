import type { ReactNode } from "react";

/**
 * O texto de ajuda de uma chave de Conversões.
 *
 * No cartão "Outros envios à Meta" o protótipo mostra só o nome da chave; o
 * texto longo (que explica o que sai e para quem) não pode se perder, então
 * fica atrás de "Saiba mais" (decisão do dono, 22/12). Fora do cartão, segue
 * o parágrafo de sempre.
 */
export function AjudaDaChave({
  recolhida,
  rotulo,
  children,
}: {
  recolhida: boolean;
  rotulo: string;
  children: ReactNode;
}) {
  if (!recolhida) {
    return <p className="max-w-2xl text-xs text-muted-foreground">{children}</p>;
  }
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-text-muted outline-hidden hover:text-text focus-visible:underline">
        {rotulo}
      </summary>
      <p className="mt-1 max-w-2xl text-muted-foreground">{children}</p>
    </details>
  );
}
