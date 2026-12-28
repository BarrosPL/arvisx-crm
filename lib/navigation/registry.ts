import type { Icon as PhosphorIcon } from "@phosphor-icons/react";

import { type Role } from "@/lib/auth/types";
import {
  ArrowSquareOut,
  Bell,
  ChatCircle,
  BookOpen,
  Brain,
  Buildings,
  CalendarBlank,
  ChartBar,
  ChartLineUp,
  ClipboardText,
  ClockCountdown,
  ClockCounterClockwise,
  CurrencyDollar,
  DeviceMobile,
  FileText,
  Flag,
  FlowArrow,
  Funnel,
  Gauge,
  Globe,
  Inbox,
  Kanban,
  Key,
  Lightbulb,
  LinkIcon,
  ListChecks,
  Lock,
  Megaphone,
  PaintBrush,
  Palette,
  PaperPlaneTilt,
  Phone,
  Plugs,
  PlugsConnected,
  PuzzlePiece,
  Receipt,
  Robot,
  ScalesSimple,
  ShieldCheck,
  Signpost,
  Storefront,
  Tag,
  ToggleLeft,
  UserCircle,
  Users,
  UsersThree,
  WebhooksLogo,
  Sparkle,
  Money,
  Trophy,
  Wallet,
  Star,
  Pulse,
  List,
} from "@/lib/ui/icons";

import {
  NAV_CATALOG,
  NAV_GROUPS,
  type NavMetadata,
  type NavGroup,
  type NavGroupId,
  sobeAoMenuLateral,
} from "./catalogo";
import type { ModuloOpcional } from "@/lib/instalacao/modulos";
import type { CapacidadeDaOrganizacao } from "@/lib/organizacao/capacidades";
import type { ModuloNaTela } from "@/lib/extensions/modulos-na-tela";

import {
  ferramentasVisiveis,
  slugDaFerramenta,
} from "./ferramentas-externas";
import { destinosDaInterface, type InterfaceSettings } from "./interface";
export { NAV_GROUPS, GRUPO_NO_RODAPE } from "./catalogo";
export type { NavGroup, NavGroupId } from "./catalogo";
const ICONS = {
  Money,
  Trophy,
  Wallet,
  Star,
  Pulse,
  List,
  ArrowSquareOut,
  Bell,
  ChatCircle,
  BookOpen,
  Brain,
  Buildings,
  CalendarBlank,
  ChartBar,
  ChartLineUp,
  ClipboardText,
  ClockCountdown,
  ClockCounterClockwise,
  CurrencyDollar,
  DeviceMobile,
  FileText,
  Flag,
  FlowArrow,
  Funnel,
  Gauge,
  Globe,
  Inbox,
  Kanban,
  Key,
  Lightbulb,
  LinkIcon,
  ListChecks,
  Lock,
  Megaphone,
  PaintBrush,
  Palette,
  PaperPlaneTilt,
  Phone,
  Plugs,
  PlugsConnected,
  PuzzlePiece,
  Receipt,
  Robot,
  ScalesSimple,
  ShieldCheck,
  Signpost,
  Storefront,
  Tag,
  ToggleLeft,
  UserCircle,
  Users,
  UsersThree,
  WebhooksLogo,
  Sparkle,
};
export interface NavDestination extends Omit<NavMetadata, "icon"> {
  icon: PhosphorIcon;
  /** Item de outro sistema que abre em nova aba — o Sidebar usa `<a>`, nunca `<Link>`. */
  externo?: boolean;
}
export const NAV_DESTINATIONS: NavDestination[] = NAV_CATALOG.map((d) => ({
  ...d,
  icon: ICONS[d.icon],
}));
/**
 * Único ponto de decisão de permissão da navegação.
 *
 * É o que dispensa os sete `usePermission()` que o Sidebar chamava em sequência
 * — hooks não rodam em laço condicional, então cada permissão exigia sua linha.
 * Como função pura, um `.filter()` resolve todas.
 */
export { canSee } from "./interface";

/**
 * O que o menu precisa saber de um módulo conectado: só o endereço da tela e o rótulo. O endereço
 * do serviço e o id da instalação ficam fora de propósito (não precisam descer ao menu).
 */
export type ModuloConectadoNoMenu = Pick<ModuloNaTela, "slug" | "titulo">;

