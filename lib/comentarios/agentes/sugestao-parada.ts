/**
 * A SUGESTÃO DO AGENTE DE COMENTÁRIOS QUE NINGUÉM APROVOU (spec
 * `docs/arvisx/specs/agente-de-comentarios.md`, seção 15, anti-morte).
 *
 * Em "Só sugerir", cada comentário espera uma pessoa em Comentários › Para
 * aprovar. Se ninguém abre a fila, o comentário fica sem resposta e nada avisa
 * além do número no menu, que só vê quem já está no CRM. Esta rodada, uma vez
 * por dia (`app/api/v1/cron/sugestao-parada`), põe na Central UM aviso por
 * agente que tem sugestão `aguardando` há mais de 24 horas, e FECHA o aviso do
 * agente que não tem mais nenhuma: aviso que não some quando o problema some
 * ensina a equipe a ignorar a Central.
 *
 * - Um aviso ABERTO por agente (`kind = 'other'`, `ref_kind = 'ai_agent'`,
 *   título fixo por idioma). Quem fecha o aviso sem resolver a fila recebe outro
 *   na rodada seguinte: é o "aviso diário" que a spec pede, sem empilhar.
 * - O aviso leva a IA › Agentes › o agente (o destino de `ai_agent` em
 *   `lib/ai/inbox-destino.ts`); o corpo diz onde aprovar.
 * - Organização parada (suspensa, redigida, arquivada) fica de fora nos dois
 *   sentidos: não ganha aviso e o aviso dela não é mexido.
 * - Nunca lança: erro de leitura devolve o que conseguiu e loga.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { traduzir } from "@/lib/i18n/dicionario";
import { idiomaDoAviso, preencher } from "@/lib/i18n/idioma-do-aviso";
import { IDIOMAS, type Idioma } from "@/lib/i18n/idiomas";
import { logger } from "@/lib/logger";
import { idsDeOrgsParadas } from "@/lib/organizacao/operante";

/** Quanto tempo uma sugestão espera antes de virar aviso. */
export const ESPERA_ANTES_DO_AVISO_MS = 24 * 60 * 60 * 1000;

/** Teto de decisões lidas por rodada; o que passar volta na rodada seguinte. */
const LIMITE_DA_VARREDURA = 2000;

/** Título FIXO (por idioma): é a chave do "um aviso aberto por agente". Mudar o texto reabre avisos. */
export const TITULO_DO_AVISO_DE_SUGESTAO_PARADA = "Sugestões do agente de comentários esperando aprovação há mais de 24 horas";

export function corpoDoAvisoDeSugestaoParada(nome: string, quantas: number, idioma: Idioma = "pt-BR"): string {
  // Um literal por ramo: chave montada em runtime não está no dicionário
  // (`tests/unit/i18n-espanhol-cobre-a-tela.test.ts`).
  const molde =
    quantas === 1
      ? traduzir(
          "Uma sugestão do agente «{nome}» espera aprovação há mais de 24 horas, e o comentário continua sem resposta. Abra Comentários › Para aprovar e aprove, edite ou descarte. Para o agente publicar sem aprovação, use a aba Autonomia do agente. Este aviso se fecha sozinho quando não houver sugestão parada.",
          idioma,
        )
      : traduzir(
          "Há {quantas} sugestões do agente «{nome}» esperando aprovação há mais de 24 horas, e os comentários continuam sem resposta. Abra Comentários › Para aprovar e aprove, edite ou descarte. Para o agente publicar sem aprovação, use a aba Autonomia do agente. Este aviso se fecha sozinho quando não houver sugestão parada.",
          idioma,
        );
  return preencher(molde, { nome, quantas: String(quantas) });
}

export interface ResultadoDaRodada {
  /** Agentes com sugestão parada (organizações operantes). */
  agentesComSugestaoParada: number;
  avisosAbertos: number;
  avisosFechados: number;
}

type Admin = Pick<SupabaseClient, "from">;

/** Os títulos possíveis do aviso, em todos os idiomas: o aviso foi gravado no idioma da organização. */
function titulosConhecidos(): string[] {
  return [...new Set(IDIOMAS.map((i) => traduzir(TITULO_DO_AVISO_DE_SUGESTAO_PARADA, i)))];
}

