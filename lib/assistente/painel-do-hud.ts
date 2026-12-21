/**
 * Os cartões do HUD do Vix (desenho "opção A", `analise-vix/vix-hud`): o teste
 * grátis, a saúde do sistema, os agentes com as conversas da semana e os últimos
 * pedidos ao Vix. Tudo lido do banco desta organização, nada inventado: o que não
 * tem dado volta `null` e o cartão não aparece.
 *
 * Só leitura. O Vix nunca age sobre o cliente final; aqui ele nem age.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { estadoDoAgente } from "@/lib/ai/agents/no-ar";
import { logger } from "@/lib/logger";

export interface PainelDoHud {
  /** Teste grátis: só quando a assinatura está em teste e tem data de fim. */
  teste: { dias_restantes: number; dias_totais: number | null; termina_em: string } | null;
  saude: {
    canais: { conectados: number; total: number };
    agentes: { no_ar: number; total: number };
  } | null;
  agentes: {
    lista: Array<{ id: string; nome: string; no_ar: boolean; atualizado_em: string }>;
    /** Conversas que um agente assumiu, por dia, dos 7 últimos dias (o último é hoje). */
    por_dia: number[];
  } | null;
  pedidos: Array<{ id: string; titulo: string; quando: string }> | null;
}

const DIA = 86_400_000;

async function lerTeste(db: SupabaseClient, orgId: string, agora: Date): Promise<PainelDoHud["teste"]> {
  const { data, error } = await db
    .from("cobranca_assinaturas")
    // O plano vem junto, pela chave da assinatura: uma consulta só, presa à organização.
    .select("estado, trial_ate, plano:cobranca_planos!cobranca_assinaturas_plano_id_fkey(trial_dias)")
    .eq("organization_id", orgId)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.estado !== "trial" || !data.trial_ate) return null;
  const fim = new Date(data.trial_ate);
  const restantes = Math.max(0, Math.ceil((fim.getTime() - agora.getTime()) / DIA));
  const plano = (Array.isArray(data.plano) ? data.plano[0] : data.plano) as { trial_dias?: number } | null | undefined;
  const totais = typeof plano?.trial_dias === "number" && plano.trial_dias > 0 ? plano.trial_dias : null;
  return { dias_restantes: restantes, dias_totais: totais, termina_em: data.trial_ate };
}

async function lerSaudeEAgentes(
  db: SupabaseClient,
  orgId: string,
  agora: Date,
): Promise<{ saude: PainelDoHud["saude"]; agentes: PainelDoHud["agentes"] }> {
  const desde = new Date(agora.getTime() - 6 * DIA);
  desde.setHours(0, 0, 0, 0);
  const [canais, agentes, conversas] = await Promise.all([
    db.from("channel_sessions").select("status").eq("organization_id", orgId).is("archived_at", null),
    db
      .from("ai_agents")
      .select("id, name, paused_at, published_version_id, archived_at, updated_at")
      .eq("organization_id", orgId)
      .is("archived_at", null)
      .order("updated_at", { ascending: false }),
    db
      .from("conversations")
      .select("created_at")
      .eq("organization_id", orgId)
      .not("active_ai_agent_id", "is", null)
      .gte("created_at", desde.toISOString())
      .limit(5000),
  ]);
  if (canais.error) throw canais.error;
  if (agentes.error) throw agentes.error;
  const lista = (agentes.data ?? []).map((a) => ({
    id: a.id as string,
    nome: a.name as string,
    no_ar: estadoDoAgente(a) === "no_ar",
    atualizado_em: a.updated_at as string,
  }));
  const por_dia = Array.from({ length: 7 }, () => 0);
  if (!conversas.error) {
    for (const c of conversas.data ?? []) {
      const d = new Date(c.created_at as string);
      d.setHours(0, 0, 0, 0);
      const i = Math.round((d.getTime() - desde.getTime()) / DIA);
      if (i >= 0 && i < 7) por_dia[i]! += 1;
    }
  }
  const linhas = canais.data ?? [];
  return {
    saude: {
      canais: { conectados: linhas.filter((c) => c.status === "WORKING").length, total: linhas.length },
      agentes: { no_ar: lista.filter((a) => a.no_ar).length, total: lista.length },
    },
    agentes: lista.length > 0 ? { lista: lista.slice(0, 3), por_dia: conversas.error ? [] : por_dia } : null,
  };
}

async function lerPedidos(db: SupabaseClient, orgId: string, userId: string): Promise<PainelDoHud["pedidos"]> {
  const { data, error } = await db
    .from("assistente_conversas")
    .select("id, titulo, updated_at")
    .eq("organization_id", orgId)
    .eq("user_id", userId)
    .is("arquivada_em", null)
    .not("titulo", "is", null)
    .order("updated_at", { ascending: false })
    .limit(3);
  if (error) throw error;
  return (data ?? []).map((c) => ({ id: c.id as string, titulo: c.titulo as string, quando: c.updated_at as string }));
}

function seguro<T>(p: Promise<T>, parte: string, orgId: string): Promise<T | null> {
  return p.catch((err: unknown) => {
    logger.warn("assistente: cartão do HUD não lido", { err: err instanceof Error ? err.message : String(err), orgId, parte });
    return null;
  });
}

export async function lerPainelDoHud(
  db: SupabaseClient,
  { orgId, userId, veSaude }: { orgId: string; userId: string; veSaude: boolean },
  agora: Date = new Date(),
): Promise<PainelDoHud> {
  const [teste, saudeEAgentes, pedidos] = await Promise.all([
    veSaude ? seguro(lerTeste(db, orgId, agora), "teste", orgId) : Promise.resolve(null),
    veSaude ? seguro(lerSaudeEAgentes(db, orgId, agora), "saude", orgId) : Promise.resolve(null),
    seguro(lerPedidos(db, orgId, userId), "pedidos", orgId),
  ]);
  return {
    teste,
    saude: saudeEAgentes?.saude ?? null,
    agentes: saudeEAgentes?.agentes ?? null,
    pedidos,
  };
}
