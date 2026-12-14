"use client";
import { useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { MagnifyingGlass } from "@/lib/ui/icons";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { CommandPalette } from "@/components/shell/CommandPalette";

/**
 * `lugar`: "topo" é o cabeçalho do celular; "menu" é a linha da busca na coluna
 * do menu (protótipo "Órbita": lupa, "Buscar..." e "Ctrl K"); "trilho" é o menu
 * recolhido, só a lupa. A casca monta UMA busca só (`useTelaLarga`), então o
 * atalho Ctrl K e a paleta continuam únicos.
 */
export function SearchTrigger({ lugar = "topo" }: { lugar?: "topo" | "menu" | "trilho" }) {
  const t = useT();
  const [open, setOpen] = useState(false);

  // `enableOnFormTags`: o atalho precisa funcionar com o cursor dentro do
  // composer do inbox, que é onde o operador passa o dia.
  useHotkeys("mod+k", () => setOpen(true), { preventDefault: true, enableOnFormTags: true });

  if (lugar !== "topo") {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={lugar === "trilho" ? t("Buscar...") : undefined}
          title={lugar === "trilho" ? t("Buscar...") : undefined}
          className={
            lugar === "trilho"
              ? "mx-auto flex h-10 w-10 items-center justify-center rounded-md text-sidebar-foreground transition-colors hover:bg-sidebar-hover hover:text-sidebar-active-foreground"
              : "flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-sidebar-border bg-surface px-2.5 text-[13px] text-sidebar-muted transition-colors hover:border-border-strong"
          }
        >
          <MagnifyingGlass size={16} aria-hidden className="shrink-0" />
          {lugar === "menu" ? (
            <>
              <span className="min-w-0 flex-1 truncate text-left">{t("Buscar...")}</span>
              <kbd className="shrink-0 rounded-sm border border-sidebar-border px-1.5 py-0.5 font-mono text-[10px] font-medium">
                Ctrl K
              </kbd>
            </>
          ) : null}
        </button>
        <CommandPalette open={open} onOpenChange={setOpen} />
      </>
    );
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="gap-2 text-text md:w-full md:max-w-[420px] md:justify-start md:border-transparent md:bg-surface-elevated md:shadow-none md:hover:border-border-strong md:hover:bg-surface-elevated"
        onClick={() => setOpen(true)}
      >
        <MagnifyingGlass size={14} aria-hidden />
        {/* Rótulo visível e atalho só de `lg` para cima. Com eles, o botão mede 139 px e não
            encolhe: entre 768 e ~830 px, com um botão a mais no topo (o do módulo
            conectado), ele passava por cima do seletor de organização. O rótulo segue
            para leitor de tela em toda largura. */}
        <span className="text-muted-foreground max-lg:sr-only">{t("Buscar...")}</span>
        <kbd className="ml-auto hidden lg:inline rounded-sm bg-surface px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-border">⌘K</kbd>
      </Button>
      <CommandPalette open={open} onOpenChange={setOpen} />
    </>
  );
}