export async function avisarSugestoesParadas(
  admin: Admin,
  agora: Date = new Date(),
): Promise<ResultadoDaRodada> {
  const resultado: ResultadoDaRodada = { agentesComSugestaoParada: 0, avisosAbertos: 0, avisosFechados: 0 };
  const paradas = new Set(await idsDeOrgsParadas(admin as SupabaseClient));
  const corte = new Date(agora.getTime() - ESPERA_ANTES_DO_AVISO_MS).toISOString();

  const { data: decisoes, error } = await admin
    .from("decisoes_de_comentario")
    .select("organization_id, agent_id")
    .eq("estado", "aguardando")
    .lt("created_at", corte)
    .order("created_at", { ascending: true })
    .limit(LIMITE_DA_VARREDURA);
  if (error) {
    logger.error("[sugestao-parada] leitura das decisões falhou", { error: error.message });
    return resultado;
  }

  // (organização, agente) → quantas.
  const pendentes = new Map<string, { org: string; agente: string; quantas: number }>();
  for (const d of (decisoes ?? []) as Array<{ organization_id: string; agent_id: string }>) {
    if (paradas.has(d.organization_id)) continue;
    const chave = `${d.organization_id}:${d.agent_id}`;
    const atual = pendentes.get(chave);
    if (atual) atual.quantas += 1;
    else pendentes.set(chave, { org: d.organization_id, agente: d.agent_id, quantas: 1 });
  }
  resultado.agentesComSugestaoParada = pendentes.size;

  const titulos = titulosConhecidos();
  const { data: abertos, error: erroAbertos } = await admin
    .from("agent_inbox_items")
    .select("id, organization_id, ref_id")
    .eq("kind", "other")
    .eq("ref_kind", "ai_agent")
    // `ack` conta como aberto: visto e ainda não resolvido.
    .in("status", ["open", "ack"])
    .in("title", titulos)
    .limit(LIMITE_DA_VARREDURA);
  if (erroAbertos) {
    logger.error("[sugestao-parada] leitura dos avisos abertos falhou", { error: erroAbertos.message });
    return resultado;
  }
  const jaAvisados = new Set<string>();
  for (const a of (abertos ?? []) as Array<{ id: string; organization_id: string; ref_id: string | null }>) {
    if (paradas.has(a.organization_id)) continue;
    const chave = `${a.organization_id}:${a.ref_id}`;
    if (pendentes.has(chave)) {
      jaAvisados.add(chave);
      continue;
    }
    // Não há mais sugestão parada deste agente: o aviso se fecha sozinho.
    const { error: erroFechar } = await admin
      .from("agent_inbox_items")
      .update({ status: "resolved", resolved_at: agora.toISOString() })
      .eq("id", a.id)
      .eq("organization_id", a.organization_id)
      .in("status", ["open", "ack"]);
    if (erroFechar) logger.error("[sugestao-parada] aviso não fechou", { id: a.id, error: erroFechar.message });
    else resultado.avisosFechados += 1;
  }

  const novos = [...pendentes.entries()].filter(([chave]) => !jaAvisados.has(chave)).map(([, p]) => p);
  if (novos.length === 0) return resultado;

  const { data: agentes } = await admin
    .from("ai_agents")
    .select("id, organization_id, name")
    .in("id", [...new Set(novos.map((n) => n.agente))]);
  const nomes = new Map(
    ((agentes ?? []) as Array<{ id: string; organization_id: string; name: string }>).map((a) => [
      `${a.organization_id}:${a.id}`,
      a.name,
    ]),
  );

  const idiomas = new Map<string, Idioma>();
  for (const p of novos) {
    const idioma = await idiomaDoAviso(admin, p.org, idiomas);
    const nome = nomes.get(`${p.org}:${p.agente}`) ?? traduzir("sem nome", idioma);
    const { error: erroAviso } = await admin.from("agent_inbox_items").insert({
      organization_id: p.org,
      kind: "other",
      // `warn`: há gente esperando resposta, mas nada quebrou.
      severity: "warn",
      title: traduzir(TITULO_DO_AVISO_DE_SUGESTAO_PARADA, idioma),
      body: corpoDoAvisoDeSugestaoParada(nome, p.quantas, idioma),
      ref_kind: "ai_agent",
      ref_id: p.agente,
    });
    if (erroAviso) logger.error("[sugestao-parada] aviso não abriu", { organization_id: p.org, error: erroAviso.message });
    else resultado.avisosAbertos += 1;
  }
  return resultado;
}
