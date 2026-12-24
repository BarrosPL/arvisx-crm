import { traduzir } from "@/lib/i18n/dicionario";
import { NavHub } from "@/components/shell/NavHub";
import {
  ArrowClockwise,
  Bell,
  Book,
  Brain,
  ChartBar,
  Cpu,
  FileText,
  Hand,
  Key,
  ListBullets,
  Path,
  Pulse,
  PuzzlePiece,
  Sparkle,
  StarFour,
  Trophy,
} from "@/lib/ui/icons";

import type { Role } from "@/lib/auth/types";
import type { Idioma } from "@/lib/i18n/idiomas";
import type { ModuloOpcional } from "@/lib/instalacao/modulos";
import type { InterfaceSettings } from "@/lib/navigation/interface";
import { hubSections, type NavDestination } from "@/lib/navigation/registry";
import type { CapacidadeDaOrganizacao } from "@/lib/organizacao/capacidades";

/**
 * Hub da área de IA no desenho aprovado (protótipo `#/ia`, 2ª passada do visual).
 *
 * Montagem das seções para o `NavHub` da casca (estilo "eyebrow"): a
 * visibilidade continua sendo a do registro (`hubSections` — papel, módulos,
 * capacidades e interface da org), e só a apresentação segue o protótipo:
 * três seções "Montar / Ensinar / Acompanhar", cartões de ícone + nome, na ordem
 * e com os nomes de lá. Destino que o protótipo não lista (ex.: "Aviso no
 * WhatsApp") entra no fim da seção em que o catálogo o põe — nenhuma porta some.
 */
const SECOES = ["Montar", "Ensinar", "Acompanhar"] as const;
type Secao = (typeof SECOES)[number];

/** Ordem e nome de cada cartão no protótipo, por endereço. */
/** Ordem, nome e ícone (o do protótipo, `assets/icons.js`) de cada cartão. */
const DESENHO: Record<string, { secao: Secao; nome: string; ordem: number; icone: NavDestination["icon"] }> = {
  "/app/ai/agents": { secao: "Montar", nome: "Agentes", ordem: 0, icone: Sparkle },
  "/app/ai/equipe-pronta": { secao: "Montar", nome: "Equipe pronta", ordem: 1, icone: StarFour },
  // O cartão do Vix vem logo depois da Equipe pronta (protótipo, `completo-final.js`).
  "/app/ai/vix": { secao: "Montar", nome: "Vix", ordem: 1.5, icone: StarFour },
  "/app/ai/routers": { secao: "Montar", nome: "Roteadores", ordem: 2, icone: Path },
  "/app/ai/followups": { secao: "Montar", nome: "Follow-ups", ordem: 3, icone: ArrowClockwise },
  "/app/ai/atendimento": { secao: "Montar", nome: "Fluxos de atendimento", ordem: 4, icone: ListBullets },
  "/app/ai/knowledge/sources": { secao: "Ensinar", nome: "O que o agente sabe", ordem: 0, icone: Book },
  "/app/ai/memory": { secao: "Ensinar", nome: "Memória", ordem: 1, icone: Brain },
  "/app/ai/skills": { secao: "Ensinar", nome: "Skills", ordem: 2, icone: PuzzlePiece },
  "/app/ai/credentials": { secao: "Ensinar", nome: "Credenciais", ordem: 3, icone: Key },
  "/app/ai/providers": { secao: "Ensinar", nome: "Provedores", ordem: 4, icone: Cpu },
  "/app/ai/cases": { secao: "Acompanhar", nome: "Casos", ordem: 0, icone: Hand },
  "/app/ai/inbox": { secao: "Acompanhar", nome: "Central de avisos", ordem: 1, icone: Bell },
  "/app/ai/proposals": { secao: "Acompanhar", nome: "Propostas da IA", ordem: 2, icone: FileText },
  "/app/ai/runs": { secao: "Acompanhar", nome: "Execuções", ordem: 3, icone: Pulse },
  "/app/ai/usage": { secao: "Acompanhar", nome: "Uso de IA", ordem: 4, icone: ChartBar },
  "/app/ai/evolution": { secao: "Acompanhar", nome: "Evolução", ordem: 5, icone: Trophy },
};

