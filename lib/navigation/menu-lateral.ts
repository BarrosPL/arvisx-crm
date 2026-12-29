/**
 * O MENU LATERAL DO PROTÓTIPO APROVADO (rodada de fidelidade, 21/12/2026).
 *
 * O protótipo "Órbita" (`docs/arvisx/prototipo/frontend-novo/assets/reorg.js`,
 * `NAVMAP`, mais as entradas que `completo-crm.js` acrescenta) define os grupos,
 * os nomes, a ordem e os ícones do menu. Esta lista é esse menu, traduzido para
 * os endereços do app. O catálogo (`catalogo.ts`) continua sendo quem diz o que
 * EXISTE e quem PODE ver (papel, módulo, plano, interface da empresa): aqui só
 * se decide o LUGAR. Item cujo destino a pessoa não alcança não aparece; grupo
 * sem item visível não aparece.
 *
 * O que saiu do menu continua no catálogo (hubs e Ctrl K) e no lugar que o
 * protótipo dá — ver "Desvios da rodada de fidelidade" em
 * `docs/arvisx/visual/PLANO.md`.
 */
import type { Role } from "@/lib/auth/types";
import type { ModuloOpcional } from "@/lib/instalacao/modulos";
import type { CapacidadeDaOrganizacao } from "@/lib/organizacao/capacidades";

import { TELAS_DO_FINANCEIRO } from "@/lib/financeiro/telas-do-financeiro";

import { NAV_CATALOG, NAV_GROUPS, type NavGroup, type NavGroupId } from "./catalogo";
import { destinosDaInterface, type InterfaceSettings } from "./interface";
import {
  GRUPO_DOS_MODULOS,
  destinosDasFerramentasExternas,
  destinosDosModulosConectados,
  type ModuloConectadoNoMenu,
} from "./registry";

/** Os ícones de linha do protótipo (`assets/icons.js`), pelo nome de lá. */
export type IconeDoMenu =
  | "inbox"
  | "instagram"
  | "radar"
  | "agenda"
  | "route"
  | "funil"
  | "contatos"
  | "building"
  | "user"
  | "propostas"
  | "checks"
  | "list"
  | "megaphone"
  | "mail"
  | "target"
  | "phone"
  | "headset"
  | "box"
  | "shop"
  | "upload"
  | "receipt"
  | "agentes"
  | "users"
  | "bell"
  | "sparkle"
  | "wallet"
  | "zap"
  | "code"
  | "refresh"
  | "conexoes"
  | "layers"
  | "puzzle"
  | "chart"
  | "trophy"
  | "history"
  | "money"
  | "star"
  | "shield"
  | "config"
  | "lock"
  | "flag"
  | "card"
  | "help"
  | "right"
  | "google";

export type ContadorDoMenu = "fila" | "tarefas" | "alertas" | "comentarios";

export interface ItemDoMenu {
  href: string;
  /** Rótulo do protótipo (passa por `t()` na tela). */
  label: string;
  icone: IconeDoMenu;
  contador?: ContadorDoMenu;
  /** Bolinha de saúde das conexões (o selo `conexoes` do protótipo). */
  saude?: boolean;
  /**
   * O destino do catálogo que decide se o item aparece, quando o `href` do item
   * não é ele mesmo um destino (ex.: o atalho "Setores e distribuição").
   */
  decidePor?: string;
  /**
   * Outros começos de endereço que também acendem o item, quando a tela mora
   * fora do `href` dele (ex.: o quadro de um funil, inclusive arquivado, é
   * `/app/pipelines/<id>`, e quem acende é "Funis").
   */
  tambemEm?: readonly string[];
  /**
   * Vários destinos que fazem o item aparecer (basta UM visível). O `href`
   * passa a ser o da primeira tela que a pessoa alcança — o item "Financeiro"
   * (decisão do Lucas em 30/12/2026) junta telas de destinos diferentes.
   */
  decidePorQualquer?: readonly { decidePor: string; href: string }[];
  /**
   * Ferramenta externa configurada pela empresa (upstream #6197): o rótulo é
   * DADO da empresa (não passa por `t()`); `link` abre em nova aba com `<a>`,
   * `iframe` é a rota interna `/app/ferramenta/<slug>`.
   */
  ferramenta?: "link" | "iframe";
}

/** O item acende na tela atual? Devolve o tamanho do trecho que casou (0 = não). */
export function casaComOItem(item: Pick<ItemDoMenu, "href" | "tambemEm">, pathname: string): number {
  return [item.href, ...(item.tambemEm ?? [])]
    .filter((h) => pathname === h || pathname.startsWith(h + "/"))
    .reduce((maior, h) => Math.max(maior, h.length), 0);
}

