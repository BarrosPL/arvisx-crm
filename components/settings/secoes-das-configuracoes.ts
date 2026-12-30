import type { NomeDoIcone } from "@/components/shell/IconeDoMenu";
import type { Role } from "@/lib/auth/types";
import type { ModuloOpcional } from "@/lib/instalacao/modulos";
import type { InterfaceSettings } from "@/lib/navigation/interface";
import { hrefsDoMenuLateral } from "@/lib/navigation/menu-lateral";
import { NAV_DESTINATIONS, hubSections, type NavDestination } from "@/lib/navigation/registry";
import type { CapacidadeDaOrganizacao } from "@/lib/organizacao/capacidades";

/**
 * As seções de Configurações na versão A (cartões com frase), aprovada pelo
 * Lucas em 24/12/2026 — `docs/superpowers/specs/2026-12-24-configuracoes-cartoes-design.md`:
 *
 * Você · Empresa · Vendas e propostas · Agenda · Atendimento e contatos ·
 * Integrações · Ajuda. As telas que antes caíam em "Outras configurações" e as de
 * "Acesso por sistemas" ganharam esses grupos; cada item tem uma frase curta.
 *
 * Quem vê o quê continua decidido pelo registro (`hubSections("organizacao")`):
 * item que a pessoa não alcança não aparece, e grupo vazio some. As demais telas
 * do registro moram no menu lateral (Equipe, LGPD, Ouvidoria, Extensões,
 * Automações, Setores e distribuição, Ajuda) ou no "Configurar" de cada área;
 * tela nova sem grupo aqui cai em "Outras configurações", no fim, para nenhuma
 * função sumir.
 *
 * O hub (`/app/settings`) e o menu das subtelas usam esta mesma função.
 */
export interface ItemDasConfiguracoes {
  href: string;
  /** Rótulo do protótipo (passa por `t()` na tela). */
  label: string;
  icone: NomeDoIcone;
  /** Frase curta do que a tela faz (versão A, 24/12/2026; passa por `t()`). */
  frase?: string;
}

export interface SecaoDasConfiguracoes {
  /** Nome do grupo como aparece na tela (ainda sem tradução). */
  titulo: string;
  itens: ItemDasConfiguracoes[];
}

const ATUALIZACAO = "/app/settings/atualizacao";
const ORGANIZACOES_CLIENTES = "/app/settings/organizacoes";

