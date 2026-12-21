import Link from "next/link";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { traduzir } from "@/lib/i18n/dicionario";
import { modulosLigados } from "@/lib/instalacao/modulos";
import { hubSections } from "@/lib/navigation/registry";
import { capacidadesDaOrganizacao } from "@/lib/organizacao/capacidades";
import { createAdminClient } from "@/lib/supabase/admin";
import { ConfigurarAgentesMenu } from "./ConfigurarAgentesMenu";

/**
 * Abas da área "Agentes de IA" (protótipo `#/agentes`, reorganização: a fila
 * Agentes · Conhecimento · Skills · Memória · Roteadores · Follow-ups ·
 * Credenciais · Provedores · Casos · Execuções logo abaixo do cabeçalho).
 *
 * Cada aba é a tela que já existe, no endereço dela. A visibilidade é a do
 * registro (`hubSections("ia")`): aba de tela que o papel ou os módulos não
 * deixam ver não aparece — a fila nunca concede porta.
 */
export const ABAS_DOS_AGENTES = [
  ["/app/ai/agents", "Agentes"],
  ["/app/ai/knowledge/sources", "Conhecimento"],
  ["/app/ai/skills", "Skills"],
  ["/app/ai/memory", "Memória"],
  ["/app/ai/routers", "Roteadores"],
  ["/app/ai/followups", "Follow-ups"],
  ["/app/ai/credentials", "Credenciais"],
  ["/app/ai/providers", "Provedores"],
  ["/app/ai/cases", "Casos"],
  ["/app/ai/runs", "Execuções"],
] as const;

export type AbaDosAgentes = (typeof ABAS_DOS_AGENTES)[number][0];

async function contexto() {
  const user = await requireAuth();
  const org = await resolveActiveOrg(user);
  const visiveis = new Set(
    hubSections(
      "ia",
      user.is_platform_admin && !user.support,
      org?.role ?? null,
      org?.interface_settings,
      await modulosLigados(createAdminClient(), org?.orgId),
      org ? await capacidadesDaOrganizacao(createAdminClient(), org.orgId) : [],
    )
      .flatMap((s) => s.items)
      .map((d) => d.href),
  );
  return { idioma: user.idioma, visiveis };
}

export async function AbasDosAgentes({ atual }: { atual: AbaDosAgentes }) {
  const { idioma, visiveis } = await contexto();
  const abas = ABAS_DOS_AGENTES.filter(([href]) => href === atual || visiveis.has(href));
  return (
    <nav
      aria-label={traduzir("Agentes de IA", idioma)}
      data-testid="abas-dos-agentes"
      className="flex max-w-full items-center justify-start gap-1 overflow-x-auto border-b border-border text-muted-foreground"
    >
      {abas.map(([href, rotulo]) => {
        const ativa = href === atual;
        return (
          <Link
            key={href}
            href={href}
            aria-current={ativa ? "page" : undefined}
            data-state={ativa ? "active" : "inactive"}
            className="relative inline-flex min-h-11 items-center justify-center rounded-sm px-3 py-1 text-[13px] font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-fast hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:after:absolute data-[state=active]:after:inset-x-2 data-[state=active]:after:-bottom-px data-[state=active]:after:h-0.5 data-[state=active]:after:bg-ouro lg:min-h-0 lg:py-2.5"
          >
            {traduzir(rotulo, idioma)}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Botão "Configurar" do topo da área (protótipo: menu com Credenciais e
 * Provedores). Só as portas que o registro deixa ver.
 */
export async function ConfigurarAgentes() {
  const { visiveis } = await contexto();
  const itens = (
    [
      ["/app/ai/credentials", "Credenciais"],
      ["/app/ai/providers", "Provedores"],
    ] as const
  ).filter(([href]) => visiveis.has(href));
  if (itens.length === 0) return null;
  return <ConfigurarAgentesMenu itens={itens.map(([href, rotulo]) => ({ href, rotulo }))} />;
}
