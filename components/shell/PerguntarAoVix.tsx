"use client";

import { abrirOVix, useVixPresente } from "@/components/assistente/presenca";
import { useT } from "@/hooks/i18n/useT";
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
        // Protótipo `.nav__vix`: 44px, borda e fundo do destaque, orbe à esquerda.
        "mb-1.5 flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-md border border-ouro-linha bg-ouro-fundo py-0 pr-2.5 pl-1 text-left font-semibold text-text hover:border-ouro",
        collapsed && "justify-center px-0",
      )}
    >
      <span className="orbe" aria-hidden data-vix-orbe-do-menu="">
        <span className="orbe__core" />
      </span>
      {!collapsed && (
        <span className="min-w-0">
          {t("Perguntar ao Vix")}
          <small className="block text-xs font-normal text-text-subtle">{t("Seu assistente")}</small>
        </span>
      )}
    </button>
  );
}
