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
    /**
     * A agenda: os tipos de agendamento ativos (um item, "a agenda marca") e as
     * contas do Google Agenda ligadas. Aviso = conta do Google com problema, ou
     * nenhum tipo ativo quando há conta ligada. Sem tipo e sem conta: `total` 0.
     */
    agenda: { em_ordem: number; total: number; avisos: number };
  } | null;
  agentes: {
    /** `testado_em`: a última prévia no simulador (`ai_agent_runs.is_dry_run`), ou null se nunca testado. */
    lista: Array<{ id: string; nome: string; no_ar: boolean; atualizado_em: string; testado_em: string | null }>;
    /** Conversas que um agente assumiu, por dia, dos 7 últimos dias (o último é hoje). */
    por_dia: number[];
  } | null;
  pedidos: Array<{ id: string; titulo: string; quando: string }> | null;
}

const DIA = 86_400_000;

async function lerTeste(db: SupabaseClient, orgId: string, agora: Date): Promise<PainelDoHud["teste"]> {
  // Só a assinatura da organização: o Vix não lê a tabela de planos (cerca de
  // `tests/unit/assistente-nao-se-mistura-com-o-plano.test.ts`). O tamanho do
  // teste sai do próprio período: da criação da assinatura até o fim do teste.
  const { data, error } = await db
    .from("cobranca_assinaturas")
    .select("estado, trial_ate, created_at")
    .eq("organization_id", orgId)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.estado !== "trial" || !data.trial_ate) return null;
  const fim = new Date(data.trial_ate);
  const restantes = Math.max(0, Math.ceil((fim.getTime() - agora.getTime()) / DIA));
  const inicio = data.created_at ? new Date(data.created_at as string).getTime() : NaN;
  const totais = Number.isFinite(inicio) ? Math.round((fim.getTime() - inicio) / DIA) : 0;
  return { dias_restantes: restantes, dias_totais: totais > 0 ? totais : null, termina_em: data.trial_ate };
}

async function lerSaudeEAgentes(
  db: SupabaseClient,
  orgId: string,
  agora: Date,
): Promise<{ saude: PainelDoHud["saude"]; agentes: PainelDoHud["agentes"] }> {
  const desde = new Date(agora.getTime() - 6 * DIA);
  desde.setHours(0, 0, 0, 0);
  const [canais, agentes, conversas, tipos, contasDoGoogle] = await Promise.all([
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
    db.from("calendar_event_types").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("is_active", true),
    db.from("calendar_connections").select("status").eq("organization_id", orgId).neq("status", "disconnected"),
  ]);
  if (canais.error) throw canais.error;
  if (agentes.error) throw agentes.error;
  const lista = (agentes.data ?? []).map((a) => ({
    id: a.id as string,
    nome: a.name as string,
    no_ar: estadoDoAgente(a) === "no_ar",
    atualizado_em: a.updated_at as string,
    testado_em: null as string | null,
  }));
  const mostrados = lista.slice(0, 3);
  if (mostrados.length > 0) {
    // A última prévia de cada agente mostrado: as mais recentes primeiro, a primeira de cada um vale.
    const testes = await db
      .from("ai_agent_runs")
      .select("agent_id, started_at")
      .eq("organization_id", orgId)
      .eq("is_dry_run", true)
      .in(
        "agent_id",
        mostrados.map((a) => a.id),
      )
      .order("started_at", { ascending: false })
      .limit(60);
    if (!testes.error) {
      for (const r of testes.data ?? []) {
        const a = mostrados.find((x) => x.id === r.agent_id);
        if (a && a.testado_em === null) a.testado_em = r.started_at as string;
      }
    }
  }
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
      agenda: saudeDaAgenda(tipos.error ? 0 : (tipos.count ?? 0), contasDoGoogle.error ? [] : (contasDoGoogle.data ?? []).map((c) => c.status as string)),
    },
    agentes: lista.length > 0 ? { lista: mostrados, por_dia: conversas.error ? [] : por_dia } : null,
  };
}

/** Conta do Google que está ligando ou sincronizando bem. O resto (token vencido, permissão faltando, erro) é aviso. */
const CONTA_EM_ORDEM = new Set(["healthy", "connecting"]);

/**
 * A saúde da agenda, pura: um item por conta do Google ligada mais um item
 * "a agenda marca" (há tipo de agendamento ativo). Quem não usa a agenda
 * (nenhum tipo, nenhuma conta) fica com total 0 e o anel não acusa nada.
 */
export function saudeDaAgenda(tiposAtivos: number, statusDasContas: readonly string[]): { em_ordem: number; total: number; avisos: number } {
  const contasEmOrdem = statusDasContas.filter((s) => CONTA_EM_ORDEM.has(s)).length;
  const contasComProblema = statusDasContas.length - contasEmOrdem;
  if (tiposAtivos === 0 && statusDasContas.length === 0) return { em_ordem: 0, total: 0, avisos: 0 };
  const tiposEmOrdem = tiposAtivos > 0 ? 1 : 0;
  const avisos = contasComProblema + (tiposAtivos > 0 ? 0 : 1);
  return { em_ordem: contasEmOrdem + tiposEmOrdem, total: statusDasContas.length + 1, avisos };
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
