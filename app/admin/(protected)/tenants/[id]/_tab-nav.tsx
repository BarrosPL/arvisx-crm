"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BotaoMaisAbas } from "@/components/area/FolhaDeOpcoes";
import { useT } from "@/hooks/i18n/useT";

interface TabItem {
  label: string;
  href: string;
  disabled: boolean;
}

interface TabNavProps {
  basePath: string;
  tabs: TabItem[];
}

export function TabNav({ basePath, tabs }: TabNavProps) {
  const t = useT();
  const pathname = usePathname();
  const router = useRouter();
  const ativa = (tab: TabItem) =>
    tab.href === "" ? pathname === basePath || pathname === basePath + "/" : pathname.startsWith(basePath + tab.href);

  return (
    // Celular (protótipo `#/admin/tenants/<id>`): segmentado com as 4 primeiras
    // abas e o "…" (Mais abas) → folha com todas. Desktop igual.
    <div className="flex gap-0 border-b max-lg:grid max-lg:grid-flow-col max-lg:auto-cols-[minmax(0,auto)] max-lg:gap-0.5 max-lg:rounded-[11px] max-lg:border-0 max-lg:bg-surface-elevated max-lg:p-[3px]">
      {tabs.map((tab, i) => {
        const href = basePath + tab.href;
        // Overview matches exactly; others match as prefix
        const isActive = tab.href === ""
          ? pathname === basePath || pathname === basePath + "/"
          : pathname.startsWith(href);

        return (
          <Link
            key={tab.label}
            href={tab.disabled ? "#" : href}
            aria-disabled={tab.disabled}
            className={[
              "px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
              "max-lg:mb-0 max-lg:flex max-lg:h-9 max-lg:min-w-0 max-lg:items-center max-lg:justify-center max-lg:rounded-[9px] max-lg:border-b-0 max-lg:px-1.5 max-lg:text-[13.5px] max-lg:font-semibold max-lg:whitespace-nowrap",
              isActive && "max-lg:bg-surface max-lg:shadow-sm",
              i >= 4 && !isActive && "max-lg:hidden",
              tab.disabled
                ? "cursor-not-allowed text-muted-foreground border-transparent"
                : isActive
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:border-muted-foreground/40",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {t(tab.label)}
            {tab.disabled && (
              <span className="ml-1.5 text-[10px] font-normal opacity-60">
                {t("em breve")}
              </span>
            )}
          </Link>
        );
      })}
      <BotaoMaisAbas
        testId="admin-tenant-mais-abas"
        aoEscolher={(href) => router.push(basePath + href)}
        abas={tabs.map((tab) => ({
          valor: tab.href,
          rotulo: t(tab.label),
          atual: ativa(tab),
          desabilitada: tab.disabled,
        }))}
      />
    </div>
  );
}
