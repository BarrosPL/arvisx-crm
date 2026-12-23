"use client";

import Link from "next/link";

import { AcoesDoTopo, CLASSE_DO_BOTAO_DO_TOPO } from "@/components/shell/AcoesDoTopo";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { useDestinosVisiveis } from "@/components/shell/areas-visiveis";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/hooks/i18n/useT";
import { CONFIGURAR_DA_AREA, itensVisiveis, type AreaDoPrototipo } from "@/lib/navigation/areas";
import { cn } from "@/lib/utils";

/**
 * O botão "Configurar" do topo de cada área (protótipo `cfgButton` em
 * `reorg.js`): `btn btn--sm` com o ícone de engrenagem e "Configurar"; no
 * celular (`compacto`), só o ícone (`btn--ghost btn--icon btn--sm`). Abre o
 * menu com as telas de configuração da área, cada uma na sua página.
 *
 * Sem item que a pessoa alcance, o botão não aparece.
 */
export function BotaoConfigurarDaArea({
  area,
  compacto = false,
  className,
}: {
  area: AreaDoPrototipo;
  compacto?: boolean;
  className?: string;
}) {
  const t = useT();
  const { visiveis, doCatalogo } = useDestinosVisiveis();
  const config = CONFIGURAR_DA_AREA[area];
  const itens = itensVisiveis(config.itens, visiveis, doCatalogo);
  if (itens.length === 0) return null;
  const rotulo = `${t("Configurar")} ${t(config.titulo)}`;
  const menu = (
    <DropdownMenuContent align="end" className="min-w-[220px]">
      {itens.map((item) => (
        <DropdownMenuItem key={item.slug} asChild>
          <Link href={item.href} data-configurar-da-area={`${area}/${item.slug}`}>
            <IconeDoMenu nome="config" className="size-5 text-text-subtle" />
            {t(item.label)}
          </Link>
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  );
  return (
    <>
      {/*
      Celular (protótipo mobile-novo, regra 617): o "Configurar" da área sobe para o
      cabeçalho da casca, como ícone ao lado do Vix. O do corpo some abaixo de `lg`;
      no desktop o do cabeçalho nem é montado (`AcoesDoTopo` só desenha abaixo de lg).
    */}
      <AcoesDoTopo>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-testid={`configurar-da-area-${area}-topo`}
              aria-label={rotulo}
              title={t("Configurar")}
              className={CLASSE_DO_BOTAO_DO_TOPO}
            >
              <IconeDoMenu nome="config" className="size-5" />
            </button>
          </DropdownMenuTrigger>
          {menu}
        </DropdownMenu>
      </AcoesDoTopo>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-testid={`configurar-da-area-${area}`}
            aria-label={compacto ? rotulo : undefined}
            title={compacto ? t("Configurar") : undefined}
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-sm text-[13px] font-semibold text-text transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
              compacto
                ? "h-8 w-8 hover:bg-surface-elevated [&>svg]:text-text-muted"
                : "h-8 border border-border-control bg-surface px-3 hover:bg-surface-elevated",
              "max-lg:hidden",
              className,
            )}
          >
            <IconeDoMenu nome="config" className="size-5" />
            {compacto ? null : <span>{t("Configurar")}</span>}
          </button>
        </DropdownMenuTrigger>
        {menu}
      </DropdownMenu>
    </>
  );
}
