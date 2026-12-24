import type { NomeDoIcone } from "@/components/shell/IconeDoMenu";
import type { Role } from "@/lib/auth/types";
import type { ModuloOpcional } from "@/lib/instalacao/modulos";
import type { InterfaceSettings } from "@/lib/navigation/interface";
import { hrefsDoMenuLateral } from "@/lib/navigation/menu-lateral";
import { NAV_DESTINATIONS, hubSections, type NavDestination } from "@/lib/navigation/registry";
import type { CapacidadeDaOrganizacao } from "@/lib/organizacao/capacidades";

/**
 * As seções de Configurações IGUAIS ao protótipo aprovado (`reorg.js`, `CFGMAP`,
 * mais as seções que `completo-config.js` registra no grupo "Empresa"):
 *
 * - Você: Meu perfil, Segurança, Notificações, App no celular;
 * - Empresa: Organização, Marca, Plano e cobrança, Recursos opcionais,
 *   Atualização do sistema, Configurar cadências, Tipos de link do contato,
 *   Aparência, Módulos desta empresa, Configurar hotelaria, Organizações clientes;
 * - Acesso por sistemas: API Tokens, Servidor MCP externo.
 *
 * Quem vê o quê continua decidido pelo registro (`hubSections("organizacao")`):
 * item que a pessoa não alcança não aparece. As demais telas do registro moram
 * no menu lateral (Equipe, LGPD, Ouvidoria, Extensões, Automações, Setores e
 * distribuição, Ajuda) ou no "Configurar" de cada área; as que ainda não têm
 * esse lugar ficam no grupo "Outras configurações", no fim, para nenhuma função
 * sumir (desvio registrado no PLANO.md, rodada de fidelidade).
 *
 * O hub (`/app/settings`) e o menu das subtelas usam esta mesma função.
 */
export interface ItemDasConfiguracoes {
  href: string;
  /** Rótulo do protótipo (passa por `t()` na tela). */
  label: string;
  icone: NomeDoIcone;
}

export interface SecaoDasConfiguracoes {
  /** Nome do grupo como aparece na tela (ainda sem tradução). */
  titulo: string;
  itens: ItemDasConfiguracoes[];
}

const ATUALIZACAO = "/app/settings/atualizacao";
const ORGANIZACOES_CLIENTES = "/app/settings/organizacoes";

const DO_PROTOTIPO: ReadonlyArray<{ titulo: string; itens: ReadonlyArray<ItemDasConfiguracoes> }> = [
  {
    titulo: "Você",
    itens: [
      { href: "/app/settings/profile", label: "Meu perfil", icone: "user" },
      { href: "/app/settings/security", label: "Segurança", icone: "shield" },
      { href: "/app/settings/notifications", label: "Notificações", icone: "bell" },
      { href: "/app/settings/aplicativo", label: "App no celular", icone: "mobile" },
    ],
  },
  {
    titulo: "Empresa",
    itens: [
      { href: "/app/settings/tenant", label: "Organização", icone: "building" },
      { href: "/app/settings/marca", label: "Marca", icone: "palette" },
      { href: "/app/settings/billing", label: "Plano e cobrança", icone: "card" },
      { href: "/app/settings/recursos", label: "Recursos opcionais", icone: "puzzle" },
      { href: ATUALIZACAO, label: "Atualização do sistema", icone: "download" },
      { href: "/app/settings/cadencias", label: "Configurar cadências", icone: "mail" },
      { href: "/app/settings/links-de-contato", label: "Tipos de link do contato", icone: "link" },
      { href: "/app/settings/aparencia", label: "Aparência", icone: "palette" },
      { href: "/app/settings/modulos", label: "Módulos desta empresa", icone: "puzzle" },
      { href: "/app/settings/hotelaria", label: "Configurar hotelaria", icone: "building" },
      { href: ORGANIZACOES_CLIENTES, label: "Organizações clientes", icone: "building" },
    ],
  },
  {
    titulo: "Acesso por sistemas",
    itens: [
      { href: "/app/settings/api-tokens", label: "API Tokens", icone: "key" },
      { href: "/app/settings/servidor-mcp-externo", label: "Servidor MCP externo", icone: "server" },
    ],
  },
];