const DO_PROTOTIPO: ReadonlyArray<{ titulo: string; itens: ReadonlyArray<ItemDasConfiguracoes> }> =
  [
    {
      titulo: "Você",
      itens: [
        {
          href: "/app/settings/profile",
          label: "Meu perfil",
          icone: "user",
          frase: "Nome, foto e idioma",
        },
        {
          href: "/app/settings/security",
          label: "Segurança",
          icone: "shield",
          frase: "Senha e verificação em duas etapas",
        },
        {
          href: "/app/settings/notifications",
          label: "Notificações",
          icone: "bell",
          frase: "O que te avisa e por onde",
        },
        {
          href: "/app/settings/aplicativo",
          label: "App no celular",
          icone: "mobile",
          frase: "Instalar o CRM no telefone",
        },
      ],
    },
    {
      titulo: "Empresa",
      itens: [
        {
          href: "/app/settings/tenant",
          label: "Organização",
          icone: "building",
          frase: "Dados da empresa e fuso",
        },
        { href: "/app/settings/marca", label: "Marca", icone: "palette", frase: "Logo e cores" },
        {
          href: "/app/settings/billing",
          label: "Plano e cobrança",
          icone: "card",
          frase: "Plano, faturas e forma de pagamento",
        },
        {
          href: "/app/settings/relatorio-mensal",
          label: "Envio do relatório mensal",
          icone: "chart",
          frase: "Quem recebe o resultado do mês",
        },
        {
          href: "/app/settings/recursos",
          label: "Recursos opcionais",
          icone: "puzzle",
          frase: "Ligar o que sua empresa usa",
        },
        {
          href: "/app/settings/tenant/modelos-prontos",
          label: "Modelos prontos",
          icone: "sparkle",
          frase: "Tudo configurado para o seu tipo de negócio",
        },
        {
          href: "/app/settings/modulos",
          label: "Módulos desta empresa",
          icone: "puzzle",
          frase: "Módulos ativos nesta conta",
        },
        {
          href: "/app/settings/aparencia",
          label: "Aparência",
          icone: "palette",
          frase: "Claro, escuro e densidade",
        },
        {
          href: ATUALIZACAO,
          label: "Atualização do sistema",
          icone: "download",
          frase: "Versão instalada e novidades",
        },
        {
          href: "/app/settings/hotelaria",
          label: "Configurar hotelaria",
          icone: "building",
          frase: "Hotel, quartos e reservas",
        },
        {
          href: ORGANIZACOES_CLIENTES,
          label: "Organizações clientes",
          icone: "building",
          frase: "Empresas que sua agência atende",
        },
      ],
    },
    {
      titulo: "Vendas e propostas",
      itens: [
        {
          href: "/app/settings/tenant/proposals",
          label: "Propostas",
          icone: "propostas",
          frase: "Numeração, validade e textos",
        },
        {
          href: "/app/settings/tenant/proposals/modelos",
          label: "Modelos de proposta",
          icone: "propostas",
          frase: "Modelos prontos para enviar",
        },
        {
          href: "/app/settings/metas",
          label: "Meta de vendas",
          icone: "target",
          frase: "Meta do mês por pessoa",
        },
        {
          href: "/app/settings/tenant/financeiro",
          label: "Financeiro",
          icone: "money",
          frase: "Contas, categorias e moeda",
        },
        {
          // 1.180: a conta em que a empresa recebe pela conversa (módulo opcional).
          href: "/app/settings/pagamentos",
          label: "Receber pagamentos",
          icone: "money",
          frase: "Conta para receber dos clientes",
        },
        {
          href: "/app/settings/conversoes",
          label: "Conversões",
          icone: "chart",
          frase: "O que conta como venda",
        },
      ],
    },
    {
      titulo: "Agenda",
      itens: [
        {
          href: "/app/settings/tenant/agenda",
          label: "Tipos de agendamento",
          icone: "agenda",
          frase: "Duração e horários de cada tipo",
        },
        {
          href: "/app/agenda/avisos",
          label: "Aviso de agendamento",
          icone: "bell",
          frase: "Lembrete enviado ao cliente",
        },
      ],
    },
    {
      titulo: "Atendimento e contatos",
      itens: [
        {
          href: "/app/settings/followup-por-etapa",
          label: "Follow-up por etapa",
          icone: "route",
          frase: "Retorno automático em cada etapa",
        },
        {
          href: "/app/settings/tags",
          label: "Tags",
          icone: "tag",
          frase: "Etiquetas de contatos e conversas",
        },
        {
          href: "/app/settings/links-de-contato",
          label: "Tipos de link do contato",
          icone: "link",
          frase: "Instagram, site e outros links",
        },
        {
          href: "/app/settings/cadencias",
          label: "Configurar cadências",
          icone: "mail",
          frase: "Sequências de e-mail",
        },
        {
          href: "/app/settings/materiais",
          label: "Materiais da empresa",
          icone: "file",
          frase: "Arquivos para enviar no atendimento",
        },
      ],
    },
    {
      titulo: "Integrações",
      itens: [
        {
          href: "/app/settings/meta-ads",
          label: "Meta Ads",
          icone: "megaphone",
          frase: "Conta de anúncios ligada",
        },
        {
          href: "/app/settings/voip-trunk",
          label: "Trunk SIP",
          icone: "phone",
          frase: "Telefonia para chamadas",
        },
        {
          href: "/app/settings/api-tokens",
          label: "API Tokens",
          icone: "key",
          frase: "Chaves para outros sistemas",
        },
        {
          href: "/app/settings/servidor-mcp-externo",
          label: "Servidor MCP externo",
          icone: "server",
          frase: "Ligar ferramentas de IA de fora",
        },
        {
          // Upstream 1.15x: conector da Yampi (módulo opcional `yampi`, desligado
          // por padrão). Só aparece quando o módulo é ligado na instalação.
          href: "/app/integrations/yampi",
          label: "Yampi",
          icone: "shop",
          frase: "Pedidos e checkout da Yampi",
        },
      ],
    },
    {
      titulo: "Ajuda",
      itens: [
        {
          href: "/app/ajuda/treinamento",
          label: "Guia de uso",
          icone: "help",
          frase: "Aprenda a usar o CRM passo a passo",
        },
      ],
    },
  ];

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
  for (const { items } of hubSections(
    "organizacao",
    isPlatformAdmin,
    role,
    settings,
    modulos,
    capacidades,
  )) {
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
    const itens = grupo.itens.filter((i) =>
      i.href === ATUALIZACAO ? atualizacao : visiveis.has(i.href),
    );
    for (const i of itens) usados.add(i.href);
    if (itens.length > 0) secoes.push({ titulo: grupo.titulo, itens });
  }
  const noMenu = new Set(hrefsDoMenuLateral());
  const outras = [...visiveis.values()]
    .filter((d) => !usados.has(d.href) && !noMenu.has(d.href))
    .map((d) => ({ href: d.href, label: d.label, icone: "config" as const }));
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
