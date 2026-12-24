"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { useT } from "@/hooks/i18n/useT";
import { traduzir } from "@/lib/i18n/dicionario";
import { useIdioma } from "@/lib/i18n/IdiomaProvider";
import type { Role } from "@/lib/auth/types";
import type { ModuloOpcional } from "@/lib/instalacao/modulos";
import type { InterfaceSettings } from "@/lib/navigation/interface";
import type { CapacidadeDaOrganizacao } from "@/lib/organizacao/capacidades";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { cn } from "@/lib/utils";

import { itemAtivo, rotuloDoItem, secoesDasConfiguracoes } from "./secoes-das-configuracoes";

/**
 * As telas de "Configurar" de uma área (protótipo `#/<área>/configurar/<item>`,
 * `AREA_CFG` em `reorg.js`) moram em `/app/settings/...` no app, mas NÃO são
 * subtelas de Configurações: no protótipo elas têm só o topo "<Título> · <Área>
 * › Configurar", "Voltar para <Área>" e as abas, na largura toda
 * (`CabecalhoDeConfigurar`). A moldura fica de fora delas.
 *
 * Só entra aqui a tela que já desenha o próprio `CabecalhoDeConfigurar`; sem
 * ele a tela ficaria sem título nem caminho de volta.
 */
export const ROTAS_DE_CONFIGURAR_DA_AREA: readonly string[] = [
  "/app/settings/tenant/agenda",
  "/app/settings/tenant/proposals",
  "/app/settings/tenant/financeiro",
  // Configurar dos Funis (protótipo `AREA_CFG.funil`): etapas, meta e conversões.
  "/app/settings/tenant/pipelines",
  "/app/settings/metas",
  "/app/settings/conversoes",
  "/app/settings/meta-ads",
  "/app/settings/voip-trunk",
  "/app/settings/automacoes",
];

export function ehConfigurarDaArea(pathname: string): boolean {
  return ROTAS_DE_CONFIGURAR_DA_AREA.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

/**
 * A moldura das SUBTELAS de Configurações no desenho "Órbita" (protótipo
 * `#/configuracoes/<seção>`): no computador, o título "Configurações" com a
 * empresa embaixo e "Todas as configurações" à direita; à esquerda, o menu das
 * seções (o mesmo do índice, agrupado); à direita, a tela.
 *
 * No celular a moldura não aparece: o protótipo mostra só a tela, com o
 * caminho de volta no alto — que é o `CabecalhoDaSubTela` de cada subtela.
 *
 * O índice (`/app/settings`) não usa a moldura: ele próprio é a lista.
 *
 * As permissões chegam prontas do servidor (papel, interface, módulos e
 * capacidades) e a lista sai de `secoesDasConfiguracoes`, a mesma do índice:
 * o menu nunca oferece uma porta que o índice esconde.
 */
export function MolduraDasConfiguracoes({
  isPlatformAdmin,
  role,
  interfaceSettings,
  modulosLigados,
  capacidadesLigadas,
  nomeDaEmpresa,
  agencia = false,
  atualizacao = false,
  children,
}: {
  isPlatformAdmin: boolean;
  role: Role | null;
  interfaceSettings?: InterfaceSettings;
  modulosLigados: readonly ModuloOpcional[];
  capacidadesLigadas: readonly CapacidadeDaOrganizacao[];
  nomeDaEmpresa: string | null;
  /** A empresa ativa é uma agência com o módulo ligado (mostra "Organizações clientes"). */
  agencia?: boolean;
  /** Mostra "Atualização do sistema" (só o dono do servidor entra nela). */
  atualizacao?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const t = useT();
  const idioma = useIdioma();
  if (pathname === "/app/settings" || pathname === "/app/settings/") return <>{children}</>;
  if (ehConfigurarDaArea(pathname)) return <>{children}</>;

  const secoes = secoesDasConfiguracoes(
    isPlatformAdmin,
    role,
    interfaceSettings,
    modulosLigados,
    capacidadesLigadas,
    agencia,
    atualizacao,
  );
  const ativo = itemAtivo(secoes, pathname);

  return (
    <div className="flex flex-col" data-testid="moldura-das-configuracoes">
      <div className="mb-6 hidden flex-wrap items-end gap-4 lg:flex">
        <div className="min-w-[240px] flex-1">
          <p className="font-display text-4xl leading-[1.05] font-[650] tracking-[-0.03em] text-text">
            {t("Configurações")}
          </p>
          {nomeDaEmpresa ? <p className="mt-1.5 text-base text-text-muted">{nomeDaEmpresa}</p> : null}
        </div>
        <Link
          href="/app/settings"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-sm px-4 text-sm font-semibold text-text transition-colors hover:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
        >
          <IconeDoMenu nome="menu" className="text-text-muted" />
          {t("Todas as configurações")}
        </Link>
      </div>

      <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start lg:gap-8">
        <nav
          aria-label={t("Seções de configuração")}
          className="hidden lg:sticky lg:top-4 lg:grid lg:max-h-[calc(100dvh-2rem)] lg:gap-0.5 lg:overflow-y-auto"
          data-testid="menu-das-configuracoes"
        >
          {secoes.map((secao) => (
            <div key={secao.titulo} className="grid gap-0.5">
              <p className="px-3 pt-3.5 pb-1.5 font-mono text-[11px] leading-none font-semibold tracking-[0.08em] text-text-subtle uppercase">
                {/* Nome do grupo vem do registro (texto do produto, não dado do operador). */}
                {traduzir(secao.titulo, idioma)}
              </p>
              {secao.itens.map((item) => {
                const atual = item.href === ativo;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={atual ? "page" : undefined}
                    className={cn(
                      "flex min-h-[38px] items-center gap-2.5 rounded-sm px-3 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
                      atual
                        ? "bg-ouro-fundo font-semibold text-text"
                        : "font-medium text-text-muted hover:bg-surface-elevated hover:text-text",
                    )}
                  >
                    <IconeDoMenu nome={item.icone} className="size-6" />
                    <span className="min-w-0">{t(rotuloDoItem(item))}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
