"use client";
/**
 * O topo das telas de "Configurar" de uma área (protótipo
 * `#/<área>/configurar/<item>`, `AREA_CFG` em `reorg.js`): título da tela,
 * "<Área> › Configurar" embaixo, "Voltar para <Área>" à direita e as abas com
 * as telas irmãs.
 *
 * Veio de `components/area/ConfigurarDaArea.tsx` (frente agenda-propostas) com
 * a MESMA API, para as outras áreas (funil, operação, IA) usarem sem depender
 * de arquivo de outra frente. Quem já usa a de lá troca só o import.
 *
 * As abas podem vir prontas (`itens`) ou do registro das áreas
 * (`doRegistro="funil"`, como o `BotaoConfigurarDaArea`): aí os itens são os de
 * `CONFIGURAR_DA_AREA` que a pessoa alcança, decididos pelo catálogo.
 *
 * Estas telas ficam FORA da moldura das Configurações
 * (`ROTAS_DE_CONFIGURAR_DA_AREA` em `components/settings/MolduraDasConfiguracoes.tsx`).
 */
import Link from "next/link";

import { useDestinosVisiveis } from "@/components/shell/areas-visiveis";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { roleAtLeast, type Role } from "@/lib/auth/types";
import { CONFIGURAR_DA_AREA, itensVisiveis, type AreaDoPrototipo } from "@/lib/navigation/areas";
import { CaretLeft } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

export type ItemDeConfigurar = { href: string; rotulo: string; minRole?: Role };

/** Os itens de `CONFIGURAR_DA_AREA[area]` que a pessoa alcança, no formato das abas. */
export function useItensDeConfigurarDaArea(area: AreaDoPrototipo | undefined): ItemDeConfigurar[] {
  const { visiveis, doCatalogo } = useDestinosVisiveis();
  if (!area) return [];
  return itensVisiveis(CONFIGURAR_DA_AREA[area].itens, visiveis, doCatalogo).map((i) => ({
    href: i.href,
    rotulo: i.label,
  }));
}

/** Topo das telas de configuração de uma área: título, "<Área> › Configurar", voltar e abas. */
export function CabecalhoDeConfigurar({
  titulo,
  area,
  voltarHref,
  itens,
  atual,
  doRegistro,
}: {
  titulo: string;
  area: string;
  voltarHref: string;
  itens?: ItemDeConfigurar[];
  atual: string;
  /** Tira as abas de `CONFIGURAR_DA_AREA` em vez de `itens`. */
  doRegistro?: AreaDoPrototipo;
}) {
  const t = useT();
  const { activeOrg } = useAuth();
  const doRegistroItens = useItensDeConfigurarDaArea(doRegistro);
  const fonte = doRegistro ? doRegistroItens : (itens ?? []);
  const visiveis = fonte.filter((i) => !i.minRole || roleAtLeast(activeOrg?.role, i.minRole));
  // Protótipo `.page`: 16px entre o cabeçalho e as abas no celular, 24px de 1024px para cima.
  return (
    <div className="flex flex-col gap-4 lg:gap-6" data-testid="cabecalho-de-configurar">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-[240px] flex-1">
          <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">{titulo}</h1>
          {/* Protótipo `.page__sub`: 16px de 1024px para cima. */}
          <p className="mt-1.5 text-sm text-muted-foreground lg:text-base">
            {area} › {t("Configurar")}
          </p>
        </div>
        <Button asChild variant="ghost">
          <Link href={voltarHref}>
            <CaretLeft size={16} aria-hidden />
            <span>
              {t("Voltar para")} {area}
            </span>
          </Link>
        </Button>
      </header>
      {visiveis.length > 1 ? (
        <nav
          aria-label={`${t("Configurar")} ${area}`}
          className="flex max-w-full gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]"
        >
          {visiveis.map((item) => {
            const ativo = item.href === atual;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                aria-current={ativo ? "page" : undefined}
                className={cn(
                  // Protótipo `.tabs__tab`: 44px, 600 14px, `ink-3` fora da vez,
                  // a atual com o fio verde de 2px a 12px das bordas.
                  "relative inline-flex min-h-11 items-center px-3 text-sm font-semibold whitespace-nowrap no-underline transition-colors",
                  ativo
                    ? "text-text after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-[2px] after:bg-ouro"
                    : "text-text-subtle hover:text-text",
                )}
              >
                {t(item.rotulo)}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