/** Seção do catálogo → seção do desenho, para o destino que o protótipo não lista. */
function secaoDoCatalogo(secao: string): Secao {
  if (secao.startsWith("Montar")) return "Montar";
  if (secao.startsWith("Ensinar")) return "Ensinar";
  return "Acompanhar";
}

export interface CartaoDoHub {
  href: string;
  nome: string;
  descricao: string;
  icon: NavDestination["icon"];
  destino: NavDestination;
}

/**
 * Monta as seções do hub. Pura (testável): recebe as seções já filtradas do
 * registro — as do grupo "ia" e, para a Evolução (que no catálogo mora em
 * Análise), as do grupo "analise".
 */
export function secoesDoHubDaIa(
  daIa: Array<{ section: string; items: NavDestination[] }>,
  daAnalise: Array<{ section: string; items: NavDestination[] }>,
): Array<{ secao: Secao; cartoes: CartaoDoHub[] }> {
  const porSecao = new Map<Secao, Array<CartaoDoHub & { ordem: number }>>(
    SECOES.map((s) => [s, []]),
  );
  const vistos = new Set<string>();
  const evolucao = daAnalise.flatMap((s) => s.items).filter((d) => d.href === "/app/ai/evolution");
  for (const { section, items } of [...daIa, { section: "Acompanhar", items: evolucao }]) {
    for (const d of items) {
      if (vistos.has(d.href)) continue;
      vistos.add(d.href);
      const desenho = DESENHO[d.href];
      const secao = desenho?.secao ?? secaoDoCatalogo(section);
      porSecao.get(secao)!.push({
        href: d.href,
        nome: desenho?.nome ?? d.label,
        // No protótipo só o cartão do Vix tem subtítulo.
        descricao: d.href === "/app/ai/vix" ? d.description : "",
        icon: desenho?.icone ?? d.icon,
        destino: d,
        ordem: desenho?.ordem ?? 100,
      });
    }
  }
  return SECOES.map((secao) => ({
    secao,
    cartoes: porSecao
      .get(secao)!
      .sort((a, b) => a.ordem - b.ordem)
      .map(({ ordem: _ordem, ...c }) => c),
  })).filter((s) => s.cartoes.length > 0);
}

interface Props {
  isPlatformAdmin: boolean;
  role: Role | null;
  interfaceSettings?: InterfaceSettings;
  modulosLigados: readonly ModuloOpcional[];
  capacidadesLigadas: readonly CapacidadeDaOrganizacao[];
  locale: Idioma;
}

/**
 * Fidelidade (21/12): o hub da IA é o `NavHub` da casca, com as seções já
 * montadas no desenho do protótipo (`secoes`). No protótipo só o cartão do Vix
 * tem subtítulo; os outros cartões mostram só ícone e nome, então a descrição
 * vai vazia (o NavHub não desenha descrição vazia).
 */
export function HubDaIa({
  isPlatformAdmin,
  role,
  interfaceSettings,
  modulosLigados,
  capacidadesLigadas,
  locale,
}: Props) {
  const filtro = [isPlatformAdmin, role, interfaceSettings, modulosLigados, capacidadesLigadas] as const;
  const secoes = secoesDoHubDaIa(hubSections("ia", ...filtro), hubSections("analise", ...filtro));
  return (
    <NavHub
      estilo="eyebrow"
      group="ia"
      isPlatformAdmin={isPlatformAdmin}
      role={role}
      interfaceSettings={interfaceSettings}
      modulosLigados={modulosLigados}
      capacidadesLigadas={capacidadesLigadas}
      locale={locale}
      title={traduzir("Inteligência artificial", locale)}
      subtitle={traduzir("Monte, ensine e acompanhe seus agentes. Os cartões seguem seu papel e os módulos ligados.", locale)}
      secoes={secoes.map(({ secao, cartoes }) => ({
        section: secao,
        items: cartoes.map((c) => ({ ...c.destino, icon: c.icon, label: c.nome, description: c.descricao })),
      }))}
    />
  );
}
