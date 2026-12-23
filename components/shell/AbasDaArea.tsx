"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import { useDestinosVisiveis } from "@/components/shell/areas-visiveis";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/hooks/i18n/useT";
import { ABAS_DA_AREA, itensVisiveis } from "@/lib/navigation/areas";
import { cn } from "@/lib/utils";

function casa(href: string, pathname: string, busca: URLSearchParams | null): boolean {
  const [caminho, query] = href.split("?");
  if (!(pathname === caminho || pathname.startsWith(`${caminho}/`))) return false;
  if (!query) return true;
  const esperado = new URLSearchParams(query);
  for (const [k, v] of esperado) if (busca?.get(k) !== v) return false;
  return true;
}

/**
 * As abas de ÁREA do protótipo (`areaTabs` em `reorg.js`, `.area-tabs` com
 * `K.tabs`): uma faixa acima das abas internas da tela, ex.: "Automações ·
 * Webhooks · Follow-ups". 44px de altura, texto 14/600, a aba atual com o fio
 * de 2px no destaque embaixo. Cada aba é um link para a tela dela.
 *
 * `contadores` (opcional) põe o número ao lado do rótulo, como o terceiro item
 * da lista do `K.tabs` (`<span class="chip__count">`, ex.: "Fila 42"). A chave
 * é o `href` da aba; `null`/ausente = sem número.
 */