export interface GrupoDoMenu {
  group: NavGroup;
  items: ItemDoMenu[];
}

const G = (id: NavGroupId, label: string, hub?: NavGroup["hub"]): NavGroup => ({ id, label, ...(hub ? { hub } : {}) });

/** A porta de Comentários: decidida à parte (`useMostrarItemDosComentarios`). */
export const ITEM_COMENTARIOS_DO_MENU: ItemDoMenu = {
  href: "/app/inbox/comentarios",
  label: "Comentários",
  icone: "instagram",
  contador: "comentarios",
};

export const MENU_LATERAL: readonly GrupoDoMenu[] = [
  {
    group: G("atendimento", "Atendimento"),
    items: [
      { href: "/app/inbox", label: "Conversas", icone: "inbox", contador: "fila" },
      { href: "/app/radar", label: "Radar", icone: "radar" },
      { href: "/app/agenda", label: "Agenda", icone: "agenda" },
      { href: "/app/settings/atendimento", label: "Setores e distribuição", icone: "route" },
    ],
  },
  {
    group: G("crm", "Vendas e CRM", { href: "/app/crm", label: "Ver tudo em CRM" }),
    items: [
      { href: "/app/kanban", label: "Funis", icone: "funil", tambemEm: ["/app/pipelines"] },
      { href: "/app/contacts", label: "Contatos", icone: "contatos" },
      { href: "/app/companies", label: "Empresas", icone: "building" },
      { href: "/app/people", label: "Pessoas", icone: "user" },
      { href: "/app/proposals", label: "Propostas", icone: "propostas" },
      { href: "/app/tasks", label: "Tarefas", icone: "checks", contador: "tarefas" },
      { href: "/app/tasks/planos", label: "Planos de tarefa", icone: "list" },
      { href: "/app/campaigns", label: "Campanhas", icone: "megaphone" },
      { href: "/app/cadencias", label: "Cadências de e-mail", icone: "mail" },
      { href: "/app/prospecting", label: "Prospecção", icone: "target" },
      { href: "/app/calls", label: "Chamadas", icone: "phone" },
      { href: "/app/cold-call", label: "Cold Call", icone: "headset" },
      { href: "/app/products", label: "Produtos", icone: "box" },
      { href: "/app/servicos", label: "Serviços", icone: "shop" },
      { href: "/app/imports", label: "Importações", icone: "upload" },
      { href: "/app/comandas", label: "Comandas", icone: "receipt" },
      // UM item para o Financeiro inteiro (decisão do Lucas em 30/12/2026): as
      // sete telas — Visão geral, A receber, A pagar, Vendas, Honorários,
      // Relatórios e Ajustes — trocam-se DENTRO dele (abas no computador, o
      // seletor no celular). Logo depois de Comandas, como no protótipo.
      {
        href: "/app/financeiro",
        label: "Financeiro",
        icone: "money",
        tambemEm: ["/app/financeiro", "/app/vendas", "/app/honorarios"],
        decidePorQualquer: TELAS_DO_FINANCEIRO,
      },
      { href: "/app/hotelaria", label: "Hotelaria", icone: "building" },
    ],
  },
  {
    group: G("ia", "Agentes de IA", { href: "/app/ai", label: "Ver tudo em IA" }),
    items: [
      { href: "/app/ai/agents", label: "Agentes", icone: "agentes" },
      { href: "/app/ai/equipe-pronta", label: "Equipe pronta", icone: "users" },
      { href: "/app/ai/inbox", label: "Alertas", icone: "bell", contador: "alertas" },
      { href: "/app/ai/proposals", label: "Propostas da IA", icone: "sparkle" },
      { href: "/app/ai/usage", label: "Uso e orçamento", icone: "wallet" },
    ],
  },
  {
    group: G("automacoes", "Automações"),
    items: [
      { href: "/app/settings/automacoes", label: "Automações", icone: "zap" },
      { href: "/app/webhooks", label: "Webhooks", icone: "code" },
      { href: "/app/ai/followups", label: "Follow-ups", icone: "refresh" },
    ],
  },
  {
    group: G("canais", "Canais"),
    items: [
      { href: "/app/connections", label: "Conexões", icone: "conexoes", saude: true },
      { href: "/app/integrations/nuvemshop", label: "Nuvemshop", icone: "shop" },
      { href: "/app/integrations/amigo", label: "Amigo", icone: "agenda" },
      { href: "/app/integracao-dados", label: "Integração de dados", icone: "layers" },
      { href: "/app/extensions", label: "Extensões", icone: "puzzle" },
    ],
  },
  {
    group: G("analise", "Análise", { href: "/app/analise", label: "Ver tudo em Análise" }),
    items: [
      { href: "/app/painel", label: "Painel", icone: "chart" },
      { href: "/app/metrics", label: "Desempenho", icone: "trophy" },
      { href: "/app/activities", label: "Atividades", icone: "history" },
      { href: "/app/ads/meta", label: "Meta Ads", icone: "megaphone" },
      { href: "/app/ads/google", label: "Google Ads", icone: "google" },
      { href: "/app/ai/evolution", label: "Evolução da IA", icone: "star" },
      { href: "/app/audit", label: "Auditoria", icone: "shield" },
    ],
  },
  {
    group: G("organizacao", "Organização"),
    items: [
      { href: "/app/settings", label: "Configurações", icone: "config" },
      { href: "/app/team", label: "Equipe", icone: "users" },
      { href: "/app/lgpd/requests", label: "LGPD", icone: "lock" },
      { href: "/app/ouvidoria", label: "Ouvidoria", icone: "flag" },
      { href: "/app/settings/billing", label: "Plano e cobrança", icone: "card" },
      { href: "/app/ajuda", label: "Ajuda e treinamento", icone: "help" },
    ],
  },
];

