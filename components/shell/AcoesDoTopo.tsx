"use client";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { useTelaLarga } from "@/lib/ui/tela-larga";
import { cn } from "@/lib/utils";

/** O `id` do lugar, no cabeçalho do celular (`TopBar`), onde os botões da tela entram. */
export const ALVO_DAS_ACOES_DO_TOPO = "acoes-do-topo";

/**
 * OS BOTÕES DA TELA NO CABEÇALHO DO CELULAR — a fileira de ícones do `.top__row`
 * do protótipo `mobile-novo` (em Conversas: Comentários, filtros, Selecionar
 * várias, Configurar; no Funil: busca, filtros, "…").
 *
 * A tela monta `<AcoesDoTopo>` com os botões (use `BotaoDoTopo`), e eles são
 * desenhados no cabeçalho da casca, à esquerda do orbe do Vix, SÓ abaixo de
 * `lg`. No computador nada é desenhado: lá cada tela mostra os próprios
 * controles no corpo, como sempre — o desktop não muda.
 *
 * Com botões da tela no cabeçalho, a busca geral sai dali (regra em
 * `app/globals.css`), como no protótipo.
 */
export function AcoesDoTopo({ children }: { children: ReactNode }) {
  const telaLarga = useTelaLarga();
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (telaLarga !== false) return setAlvo(null);
    setAlvo(document.getElementById(ALVO_DAS_ACOES_DO_TOPO));
  }, [telaLarga]);
  if (!alvo) return null;
  return createPortal(children, alvo);
}

/**
 * `.iconbtn` do cabeçalho (redondo, ícone em `--ink-2`). A CAIXA é de 44×44, o
 * piso de toque: as réguas do e2e (`celular-cabe-na-tela`, `minhas-tarefas-no-celular`)
 * medem pelo `getBoundingClientRect`, e um `::before` maior que a caixa não entra
 * nessa medida.
 */
export const CLASSE_DO_BOTAO_DO_TOPO =
  "relative inline-grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-text-muted no-underline active:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden aria-pressed:bg-surface-elevated aria-pressed:text-text";

/** O ponto verde de "tem filtro ligado" (`.iconbtn__dot`). */
export function PontoDoBotao() {
  return (
    <span
      aria-hidden
      className="absolute top-[9px] right-[9px] h-2 w-2 rounded-full bg-ouro shadow-[0_0_0_2px_var(--color-bg)]"
    />
  );
}

/**
 * O orbe do Vix do protótipo de celular (`.vixbtn__orb`): anel inclinado, a lua
 * no anel e o núcleo, tudo na cor do texto (o botão usa o verde do texto).
 */
export function OrbeDoVix({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("relative grid h-[22px] w-[22px] place-items-center", className)}
    >
      <span className="absolute inset-0 scale-y-[.62] rotate-[-24deg] rounded-full border-[1.75px] border-current" />
      <span className="absolute top-[3px] right-[1px] h-[5px] w-[5px] rounded-full bg-current" />
      <span className="h-2 w-2 rounded-full bg-current" />
    </span>
  );
}
