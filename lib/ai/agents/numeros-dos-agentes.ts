import type { SupabaseClient } from "@supabase/supabase-js";

import { channelBrand } from "@/lib/channels/presentation";
import { logger } from "@/lib/logger";

/**
 * Os números do cartão do agente (protótipo `#/agentes`): conversas, versão
 * publicada e os canais em que ele atende. Tudo vem do banco; o que não dá para
 * ler fica `null` e o cartão simplesmente não mostra (nunca um número inventado).
 *
 * - conversas: conversas da organização que estão com este agente agora
 *   (`conversations.active_ai_agent_id`).
 * - versão: `version_number` da versão publicada.
 * - canais: a rede do número ligado à versão publicada (`channel_session_id`);
 *   agente de comentários atende no Instagram/Facebook, sem número.
 */
export interface NumerosDoAgente {
  conversas: number | null;
  versao: number | null;
  canais: string[];
}

interface AgenteMinimo {
  id: string;
  published_version_id?: string | null;
  channel?: string | null;
}

export async function numerosDosAgentes(
  supabase: SupabaseClient,
  orgId: string,
  agentes: AgenteMinimo[],
): Promise<Record<string, NumerosDoAgente>> {
  const saida: Record<string, NumerosDoAgente> = {};
  for (const a of agentes) saida[a.id] = { conversas: null, versao: null, canais: [] };
  if (agentes.length === 0) return saida;

  try {
    const publicadas = agentes.map((a) => a.published_version_id).filter((v): v is string => !!v);
    const [versoes, contagens] = await Promise.all([
      publicadas.length
        ? supabase
            .from("ai_agent_versions")
            .select("id, agent_id, version_number, channel_session_id")
            .in("id", publicadas)
        : Promise.resolve({ data: [], error: null }),
      Promise.all(
        agentes.map((a) =>
          supabase
            .from("conversations")
            .select("id", { count: "exact", head: true })
            .eq("organization_id", orgId)
            .eq("active_ai_agent_id", a.id),
        ),
      ),
    ]);

    agentes.forEach((a, i) => {
      const r = contagens[i];
      if (r && !r.error && typeof r.count === "number") saida[a.id]!.conversas = r.count;
    });

    const linhas = (versoes.data ?? []) as Array<{
      id: string;
      agent_id: string;
      version_number: number | null;
      channel_session_id: string | null;
    }>;
    const sessoes = [...new Set(linhas.map((l) => l.channel_session_id).filter((v): v is string => !!v))];
    const { data: canais } = sessoes.length
      ? await supabase.from("channel_sessions").select("id, provider, social_platform").in("id", sessoes)
      : { data: [] as Array<{ id: string; provider: string | null; social_platform: string | null }> };
    const redePorSessao = new Map(
      ((canais ?? []) as Array<{ id: string; provider: string | null; social_platform: string | null }>).map(
        (c) => [c.id, channelBrand(c)],
      ),
    );
    for (const l of linhas) {
      const n = saida[l.agent_id];
      if (!n) continue;
      n.versao = l.version_number ?? null;
      const rede = l.channel_session_id ? redePorSessao.get(l.channel_session_id) : undefined;
      if (rede && !n.canais.includes(rede)) n.canais.push(rede);
    }
  } catch (err) {
    logger.warn("[ai/agents] não consegui ler os números dos cartões", {
      organization_id: orgId,
      detail: err instanceof Error ? err.message.slice(0, 200) : String(err),
    });
  }
  return saida;
}
