"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { useDestinosVisiveis } from "@/components/shell/areas-visiveis";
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
  if (mostradas.length < 2) return null;
  // A aba mais específica vence (ex.: `/app/team?aba=setores` sobre `/app/team`).
  const atual = mostradas
    .filter((a) => casa(a.href, pathname, busca))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav
      aria-label={t(daArea.rotulo)}
      data-testid={`abas-da-area-${area}`}
      className={cn(
        "mb-2 flex max-w-full gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]",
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
            className={cn(
              "relative inline-flex min-h-11 items-center gap-1.5 px-3 text-sm font-semibold whitespace-nowrap no-underline transition-colors",
              ativa
                ? "text-text after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-[2px] after:bg-ouro"
                : "text-text-subtle hover:text-text",
            )}
          >
            {t(aba.label)}
            {contadores?.[aba.href] != null ? <ContagemDaAba valor={contadores[aba.href] as number} /> : null}
          </Link>
        );
      })}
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
