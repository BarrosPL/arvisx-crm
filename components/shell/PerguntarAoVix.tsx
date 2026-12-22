"use client";

import { abrirOVix, useVixPresente } from "@/components/assistente/presenca";
import { useT } from "@/hooks/i18n/useT";
import { Sparkle } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

/**
 * "Perguntar ao Vix" no pé do menu, como no protótipo "Órbita" (`.vixbtn`).
 *
 * Não é função nova: é a MESMA ação da entrada "Perguntar ao assistente" da
 * paleta (⌘K), `abrirOVix()`, que dispara o evento que o `PainelDoVix` escuta.
 * Aparece só quando o painel do Vix está montado nesta tela (`useVixPresente`),
 * a mesma régua da paleta: sem Vix (plano, papel, desligado), não há botão.
 *
 * É a ÚNICA entrada visível do Vix (o lançador flutuante saiu em 21/12/2026,
 * decisão do dono). No celular ela aparece na gaveta do "Mais"/hambúrguer, que
 * monta o mesmo `SidebarContent`: `aoAbrir` fecha a gaveta antes de abrir o Vix,
 * senão o painel nasceria atrás dela.
 */
export function PerguntarAoVix({ collapsed = false, aoAbrir }: { collapsed?: boolean; aoAbrir?: () => void }) {
  const t = useT();
  const presente = useVixPresente();
  if (!presente) return null;
  return (
    <button
      type="button"
      onClick={() => {
        aoAbrir?.();
        abrirOVix();
      }}
      title={collapsed ? t("Perguntar ao Vix") : undefined}
      aria-label={collapsed ? t("Perguntar ao Vix") : undefined}
      data-testid="menu-perguntar-ao-vix"
      className={cn(
        "mb-1.5 flex w-full items-center gap-2.5 rounded-md border border-ouro-linha bg-ouro-fundo px-3 py-2 text-left text-sidebar-active-foreground transition-colors hover:border-ouro",
        collapsed && "justify-center px-2",
      )}
    >
      <Sparkle size={18} weight="fill" aria-hidden className="shrink-0 text-ouro-texto" />
      {!collapsed && (
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[13px] font-semibold">{t("Perguntar ao Vix")}</span>
          <span className="truncate text-[11px] text-text-muted">{t("Seu assistente")}</span>
        </span>
      )}
    </button>
  );
}
