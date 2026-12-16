"use client";
import { useQuery } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";

export interface OpcaoDeNumeroDeEnvio {
  id: string;
  display_name: string | null;
  phone_number: string | null;
  tipo: string | null;
}

export type NumeroDeEnvio =
  | { arquivada: false }
  | {
      arquivada: true;
      numero_excluido: { id: string; display_name: string | null };
      destino: (OpcaoDeNumeroDeEnvio & { regra: string; conversation_id: string | null }) | null;
      escolher: boolean;
      opcoes: OpcaoDeNumeroDeEnvio[];
    };

/**
 * Por qual número a resposta sai numa conversa de número EXCLUÍDO — a mesma
 * decisão que o envio aplica (`GET /api/v1/conversations/[id]/numero-de-envio`).
 *
 * `enabled` fica com quem chama: a pergunta só faz sentido quando o número da
 * conversa não está entre os números vivos, e pagar uma ida ao servidor a cada
 * conversa aberta para ouvir `arquivada: false` seria desperdício.
 */
export function useNumeroDeEnvio(conversationId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["numero-de-envio", conversationId],
    enabled,
    staleTime: 30_000,
    queryFn: async () =>
      (await apiClient.get<{ data: NumeroDeEnvio }>(`/api/v1/conversations/${conversationId}/numero-de-envio`))
        .data,
  });
}