/** Todos os endereços que o menu pode mostrar (para testes e para a tela "Mais"). */
export function hrefsDoMenuLateral(): string[] {
  return MENU_LATERAL.flatMap((g) => g.items.map((i) => i.href));
}

/**
 * A projeção do menu para quem está vendo: os itens do protótipo cujo destino
 * esta pessoa alcança (papel, plano, módulo, interface da empresa e do vínculo),
 * o grupo gerado "Módulos" antes de Análise, Comentários logo depois de Conversas.
 */
export function menuLateral(
  isPlatformAdmin: boolean,
  role: Role | null,
  settings?: InterfaceSettings,
  modulos?: readonly ModuloOpcional[],
  capacidades?: readonly CapacidadeDaOrganizacao[],
  modulosConectados?: readonly ModuloConectadoNoMenu[],
  mostrarComentarios = false,
): GrupoDoMenu[] {
  const visivel = new Set<string>(
    destinosDaInterface(settings, isPlatformAdmin, role, modulos, capacidades).map((d) => d.href),
  );
  const grupos: GrupoDoMenu[] = [];
  for (const g of MENU_LATERAL) {
    const items = g.items.flatMap((i): ItemDoMenu[] => {
      if (!i.decidePorQualquer) return [i];
      const primeira = i.decidePorQualquer.find((d) => visivel.has(d.decidePor));
      return primeira ? [{ ...i, href: primeira.href, decidePor: primeira.decidePor }] : [];
    }).filter((i) => {
      if (visivel.has(i.decidePor ?? i.href)) return true;
      // O hub de um grupo (ex.: Configurações = hub de Organização) não é
      // destino do catálogo: aparece se algum destino daquele grupo aparece.
      const doHub = NAV_GROUPS.find((n) => n.hub?.href === i.href);
      return !!doHub && NAV_CATALOG.some((d) => d.group === doHub.id && visivel.has(d.href));
    });
    if (g.group.id === "atendimento" && mostrarComentarios) {
      const conversas = items.findIndex((i) => i.href === "/app/inbox");
      if (conversas >= 0) items.splice(conversas + 1, 0, ITEM_COMENTARIOS_DO_MENU);
    }
    const hubVisivel =
      !!g.group.hub && NAV_CATALOG.some((d) => d.group === g.group.id && visivel.has(d.href));
    if (items.length === 0 && !hubVisivel) continue;
    grupos.push({ group: hubVisivel ? g.group : { id: g.group.id, label: g.group.label }, items });
  }
  // Módulos conectados e, no MESMO grupo gerado, as ferramentas externas da
  // empresa (upstream #6197), já filtradas pelo papel mínimo de cada uma.
  const modulosNoMenu: ItemDoMenu[] = [
    ...destinosDosModulosConectados(modulosConectados).map((d) => ({
      href: d.href,
      label: d.label,
      icone: "puzzle" as const,
    })),
    ...destinosDasFerramentasExternas(settings, isPlatformAdmin, role).map((d) => ({
      href: d.href,
      label: d.label,
      icone: "layers" as const,
      ferramenta: d.externo ? ("link" as const) : ("iframe" as const),
    })),
  ];
  if (modulosNoMenu.length > 0) {
    const antes = ["analise", "organizacao"].map((id) => grupos.findIndex((g) => g.group.id === id)).find((i) => i >= 0);
    grupos.splice(antes ?? grupos.length, 0, {
      group: GRUPO_DOS_MODULOS,
      items: modulosNoMenu,
    });
  }
  return grupos;
}
