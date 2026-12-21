"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useHotkeys } from "react-hotkeys-hook";
import { cn } from "@/lib/utils";
import { LogotipoDoProduto } from "@/components/branding/MarcaDoProduto";
import { marcaEhADoProduto } from "@/lib/branding";
import { useMarcaDaInstalacao } from "@/lib/branding/contexto";
import { useT } from "@/hooks/i18n/useT";
import type { ModuloOpcional } from "@/lib/instalacao/modulos";
import { ADMIN_GROUPS, destinosDoAdmin } from "@/lib/admin/navegacao";
import { IconeDoAdmin } from "./IconeDoAdmin";
import { AdminCommandPalette } from "./AdminCommandPalette";

/**
 * Menu do administrador da instalação — RODADA DE FIDELIDADE (21/12/2026):
 * desenhado como o `navAdmin` do protótipo aprovado (`assets/completo-admin.js`):
 * logo, "Admin Plataforma" em verde, a busca "Buscar..." com Ctrl K, os grupos
 * OPERAÇÃO / CLIENTES / CANAIS / PLATAFORMA em mono maiúsculo (o `.nav__group`
 * do protótipo envolve os itens, que herdam a mesma fonte) e, no pé,
 * "Voltar pra app" com o e-mail de quem está entrando.
 *
 * A LISTA continua em `lib/admin/navegacao.ts` (fonte única do menu e da
 * busca), vigiada por `tests/unit/admin-navegacao-completude.test.ts`.
 */

interface AdminSidebarProps {
  userEmail: string;
  /** Módulos ligados na instalação: decidem as entradas com `modulo`. Padrão: nenhum. */
  modulosLigados?: readonly ModuloOpcional[];
  /** "mobile" = a mesma navegação dentro da gaveta que `AdminShell` abre no celular. */
  variant?: "desktop" | "mobile";
}

export function AdminSidebar({ userEmail, variant = "desktop", modulosLigados = [] }: AdminSidebarProps) {
  const t = useT();
  const isMobile = variant === "mobile";
  const pathname = usePathname();
  const marca = useMarcaDaInstalacao();
  const destinos = destinosDoAdmin(modulosLigados);
  const [buscaAberta, setBuscaAberta] = useState(false);
  useHotkeys("mod+k", () => setBuscaAberta(true), {
    preventDefault: true,
    enableOnFormTags: true,
    enabled: !isMobile,
  });

  return (
    <aside
      className={cn(
        "flex flex-col gap-1 bg-[color-mix(in_srgb,var(--color-ouro-fundo)_35%,var(--color-surface))] px-3 py-4 text-sidebar-foreground",
        isMobile
          ? "h-full w-full"
          : "sticky top-0 hidden h-dvh w-[236px] shrink-0 border-r border-sidebar-border lg:flex",
      )}
    >
      <div className="flex shrink-0 items-center px-2 pt-1 pb-3.5">
        {marcaEhADoProduto(marca) ? (
          <LogotipoDoProduto nome={marca.name} className="h-[22px] w-auto max-w-[185px]" />
        ) : (
          <span className="min-w-0 truncate font-semibold tracking-tight text-text" title={marca.name}>
            {marca.name}
          </span>
        )}
      </div>
      <p className="px-2.5 text-[13px] font-semibold text-ouro-texto">{t("Admin Plataforma")}</p>
      <button
        type="button"
        onClick={() => setBuscaAberta(true)}
        aria-label={t("Buscar telas da instalação")}
        className="mb-1 flex min-h-[38px] w-full cursor-pointer items-center gap-2 rounded-sm border border-sidebar-border bg-bg px-2.5 text-sidebar-muted"
      >
        <IconeDoAdmin nome="search" pequeno />
        <span className="min-w-0 truncate text-left">{t("Buscar...")}</span>
        <kbd className="ml-auto inline-flex h-[22px] min-w-[22px] shrink-0 items-center rounded-[5px] border border-b-2 border-border-strong bg-surface px-1.5 font-mono text-[11px] leading-none font-medium text-text-muted">
          Ctrl K
        </kbd>
      </button>
      <AdminCommandPalette open={buscaAberta} onOpenChange={setBuscaAberta} modulosLigados={modulosLigados} />
      <nav
        className="-mx-1.5 min-h-0 flex-1 overflow-y-auto px-1.5 [scrollbar-width:thin]"
        aria-label={t("Navegação plataforma")}
      >
        {ADMIN_GROUPS.map((grupo) => {
          const itens = destinos.filter((d) => d.group === grupo.id);
          if (itens.length === 0) return null;
          return (
            <div
              key={grupo.id}
              className="px-2.5 pt-3.5 pb-1.5 font-mono text-[11px] leading-none font-semibold tracking-[0.08em] text-sidebar-muted uppercase"
            >
              <p>{t(grupo.label)}</p>
              <div className="-mx-2.5 mt-1.5 grid gap-px">
                {itens.map((item) => {
                  const ativo = pathname === item.href || pathname.startsWith(item.href + "/");
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={t(item.description)}
                      aria-current={ativo ? "page" : undefined}
                      className={cn(
                        "relative flex min-h-[38px] items-center gap-2.5 rounded-sm px-2.5 font-medium no-underline",
                        ativo
                          ? "bg-ouro-fundo font-semibold text-text before:absolute before:top-2 before:bottom-2 before:-left-3 before:w-[3px] before:rounded-r-[3px] before:bg-ouro [&>[data-icone]]:text-ouro-texto"
                          : "text-sidebar-foreground hover:bg-sidebar-hover hover:text-sidebar-active-foreground",
                      )}
                    >
                      <IconeDoAdmin nome={item.icone} className="size-6" />
                      <span className="min-w-0 truncate">{t(item.label)}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
      <div className="mt-2 grid gap-1 border-t border-sidebar-border px-2 pt-2.5 pb-2.5">
        <Link
          href="/app"
          className="-mx-2 flex min-h-[38px] items-center gap-2.5 rounded-sm px-2.5 font-medium text-sidebar-foreground no-underline hover:bg-sidebar-hover"
        >
          <IconeDoAdmin nome="right" />
          <span>{t("Voltar pra app")}</span>
        </Link>
        <span className="truncate px-0.5 text-[13px] text-text-muted" title={userEmail}>
          {userEmail}
        </span>
      </div>
    </aside>
  );
}
