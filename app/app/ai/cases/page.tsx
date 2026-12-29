import { AbasDosAgentes, ConfigurarAgentes } from "@/app/app/ai/_components/AbasDosAgentes";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { avisoDeVazioDeCasos, lerLiberacaoDeCasos } from "@/lib/ai/cases/liberacao-de-casos";
import { traduzir } from "@/lib/i18n/dicionario";
import { createAdminClient } from "@/lib/supabase/admin";
import { metadadosDoCaso } from "@/lib/escalacao/metadados-do-caso";
import { CaseList } from "./_components/CaseList";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";

export const dynamic = "force-dynamic";

/**
 * A PRÉVIA DO LINK DO CASO (#5377).
 *
 * Sem esta função a rota herdava a `generateMetadata` de `app/layout.tsx` — a
 * descrição de marketing do produto — e a prévia do link `?caso=<uuid>` abria
 * com o anúncio do CRM em vez do caso. O título sai do MESMO código curto que
 * a equipe leu no aviso, e a descrição é fixa: prévia é montada por terceiro,
 * então nome de cliente e assunto não entram (`metadadosDoCaso`).
 */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { caso } = await searchParams;
  return metadadosDoCaso(typeof caso === "string" ? caso : null);
}

export default async function CasesPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  // GET/POST de /api/v1/ai/cases exigem role agent+ (requireRole("agent")) —
  // abaixo disso a rota nem devolve dado, então a tela inteira gate aqui.
  if (!activeOrg || ROLE_RANK[activeOrg.role] < ROLE_RANK.agent) redirect("/app");
  const idioma = user.idioma;

  // A fila é da ORGANIZAÇÃO (a rota lista `org.orgId`, sem agente), então a
  // pergunta "por que está vazia?" também é: existe algum agente que consiga
  // abrir caso? `cases_enabled` vem desligada de fábrica, e sem esta leitura a
  // tela mostrava "nenhum caso ainda" para quem nunca poderia ter um.
  const liberacao = await lerLiberacaoDeCasos(createAdminClient(), activeOrg.orgId);
  const aviso = avisoDeVazioDeCasos(liberacao, {
    // `/app/ai/agents/[id]` redireciona 403 abaixo de manager; escrever e
    // publicar versão exige admin (`_actions.ts`).
    podeVerAgente: ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager,
    podeEditar: ROLE_RANK[activeOrg.role] >= ROLE_RANK.admin,
  });

  return (
    <div className="flex h-[calc(100dvh-var(--faixas-de-cima,0px)-var(--folha-vao,0px)-var(--altura-do-topo,3.5rem)-var(--respiro-da-pagina-topo)-max(var(--respiro-da-pagina-fim),var(--rodape-ocupado,0px)))] min-h-0 flex-col">
      {/* Protótipo `#/ia/*`: título e frase do cabeçalho iguais aos do protótipo. */}
      <CaseList aviso={aviso} heading={
        <CabecalhoDaPagina
          titulo={traduzir("Casos", idioma)}
          sub={traduzir("Quando a IA trava e precisa de alguém", idioma)}
          acoes={<ConfigurarAgentes />}
        />
      } abas={<AbasDosAgentes atual="/app/ai/cases" />} />
    </div>
  );
}
