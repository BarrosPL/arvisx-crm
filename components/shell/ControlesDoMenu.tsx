"use client";
import type React from "react";
import { AlertsBell } from "./AlertsBell";
import { SearchTrigger } from "./SearchTrigger";
import { TenantSwitcher } from "./TenantSwitcher";
import { UserMenu } from "./UserMenu";
import { BotaoDoPainelDoModulo } from "@/components/modulo/PainelDoModulo";
import { cn } from "@/lib/utils";

/**
 * OS CONTROLES GLOBAIS NA COLUNA DO MENU (design "Órbita", etapa 1b).
 *
 * No protótipo aprovado o computador não tem barra no topo: a organização, a
 * busca, o sino e o painel do módulo ficam no alto da coluna do menu, e a conta
 * (com idioma e tema) no rodapé dela. No celular eles continuam no cabeçalho
 * (`TopBar`).
 *
 * Quem decide o lugar é a casca, por `useTelaLarga`, e cada controle é montado
 * UMA vez: os mesmos `data-testid`, um atalho Ctrl K, uma consulta do sino.
 * Enquanto a largura não é conhecida (servidor e hidratação), estes blocos
 * desenham só o espaço reservado — a mesma altura, sem nada clicável.
 */
export function ControlesDoAltoDoMenu({
  collapsed,
  reservado = false,
  botaoDeRecolher,
}: {
  collapsed: boolean;
  reservado?: boolean;
  /** O botão de recolher do menu: no protótipo ele fecha a linha da busca. */
  botaoDeRecolher?: React.ReactNode;
}) {
  if (reservado) {
    return <div aria-hidden className={cn("shrink-0", collapsed ? "h-[136px]" : "h-[132px]")} />;
  }
  if (collapsed) {
    return (
      <div data-casca="menu-controles" className="flex shrink-0 flex-col items-center gap-1 px-2 pb-2">
        <TenantSwitcher lugar="trilho" />
        <SearchTrigger lugar="trilho" />
        <AlertsBell />
        <BotaoDoPainelDoModulo />
      </div>
    );
  }
  return (
    <div data-casca="menu-controles" className="flex shrink-0 flex-col">
      <TenantSwitcher lugar="menu" />
      <div className="mb-1 flex items-center gap-1.5">
        <SearchTrigger lugar="menu" />
        <AlertsBell lugar="menu" />
        <BotaoDoPainelDoModulo />
        {botaoDeRecolher}
      </div>
    </div>
  );
}

export function ContaNoRodapeDoMenu({
  collapsed,
  reservado = false,
}: {
  collapsed: boolean;
  reservado?: boolean;
}) {
  if (reservado) {
    return <div aria-hidden className={cn("shrink-0", collapsed ? "h-[140px]" : "h-[52px]")} />;
  }
  return (
    <div
      data-casca="menu-conta"
      className={cn(
        "flex shrink-0 border-t border-sidebar-border pt-2",
        collapsed ? "justify-center" : "items-center",
      )}
    >
      <UserMenu lugar={collapsed ? "trilho" : "menu"} />
    </div>
  );
}