export function AbasDaArea({
  area,
  className,
  contadores,
}: {
  area: keyof typeof ABAS_DA_AREA;
  className?: string;
  contadores?: Partial<Record<string, number | null>>;
}) {
  const t = useT();
  const pathname = usePathname() ?? "";
  const busca = useSearchParams();
  const { visiveis, doCatalogo } = useDestinosVisiveis();
  const daArea = ABAS_DA_AREA[area];
  const mostradas = itensVisiveis(daArea.abas, visiveis, doCatalogo);
  const faixa = useRef<HTMLElement | null>(null);
  const chaveDasAbas = mostradas.map((a) => a.href).join("|");
  /**
   * NO CELULAR a faixa é o segmentado do protótipo `mobile-novo` (`.qseg.dseg`,
   * `fitSeg` em `m-desk.js`): todas numa linha; o que não cabe sai da linha, da
   * última para a primeira (a atual nunca sai), e o "…" ("Mais abas") lista
   * todas. Se nem assim couber, os rótulos são cortados com reticências.
   * No computador (lg+) a faixa é a de sempre e nada é escondido.
   */
  useEffect(() => {
    const nav = faixa.current;
    // Sem `matchMedia`/`ResizeObserver` (jsdom dos testes) a faixa fica inteira.
    if (!nav || typeof window.matchMedia !== "function" || typeof ResizeObserver === "undefined")
      return;
    const estreita = window.matchMedia("(width < 64rem)");
    const ajustar = () => {
      const abas = Array.from(nav.querySelectorAll<HTMLElement>("[data-aba-da-area]"));
      const mais = nav.querySelector<HTMLElement>("[data-mais-abas]");
      abas.forEach((a) => (a.hidden = false));
      nav.removeAttribute("data-cortar");
      if (mais) mais.hidden = true;
      if (!estreita.matches) return;
      const estoura = () => {
        nav.setAttribute("data-medir", "");
        const r = nav.scrollWidth > nav.clientWidth + 1;
        nav.removeAttribute("data-medir");
        return r;
      };
      if (!estoura()) return;
      if (mais) mais.hidden = false;
      for (const aba of [...abas].reverse()) {
        if (!estoura()) break;
        if (aba.getAttribute("aria-current") === "page") continue;
        aba.hidden = true;
      }
      if (estoura()) nav.setAttribute("data-cortar", "");
    };
    ajustar();
    const observador = new ResizeObserver(ajustar);
    observador.observe(nav);
    estreita.addEventListener("change", ajustar);
    return () => {
      observador.disconnect();
      estreita.removeEventListener("change", ajustar);
    };
  }, [chaveDasAbas, pathname]);
  if (mostradas.length < 2) return null;
  // A aba mais específica vence (ex.: `/app/team?aba=setores` sobre `/app/team`).
  const atual = mostradas
    .filter((a) => casa(a.href, pathname, busca))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav
      ref={faixa}
      aria-label={t(daArea.rotulo)}
      data-testid={`abas-da-area-${area}`}
      className={cn(
        "group/faixa mb-2 flex max-w-full [scrollbar-width:none] gap-1 overflow-x-auto border-b border-border",
        // `.qseg.dseg` do protótipo de celular: fundo rebaixado, 3px de folga, 11px de canto.
        "max-lg:min-w-0 max-lg:gap-0.5 max-lg:overflow-hidden max-lg:rounded-[11px] max-lg:border-b-0 max-lg:bg-surface-elevated max-lg:px-[3px]",
        className,
      )}
    >
      {mostradas.map((aba) => {
        const ativa = aba.href === atual;
        return (
          <Link
            key={aba.href}
            href={aba.href}
            prefetch={false}
            aria-current={ativa ? "page" : undefined}
            data-aba-da-area=""
            className={cn(
              "relative inline-flex min-h-11 items-center gap-1.5 px-3 text-sm font-semibold whitespace-nowrap no-underline transition-colors",
              ativa
                ? "text-text after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-[2px] after:bg-ouro"
                : "text-text-subtle hover:text-text",
              // `.qseg__b`: a pílula de 36px (a atual branca, com sombra leve, sem o
              // fio) é desenhada DENTRO de um alvo de 44px: o piso de toque do produto.
              "max-lg:isolate max-lg:h-11 max-lg:min-h-11 max-lg:min-w-0 max-lg:flex-[1_1_auto] max-lg:justify-center max-lg:gap-1 max-lg:rounded-[9px] max-lg:px-2.5 max-lg:text-[13.5px] max-lg:after:hidden",
              ativa &&
                "max-lg:before:absolute max-lg:before:inset-x-0 max-lg:before:inset-y-1 max-lg:before:-z-10 max-lg:before:rounded-[9px] max-lg:before:bg-surface max-lg:before:shadow-[0_1px_2px_rgba(0,0,0,.05)] max-lg:before:content-['']",
              "group-data-[medir]/faixa:flex-none group-data-[medir]/faixa:px-3",
              "group-data-[cortar]/faixa:block group-data-[cortar]/faixa:truncate group-data-[cortar]/faixa:text-center group-data-[cortar]/faixa:leading-11",
            )}
          >
            {t(aba.label)}
            {contadores?.[aba.href] != null ? <ContagemDaAba valor={contadores[aba.href] as number} /> : null}
          </Link>
        );
      })}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            hidden
            data-mais-abas=""
            aria-label={t("Mais abas")}
            className="grid h-11 w-9 shrink-0 place-items-center rounded-[9px] text-text-subtle lg:hidden"
          >
            <IconeDoMenu nome="more" pequeno />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[220px]">
          {mostradas.map((aba) => (
            <DropdownMenuItem key={aba.href} asChild>
              <Link
                href={aba.href}
                prefetch={false}
                className="flex items-center gap-2 no-underline"
              >
                <span className="grid size-4 place-items-center">
                  {aba.href === atual ? <IconeDoMenu nome="check" pequeno /> : null}
                </span>
                {t(aba.label)}
                {contadores?.[aba.href] != null ? (
                  <ContagemDaAba valor={contadores[aba.href] as number} />
                ) : null}
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}

/** `.chip__count` do protótipo: 600 11px/1 mono, 3px 6px, pílula em `surface-2`. */
export function ContagemDaAba({ valor }: { valor: number }) {
  return (
    <span
      data-testid="contagem-da-aba"
      className="rounded-full bg-surface-elevated px-1.5 py-[3px] font-mono text-[11px] leading-none font-semibold text-text-muted tabular-nums"
    >
      {valor}
    </span>
  );
}