/** Grupo GERADO (não está em `NAV_GROUPS`): existe só enquanto há módulo conectado ativo. */
export const GRUPO_DOS_MODULOS: NavGroup = { id: "modulos", label: "Módulos" };

const SLUG_DE_MODULO = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Um destino `/app/m/<slug>` por módulo conectado. Slug fora de `[a-z0-9-]` é descartado (nunca
 * vira link), repetido vale uma vez. Visível a qualquer membro: quem decide se o módulo existe
 * para a organização é `modulosNaTela`, e a rota recusa o que não for dela (404). Lista vazia ou
 * ausente devolve `[]`, e é isso que mantém a saída das projeções idêntica à de antes.
 */
export function destinosDosModulosConectados(
  modulosConectados?: readonly ModuloConectadoNoMenu[],
): NavDestination[] {
  const vistos = new Set<string>();
  const destinos: NavDestination[] = [];
  for (const m of modulosConectados ?? []) {
    if (typeof m?.slug !== "string" || !SLUG_DE_MODULO.test(m.slug) || vistos.has(m.slug)) continue;
    vistos.add(m.slug);
    const titulo = typeof m.titulo === "string" ? m.titulo.trim() : "";
    destinos.push({
      href: `/app/m/${m.slug}`,
      label: titulo !== "" ? titulo : m.slug,
      description: "Módulo conectado",
      icon: ICONS.PuzzlePiece,
      group: GRUPO_DOS_MODULOS.id,
      sidebar: true,
    });
  }
  return destinos;
}

/**
 * A porta de Comentários no menu lateral (P3 do agente de comentários). Fica FORA
 * do `NAV_CATALOG` por decisão do dono (15/12/2026): só gerente/administrador de
 * empresa com conexão direta com a Meta a vê. No catálogo ela contaria no teto
 * de 15 itens do menu (`interface-por-empresa.test.ts`) e entraria no seletor de
 * telas dos planos para todo mundo. Quem decide `mostrar` é o menu
 * (`useMostrarItemDosComentarios`); aqui só se encaixa o item logo depois do
 * Inbox. Sem o grupo Atendimento na tela (interface da empresa), nada entra.
 */
export const ITEM_DOS_COMENTARIOS: NavDestination = {
  href: "/app/inbox/comentarios",
  label: "Comentários",
  description: "O que comentaram no Instagram e na página do Facebook, e as sugestões do agente para aprovar.",
  icon: ICONS.ChatCircle,
  group: "atendimento",
  sidebar: true,
  minRole: "manager",
  contador: "comentarios",
};

export function comItemDosComentarios<G extends { group: NavGroup; items: NavDestination[] }>(
  grupos: G[],
  mostrar: boolean,
): G[] {
  if (!mostrar) return grupos;
  return grupos.map((g) => {
    if (g.group.id !== ITEM_DOS_COMENTARIOS.group || g.items.some((d) => d.href === ITEM_DOS_COMENTARIOS.href)) return g;
    const items = [...g.items];
    const inbox = items.findIndex((d) => d.href === "/app/inbox");
    items.splice(inbox >= 0 ? inbox + 1 : items.length, 0, ITEM_DOS_COMENTARIOS);
    return { ...g, items };
  });
}

/**
 * Ferramentas externas configuradas pela empresa (#6197), no MESMO grupo gerado dos módulos: link
 * abre o endereço em nova aba; iframe aponta para `/app/ferramenta/<slug>` e a rota desenha a
 * moldura segura. Filtrado pelo papel mínimo — item sem permissão continua escondido. Sem lista,
 * devolve `[]`, e as projeções ficam idênticas às de antes.
 */
export function destinosDasFerramentasExternas(
  settings: InterfaceSettings | undefined,
  isPlatformAdmin: boolean,
  role: Role | null,
): NavDestination[] {
  const ferramentas = ferramentasVisiveis(settings?.ferramentas_externas, isPlatformAdmin, role);
  return ferramentas.map((f) => {
    const externo = f.modo === "link";
    return {
      href: externo ? f.url : `/app/ferramenta/${slugDaFerramenta(f.nome)}`,
      label: f.nome,
      description: "Ferramenta externa",
      icon: externo ? ICONS.ArrowSquareOut : ICONS.Globe,
      group: GRUPO_DOS_MODULOS.id,
      sidebar: true,
      ...(externo ? { externo: true } : {}),
    };
  });
}