/** Ícone do protótipo para as telas que ainda esperam o "Configurar" da área. */
const ICONE_DAS_OUTRAS: Record<string, NomeDoIcone> = {
  "/app/settings/tenant/agenda": "agenda",
  "/app/agenda/avisos": "bell",
  "/app/settings/tenant/proposals": "propostas",
  "/app/settings/tenant/proposals/modelos": "propostas",
  "/app/settings/tenant/financeiro": "money",
  "/app/settings/metas": "target",
  "/app/settings/followup-por-etapa": "route",
  "/app/settings/tags": "tag",
  "/app/settings/conversoes": "chart",
  "/app/settings/meta-ads": "megaphone",
  "/app/settings/materiais": "file",
  "/app/settings/voip-trunk": "phone",
  "/app/ajuda/treinamento": "help",
};

export function rotuloDoItem(item: ItemDasConfiguracoes): string {
  return item.label;
}

export function secoesDasConfiguracoes(
  isPlatformAdmin: boolean,
  role: Role | null,
  settings: InterfaceSettings | undefined,
  modulos: readonly ModuloOpcional[],
  capacidades: readonly CapacidadeDaOrganizacao[],
  /**
   * "Organizações clientes" é `agenciaOnly`: o registro a deixa fora de toda
   * projeção, e quem decide se ela aparece é quem conhece a agência.
   */
  agencia = false,
  /** "Atualização do sistema" só para quem a tela deixa entrar (dono do servidor). */
  atualizacao = false,
): SecaoDasConfiguracoes[] {
  const visiveis = new Map<string, NavDestination>();
  for (const { items } of hubSections("organizacao", isPlatformAdmin, role, settings, modulos, capacidades)) {
    for (const d of items) visiveis.set(d.href, d);
  }
  visiveis.delete(ORGANIZACOES_CLIENTES);
  if (agencia) {
    const clientes = NAV_DESTINATIONS.find((d) => d.href === ORGANIZACOES_CLIENTES);
    if (clientes) visiveis.set(clientes.href, clientes);
  }
  const usados = new Set<string>();
  const secoes: SecaoDasConfiguracoes[] = [];
  for (const grupo of DO_PROTOTIPO) {
    const itens = grupo.itens.filter((i) => (i.href === ATUALIZACAO ? atualizacao : visiveis.has(i.href)));
    for (const i of itens) usados.add(i.href);
    if (itens.length > 0) secoes.push({ titulo: grupo.titulo, itens });
  }
  const noMenu = new Set(hrefsDoMenuLateral());
  const outras = [...visiveis.values()]
    .filter((d) => !usados.has(d.href) && !noMenu.has(d.href))
    .map((d) => ({ href: d.href, label: d.label, icone: ICONE_DAS_OUTRAS[d.href] ?? ("config" as const) }));
  if (outras.length > 0) secoes.push({ titulo: "Outras configurações", itens: outras });
  return secoes;
}

/**
 * O item do menu que corresponde à rota: o prefixo mais longo vence, medido
 * contra TODO o registro. Assim uma tela de outro grupo que mora debaixo de
 * `/app/settings` (ex.: Etapas do funil, em `/app/settings/tenant/pipelines`)
 * não acende "Organização" (`/app/settings/tenant`) só por começar igual.
 */
export function itemAtivo(secoes: SecaoDasConfiguracoes[], pathname: string): string | null {
  const casa = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  let melhor: string | null = null;
  for (const href of [...NAV_DESTINATIONS.map((d) => d.href), ATUALIZACAO]) {
    if (casa(href) && (!melhor || href.length > melhor.length)) melhor = href;
  }
  const noMenu = secoes.some(({ itens }) => itens.some((i) => i.href === melhor));
  return noMenu ? melhor : null;
}
