import type { Role } from "@/lib/auth/types";
import type { ModuloOpcional } from "@/lib/instalacao/modulos";
import type { InterfaceSettings } from "@/lib/navigation/interface";
import { NAV_DESTINATIONS, hubSections, type NavDestination } from "@/lib/navigation/registry";
import type { CapacidadeDaOrganizacao } from "@/lib/organizacao/capacidades";

/**
 * As seções de Configurações como o protótipo "Órbita" as mostra.
 *
 * A fonte continua sendo o registro (`hubSections("organizacao", …)`): quem vê
 * o quê é decidido lá, e nenhuma porta nasce ou some aqui. Esta função só
 * muda a APRESENTAÇÃO, nos três pontos em que o protótipo difere do registro:
 *
 * - os nomes dos grupos: "Sua conta" aparece como "Você" e "Sua empresa" como
 *   "Empresa" (o registro guarda os nomes antigos porque o hub e os testes do
 *   menu dependem deles);
 * - a seção "Empresa" que só a agência tem (Organizações clientes) entra no fim
 *   do grupo "Empresa", como no protótipo, em vez de abrir um grupo próprio;
 * - a ordem dentro de "Empresa": primeiro as telas que o protótipo lista, na
 *   ordem dele; depois as demais, na ordem do registro.
 *
 * O hub (`/app/settings`) e o menu lateral das subtelas usam esta mesma função,
 * então os dois sempre mostram a mesma lista.
 */
export interface SecaoDasConfiguracoes {
  /** Nome do grupo como aparece na tela (ainda sem tradução). */
  titulo: string;
  itens: NavDestination[];
}

const TITULO_DA_SECAO: Record<string, string> = {
  "Sua conta": "Você",
  "Sua empresa": "Empresa",
};

/** Rótulo do protótipo quando ele difere do registro. */
const ROTULO_DO_ITEM: Record<string, string> = {
  "/app/settings/profile": "Meu perfil",
};

/** Ordem do grupo "Empresa" no protótipo; o que não está aqui vem depois. */
const ORDEM_DA_EMPRESA = [
  "/app/settings/tenant",
  "/app/settings/marca",
  "/app/settings/billing",
  "/app/settings/recursos",
  "/app/settings/cadencias",
  "/app/settings/links-de-contato",
  "/app/settings/aparencia",
  "/app/settings/modulos",
  "/app/settings/hotelaria",
];
const ORGANIZACOES_CLIENTES = "/app/settings/organizacoes";

export function rotuloDoItem(item: NavDestination): string {
  return ROTULO_DO_ITEM[item.href] ?? item.label;
}

export function secoesDasConfiguracoes(
  isPlatformAdmin: boolean,
  role: Role | null,
  settings: InterfaceSettings | undefined,
  modulos: readonly ModuloOpcional[],
  capacidades: readonly CapacidadeDaOrganizacao[],
  /**
   * "Organizações clientes" é `agenciaOnly`: o registro a deixa fora de toda
   * projeção, e quem decide se ela aparece é quem conhece a agência (mesma
   * regra que o índice já usava). Ligado, ela entra no fim de "Empresa".
   */
  agencia = false,
): SecaoDasConfiguracoes[] {
  const brutas = hubSections("organizacao", isPlatformAdmin, role, settings, modulos, capacidades);
  const porTitulo = new Map<string, NavDestination[]>();
  for (const { section, items } of brutas) {
    const titulo = TITULO_DA_SECAO[section] ?? section;
    porTitulo.set(titulo, [...(porTitulo.get(titulo) ?? []), ...items]);
  }
  const clientes = agencia ? NAV_DESTINATIONS.find((d) => d.href === ORGANIZACOES_CLIENTES) : undefined;
  if (clientes) porTitulo.set("Empresa", [...(porTitulo.get("Empresa") ?? []), clientes]);
  const empresa = porTitulo.get("Empresa");
  if (empresa) {
    const posicao = (href: string) => {
      if (href === ORGANIZACOES_CLIENTES) return ORDEM_DA_EMPRESA.length + 1;
      const i = ORDEM_DA_EMPRESA.indexOf(href);
      return i === -1 ? ORDEM_DA_EMPRESA.length : i;
    };
    // `sort` é estável: os que empatam (fora da lista) mantêm a ordem do registro.
    empresa.sort((a, b) => posicao(a.href) - posicao(b.href));
  }
  const ordem = ["Você", "Empresa"];
  return [...porTitulo.entries()]
    .sort(([a], [b]) => {
      const ia = ordem.indexOf(a);
      const ib = ordem.indexOf(b);
      return (ia === -1 ? ordem.length : ia) - (ib === -1 ? ordem.length : ib);
    })
    .map(([titulo, itens]) => ({ titulo, itens }));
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
  for (const { href } of NAV_DESTINATIONS) {
    if (casa(href) && (!melhor || href.length > melhor.length)) melhor = href;
  }
  const noMenu = secoes.some(({ itens }) => itens.some((i) => i.href === melhor));
  return noMenu ? melhor : null;
}
