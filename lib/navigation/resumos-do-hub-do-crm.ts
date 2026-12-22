import type { SupabaseClient } from "@supabase/supabase-js";

import { traduzir } from "@/lib/i18n/dicionario";
import type { Idioma } from "@/lib/i18n/idiomas";
import { logger } from "@/lib/logger";
import { dataIsoNoFuso, fusoDaOrganizacao } from "@/lib/propostas/data-no-fuso";

/**
 * O hub do CRM como o protótipo `#/crm` (`completo-crm.js`, 60-hub): cada
 * cartão com uma linha CURTA embaixo do nome — a contagem onde há o que contar
 * ("186 pessoas", "7 em aberto", "3 para hoje", "1 enviando") e uma frase de
 * duas ou três palavras nas demais.
 *
 * As contagens são reais e leves: quatro consultas `count` em paralelo (uma
 * por tabela, nenhuma por linha) e, para "para hoje", só a coluna do prazo das
 * tarefas abertas numa janela de 3 dias. Consulta que falha não derruba o hub:
 * o cartão volta para a descrição do catálogo, que é o que o `NavHub` mostra
 * quando não há resumo.
 */

/** A ordem dos cartões no protótipo. O que o protótipo não tem vem depois, na ordem do catálogo. */
export const ORDEM_DO_HUB_DO_CRM: readonly string[] = [
  "/app/kanban",
  "/app/contacts",
  "/app/companies",
  "/app/people",
  "/app/proposals",
  "/app/tasks",
  "/app/campaigns",
  "/app/cadencias",
  "/app/prospecting",
  "/app/calls",
  "/app/cold-call",
  "/app/products",
  "/app/servicos",
  "/app/imports",
  "/app/comandas",
  "/app/hotelaria",
];

/** As frases fixas do protótipo, por destino (cada uma literal, para o dicionário achá-la). */
function frasesFixas(idioma: Idioma): Record<string, string> {
  const t = (texto: string) => traduzir(texto, idioma);
  return {
    "/app/kanban": t("Leads por etapa"),
    "/app/companies": t("Módulo B2B"),
    "/app/people": t("Decisores"),
    "/app/cadencias": t("Sequências automáticas"),
    "/app/prospecting": t("Só administradores"),
    "/app/calls": t("Ligações registradas"),
    "/app/cold-call": t("Discador"),
    "/app/products": t("Catálogo"),
    "/app/servicos": t("Catálogo de serviços"),
    "/app/imports": t("CSV/XLSX"),
    "/app/comandas": t("Consumo por cliente"),
    "/app/hotelaria": t("Painel do dia e hotéis"),
  };
}

/**
 * Os nomes que o hub do protótipo dá diferente do menu (`completo-crm.js`):
 * o cartão do quadro se chama "Funil"; no menu, "Funis".
 */
export function rotulosDoHubDoCrm(idioma: Idioma): Record<string, string> {
  return { "/app/kanban": traduzir("Funil", idioma) };
}

/** Ordena pela lista do protótipo; o resto mantém a ordem em que chegou. */
export function ordenarPeloPrototipo<T extends { href: string }>(
  itens: readonly T[],
  ordem: readonly string[],
): T[] {
  const posicao = (href: string) => {
    const i = ordem.indexOf(href);
    return i === -1 ? ordem.length : i;
  };
  return itens
    .map((item, i) => ({ item, i }))
    .sort((a, b) => posicao(a.item.href) - posicao(b.item.href) || a.i - b.i)
    .map(({ item }) => item);
}

const comNumero = (modelo: string, n: number) => modelo.replace("{n}", String(n));

async function contar(
  nome: string,
  consulta: () => PromiseLike<{ count: number | null; error: { code?: string } | null }>,
  organizationId: string,
): Promise<number | null> {
  try {
    const { count, error } = await consulta();
    if (error || count === null) {
      logger.warn("[crm] hub sem a contagem de um cartão", {
        organization_id: organizationId,
        cartao: nome,
        error_code: error?.code ?? null,
      });
      return null;
    }
    return count;
  } catch {
    return null;
  }
}

async function tarefasParaHoje(
  db: SupabaseClient,
  organizationId: string,
  agora: Date,
): Promise<number | null> {
  try {
    const fuso = await fusoDaOrganizacao(db, organizationId);
    const hoje = dataIsoNoFuso(agora, fuso);
    // Janela larga o bastante para cobrir qualquer fuso; o dia local decide abaixo.
    const de = new Date(agora.getTime() - 36 * 3600_000).toISOString();
    const ate = new Date(agora.getTime() + 36 * 3600_000).toISOString();
    const { data, error } = await db
      .from("crm_tasks")
      .select("due_date")
      .eq("organization_id", organizationId)
      .in("status", ["pending", "in_progress"])
      .gte("due_date", de)
      .lte("due_date", ate)
      .limit(1000);
    if (error || !data) return null;
    return (data as Array<{ due_date: string | null }>).filter(
      (t) => t.due_date !== null && dataIsoNoFuso(new Date(t.due_date), fuso) === hoje,
    ).length;
  } catch {
    return null;
  }
}

export async function resumosDoHubDoCrm(
  db: SupabaseClient,
  organizationId: string | null | undefined,
  idioma: Idioma,
  agora: Date = new Date(),
): Promise<Record<string, string>> {
  const resumos = frasesFixas(idioma);
  if (!organizationId) return resumos;

  const [pessoas, propostas, hoje, enviando] = await Promise.all([
    contar(
      "contatos",
      () =>
        db
          .from("contacts")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          // A mesma régua da lista de Contatos: só pessoa, sem cadastro absorvido.
          .eq("kind", "person")
          .is("is_merged_into", null),
      organizationId,
    ),
    contar(
      "propostas",
      () =>
        db
          .from("crm_proposals")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          // "Em aberto" da tela de Propostas: enviada (ou enviando) esperando o cliente.
          .in("status", ["enviada", "enviando"]),
      organizationId,
    ),
    tarefasParaHoje(db, organizationId, agora),
    contar(
      "campanhas",
      () =>
        db
          .from("campaigns")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("status", "running"),
      organizationId,
    ),
  ]);

  const t = (texto: string) => traduzir(texto, idioma);
  if (pessoas !== null) {
    resumos["/app/contacts"] = comNumero(
      pessoas === 1 ? t("{n} pessoa") : t("{n} pessoas"),
      pessoas,
    );
  }
  if (propostas !== null) resumos["/app/proposals"] = comNumero(t("{n} em aberto"), propostas);
  if (hoje !== null) resumos["/app/tasks"] = comNumero(t("{n} para hoje"), hoje);
  if (enviando !== null) resumos["/app/campaigns"] = comNumero(t("{n} enviando"), enviando);
  return resumos;
}
