import Link from "next/link";

import type { Role } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import type { Idioma } from "@/lib/i18n/idiomas";
import type { ModuloOpcional } from "@/lib/instalacao/modulos";
import type { InterfaceSettings } from "@/lib/navigation/interface";
import { hubSections, type NavDestination } from "@/lib/navigation/registry";
import type { CapacidadeDaOrganizacao } from "@/lib/organizacao/capacidades";

/**
 * Hub da área de IA no desenho aprovado (protótipo `#/ia`, 2ª passada do visual).
 *
 * Variante LOCAL do `NavHub` (que é da casca e serve os outros hubs): a
 * visibilidade continua sendo a do registro (`hubSections` — papel, módulos,
 * capacidades e interface da org), e só a apresentação segue o protótipo:
 * três seções "Montar / Ensinar / Acompanhar", cartões de ícone + nome, na ordem
 * e com os nomes de lá. Destino que o protótipo não lista (ex.: "Aviso no
 * WhatsApp") entra no fim da seção em que o catálogo o põe — nenhuma porta some.
 */
const SECOES = ["Montar", "Ensinar", "Acompanhar"] as const;
type Secao = (typeof SECOES)[number];

/** Ordem e nome de cada cartão no protótipo, por endereço. */
const DESENHO: Record<string, { secao: Secao; nome: string; ordem: number }> = {
  "/app/ai/agents": { secao: "Montar", nome: "Agentes", ordem: 0 },
  "/app/ai/equipe-pronta": { secao: "Montar", nome: "Equipe pronta", ordem: 1 },
  "/app/ai/routers": { secao: "Montar", nome: "Roteadores", ordem: 2 },
  "/app/ai/followups": { secao: "Montar", nome: "Follow-ups", ordem: 3 },
  "/app/ai/atendimento": { secao: "Montar", nome: "Fluxos de atendimento", ordem: 4 },
  "/app/ai/knowledge/sources": { secao: "Ensinar", nome: "O que o agente sabe", ordem: 0 },
  "/app/ai/memory": { secao: "Ensinar", nome: "Memória", ordem: 1 },
  "/app/ai/skills": { secao: "Ensinar", nome: "Skills", ordem: 2 },
  "/app/ai/credentials": { secao: "Ensinar", nome: "Credenciais", ordem: 3 },
  "/app/ai/providers": { secao: "Ensinar", nome: "Provedores", ordem: 4 },
  "/app/ai/cases": { secao: "Acompanhar", nome: "Casos", ordem: 0 },
  "/app/ai/inbox": { secao: "Acompanhar", nome: "Central de avisos", ordem: 1 },
  "/app/ai/proposals": { secao: "Acompanhar", nome: "Sugestões da IA", ordem: 2 },
  "/app/ai/runs": { secao: "Acompanhar", nome: "Execuções", ordem: 3 },
  "/app/ai/usage": { secao: "Acompanhar", nome: "Uso de IA", ordem: 4 },
  "/app/ai/evolution": { secao: "Acompanhar", nome: "Evolução", ordem: 5 },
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
        descricao: d.description,
        icon: d.icon,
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
  const t = (texto: string) => traduzir(texto, locale);

  return (
    <div className="flex h-full flex-col gap-6 p-6 lg:px-10 lg:py-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">
          {t("Inteligência artificial")}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground lg:text-lg">
          {t("Monte, ensine e acompanhe seus agentes. Os cartões seguem seu papel e os módulos ligados.")}
        </p>
      </header>

      {secoes.map(({ secao, cartoes }) => (
        <section key={secao} aria-labelledby={`hub-ia-${secao.toLowerCase()}`} className="space-y-3">
          <h2
            id={`hub-ia-${secao.toLowerCase()}`}
            className="font-mono text-[11px] leading-none font-semibold tracking-[0.08em] text-text-subtle uppercase"
          >
            {secao === "Montar" ? t("Montar") : secao === "Ensinar" ? t("Ensinar") : t("Acompanhar")}
          </h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(220px,100%),1fr))] gap-3">
            {cartoes.map((c) => {
              const Icon = c.icon;
              return (
                <Link
                  key={c.href}
                  href={c.href}
                  title={t(c.descricao)}
                  className="flex items-start gap-3 rounded-lg border border-border bg-card p-4 transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-md"
                >
                  <span
                    aria-hidden
                    className="flex size-10 shrink-0 items-center justify-center rounded-md bg-surface-elevated text-text-muted"
                  >
                    <Icon size={18} weight="regular" />
                  </span>
                  <span className="min-w-0 pt-0.5 font-display text-base leading-tight font-semibold">
                    {t(c.nome)}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
