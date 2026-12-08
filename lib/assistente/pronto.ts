/**
 * O FECHAMENTO DA IMPLANTAÇÃO — o que o Vix mostra UMA vez quando a conta fica pronta.
 *
 * Com os nomes reais (os agentes no ar, o número conectado, quantos contatos), para
 * o "está pronto" ser verificável pela pessoa e não uma frase genérica. Só leitura,
 * sempre filtrada pela organização, e cada pedaço falha sozinho: o que não deu para
 * ler sai da tela em vez de aparecer errado.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export interface ProntoDaImplantacao {
  /** Os agentes publicados (até 6 nomes). */
  agentes: string[];
  /** O número de um canal conectado, como gravado no canal. */
  numero: string | null;
  contatos: number | null;
  /** Minutos desde a criação da conta, só quando a montagem foi no mesmo dia. */
  minutos: number | null;
  /** O funil padrão, com quantas etapas tem hoje (o passo `funil` da implantação). */
  funil: { nome: string; etapas: number } | null;
}

const UM_DIA_EM_MINUTOS = 24 * 60;

export async function lerProntoDaImplantacao(db: SupabaseClient, orgId: string, agora = Date.now()): Promise<ProntoDaImplantacao> {
  const [agentes, canal, contatos, org, funil] = await Promise.all([
    Promise.resolve(
      db
        .from("ai_agents")
        .select("name")
        .eq("organization_id", orgId)
        .is("archived_at", null)
        .not("published_version_id", "is", null)
        .order("created_at", { ascending: true })
        .limit(6),
    )
      .then((r) => (r.error ? [] : ((r.data ?? []) as { name: string | null }[]).map((a) => a.name?.trim() ?? "").filter(Boolean)))
      .catch(() => [] as string[]),
    Promise.resolve(
      db
        .from("channel_sessions")
        .select("phone_number")
        .eq("organization_id", orgId)
        .is("archived_at", null)
        .eq("status", "WORKING")
        .not("phone_number", "is", null)
        .limit(1),
    )
      .then((r) => (r.error ? null : (((r.data ?? [])[0] as { phone_number?: string | null } | undefined)?.phone_number ?? null)))
      .catch(() => null),
    Promise.resolve(db.from("contacts").select("id", { count: "exact", head: true }).eq("organization_id", orgId))
      .then((r) => (r.error ? null : (r.count ?? 0)))
      .catch(() => null),
    Promise.resolve(db.from("organizations").select("created_at").eq("id", orgId).maybeSingle())
      .then((r) => (r.error ? null : ((r.data as { created_at?: string } | null)?.created_at ?? null)))
      .catch(() => null),
    lerFunil(db, orgId).catch(() => null),
  ]);
  const desde = org ? Date.parse(org) : Number.NaN;
  const minutos = Number.isFinite(desde) ? Math.max(1, Math.round((agora - desde) / 60_000)) : null;
  return {
    agentes,
    numero: canal,
    contatos,
    minutos: minutos !== null && minutos <= UM_DIA_EM_MINUTOS ? minutos : null,
    funil,
  };
}

/** O funil padrão e as etapas vivas dele. Sem funil (ou erro de leitura), `null`. */
async function lerFunil(db: SupabaseClient, orgId: string): Promise<{ nome: string; etapas: number } | null> {
  const { data: funil, error } = await db
    .from("crm_pipelines")
    .select("id, name")
    .eq("organization_id", orgId)
    .eq("is_default", true)
    .eq("is_archived", false)
    .maybeSingle();
  if (error || !funil) return null;
  const { count, error: erroDasEtapas } = await db
    .from("crm_stages")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", orgId)
    .eq("pipeline_id", (funil as { id: string }).id)
    .eq("is_archived", false);
  if (erroDasEtapas) return null;
  const nome = String((funil as { name?: string | null }).name ?? "").trim();
  return { nome, etapas: count ?? 0 };
}
