/**
 * AVISOS DISCRETOS DO PAINEL: o que quebrou na conta e o dono ainda pode não ter visto.
 *
 * Só leitura e só CONTAGEM (nada de conteúdo de conversa), sempre filtrada pela
 * organização. Cada aviso vira uma linha pequena no painel, que a pessoa dispensa;
 * nenhum deles abre o painel nem interrompe uma conversa.
 *
 * - canais: conexões de mensagem fora do ar agora (mesma regra da faixa do CRM:
 *   arquivada, seed de teste e sessão sem número ficam de fora).
 * - regras: automações cuja execução MAIS RECENTE nas últimas 24 horas falhou
 *   (uma regra que falhou ontem e funcionou depois não é aviso).
 *
 * Falha de leitura de um aviso some com ele: aviso errado ensina a ignorar o painel.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { listarConexoesCaidas } from "@/lib/channels/health";

export interface AvisosDoPainel {
  canais_fora: number;
  regras_com_falha: number;
}

const JANELA_DAS_REGRAS_MS = 24 * 60 * 60 * 1000;
/** Teto de linhas lidas: a conta de "última execução por regra" é feita aqui, não no banco. */
const LIMITE_DE_EXECUCOES = 300;

export async function lerAvisos(db: SupabaseClient, orgId: string, agora: Date = new Date()): Promise<AvisosDoPainel> {
  const desde = new Date(agora.getTime() - JANELA_DAS_REGRAS_MS).toISOString();
  const [canais, regras] = await Promise.all([
    listarConexoesCaidas(db, orgId)
      .then((l) => l.length)
      .catch(() => 0),
    db
      .from("automation_rule_runs")
      .select("rule_id, status, created_at")
      .eq("organization_id", orgId)
      .gte("created_at", desde)
      .order("created_at", { ascending: false })
      .limit(LIMITE_DE_EXECUCOES)
      .then((r) => {
        if (r.error) return 0;
        const ultimaPorRegra = new Map<string, string>();
        for (const linha of (r.data ?? []) as { rule_id: string; status: string }[]) {
          if (!ultimaPorRegra.has(linha.rule_id)) ultimaPorRegra.set(linha.rule_id, linha.status);
        }
        return [...ultimaPorRegra.values()].filter((s) => s === "failed").length;
      }),
  ]);
  return { canais_fora: canais, regras_com_falha: regras };
}
