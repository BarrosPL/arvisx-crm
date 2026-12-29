"use client";
import Link from "next/link";
import { useState } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { useT } from "@/hooks/i18n/useT";
import { useOrganizationTransition } from "./OrganizationTransitionProvider";
import { CaretDown, Storefront } from "@/lib/ui/icons";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { useUser, useActiveOrg } from "@/hooks/auth/AuthProvider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { setActiveOrg } from "@/app/actions/shell/setActiveOrg";

/**
 * `lugar`: onde o seletor está montado. "topo" é o cabeçalho do celular (só o
 * ícone, ver abaixo); "menu" é a coluna do menu no computador, como no
 * protótipo "Órbita" (iniciais, nome e seta numa linha inteira); "trilho" é o
 * menu recolhido de 64px (só as iniciais). É sempre UMA montagem — quem decide
 * o lugar é a casca (`useTelaLarga`).
 */
export function TenantSwitcher({
  lugar = "topo",
}: {
  lugar?: "topo" | "menu" | "trilho" | "linha";
}) {
  const t = useT();
  const user = useUser();
  const active = useActiveOrg();
  const transition = useOrganizationTransition();
  const [isPending, setPending] = useState(false);
  const switchTo = async (orgId: string) => {
    if (orgId === active?.orgId) return;
    flushSync(() => {
      setPending(true);
      transition.begin(t("Carregando organização…"));
    });
    try {
      const result = await setActiveOrg(orgId);
      if (!result.ok) throw new Error(result.error);
      // Novo documento elimina QueryClient, subscriptions e respostas em voo.
      window.location.assign("/app/inbox");
    } catch {
      transition.cancel();
      setPending(false);
      toast.error(
        t("Não foi possível trocar de organização. Seu acesso pode ter mudado. Tente novamente."),
      );
    }
  };

  const agencia = !!active && !user.support && (user.agency_org_ids ?? []).includes(active.orgId);
  // No menu do computador o bloco da empresa aparece SEMPRE (protótipo "Órbita":
  // nome, plano e "Trocar de empresa"); com uma empresa só, o menu lista só ela.
  if (lugar !== "menu" && user.organizations.length <= 1 && !user.is_platform_admin && !agencia)
    return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/*
          ⚠️ NO CELULAR ESTE BOTÃO É SÓ O ÍCONE, e isso não é economia de estilo:
          é o que faz o cabeçalho caber.

          Medido na tela, numa instalação real em 360px: com o nome escrito, o
          botão ocupava 153px e o cabeçalho tinha 14 sobreposições, a pior de
          96px — o nome da organização por baixo do campo de busca, e a busca por
          cima do sino. Hambúrguer + nome + busca + sino + avatar não cabem em
          360px, e o bloco do meio é `flex-1 justify-center` entre dois
          `shrink-0`: quando falta espaço ele transborda por cima dos vizinhos em
          vez de encolher.

          Só o ícone: 40px, e as sobreposições vão a zero. O nome completo
          continua a UM TOQUE, dentro do menu que este botão já abre — e
          continua no `aria-label`, para quem usa leitor de tela.

          `min-w-0` sozinho NÃO resolve (medido): ele deixa o flex comprimir o
          texto, mas a 18px visíveis o nome vira "M…", e as colisões de 13px com
          a busca continuam. O espaço é que não existe.
        */}
        {lugar === "linha" ? (
          // A linha "Trocar de empresa" da tela Mais (protótipo `mobile-novo`:
          // `.opt.mais__i`, ícone solto e a seta à direita).
          <button
            type="button"
            disabled={isPending || !!user.support}
            aria-label={`${t("Trocar de empresa")}: ${active?.name ?? t("Selecionar org")}`}
            data-testid="tenant-switcher"
            className="flex min-h-14 w-full items-center gap-3 rounded-[12px] px-2 text-left text-base text-text active:bg-surface-elevated disabled:opacity-60"
          >
            <IconeDoMenu nome="building" className="text-text-muted" />
            <span className="min-w-0 flex-1">{t("Trocar de empresa")}</span>
            <IconeDoMenu nome="right" pequeno className="shrink-0 text-text-subtle" />
          </button>
        ) : lugar === "topo" ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={isPending || !!user.support}
            className="gap-2"
            aria-label={`${t("Organização")}: ${active?.name ?? t("Selecionar org")}`}
            title={user.support ? t("Saia do acompanhamento para trocar de organização") : undefined}
            data-testid="tenant-switcher"
          >
            <Storefront size={16} weight="duotone" aria-hidden />
            <span className="hidden max-w-[160px] truncate md:inline">
              {active?.name ?? "Selecionar org"}
            </span>
            <CaretDown size={12} aria-hidden className="hidden md:inline" />
          </Button>
        ) : (
          <button
            type="button"
            disabled={isPending || !!user.support}
            // No menu o nome e o plano ficam VISÍVEIS: o nome acessível sai do próprio
            // conteúdo (com o prefixo "Organização:" só para leitor de tela), senão o
            // texto visível ficaria fora do nome (axe `label-content-name-mismatch`).
            aria-label={
              lugar === "menu"
                ? undefined
                : `${t("Organização")}: ${active?.name ?? t("Selecionar org")}`
            }
            title={
              user.support
                ? t("Saia do acompanhamento para trocar de organização")
                : lugar === "trilho"
                  ? (active?.name ?? undefined)
                  : undefined
            }
            data-testid="tenant-switcher"
            className={
              lugar === "trilho"
                ? "mx-auto flex h-10 w-10 items-center justify-center rounded-md transition-colors hover:bg-sidebar-hover disabled:opacity-60"
                : "mb-3 flex w-full min-w-0 items-center gap-2.5 rounded-sm border border-sidebar-border bg-bg p-2 text-left disabled:opacity-60"
            }
          >
            <span
              aria-hidden
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-cta font-display text-[10.5px] font-semibold text-cta-foreground"
            >
              {iniciais(active?.name ?? "")}
            </span>
            {lugar === "menu" ? (
              <>
                <span className="min-w-0 flex-1">
                  <span className="sr-only">{`${t("Organização")}: `}</span>
                  <span className="block text-[13px] leading-[1.2] font-semibold text-sidebar-active-foreground">
                    {active?.name ?? "Selecionar org"}
                  </span>
                  {active?.plano_nome ? (
                    <span className="block text-xs text-sidebar-muted">
                      {/^plano/i.test(active.plano_nome)
                        ? active.plano_nome
                        : `${t("Plano")} ${active.plano_nome}`}
                    </span>
                  ) : null}
                </span>
                <IconeDoMenu nome="down" pequeno className="text-sidebar-foreground" />
              </>
            ) : null}
          </button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side={lugar === "trilho" ? "right" : undefined}
        className="min-w-[220px]"
      >
        {user.organizations.map((org) => (
          <DropdownMenuItem
            key={org.organization_id}
            data-testid={`tenant-switcher-item-${org.organization_id}`}
            onClick={() => {
              void switchTo(org.organization_id);
            }}
            className="flex items-center justify-between"
          >
            <span className="truncate">{org.organization_name}</span>
            {active?.orgId === org.organization_id && (
              <span className="text-xs text-muted-foreground">✓</span>
            )}
          </DropdownMenuItem>
        ))}
        {agencia && !user.is_platform_admin && (
          <DropdownMenuItem asChild>
            <Link href="/app/settings/organizacoes">{t("Gerenciar organizações")}</Link>
          </DropdownMenuItem>
        )}
        {user.is_platform_admin && (
          <DropdownMenuItem asChild>
            <Link href="/admin/tenants">{t("Gerenciar organizações")}</Link>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Duas iniciais do nome, como o avatar da organização no protótipo ("CL"). */
function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  return partes
    .slice(0, 2)
    .map((p) => [...p][0] ?? "")
    .join("")
    .toUpperCase();
}
