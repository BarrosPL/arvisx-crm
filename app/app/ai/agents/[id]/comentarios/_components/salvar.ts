"use client";
/**
 * As gravações da tela do agente de comentários, pelo cliente.
 *
 * Instruções, modelo e conhecimento vão para o RASCUNHO da versão (a mesma API
 * dos outros agentes): há rascunho, ele é editado; não há, nasce um a partir da
 * versão publicada. A operação e as regras vão para as rotas próprias
 * (`/api/v1/ai/agents/:id/comentarios/**`).
 */
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";

import type { VersaoDaTela } from "./tipos";

export interface MudancaNaVersao {
  system_prompt?: string;
  provider?: string;
  model?: string;
  credential_id?: string | null;
  knowledge_source_ids?: string[];
}

export async function salvarNoRascunho(
  agentId: string,
  rascunho: VersaoDaTela | null,
  base: VersaoDaTela | null,
  mudanca: MudancaNaVersao,
): Promise<void> {
  if (rascunho) {
    await apiClient.patch(`/api/v1/ai/agents/${agentId}/versions/${rascunho.id}`, mudanca);
    return;
  }
  await apiClient.post(`/api/v1/ai/agents/${agentId}/versions`, {
    system_prompt: base?.system_prompt ?? "",
    provider: base?.provider ?? "anthropic",
    model: base?.model ?? "",
    credential_id: base?.credential_id ?? null,
    knowledge_source_ids: base?.knowledge_source_ids ?? [],
    channel_session_id: null,
    tool_ids: [],
    handoff_tool_enabled: false,
    ...mudanca,
  });
}

/** A frase de um erro da API, para a tela; sem frase, a genérica. */
export function fraseDoErro(erro: unknown, generica: string): string {
  if (erro instanceof ApiError && erro.message) return erro.message;
  return generica;
}
