import { useId } from "react";

import { CAMINHOS_DOS_ICONES, CAMINHO_INSTAGRAM, SVG_GOOGLE } from "@/lib/ui/icones-do-prototipo";
import { cn } from "@/lib/utils";

export type NomeDoIcone = keyof typeof CAMINHOS_DOS_ICONES | "instagram" | "google";

/**
 * Ícone do protótipo (`.icon`: 20px, traço 1.75; `pequeno` = `.icon--sm`, 16px).
 * Decorativo sempre: o nome acessível vem do rótulo ao lado.
 */
export function IconeDoMenu({
  nome,
  pequeno = false,
  className,
}: {
  nome: NomeDoIcone;
  pequeno?: boolean;
  className?: string;
}) {
  const tamanho = pequeno ? "size-4" : "size-5";
  // Um id POR ícone: com o mesmo id em dois lugares (a lateral escondida no
  // celular e a tela Mais), o navegador usava o gradiente da cópia escondida e
  // o ícone saía em branco.
  const idDoGradiente = `ig-grad-menu-${useId().replace(/:/g, "")}`;
  if (nome === "instagram") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden className={cn("shrink-0", tamanho, className)} data-icone="instagram">
        <defs>
          <radialGradient id={idDoGradiente} cx="30%" cy="107%" r="150%">
            <stop offset="0" stopColor="#FDF497" />
            <stop offset=".05" stopColor="#FDF497" />
            <stop offset=".45" stopColor="#FD5949" />
            <stop offset=".6" stopColor="#D6249F" />
            <stop offset=".9" stopColor="#285AEB" />
          </radialGradient>
        </defs>
        <path fill={`url(#${idDoGradiente})`} d={CAMINHO_INSTAGRAM} />
      </svg>
    );
  }
  if (nome === "google") {
    return (
      <span
        aria-hidden
        data-icone="google"
        className={cn("inline-flex shrink-0 [&>svg]:size-full", tamanho, className)}
        // Desenho oficial fixo (sem dado de fora): o mesmo SVG do protótipo.
        dangerouslySetInnerHTML={{ __html: SVG_GOOGLE.replace('role="img" aria-label="Google"', 'aria-hidden="true"') }}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      data-icone={nome}
      className={cn("shrink-0 fill-none stroke-current", tamanho, className)}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      dangerouslySetInnerHTML={{ __html: CAMINHOS_DOS_ICONES[nome] }}
    />
  );
}
