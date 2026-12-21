"use client";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/hooks/i18n/useT";
import { Sliders } from "@/lib/ui/icons";

/** Menu "Configurar" da área Agentes de IA (protótipo `#/agentes`). */
export function ConfigurarAgentesMenu({ itens }: { itens: Array<{ href: string; rotulo: string }> }) {
  const t = useT();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" data-testid="configurar-agentes">
          <Sliders size={16} aria-hidden className="mr-2" />
          {t("Configurar")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {itens.map((i) => (
          <DropdownMenuItem key={i.href} asChild>
            <Link href={i.href}>
              <Sliders size={16} aria-hidden className="mr-2" />
              {t(i.rotulo)}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