/** Projeção do sidebar: só o uso diário, agrupado, sem grupo vazio. */
export function sidebarGroups(
  isPlatformAdmin: boolean,
  role: Role | null,
  settings?: InterfaceSettings,
  modulos?: readonly ModuloOpcional[],
  capacidades?: readonly CapacidadeDaOrganizacao[],
  modulosConectados?: readonly ModuloConectadoNoMenu[],
): Array<{ group: NavGroup; items: NavDestination[] }> {
  const visible = new Set<string>(
    destinosDaInterface(settings, isPlatformAdmin, role, modulos, capacidades).map((d) => d.href),
  );
  const grupos = NAV_GROUPS.map((group) => ({
    group,
    items: NAV_DESTINATIONS.filter(
      (d) =>
        d.group === group.id &&
        sobeAoMenuLateral(d, !!settings?.destinos) &&
        visible.has(d.href),
    ),
  })).filter(
    (g) =>
      g.items.length > 0 ||
      (g.group.hub && NAV_DESTINATIONS.some((d) => d.group === g.group.id && visible.has(d.href))),
  );
  // Grupo gerado: sem módulo conectado nem ferramenta externa (#6197) nada é
  // acrescentado e a saída é a de sempre. Com item, ele entra antes de Análise
  // (ordem do protótipo "Órbita": Canais, Módulos, Análise, Organização); sem
  // Análise visível, antes de Organização; sem nenhum dos dois, no fim.
  const itensDosModulos = [
    ...destinosDosModulosConectados(modulosConectados),
    ...destinosDasFerramentasExternas(settings, isPlatformAdmin, role),
  ];
  if (itensDosModulos.length > 0) {
    const depois = ["analise", "organizacao"]
      .map((id) => grupos.findIndex((g) => g.group.id === id))
      .find((i) => i >= 0);
    grupos.splice(depois ?? grupos.length, 0, { group: GRUPO_DOS_MODULOS, items: itensDosModulos });
  }
  return grupos;
}

/**
 * Projeção do hub: TODAS as telas do grupo — inclusive as que já estão no
 * sidebar. O hub é inventário, não sobra; é onde se descobre o que existe.
 *
 * A ordem das seções é a de primeira aparição no registro, então reordenar a
 * jornada é reordenar o array — não há uma segunda lista para manter em sincronia.
 */
export function hubSections(
  group: NavGroupId,
  isPlatformAdmin: boolean,
  role: Role | null,
  settings?: InterfaceSettings,
  modulos?: readonly ModuloOpcional[],
  capacidades?: readonly CapacidadeDaOrganizacao[],
): Array<{ section: string; items: NavDestination[] }> {
  const porSecao = new Map<string, NavDestination[]>();
  const visible = new Set<string>(
    destinosDaInterface(settings, isPlatformAdmin, role, modulos, capacidades).map((d) => d.href),
  );
  for (const d of NAV_DESTINATIONS) {
    if (d.group !== group || !visible.has(d.href)) continue;
    const secao = d.section ?? "";
    const atual = porSecao.get(secao);
    if (atual) atual.push(d);
    else porSecao.set(secao, [d]);
  }
  return [...porSecao.entries()].map(([section, items]) => ({ section, items }));
}

/** Projeção do ⌘K: todo destino visível, do sidebar ou não. */
export function searchable(
  isPlatformAdmin: boolean,
  role: Role | null,
  settings?: InterfaceSettings,
  modulos?: readonly ModuloOpcional[],
  capacidades?: readonly CapacidadeDaOrganizacao[],
  modulosConectados?: readonly ModuloConectadoNoMenu[],
): NavDestination[] {
  const visible = new Set<string>(
    destinosDaInterface(settings, isPlatformAdmin, role, modulos, capacidades).map((d) => d.href),
  );
  const base = NAV_DESTINATIONS.filter((d) => visible.has(d.href));
  const itensDosModulos = [
    ...destinosDosModulosConectados(modulosConectados),
    ...destinosDasFerramentasExternas(settings, isPlatformAdmin, role),
  ];
  return itensDosModulos.length > 0 ? [...base, ...itensDosModulos] : base;
}
