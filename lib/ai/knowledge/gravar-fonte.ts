/**
 * GRAVAR UM MATERIAL DE CONHECIMENTO (a fonte e, quando é pergunta/resposta, os itens).
 *
 * Um só caminho para dois chamadores: a rota `POST /api/v1/ai/knowledge/sources` (tela e API) e o
 * Vix (`conhecimento_criar_perguntas`), depois do clique no cartão. Quem chama decide o PAPEL
 * (gerente) e entrega a organização já resolvida da sessão; este código nunca a lê de entrada.
 *
 * Usa a chave de serviço porque a emissão do evento de indexação (`emit_event`) é do servidor.
 * Desfaz a fonte se os itens não gravarem (fonte vazia promete conteúdo e nunca indexa) e audita
 * `ai.knowledge_source_created` com tipo e contagem, nunca com o texto.
 */
import { audit } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";

export interface ItemDePerguntaEResposta {
  question: string;
  answer: string;
  tags: string[];
  locale: string;
}

export interface EntradaDaFonte {
  organizationId: string;
  userId: string;
  requestId: string;
  agentId: string | null;
  tipo: string;
  nome: string;
  metadata: Record<string, unknown>;
  itens: ItemDePerguntaEResposta[];
}

export type ResultadoDaFonte =
  | { ok: true; id: string; itens: number }
  | { ok: false; motivo: "nome_em_uso" | "falha_ao_criar" | "falha_ao_gravar_itens" };

export async function gravarFonteDeConhecimento(e: EntradaDaFonte): Promise<ResultadoDaFonte> {
  const admin = createAdminClient();
  const { data: ks, error: ksErr } = await admin
    .from("ai_knowledge_sources")
    .insert({
      organization_id: e.organizationId,
      agent_id: e.agentId,
      source_type: e.tipo,
      name: e.nome,
      status: "ready",
      is_active: true,
      source_metadata: e.metadata,
      ingested_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (ksErr || !ks) {
    // `ai_knowledge_sources_nome_unico_por_org`: dois materiais ativos não podem ter o mesmo nome.
    if (ksErr?.code === "23505") return { ok: false, motivo: "nome_em_uso" };
    console.error("[ai-knowledge-sources] insert falhou:", ksErr?.message);
    return { ok: false, motivo: "falha_ao_criar" };
  }

  const ksId: string = (ks as { id: string }).id;

  let itemsCount = 0;
  if (e.itens.length > 0) {
    const rows = e.itens.map((item, idx) => ({
      organization_id: e.organizationId,
      knowledge_source_id: ksId,
      question: item.question,
      answer: item.answer,
      tags: item.tags,
      locale: item.locale,
      position: idx,
    }));

    const { error: itemsErr } = await admin.from("ai_faq_items").insert(rows);

    if (itemsErr) {
      await admin.from("ai_knowledge_sources").delete().eq("organization_id", e.organizationId).eq("id", ksId);
      console.error("[ai-knowledge-sources] insert dos itens falhou:", itemsErr.message);
      return { ok: false, motivo: "falha_ao_gravar_itens" };
    }
    itemsCount = rows.length;
  }

  const { error: emitErr } = await admin.rpc("emit_event" as never, {
    p_event_type: "knowledge_source.updated",
    p_entity_kind: "ai_knowledge_source",
    p_entity_id: ksId,
    p_payload: { knowledge_source_id: ksId, agent_id: e.agentId, source_type: e.tipo },
    p_organization_id: e.organizationId,
  } as never);

  if (emitErr) {
    console.warn("[ai-knowledge-sources] emit_event falhou (não bloqueia):", emitErr.message);
  }

  // Quem pôs este material no acervo? A trilha responde, com tipo e contagem e nunca com o texto
  // (a tabela é append-only e a cascata da LGPD não a alcança).
  void audit({
    action: "ai.knowledge_source_created",
    actorUserId: e.userId,
    organizationId: e.organizationId,
    resourceType: "ai_knowledge_source",
    resourceId: ksId,
    requestId: e.requestId,
    metadata: { source_type: e.tipo, items_count: itemsCount },
  });

  return { ok: true, id: ksId, itens: itemsCount };
}
